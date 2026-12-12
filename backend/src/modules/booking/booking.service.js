import { withTx, query } from '../../database/with-tx.js';
import { AppError } from '../../shared/app-error.js';
import { buildUpdate } from '../../shared/route.js';
import { buildVietQr, tenNguoiNhan } from '../payment/vietqr.js';

const STAFF = ['PHUC_VU', 'QUAN_LY'];

const cfg = async (client, key, def) => {
  const { rows } = await (client || { query }).query(
    'SELECT fn_cau_hinh_so($1, $2) AS v', [key, def]);
  return Number(rows[0].v);
};

/** BR-18: quá giờ hẹn N phút mà chưa nhận bàn → QUA_HAN (giải phóng khung giờ). */
export async function expireOverdue(client) {
  const c = client || { query };
  await c.query(
    `UPDATE dat_ban SET trang_thai_dat_ban = 'QUA_HAN', ngay_cap_nhat = now()
      WHERE trang_thai_dat_ban = 'DA_DAT'
        AND thoi_gian_hen + make_interval(mins => fn_cau_hinh_so('DAT_BAN_QUA_HAN_PHUT', 15)::int) < now()`);
  // Đặt bàn chưa đặt cọc quá THOI_GIAN_GIU_COC_PHUT -> tự hủy để nhả bàn cho khách khác.
  await c.query(
    `UPDATE dat_ban SET trang_thai_dat_ban = 'DA_HUY', ly_do_huy = 'Quá hạn đặt cọc', ngay_cap_nhat = now()
      WHERE trang_thai_dat_ban = 'DA_DAT' AND trang_thai_coc = 'CHO_COC'
        AND ngay_tao + make_interval(mins => fn_cau_hinh_so('THOI_GIAN_GIU_COC_PHUT', 30)::int) < now()`);
}

const SELECT_BOOKING = `
  SELECT d.*, b.ten_ban, b.suc_chua, kv.ten_khu_vuc
    FROM dat_ban d
    LEFT JOIN ban_an b ON b.ma_ban = d.ma_ban
    LEFT JOIN khu_vuc kv ON kv.ma_khu_vuc = b.ma_khu_vuc`;

async function checkOpeningHours(client, start, end) {
  const { rows: [cn] } = await client.query(
    `SELECT gio_mo_cua, gio_dong_cua FROM chi_nhanh WHERE trang_thai = 'HOAT_DONG' ORDER BY ma_chi_nhanh LIMIT 1`);
  if (!cn) return;
  const { rows: [t] } = await client.query(
    `SELECT ((($1::timestamptz) AT TIME ZONE 'Asia/Ho_Chi_Minh')::time) AS gio_hen`, [start]);
  if (t.gio_hen < cn.gio_mo_cua || t.gio_hen >= cn.gio_dong_cua) {
    throw new AppError(`Nhà hàng mở cửa từ ${cn.gio_mo_cua.slice(0, 5)} đến ${cn.gio_dong_cua.slice(0, 5)}`, 400, 'OUTSIDE_OPENING_HOURS');
  }
}

/** Bàn trống (không trùng đặt bàn đang hiệu lực) đủ sức chứa trong khung giờ. */
export async function findAvailableTables(client, start, end, soNguoi, excludeBookingId = null) {
  const { rows } = await client.query(
    `SELECT b.ma_ban, b.ten_ban, b.suc_chua, b.vi_tri, kv.ten_khu_vuc
       FROM ban_an b LEFT JOIN khu_vuc kv ON kv.ma_khu_vuc = b.ma_khu_vuc
      WHERE b.trang_thai_ban <> 'BAO_TRI'
        AND COALESCE(b.suc_chua, 0) >= $3
        AND NOT EXISTS (
          SELECT 1 FROM dat_ban d
           WHERE d.ma_ban = b.ma_ban
             AND d.trang_thai_dat_ban IN ('DA_DAT','DA_NHAN_BAN')
             AND ($4::int IS NULL OR d.ma_dat_ban <> $4)
             AND tstzrange(d.thoi_gian_hen, d.thoi_gian_ket_thuc) && tstzrange($1::timestamptz, $2::timestamptz))
      ORDER BY b.suc_chua, b.ma_ban`,
    [start, end, soNguoi, excludeBookingId]);
  return rows;
}

