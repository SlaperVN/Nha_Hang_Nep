import { eventBus, EVENTS } from '../../realtime/event-bus.js';
import crypto from 'node:crypto';
import { withTx, query } from '../../database/with-tx.js';
import { AppError } from '../../shared/app-error.js';
import { OrderFactory } from './factory/order.factory.js';
import * as repo from './order.repository.js';

const ENDED = ['DA_THANH_TOAN', 'DA_HUY', 'DA_GOP'];

// Hàm băm request để check Idempotency
function hashRequest(body) {
  return crypto.createHash('sha256').update(JSON.stringify(body)).digest('hex');
}


// Thêm món vào đơn, gộp dòng đang CHO_NAU trùng (món, ghi chú) bằng ON CONFLICT.
// Thêm theo thứ tự mã món tăng dần: các đơn đồng thời khóa dòng tồn kho cùng một thứ tự => không deadlock.
async function insertItems(client, maDonHang, items) {
  const sortedItems = [...items].sort((a, b) => a.ma_mon_an - b.ma_mon_an);
  for (const item of sortedItems) {
    await client.query(
      `INSERT INTO chi_tiet_don_hang (ma_don_hang, ma_mon_an, so_luong, ghi_chu)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (ma_don_hang, ma_mon_an, (COALESCE(ghi_chu, '')))
         WHERE trang_thai_bep = 'CHO_NAU'
       DO UPDATE SET so_luong = chi_tiet_don_hang.so_luong + EXCLUDED.so_luong`,
      [maDonHang, item.ma_mon_an, item.so_luong, item.ghi_chu || null]
    );
  }
}


// Khách gọi thêm món vào đơn đã mở: báo cho phục vụ để bấm "Gửi bếp" (đơn mới tạo thì trigger DB đã báo).
async function notifyAddOn(client, maDonHang) {
  await client.query(
    `SELECT fn_tao_thong_bao_vai_tro('PHUC_VU', 'DON_MOI', 'Khách gọi thêm món',
            format('Đơn %s có món gọi thêm, chờ gửi bếp.', (SELECT ma_don FROM don_hang WHERE ma_don_hang = $1)), $1)`, [maDonHang]);
}

