import { withTx, query } from '../../database/with-tx.js';
import { AppError } from '../../shared/app-error.js';

export async function getPromotions() {
  const { rows } = await query(`
    SELECT ma_giam_gia, ma_code_giam_gia, loai_giam_gia, gia_tri_giam, thoi_gian_bat_dau, thoi_gian_ket_thuc,
           gia_tri_don_toi_thieu, giam_toi_da, so_luot_toi_da, so_luot_da_dung, mo_ta, trang_thai_giam_gia,
           CASE WHEN trang_thai_giam_gia = 'HOAT_DONG' AND thoi_gian_ket_thuc < now() THEN 'HET_HAN' ELSE trang_thai_giam_gia END AS trang_thai_hien_thi
    FROM ma_giam_gia ORDER BY ma_giam_gia DESC
  `);
  return rows;
}

export async function createPromotion(data, userId) {
  return await withTx({ userId }, async (client) => {
    const { rows } = await client.query(
      `INSERT INTO ma_giam_gia (ma_code_giam_gia, loai_giam_gia, gia_tri_giam, thoi_gian_bat_dau, thoi_gian_ket_thuc,
                                gia_tri_don_toi_thieu, giam_toi_da, so_luot_toi_da, mo_ta)
       VALUES ($1, $2, $3, COALESCE($4::timestamptz, now()), COALESCE($5::timestamptz, now() + interval '1 month'), $6, $7, $8, $9) RETURNING *`,
      [data.code.toUpperCase(), data.loai, data.gia_tri, data.bat_dau || null, data.ket_thuc || null,
       data.don_toi_thieu || 0, data.giam_toi_da || null, data.so_luot_toi_da || null, data.mo_ta || null]
    );
    return rows[0];
  });
}

export async function updatePromotion(id, data, userId) {
  return await withTx({ userId }, async (client) => {
    const map = { code: 'ma_code_giam_gia', loai: 'loai_giam_gia', gia_tri: 'gia_tri_giam', bat_dau: 'thoi_gian_bat_dau',
      ket_thuc: 'thoi_gian_ket_thuc', don_toi_thieu: 'gia_tri_don_toi_thieu', giam_toi_da: 'giam_toi_da',
      so_luot_toi_da: 'so_luot_toi_da', mo_ta: 'mo_ta', status: 'trang_thai_giam_gia' };
    const sets = []; const vals = [];
    for (const [k, col] of Object.entries(map)) {
      if (data[k] !== undefined) { vals.push(k === 'code' ? data[k].toUpperCase() : data[k]); sets.push(`${col} = $${vals.length}`); }
    }
    if (!sets.length) throw AppError.badRequest('Không có trường nào để cập nhật');
    vals.push(id);
    const { rows } = await client.query(`UPDATE ma_giam_gia SET ${sets.join(', ')} WHERE ma_giam_gia = $${vals.length} RETURNING *`, vals);
    if (!rows[0]) throw AppError.notFound('Không tìm thấy mã');
    return rows[0];
  });
}

export async function getPromotion(id) {
  const { rows } = await query('SELECT * FROM ma_giam_gia WHERE ma_giam_gia = $1', [id]);
  if (!rows[0]) throw AppError.notFound('Không tìm thấy mã');
  return rows[0];
}

export async function updatePromotionStatus(id, status, userId) {
  return await withTx({ userId }, async (client) => {
    const { rows } = await client.query(
      'UPDATE ma_giam_gia SET trang_thai_giam_gia = $1 WHERE ma_giam_gia = $2 RETURNING *',
      [status, id]
    );
    if (!rows[0]) throw AppError.notFound('Không tìm thấy mã');
    return rows[0];
  });
}