/**
 * Sơ đồ bàn theo khung giờ: mọi bàn kèm tình trạng trong khung [thoi_gian_hen, +THOI_LUONG_GIU_BAN_PHUT) và các khung giờ ĐÃ ĐẶT trong ngày đó.
 * tinh_trang: TRONG | DA_DAT (trùng khung giờ) | KHONG_DU_CHO (nhỏ hơn so_nguoi) | BAO_TRI.
 * Khách chỉ thấy khung giờ (không thấy tên, SĐT người đặt); nhân viên thấy đủ.
 */
export async function tableSlots({ thoi_gian_hen, so_nguoi }, user) {
  await expireOverdue();
  const dur = await cfg(null, 'THOI_LUONG_GIU_BAN_PHUT', 120);
  const { rows: [w] } = await query(
    `SELECT $1::timestamptz AS tu, $1::timestamptz + make_interval(mins => $2::int) AS den,
            (($1::timestamptz AT TIME ZONE 'Asia/Ho_Chi_Minh')::date) AS ngay`, [thoi_gian_hen, dur]);
  const { rows: tables } = await query(
    `SELECT b.ma_ban, b.ten_ban, b.suc_chua, b.vi_tri, b.trang_thai_ban, b.ma_khu_vuc, kv.ten_khu_vuc, kv.tang
       FROM ban_an b LEFT JOIN khu_vuc kv ON kv.ma_khu_vuc = b.ma_khu_vuc
      ORDER BY kv.ma_khu_vuc NULLS LAST, b.ten_ban`);
  const { rows: bookings } = await query(
    `SELECT d.ma_dat_ban, d.ma_ban, d.thoi_gian_hen, d.thoi_gian_ket_thuc, d.trang_thai_dat_ban, d.ten_khach, d.so_dien_thoai, d.so_nguoi,
            tstzrange(d.thoi_gian_hen, d.thoi_gian_ket_thuc) && tstzrange($1::timestamptz, $2::timestamptz) AS trung
       FROM dat_ban d
      WHERE d.ma_ban IS NOT NULL AND d.trang_thai_dat_ban IN ('DA_DAT','DA_NHAN_BAN')
        AND (d.thoi_gian_hen AT TIME ZONE 'Asia/Ho_Chi_Minh')::date = $3::date
      ORDER BY d.thoi_gian_hen`, [w.tu, w.den, w.ngay]);
  const staff = user && STAFF.includes(user.role);
  const ban = tables.map((b) => {
    const lich = bookings.filter((x) => x.ma_ban === b.ma_ban);
    let tinh_trang = 'TRONG';
    if (b.trang_thai_ban === 'BAO_TRI') tinh_trang = 'BAO_TRI';
    else if (lich.some((x) => x.trung)) tinh_trang = 'DA_DAT';
    else if (so_nguoi && (b.suc_chua || 0) < so_nguoi) tinh_trang = 'KHONG_DU_CHO';
    return {
      ma_ban: b.ma_ban, ten_ban: b.ten_ban, suc_chua: b.suc_chua, vi_tri: b.vi_tri,
      ma_khu_vuc: b.ma_khu_vuc, ten_khu_vuc: b.ten_khu_vuc, tang: b.tang,
      tinh_trang,
      lich_dat: lich.map((x) => ({
        thoi_gian_hen: x.thoi_gian_hen, thoi_gian_ket_thuc: x.thoi_gian_ket_thuc, trung_khung_gio: x.trung,
        ...(staff ? { ma_dat_ban: x.ma_dat_ban, ten_khach: x.ten_khach, so_dien_thoai: x.so_dien_thoai, so_nguoi: x.so_nguoi, trang_thai_dat_ban: x.trang_thai_dat_ban } : {}),
      })),
    };
  });
  return { thoi_gian_hen: w.tu, thoi_gian_ket_thuc: w.den, ngay: w.ngay, ban };
}