export async function createOrder(dto, ctx, idempotencyKey) {
  const requestHash = hashRequest(dto);

  return await withTx({ userId: ctx.userId }, async (client) => {
    // 1. XỬ LÝ IDEMPOTENCY (Chống tạo đơn trùng khi mạng lag/retry)
    if (idempotencyKey) {
      // Thử insert key mới (nếu đã có thì bỏ qua)
      await client.query(
        `INSERT INTO khoa_idempotency (khoa, endpoint, ma_tai_khoan, request_hash, trang_thai)
         VALUES ($1, 'POST /orders', $2, $3, 'DANG_XU_LY')
         ON CONFLICT (khoa, endpoint) DO NOTHING`,
        [idempotencyKey, ctx.userId || null, requestHash]
      );

      // Lock dòng idempotency này lại
      const { rows: [idem] } = await client.query(
        `SELECT request_hash, trang_thai, noi_dung_phan_hoi 
         FROM khoa_idempotency 
         WHERE khoa = $1 AND endpoint = 'POST /orders' FOR UPDATE`,
        [idempotencyKey]
      );

      if (idem.request_hash !== requestHash) {
        throw AppError.conflict('Mã Idempotency-Key đã được dùng với dữ liệu khác', 'IDEMPOTENCY_KEY_MISMATCH');
      }
      if (idem.trang_thai === 'HOAN_TAT') {
        return idem.noi_dung_phan_hoi; // Trả lại kết quả cũ
      }
    }

    // 2. FACTORY METHOD (Validate & Build Header)
    const factory = OrderFactory.getFactory(dto.loai_don);
    factory.validate(dto);
    const header = factory.buildHeader(dto, ctx);

    let maDonHang;
    let addedToExisting = false;

    // 3. TẠO ĐƠN & XỬ LÝ CONCURRENCY (2 khách quét cùng 1 bàn)
    if (header.loai_don === 'TAI_BAN') {
      // Dùng pg_advisory_xact_lock để khóa bàn (ngăn 2 request đồng thời)
      await client.query('SELECT pg_advisory_xact_lock($1)', [header.ma_ban]);

      // Tìm đơn đang mở của bàn này (Get-or-Create)
      const { rows: existing } = await client.query(
        `SELECT ma_don_hang FROM don_hang 
         WHERE ma_ban = $1 AND trang_thai_don NOT IN ('DA_THANH_TOAN', 'DA_HUY', 'DA_GOP')
         FOR UPDATE`,
        [header.ma_ban]
      );

      if (existing.length > 0) {
        maDonHang = existing[0].ma_don_hang; // Dùng chung đơn cũ
        addedToExisting = true;
      } else {
        // Quy tắc nhà hàng (v6.5): khách tới ăn trực tiếp thì PHỤC VỤ gọi món lần đầu và dẫn khách vào bàn;
        // có đơn của bàn rồi khách mới gọi thêm bằng mã QR. Tắt: UPDATE cau_hinh_he_thong SET gia_tri='0' WHERE khoa_cau_hinh='PHUC_VU_GOI_MON_DAU'.
        if (ctx.guest) {
          const { rows: [cf] } = await client.query(`SELECT fn_cau_hinh_so('PHUC_VU_GOI_MON_DAU', 0)::int AS v`);
          if (cf.v === 1) {
            throw new AppError('Vui lòng gọi nhân viên phục vụ: phục vụ sẽ dẫn bạn vào bàn và gọi món lần đầu. Sau đó bạn có thể gọi thêm món bằng mã QR.', 409, 'WAITER_FIRST_ORDER');
          }
        }
        // Tạo đơn mới (Trigger tự sinh mã đơn DH-...)
        const { rows: newDon } = await client.query(
          `INSERT INTO don_hang (loai_don, ma_ban, ma_tai_khoan, so_khach, ghi_chu)
           VALUES ($1, $2, $3, $4, $5) RETURNING ma_don_hang`,
          [header.loai_don, header.ma_ban, header.ma_tai_khoan, header.so_khach, header.ghi_chu]
        );
        maDonHang = newDon[0].ma_don_hang;
      }
    } else {
      // Đơn mang đi / giao hàng (Tạo mới trực tiếp)
      if (header.thoi_gian_lay_mon) {
        // Giờ lấy phải sau giờ đặt ít nhất MON_MANG_DI_CHUAN_BI_PHUT phút (Quản lý chỉnh được, mặc định 15).
        const { rows: [pk] } = await client.query(
          `SELECT fn_cau_hinh_so('MON_MANG_DI_CHUAN_BI_PHUT', 15)::int AS phut,
                  ($1::timestamptz >= now() + make_interval(mins => fn_cau_hinh_so('MON_MANG_DI_CHUAN_BI_PHUT', 15)::int)) AS hop_le`, [header.thoi_gian_lay_mon]);
        if (!pk.hop_le) throw new AppError(`Bếp cần ít nhất ${pk.phut} phút chuẩn bị: vui lòng chọn giờ lấy món muộn hơn.`, 400, 'PICKUP_TOO_SOON');
      }
      const { rows: newDon } = await client.query(
        `INSERT INTO don_hang (loai_don, ten_nguoi_nhan, so_dien_thoai_nhan, dia_chi_giao, ghi_chu, ma_tai_khoan, thoi_gian_lay_mon)
         VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING ma_don_hang`,
        [header.loai_don, header.ten_nguoi_nhan, header.so_dien_thoai_nhan, header.dia_chi_giao, header.ghi_chu, header.ma_tai_khoan, header.thoi_gian_lay_mon ?? null]
      );
      maDonHang = newDon[0].ma_don_hang;
    }

    // 4. THÊM MÓN VÀO ĐƠN (gộp dòng CHO_NAU trùng món + ghi chú)
    await insertItems(client, maDonHang, dto.items);
    if (addedToExisting && ctx.guest) await notifyAddOn(client, maDonHang);

    // 5. Đọc lại thông tin đơn
    const { rows: [finalOrder] } = await client.query(
      'SELECT * FROM v_don_hang_tong_quan WHERE ma_don_hang = $1',
      [maDonHang]
    );

    // 6. CẬP NHẬT IDEMPOTENCY = HOÀN TẤT (Lưu lại response)
    if (idempotencyKey) {
      await client.query(
        `UPDATE khoa_idempotency 
         SET trang_thai = 'HOAN_TAT', noi_dung_phan_hoi = $1 
         WHERE khoa = $2 AND endpoint = 'POST /orders'`,
        [JSON.stringify(finalOrder), idempotencyKey]
      );
    }

    return finalOrder;
  });
}

