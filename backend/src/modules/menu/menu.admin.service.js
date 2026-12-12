import { withTx, query } from '../../database/with-tx.js';
import { AppError } from '../../shared/app-error.js';
import { buildUpdate } from '../../shared/route.js';

const ITEM_FIELDS = ['ma_danh_muc', 'ten_mon_an', 'mo_ta', 'don_gia', 'duong_dan_hinh_anh', 'trang_thai_phuc_vu', 'ma_tram',
  'la_mon_chay', 'thanh_phan', 'thong_tin_di_ung', 'thoi_gian_che_bien_du_kien', 'so_luong_ton'];

const ITEM_SELECT = `
  SELECT m.ma_mon_an, m.ten_mon_an, m.mo_ta, m.don_gia, m.duong_dan_hinh_anh, m.trang_thai_phuc_vu, m.ma_tram,
         t.ten_tram, m.la_mon_chay, m.thanh_phan, m.thong_tin_di_ung, m.thoi_gian_che_bien_du_kien, m.so_luong_ton,
         m.ma_danh_muc, dm.ten_danh_muc, (dm.ten_danh_muc = 'Combo') AS la_combo
    FROM mon_an m
    JOIN danh_muc_mon_an dm ON dm.ma_danh_muc = m.ma_danh_muc
    LEFT JOIN tram_che_bien t ON t.ma_tram = m.ma_tram`;

export async function listAllItems({ q, ma_danh_muc, trang_thai }) {
  const where = []; const p = [];
  if (q) { p.push(`%${q}%`); where.push(`m.ten_mon_an ILIKE $${p.length}`); }
  if (ma_danh_muc) { p.push(ma_danh_muc); where.push(`m.ma_danh_muc = $${p.length}`); }
  if (trang_thai) { p.push(trang_thai); where.push(`m.trang_thai_phuc_vu = $${p.length}`); }
  const { rows } = await query(`${ITEM_SELECT} ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY dm.thu_tu_hien_thi, m.ma_mon_an`, p);
  return rows;
}

async function getItem(id, client) {
  const { rows } = await (client || { query }).query(`${ITEM_SELECT} WHERE m.ma_mon_an = $1`, [id]);
  if (!rows[0]) throw AppError.notFound('Không tìm thấy món ăn');
  return rows[0];
}

export async function createItem(dto, userId) {
  const id = await withTx({ userId }, async (client) => {
    const cols = ITEM_FIELDS.filter((k) => dto[k] !== undefined);
    const vals = cols.map((k) => dto[k]);
    const { rows: [r] } = await client.query(
      `INSERT INTO mon_an (${cols.join(',')}) VALUES (${cols.map((_, i) => '$' + (i + 1)).join(',')}) RETURNING ma_mon_an`, vals);
    return r.ma_mon_an;
  });
  return getItem(id);
}

export async function updateItem(id, dto, userId) {
  await withTx({ userId }, async (client) => {
    const upd = buildUpdate('mon_an', 'ma_mon_an', id, dto, ITEM_FIELDS);
    if (!upd) throw AppError.badRequest('Không có trường nào để cập nhật');
    const { rows } = await client.query(upd.sql, upd.vals);
    if (!rows[0]) throw AppError.notFound('Không tìm thấy món ăn');
  });
  return getItem(id);
}

/** "Xóa" món = ẩn khỏi thực đơn (giữ lịch sử đơn hàng cũ). */
export async function hideItem(id, userId) {
  return updateItem(id, { trang_thai_phuc_vu: 'AN' }, userId);
}

// ─── Danh mục ───
export async function listCategories(all) {
  const { rows } = await query(
    `SELECT dm.ma_danh_muc, dm.ten_danh_muc, dm.mo_ta, dm.trang_thai_danh_muc, dm.thu_tu_hien_thi,
            (SELECT count(*)::int FROM mon_an m WHERE m.ma_danh_muc = dm.ma_danh_muc) AS so_mon
       FROM danh_muc_mon_an dm ${all ? '' : `WHERE dm.trang_thai_danh_muc = 'HIEN_THI'`} ORDER BY dm.thu_tu_hien_thi, dm.ma_danh_muc`);
  return rows;
}
export async function createCategory(dto, userId) {
  return withTx({ userId }, async (client) => {
    const { rows } = await client.query(
      `INSERT INTO danh_muc_mon_an (ten_danh_muc, mo_ta, thu_tu_hien_thi) VALUES ($1,$2,$3) RETURNING *`,
      [dto.ten_danh_muc, dto.mo_ta || null, dto.thu_tu_hien_thi ?? 0]);
    return rows[0];
  });
}
export async function updateCategory(id, dto, userId) {
  return withTx({ userId }, async (client) => {
    const upd = buildUpdate('danh_muc_mon_an', 'ma_danh_muc', id, dto, ['ten_danh_muc', 'mo_ta', 'trang_thai_danh_muc', 'thu_tu_hien_thi']);
    if (!upd) throw AppError.badRequest('Không có trường nào để cập nhật');
    const { rows } = await client.query(upd.sql, upd.vals);
    if (!rows[0]) throw AppError.notFound('Không tìm thấy danh mục');
    return rows[0];
  });
}