export async function availability({ thoi_gian_hen, so_nguoi }) {
  const dur = await cfg(null, 'THOI_LUONG_GIU_BAN_PHUT', 120);
  const { rows } = await query(`SELECT $1::timestamptz + make_interval(mins => $2::int) AS ket_thuc`, [thoi_gian_hen, dur]);
  const tables = await findAvailableTables({ query }, thoi_gian_hen, rows[0].ket_thuc, so_nguoi);
  return { thoi_gian_hen, thoi_gian_ket_thuc: rows[0].ket_thuc, ban_trong: tables };
}

/** Khi khách không chọn bàn: nếu bị người khác giành mất bàn ngay lúc đó thì tự thử bàn trống kế tiếp. */
export async function createBooking(dto, user) {
  const attempts = dto.ma_ban ? 1 : 6;
  for (let i = 1; ; i++) {
    try { return await createBookingOnce(dto, user); }
    catch (err) { if (err.code !== 'BOOKING_CONFLICT' || i >= attempts) throw err; }
  }
}

async function createBookingOnce(dto, user) {
  return withTx({ userId: user.userId }, async (client) => {
    await expireOverdue(client);
    const dur = await cfg(client, 'THOI_LUONG_GIU_BAN_PHUT', 120);
    const { rows: [t] } = await client.query(
      `SELECT $1::timestamptz AS hen, $1::timestamptz + make_interval(mins => $2::int) AS ket_thuc, ($1::timestamptz > now()) AS tuong_lai`,
      [dto.thoi_gian_hen, dur]);
    if (!t.tuong_lai) throw new AppError('Giờ hẹn phải ở tương lai', 400, 'BOOKING_IN_PAST');
    await checkOpeningHours(client, t.hen, t.ket_thuc);

    let maBan = dto.ma_ban || null;
    if (maBan) {
      const { rows: [b] } = await client.query('SELECT suc_chua, trang_thai_ban FROM ban_an WHERE ma_ban = $1', [maBan]);
      if (!b) throw AppError.notFound('Không tìm thấy bàn');
      if (b.trang_thai_ban === 'BAO_TRI') throw new AppError('Bàn đang bảo trì', 409, 'TABLE_UNAVAILABLE');
      if ((b.suc_chua || 0) < dto.so_nguoi) throw new AppError(`Bàn chỉ chứa tối đa ${b.suc_chua} người`, 400, 'CAPACITY_EXCEEDED');
    } else {
      const free = await findAvailableTables(client, t.hen, t.ket_thuc, dto.so_nguoi);
      if (!free.length) throw new AppError('Không còn bàn trống phù hợp trong khung giờ này', 409, 'NO_TABLE_AVAILABLE');
      maBan = free[0].ma_ban;
    }

    const isCustomer = user.role === 'KHACH';
    const cocMoiNguoi = await cfg(client, 'COC_MOI_NGUOI', 0);
    const tienCoc = cocMoiNguoi > 0 ? cocMoiNguoi * dto.so_nguoi : 0;
    const { rows: [row] } = await client.query(
      `INSERT INTO dat_ban (ma_tai_khoan, ten_khach, so_dien_thoai, ma_ban, so_nguoi,
                            thoi_gian_hen, thoi_gian_ket_thuc, ghi_chu, nguoi_tao, tien_coc, trang_thai_coc)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING ma_dat_ban`,
      [isCustomer ? user.userId : (dto.ma_tai_khoan || null), dto.ten_khach, dto.so_dien_thoai, maBan,
       dto.so_nguoi, t.hen, t.ket_thuc, dto.ghi_chu || null, user.userId, tienCoc, tienCoc > 0 ? 'CHO_COC' : 'KHONG_COC']);
    const { rows: [full] } = await client.query(`${SELECT_BOOKING} WHERE d.ma_dat_ban = $1`, [row.ma_dat_ban]);
    return full;
  });
}