export async function confirmOrder(maDonHang, userId) {
  // 1. Chạy transaction và LƯU kết quả vào biến result
  const result = await withTx({ userId }, async (client) => {
    const { rows: [order] } = await client.query(
      'SELECT * FROM don_hang WHERE ma_don_hang = $1 FOR UPDATE', [maDonHang]
    );
    if (!order) throw AppError.notFound('Đơn hàng không tồn tại');
    // v6: cho phép gửi bếp NHIỀU LẦN (món gọi thêm sau lần đầu). Chỉ chặn đơn đã kết thúc.
    // fn_gui_xuong_bep chỉ lấy món CHO_NAU chưa có phiếu, nên bấm khi không có món mới trả so_phieu = 0.
    if (ENDED.includes(order.trang_thai_don)) {
      throw new AppError('Đơn đã kết thúc, không thể gửi bếp', 409, 'ORDER_ENDED');
    }

    // Gọi function DB có sẵn: Tách phiếu theo trạm, tự đổi trạng thái đơn
    const { rows: [res] } = await client.query(
      'SELECT fn_gui_xuong_bep($1) AS so_phieu', [maDonHang]
    );

    // Trả về thêm ma_don_hang để tí nữa bắn Socket
    return { so_phieu: res.so_phieu, ma_don_hang: maDonHang };
  });

  // 2. SAU KHI COMMIT THÀNH CÔNG -> Mới bắn sự kiện Observer (Socket.io)
  // Nếu so_phieu > 0 tức là có phiếu bếp mới được tạo
  if (result.so_phieu > 0) {
    eventBus.emit(EVENTS.KITCHEN_TICKET_CREATED, { 
      ma_don_hang: result.ma_don_hang 
    });
  }

  // 3. Trả kết quả về cho Controller
  return result;
}

// Phục vụ xác nhận món đã ra bàn
export async function serveItem(itemId, userId) {
  const item = await withTx({ userId }, async (client) => {
    const { rows: [item] } = await client.query(
      'SELECT trang_thai_bep, ma_don_hang, ma_ban FROM chi_tiet_don_hang JOIN don_hang USING(ma_don_hang) WHERE ma_chi_tiet_don_hang = $1',
      [itemId]
    );
    
    if (!item) throw AppError.notFound('Không tìm thấy món');
    if (item.trang_thai_bep !== 'DA_XONG') {
      throw AppError.badRequest('Chỉ món đã nấu xong (DA_XONG) mới được phục vụ');
    }

    await client.query(
      "SELECT fn_cap_nhat_trang_thai_mon($1, 'DA_PHUC_VU', $2)",
      [itemId, userId]
    );
    
    return item;
  });

  // Sau khi commit mới phát sự kiện cho màn Phục vụ/Quản lý
  eventBus.emit(EVENTS.ITEM_SERVED, {
    ma_chi_tiet_don_hang: itemId,
    ma_don_hang: item.ma_don_hang,
    ma_ban: item.ma_ban,
  });

  return item;
}

// Lấy danh sách tất cả đơn hàng
export async function getOrders(filters) {
  return await repo.getOrders(filters);
}

export async function getMyOrders(userId) {
  return await repo.getOrdersOfCustomer(userId);
}

// Lấy chi tiết 1 đơn hàng
export async function getOrderById(maDonHang, user) {
  const order = await repo.getOrderById(maDonHang);
  // Khách chỉ xem được đơn của chính mình; trả 404 để không lộ đơn người khác tồn tại.
  if (!order || (user?.role === 'KHACH' && order.ma_tai_khoan !== user.userId)) {
    throw AppError.notFound('Không tìm thấy đơn hàng');
  }
  return order;
}

// ─── Quyền thao tác trên đơn: nhân viên, khách sở hữu đơn (đăng nhập) hoặc khách ngồi bàn (Table Token) ───
// actor = { kind: 'staff' | 'customer' | 'table', userId?, role?, maBan? }

