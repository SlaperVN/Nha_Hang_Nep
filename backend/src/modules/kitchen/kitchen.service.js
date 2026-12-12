import { withTx, query } from '../../database/with-tx.js';
import { AppError } from '../../shared/app-error.js';
import { eventBus, EVENTS } from '../../realtime/event-bus.js';

// Lấy danh sách phiếu bếp đang chờ
export async function getTickets() {
  const { rows } = await query('SELECT * FROM v_man_hinh_bep');
  return rows;
}

// Lịch sử chế biến: phiếu đã hoàn thành, mới nhất trước (ĐX-A).
// from/to: YYYY-MM-DD theo giờ Việt Nam; limit 1..200 (mặc định 50).
export async function getHistory({ from, to, limit } = {}) {
  const dateRe = /^\d{4}-\d{2}-\d{2}$/;
  if ((from && !dateRe.test(from)) || (to && !dateRe.test(to))) {
    throw AppError.badRequest('from/to phải có dạng YYYY-MM-DD', 'INVALID_FORMAT');
  }
  let lim = parseInt(limit, 10);
  if (!Number.isFinite(lim) || lim < 1) lim = 50;
  lim = Math.min(lim, 200);
  const params = []; const cond = [];
  if (from) { params.push(from); cond.push(`(thoi_gian_hoan_thanh AT TIME ZONE 'Asia/Ho_Chi_Minh')::date >= $${params.length}::date`); }
  if (to)   { params.push(to);   cond.push(`(thoi_gian_hoan_thanh AT TIME ZONE 'Asia/Ho_Chi_Minh')::date <= $${params.length}::date`); }
  params.push(lim);
  const { rows } = await query(
    `SELECT * FROM v_lich_su_che_bien ${cond.length ? 'WHERE ' + cond.join(' AND ') : ''}
      ORDER BY thoi_gian_hoan_thanh DESC, ma_phieu_bep DESC LIMIT $${params.length}`, params);
  return rows;
}

// Bếp cập nhật trạng thái món (DANG_NAU / DA_XONG)
export async function updateItemStatus(itemId, status, userId) {
  if (!['DANG_NAU', 'DA_XONG'].includes(status)) {
    throw AppError.badRequest('Trạng thái không hợp lệ (chỉ nhận DANG_NAU hoặc DA_XONG)');
  }

  const result = await withTx({ userId }, async (client) => {
    // Bếp cập nhật trên DÒNG PHIẾU BẾP (chi_tiet_phieu_bep): trigger trong DB tự đồng bộ sang dòng món
    // của đơn, tự chuyển phiếu CHO_TIEP_NHAN -> DANG_CHE_BIEN -> HOAN_THANH và ghi người tiếp nhận.
    // (Trước đây cập nhật thẳng chi_tiet_don_hang nên phiếu không bao giờ sang DANG_CHE_BIEN/HOAN_THANH
    //  cho tới khi phục vụ mang món ra, làm "Món đang làm" và "Lịch sử chế biến" trống.)
    const { rows: upd } = await client.query(
      `UPDATE chi_tiet_phieu_bep SET trang_thai_che_bien = $2
        WHERE ma_chi_tiet_don_hang = $1
          AND trang_thai_che_bien NOT IN ('DA_HUY', 'DA_PHUC_VU')
          AND trang_thai_che_bien <> $2
        RETURNING ma_chi_tiet_phieu_bep`, [itemId, status]);
    if (upd.length === 0) {
      const { rows: [cur] } = await client.query(
        `SELECT trang_thai_bep FROM chi_tiet_don_hang WHERE ma_chi_tiet_don_hang = $1`, [itemId]);
      if (!cur) throw AppError.notFound('Không tìm thấy món');
      if (cur.trang_thai_bep !== status) {
        throw AppError.badRequest(`Món đang ở trạng thái ${cur.trang_thai_bep}, không thể chuyển sang ${status}`, 'BUSINESS_RULE_VIOLATION');
      }
      // đã ở đúng trạng thái: coi như thành công (idempotent)
    }

    // Lấy lại thông tin để tí nữa bắn Socket
    const { rows } = await client.query(
      `SELECT ctdh.*, dh.ma_don_hang, dh.ma_ban, m.ten_mon_an 
       FROM chi_tiet_don_hang ctdh
       JOIN don_hang dh ON dh.ma_don_hang = ctdh.ma_don_hang
       JOIN mon_an m ON m.ma_mon_an = ctdh.ma_mon_an
       WHERE ctdh.ma_chi_tiet_don_hang = $1`,
      [itemId]
    );
    return rows[0];
  });

  // SAU KHI COMMIT -> Mới phát sự kiện
  if (status === 'DA_XONG') {
    eventBus.emit(EVENTS.ITEM_READY, {
      ma_chi_tiet_don_hang: result.ma_chi_tiet_don_hang,
      ten_mon: result.ten_mon_an,
      ma_ban: result.ma_ban,
    });
  }

  return result;
}