export async function listBookings({ date, trang_thai, q, ma_ban }, user) {
  await expireOverdue();
  const where = []; const p = [];
  if (user.role === 'KHACH') { p.push(user.userId); where.push(`d.ma_tai_khoan = $${p.length}`); }
  if (date) { p.push(date); where.push(`(d.thoi_gian_hen AT TIME ZONE 'Asia/Ho_Chi_Minh')::date = $${p.length}::date`); }
  if (trang_thai) { p.push(trang_thai); where.push(`d.trang_thai_dat_ban = $${p.length}`); }
  if (ma_ban) { p.push(ma_ban); where.push(`d.ma_ban = $${p.length}`); }
  if (q) { p.push(`%${q}%`); where.push(`(d.ten_khach ILIKE $${p.length} OR d.so_dien_thoai ILIKE $${p.length})`); }
  const { rows } = await query(
    `${SELECT_BOOKING} ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY d.thoi_gian_hen DESC, d.ma_dat_ban DESC`, p);
  return rows;
}

export async function getBooking(id, user) {
  await expireOverdue();
  const { rows: [b] } = await query(`${SELECT_BOOKING} WHERE d.ma_dat_ban = $1`, [id]);
  if (!b) throw AppError.notFound('Không tìm thấy lượt đặt bàn');
  if (user.role === 'KHACH' && b.ma_tai_khoan !== user.userId) throw AppError.notFound('Không tìm thấy lượt đặt bàn');
  return b;
}

async function lockBooking(client, id, user) {
  const { rows: [b] } = await client.query('SELECT * FROM dat_ban WHERE ma_dat_ban = $1 FOR UPDATE', [id]);
  if (!b || (user.role === 'KHACH' && b.ma_tai_khoan !== user.userId)) throw AppError.notFound('Không tìm thấy lượt đặt bàn');
  return b;
}

async function assertCustomerWindow(client, b, user) {
  if (user.role !== 'KHACH') return;
  const hours = await cfg(client, 'DAT_BAN_SUA_HUY_TRUOC_GIO', 2);
  const { rows: [r] } = await client.query(
    `SELECT ($1::timestamptz - now()) >= make_interval(hours => $2::int) AS du_thoi_gian`, [b.thoi_gian_hen, hours]);
  if (!r.du_thoi_gian) {
    throw new AppError(`Chỉ được sửa/hủy trước giờ hẹn ít nhất ${hours} giờ. Vui lòng liên hệ nhà hàng.`, 400, 'TOO_LATE_TO_CHANGE');
  }
}

export async function updateBooking(id, dto, user) {
  return withTx({ userId: user.userId }, async (client) => {
    await expireOverdue(client);
    const b = await lockBooking(client, id, user);
    if (b.trang_thai_dat_ban !== 'DA_DAT') throw new AppError('Chỉ sửa được lượt đặt đang chờ nhận bàn', 400, 'BOOKING_NOT_EDITABLE');
    await assertCustomerWindow(client, b, user);

    const hen = dto.thoi_gian_hen || b.thoi_gian_hen;
    const soNguoi = dto.so_nguoi || b.so_nguoi;
    const dur = await cfg(client, 'THOI_LUONG_GIU_BAN_PHUT', 120);
    const { rows: [t] } = await client.query(
      `SELECT $1::timestamptz AS hen, $1::timestamptz + make_interval(mins => $2::int) AS ket_thuc, ($1::timestamptz > now()) AS tuong_lai`, [hen, dur]);
    if (!t.tuong_lai) throw new AppError('Giờ hẹn phải ở tương lai', 400, 'BOOKING_IN_PAST');
    if (dto.thoi_gian_hen) await checkOpeningHours(client, t.hen, t.ket_thuc);

    let maBan = dto.ma_ban ?? b.ma_ban;
    const free = await findAvailableTables(client, t.hen, t.ket_thuc, soNguoi, id);
    if (!free.some((x) => x.ma_ban === maBan)) {
      if (dto.ma_ban) throw new AppError('Bàn đã chọn không còn trống trong khung giờ này', 409, 'BOOKING_CONFLICT');
      if (!free.length) throw new AppError('Không còn bàn trống phù hợp trong khung giờ này', 409, 'NO_TABLE_AVAILABLE');
      maBan = free[0].ma_ban;
    }
    const upd = buildUpdate('dat_ban', 'ma_dat_ban', id, {
      ten_khach: dto.ten_khach, so_dien_thoai: dto.so_dien_thoai, ghi_chu: dto.ghi_chu,
      so_nguoi: soNguoi, thoi_gian_hen: t.hen, thoi_gian_ket_thuc: t.ket_thuc, ma_ban: maBan, ngay_cap_nhat: new Date(),
    }, ['ten_khach', 'so_dien_thoai', 'ghi_chu', 'so_nguoi', 'thoi_gian_hen', 'thoi_gian_ket_thuc', 'ma_ban', 'ngay_cap_nhat']);
    await client.query(upd.sql, upd.vals);
    const { rows: [full] } = await client.query(`${SELECT_BOOKING} WHERE d.ma_dat_ban = $1`, [id]);
    return full;
  });
}