function assertOwns(order, actor) {
  if (actor.kind === 'staff') return;
  const mine = actor.kind === 'customer' ? order.ma_tai_khoan === actor.userId
    : actor.kind === 'table' ? order.ma_ban === actor.maBan : false;
  // 404 để không lộ đơn của người khác.
  if (!mine) throw AppError.notFound('Không tìm thấy đơn hàng');
}

async function lockOrder(client, maDonHang, actor) {
  const { rows: [order] } = await client.query('SELECT * FROM don_hang WHERE ma_don_hang = $1 FOR UPDATE', [maDonHang]);
  if (!order) throw AppError.notFound('Không tìm thấy đơn hàng');
  assertOwns(order, actor);
  if (ENDED.includes(order.trang_thai_don)) {
    throw new AppError('Đơn đã kết thúc, không thể thay đổi', 409, 'ORDER_ENDED');
  }
  return order;
}

async function lockItem(client, itemId, actor) {
  const { rows: [it] } = await client.query('SELECT ma_don_hang FROM chi_tiet_don_hang WHERE ma_chi_tiet_don_hang = $1', [itemId]);
  if (!it) throw AppError.notFound('Không tìm thấy món');
  const order = await lockOrder(client, it.ma_don_hang, actor);
  const { rows: [item] } = await client.query('SELECT * FROM chi_tiet_don_hang WHERE ma_chi_tiet_don_hang = $1 FOR UPDATE', [itemId]);
  return { order, item };
}

// BR-12: Phục vụ chỉ được hủy món/đơn khi chưa vào bếp (CHO_NAU); đã nấu hoặc xong là quyền Quản lý.
const managerOnly = (what) => AppError.forbidden(`${what} đã được bếp xử lý, chỉ Quản lý mới được hủy (BR-12)`, 'BR12_MANAGER_ONLY');

const notPending = () => new AppError('Món đã được bếp xử lý, vui lòng gọi nhân viên để thay đổi', 409, 'ITEM_NOT_PENDING');

async function overview(client, maDonHang) {
  const { rows: [o] } = await client.query('SELECT * FROM v_don_hang_tong_quan WHERE ma_don_hang = $1', [maDonHang]);
  return o;
}

// Hủy đơn hàng. Khách chỉ hủy được khi mọi món còn chờ bếp (CHO_NAU); nhân viên hủy theo luật DB.
async function cancelOrderCore(maDonHang, lyDo, actor) {
  return await withTx({ userId: actor.userId ?? null }, async (client) => {
    const order = await lockOrder(client, maDonHang, actor);
    if (actor.kind !== 'staff' || actor.role === 'PHUC_VU') {
      const { rows } = await client.query(
        `SELECT 1 FROM chi_tiet_don_hang WHERE ma_don_hang = $1 AND trang_thai_bep NOT IN ('CHO_NAU','DA_HUY') LIMIT 1`, [maDonHang]);
      if (rows.length && actor.kind === 'staff') throw managerOnly('Đơn');
      if (rows.length) throw new AppError('Đơn đã có món được bếp xử lý, vui lòng gọi nhân viên để hủy', 409, 'ORDER_NOT_PENDING');
    }
    const reason = (lyDo && String(lyDo).trim()) || (actor.kind === 'staff' ? '' : 'Khách hủy đơn');
    // Gọi function DB có sẵn: Hủy đơn, hoàn bàn, hủy các món chưa nấu (hoàn tồn kho)
    await client.query('SELECT fn_huy_don_hang($1, $2, $3)', [order.ma_don_hang, reason, actor.userId ?? null]);
    return { ok: true, ma_don_hang: order.ma_don_hang };
  });
}

// Hủy 1 món. Khách chỉ hủy được món còn chờ bếp (CHO_NAU).
async function cancelItemCore(itemId, lyDo, actor) {
  return await withTx({ userId: actor.userId ?? null }, async (client) => {
    const { order, item } = await lockItem(client, itemId, actor);
    if (actor.kind !== 'staff' && item.trang_thai_bep !== 'CHO_NAU') throw notPending();
    if (actor.kind === 'staff' && actor.role === 'PHUC_VU' && !['CHO_NAU', 'DA_HUY'].includes(item.trang_thai_bep)) throw managerOnly('Món');
    const reason = (lyDo && String(lyDo).trim()) || (actor.kind === 'staff' ? '' : 'Khách hủy món');
    await client.query('SELECT fn_cap_nhat_trang_thai_mon($1, $2, $3, $4)', [itemId, 'DA_HUY', actor.userId ?? null, reason]);
    return { ok: true, don_hang: await overview(client, order.ma_don_hang) };
  });
}