export async function listStations() {
  const { rows } = await query(`SELECT ma_tram, ten_tram, ma_khu_vuc, trang_thai FROM tram_che_bien ORDER BY ma_tram`);
  return rows;
}

// ─── Combo = 1 dòng mon_an thuộc danh mục "Combo" + bảng liệt kê món thành phần ───
const COMBO_SELECT = `
  SELECT m.ma_mon_an, m.ten_mon_an, m.mo_ta, m.don_gia, m.duong_dan_hinh_anh, m.trang_thai_phuc_vu, m.ma_tram,
         (SELECT COALESCE(json_agg(json_build_object('ma_mon_an', tp.ma_mon_an_thanh_phan, 'ten_mon_an', x.ten_mon_an,
                  'so_luong', tp.so_luong, 'don_gia', x.don_gia) ORDER BY x.ten_mon_an), '[]')
            FROM combo_thanh_phan tp JOIN mon_an x ON x.ma_mon_an = tp.ma_mon_an_thanh_phan
           WHERE tp.ma_mon_an_combo = m.ma_mon_an) AS thanh_phan,
         (SELECT COALESCE(sum(x.don_gia * tp.so_luong), 0)
            FROM combo_thanh_phan tp JOIN mon_an x ON x.ma_mon_an = tp.ma_mon_an_thanh_phan
           WHERE tp.ma_mon_an_combo = m.ma_mon_an) AS gia_goc
    FROM mon_an m JOIN danh_muc_mon_an dm ON dm.ma_danh_muc = m.ma_danh_muc
   WHERE dm.ten_danh_muc = 'Combo'`;

export async function listCombos(all) {
  const { rows } = await query(`${COMBO_SELECT} ${all ? '' : `AND m.trang_thai_phuc_vu IN ('CON_BAN','HET_MON')`} ORDER BY m.ma_mon_an`);
  return rows;
}

async function setComponents(client, comboId, thanhPhan) {
  await client.query('DELETE FROM combo_thanh_phan WHERE ma_mon_an_combo = $1', [comboId]);
  for (const c of thanhPhan) {
    await client.query('INSERT INTO combo_thanh_phan (ma_mon_an_combo, ma_mon_an_thanh_phan, so_luong) VALUES ($1,$2,$3)',
      [comboId, c.ma_mon_an, c.so_luong || 1]);
  }
}

export async function createCombo(dto, userId) {
  const id = await withTx({ userId }, async (client) => {
    let { rows: [dm] } = await client.query(`SELECT ma_danh_muc FROM danh_muc_mon_an WHERE ten_danh_muc = 'Combo'`);
    if (!dm) ({ rows: [dm] } = await client.query(`INSERT INTO danh_muc_mon_an (ten_danh_muc, mo_ta, thu_tu_hien_thi) VALUES ('Combo','Combo ưu đãi',99) RETURNING ma_danh_muc`));
    let tram = dto.ma_tram || null;
    if (!tram) {
      const { rows: [f] } = await client.query('SELECT ma_tram FROM mon_an WHERE ma_mon_an = $1', [dto.thanh_phan[0].ma_mon_an]);
      tram = f?.ma_tram || null;
    }
    const { rows: [m] } = await client.query(
      `INSERT INTO mon_an (ma_danh_muc, ten_mon_an, mo_ta, don_gia, ma_tram, duong_dan_hinh_anh)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING ma_mon_an`,
      [dm.ma_danh_muc, dto.ten_combo, dto.mo_ta || null, dto.gia, tram, dto.duong_dan_hinh_anh || null]);
    await setComponents(client, m.ma_mon_an, dto.thanh_phan);
    return m.ma_mon_an;
  });
  const { rows } = await query(`${COMBO_SELECT} AND m.ma_mon_an = $1`, [id]);
  return rows[0];
}

export async function updateCombo(id, dto, userId) {
  await withTx({ userId }, async (client) => {
    const { rows: [c] } = await client.query(
      `SELECT m.ma_mon_an FROM mon_an m JOIN danh_muc_mon_an dm USING (ma_danh_muc) WHERE m.ma_mon_an = $1 AND dm.ten_danh_muc = 'Combo' FOR UPDATE OF m`, [id]);
    if (!c) throw AppError.notFound('Không tìm thấy combo');
    const upd = buildUpdate('mon_an', 'ma_mon_an', id,
      { ten_mon_an: dto.ten_combo, mo_ta: dto.mo_ta, don_gia: dto.gia, trang_thai_phuc_vu: dto.trang_thai_phuc_vu, ma_tram: dto.ma_tram, duong_dan_hinh_anh: dto.duong_dan_hinh_anh },
      ['ten_mon_an', 'mo_ta', 'don_gia', 'trang_thai_phuc_vu', 'ma_tram', 'duong_dan_hinh_anh']);
    if (upd) await client.query(upd.sql, upd.vals);
    if (dto.thanh_phan) await setComponents(client, id, dto.thanh_phan);
  });
  const { rows } = await query(`${COMBO_SELECT} AND m.ma_mon_an = $1`, [id]);
  return rows[0];
}