export async function cancelBooking(id, lyDo, user) {
  return withTx({ userId: user.userId }, async (client) => {
    const b = await lockBooking(client, id, user);
    if (b.trang_thai_dat_ban !== 'DA_DAT') throw new AppError('Chỉ hủy được lượt đặt đang chờ nhận bàn', 400, 'BOOKING_NOT_CANCELLABLE');
    await assertCustomerWindow(client, b, user);
    await client.query(
      `UPDATE dat_ban SET trang_thai_dat_ban = 'DA_HUY', ly_do_huy = $2, ngay_cap_nhat = now() WHERE ma_dat_ban = $1`,
      [id, lyDo || null]);
    const { rows: [full] } = await client.query(`${SELECT_BOOKING} WHERE d.ma_dat_ban = $1`, [id]);
    return full;
  });
}

/** Nhân viên xác nhận khách đã đến nhận bàn. */
export async function checkIn(id, user) {
  return withTx({ userId: user.userId }, async (client) => {
    await expireOverdue(client);
    const b = await lockBooking(client, id, user);
    if (b.trang_thai_dat_ban === 'QUA_HAN') throw new AppError('Lượt đặt đã quá hạn', 400, 'BOOKING_OVERDUE');
    if (b.trang_thai_dat_ban !== 'DA_DAT') throw new AppError('Lượt đặt không ở trạng thái chờ nhận bàn', 400, 'BOOKING_NOT_PENDING');
    if (b.trang_thai_coc === 'CHO_COC') throw new AppError(`Cần thanh toán cọc ${Number(b.tien_coc).toLocaleString('vi-VN')}đ trước khi nhận bàn / quét mã bàn`, 409, 'DEPOSIT_REQUIRED');
    await client.query(
      `UPDATE dat_ban SET trang_thai_dat_ban = 'DA_NHAN_BAN', ngay_cap_nhat = now() WHERE ma_dat_ban = $1`, [id]);
    const { rows: [full] } = await client.query(`${SELECT_BOOKING} WHERE d.ma_dat_ban = $1`, [id]);
    return full;
  });
}


/**
 * Khách (hoặc nhân viên) quét QR trên bàn đã đặt trước để nhận bàn, không cần chờ nhân viên.
 * Chỉ nhận lượt đặt của chính khách (nhân viên thì nhận hộ), trong vòng DAT_BAN_NHAN_SOM_PHUT trước giờ hẹn.
 */