// Sửa số lượng 1 món còn chờ bếp (CHO_NAU). Trigger DB tự tính lại tiền, tồn kho và phiếu bếp.
async function updateItemQuantityCore(itemId, soLuong, actor) {
  return await withTx({ userId: actor.userId ?? null }, async (client) => {
    const { order, item } = await lockItem(client, itemId, actor);
    if (item.trang_thai_bep !== 'CHO_NAU') throw notPending();
    if (soLuong !== item.so_luong) {
      if (actor.userId != null) await client.query("SELECT set_config('app.ma_tai_khoan', $1, true)", [String(actor.userId)]);
      await client.query('UPDATE chi_tiet_don_hang SET so_luong = $2 WHERE ma_chi_tiet_don_hang = $1', [itemId, soLuong]);
    }
    return { ok: true, don_hang: await overview(client, order.ma_don_hang) };
  });
}

// Gọi thêm món vào đơn đang mở (món mới ở trạng thái CHO_NAU, nhân viên gửi bếp như bình thường).
async function addItemsCore(maDonHang, items, actor) {
  return await withTx({ userId: actor.userId ?? null }, async (client) => {
    const order = await lockOrder(client, maDonHang, actor);
    await insertItems(client, order.ma_don_hang, items);
    if (actor.kind !== 'staff') await notifyAddOn(client, order.ma_don_hang);
    return await overview(client, order.ma_don_hang);
  });
}

export async function applyCoupon(maDonHang, code, userId) {
  return await withTx({ userId }, async (client) => {
    const { rows } = await client.query('SELECT fn_ap_dung_ma_giam_gia($1, $2) AS so_tien_giam', [maDonHang, code]);
    return { so_tien_giam: rows[0].so_tien_giam };
  });
}

export async function removeCoupon(maDonHang, userId) {
  return await withTx({ userId }, async (client) => {
    await client.query('SELECT fn_go_ma_giam_gia($1)', [maDonHang]);
    return { ok: true };
  });
}

// Báo realtime (sau khi commit) cho Phục vụ, Quản lý, Bếp, Thu ngân khi đơn/món đổi: khách hủy đơn, hủy/sửa/thêm món...
async function emitOrderUpdated(hanhDong, maDonHang, actor, byItemId) {
  try {
    let ma = maDonHang;
    if (ma == null && byItemId != null) {
      const { rows: [r] } = await query('SELECT ma_don_hang FROM chi_tiet_don_hang WHERE ma_chi_tiet_don_hang = $1', [byItemId]);
      ma = r?.ma_don_hang ?? null;
    }
    if (ma != null) eventBus.emit(EVENTS.ORDER_UPDATED, { ma_don_hang: ma, hanh_dong: hanhDong, nguon: actor?.kind === 'staff' ? 'NHAN_VIEN' : 'KHACH' });
  } catch { /* thông báo là phụ, không làm hỏng thao tác chính */ }
}

export async function cancelOrder(maDonHang, lyDo, actor) {
  const r = await cancelOrderCore(maDonHang, lyDo, actor);
  await emitOrderUpdated('HUY_DON', Number(maDonHang), actor);
  return r;
}
export async function cancelItem(itemId, lyDo, actor) {
  const r = await cancelItemCore(itemId, lyDo, actor);
  await emitOrderUpdated('HUY_MON', null, actor, itemId);
  return r;
}
export async function updateItemQuantity(itemId, soLuong, actor) {
  const r = await updateItemQuantityCore(itemId, soLuong, actor);
  await emitOrderUpdated('SUA_SO_LUONG', null, actor, itemId);
  return r;
}
export async function addItems(maDonHang, items, actor) {
  const r = await addItemsCore(maDonHang, items, actor);
  await emitOrderUpdated('GOI_THEM', Number(maDonHang), actor);
  return r;
}