export async function checkInByQr(maXacThucQr, user) {
  return withTx({ userId: user.userId }, async (client) => {
    await expireOverdue(client);
    const { rows: [q] } = await client.query(
      `SELECT ma_ban FROM ma_qr_ban WHERE ma_xac_thuc_qr = $1 AND trang_thai_qr = 'HIEU_LUC'`, [maXacThucQr]);
    if (!q) throw new AppError('Mã QR không hợp lệ hoặc đã hết hạn', 404, 'QR_INVALID');
    const early = await cfg(client, 'DAT_BAN_NHAN_SOM_PHUT', 30);
    const own = user.role === 'KHACH' ? 'AND d.ma_tai_khoan = $2' : 'AND $2::int IS NOT NULL';
    const { rows } = await client.query(
      `${SELECT_BOOKING}
        WHERE d.ma_ban = $1 ${own}
          AND d.trang_thai_dat_ban IN ('DA_DAT','DA_NHAN_BAN')
          AND d.thoi_gian_ket_thuc > now()
        ORDER BY d.thoi_gian_hen LIMIT 1 FOR UPDATE OF d`, [q.ma_ban, user.userId]);
    const b = rows[0];
    if (!b) throw new AppError('Bàn này chưa có lượt đặt của bạn', 404, 'NO_BOOKING_FOR_TABLE');
    if (b.trang_thai_dat_ban === 'DA_NHAN_BAN') return { ...b, da_nhan_truoc_do: true };
    if (b.trang_thai_coc === 'CHO_COC') throw new AppError(`Cần thanh toán cọc ${Number(b.tien_coc).toLocaleString('vi-VN')}đ trước khi nhận bàn / quét mã bàn`, 409, 'DEPOSIT_REQUIRED');
    const { rows: [t] } = await client.query(
      `SELECT ($1::timestamptz - now()) > make_interval(mins => $2::int) AS qua_som`, [b.thoi_gian_hen, early]);
    if (t.qua_som) throw new AppError(`Chỉ nhận bàn trước giờ hẹn tối đa ${early} phút`, 400, 'TOO_EARLY_TO_CHECK_IN');
    await client.query(
      `UPDATE dat_ban SET trang_thai_dat_ban = 'DA_NHAN_BAN', ngay_cap_nhat = now() WHERE ma_dat_ban = $1`, [b.ma_dat_ban]);
    const { rows: [full] } = await client.query(`${SELECT_BOOKING} WHERE d.ma_dat_ban = $1`, [b.ma_dat_ban]);
    return { ...full, da_nhan_truoc_do: false };
  });
}


// ---------- Đặt cọc ----------
const cocView = (b) => ({
  ma_dat_ban: b.ma_dat_ban, so_tien: Number(b.tien_coc), trang_thai_coc: b.trang_thai_coc,
  noi_dung_chuyen_khoan: `NEP COC ${b.ma_dat_ban}`,
  ma_qr: buildVietQr({ soTien: b.tien_coc, noiDung: `NEP COC ${b.ma_dat_ban}` }), ten_nguoi_nhan: tenNguoiNhan(),
});

/** Khách (chủ lượt đặt) hoặc nhân viên lấy mã QR chuyển khoản tiền cọc. */
export async function getDepositQr(id, user) {
  await expireOverdue();
  const { rows: [b] } = await query('SELECT * FROM dat_ban WHERE ma_dat_ban = $1', [id]);
  if (!b || (user.role === 'KHACH' && b.ma_tai_khoan !== user.userId)) throw AppError.notFound('Không tìm thấy lượt đặt bàn');
  if (b.trang_thai_dat_ban === 'DA_HUY' || b.trang_thai_dat_ban === 'QUA_HAN') throw new AppError('Lượt đặt đã hủy hoặc quá hạn, không thể đặt cọc', 409, 'BOOKING_CLOSED');
  if (b.trang_thai_coc === 'KHONG_COC') throw new AppError('Lượt đặt này không yêu cầu cọc', 409, 'NO_DEPOSIT_REQUIRED');
  return cocView(b);
}

/** Nhân viên xác nhận ĐÃ NHẬN cọc (chuyển khoản hoặc tiền mặt tại quầy). */
export async function confirmDeposit(id, user) {
  return withTx({ userId: user.userId }, async (client) => {
    await expireOverdue(client);
    const b = await lockBooking(client, id, user);
    if (b.trang_thai_dat_ban === 'DA_HUY' || b.trang_thai_dat_ban === 'QUA_HAN') throw new AppError('Lượt đặt đã hủy hoặc quá hạn', 409, 'BOOKING_CLOSED');
    if (b.trang_thai_coc === 'KHONG_COC') throw new AppError('Lượt đặt này không yêu cầu cọc', 409, 'NO_DEPOSIT_REQUIRED');
    if (b.trang_thai_coc !== 'DA_COC') {
      await client.query(`UPDATE dat_ban SET trang_thai_coc = 'DA_COC', thoi_gian_coc = now(), ngay_cap_nhat = now() WHERE ma_dat_ban = $1`, [id]);
    }
    const { rows: [full] } = await client.query(`${SELECT_BOOKING} WHERE d.ma_dat_ban = $1`, [id]);
    return full;
  });
}
