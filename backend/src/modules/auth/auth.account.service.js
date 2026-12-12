import bcrypt from 'bcrypt';
import crypto from 'node:crypto';
import { withTx, query } from '../../database/with-tx.js';
import { AppError } from '../../shared/app-error.js';
import { env } from '../../config/env.js';
import { logger } from '../../config/logger.js';
import * as authService from './auth.service.js';

const isEmail = (s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
const isPhone = (s) => /^(0|\+84)\d{9,10}$/.test(s);
const MAX_TRIES = 5;

function target(identifier) {
  const v = (identifier || '').trim();
  if (isEmail(v)) return { email: v.toLowerCase(), phone: null, kenh: 'EMAIL' };
  if (isPhone(v)) return { email: null, phone: v, kenh: 'SMS' };
  throw AppError.badRequest('Vui lòng nhập email hoặc số điện thoại hợp lệ', 'INVALID_IDENTIFIER');
}

/** Tạo OTP 6 số, lưu băm. Chưa có cổng gửi mail/SMS: ở môi trường dev trả kèm otp_demo + ghi log. */
async function issueOtp(client, { email, phone, kenh }, mucDich, maTaiKhoan) {
  const { rows: [r] } = await client.query(
    `SELECT count(*)::int AS n FROM ma_xac_thuc_otp
      WHERE muc_dich = $1 AND ngay_tao > now() - interval '10 minutes'
        AND (($2::text IS NOT NULL AND lower(email_nhan) = $2) OR ($3::text IS NOT NULL AND so_dien_thoai_nhan = $3))`,
    [mucDich, email, phone]);
  if (r.n >= 3) throw new AppError('Bạn yêu cầu mã quá nhiều lần, vui lòng thử lại sau 10 phút', 429, 'OTP_RATE_LIMITED');

  const otp = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
  const hash = await bcrypt.hash(otp, 8);
  const { rows: [{ v: phut }] } = await client.query(`SELECT fn_cau_hinh_so('OTP_HIEU_LUC_PHUT', 5) AS v`);
  // vô hiệu các mã cũ chưa dùng của cùng đích
  await client.query(
    `UPDATE ma_xac_thuc_otp SET da_su_dung = true
      WHERE muc_dich = $1 AND da_su_dung = false
        AND (($2::text IS NOT NULL AND lower(email_nhan) = $2) OR ($3::text IS NOT NULL AND so_dien_thoai_nhan = $3))`,
    [mucDich, email, phone]);
  await client.query(
    `INSERT INTO ma_xac_thuc_otp (ma_tai_khoan, email_nhan, so_dien_thoai_nhan, kenh_gui, muc_dich, ma_otp_ma_hoa, thoi_gian_het_han)
     VALUES ($1,$2,$3,$4,$5,$6, now() + make_interval(mins => $7::int))`,
    [maTaiKhoan || null, email, phone, kenh, mucDich, hash, phut]);
  logger.info({ kenh, mucDich }, 'OTP đã tạo (chưa cấu hình cổng gửi thật)');
  return { otp, het_han_sau_giay: Number(phut) * 60 };
}

async function verifyOtp(client, { email, phone }, mucDich, otp) {
  const { rows: [row] } = await client.query(
    `SELECT * FROM ma_xac_thuc_otp
      WHERE muc_dich = $1 AND da_su_dung = false
        AND (($2::text IS NOT NULL AND lower(email_nhan) = $2) OR ($3::text IS NOT NULL AND so_dien_thoai_nhan = $3))
      ORDER BY ma_otp DESC LIMIT 1 FOR UPDATE`, [mucDich, email, phone]);
  if (!row) throw new AppError('Mã xác thực không hợp lệ, vui lòng yêu cầu mã mới', 400, 'OTP_INVALID');
  if (new Date(row.thoi_gian_het_han) < new Date()) throw new AppError('Mã xác thực đã hết hạn', 400, 'OTP_EXPIRED');
  if (row.so_lan_thu >= MAX_TRIES) throw new AppError('Nhập sai quá nhiều lần, vui lòng yêu cầu mã mới', 400, 'OTP_TOO_MANY_TRIES');
  const ok = await bcrypt.compare(String(otp), row.ma_otp_ma_hoa);
  if (!ok) {
    await client.query('UPDATE ma_xac_thuc_otp SET so_lan_thu = so_lan_thu + 1 WHERE ma_otp = $1', [row.ma_otp]);
    throw new AppError('Mã xác thực không đúng', 400, 'OTP_INVALID');
  }
  await client.query('UPDATE ma_xac_thuc_otp SET da_su_dung = true WHERE ma_otp = $1', [row.ma_otp]);
  return row;
}

const demo = (o) => (env.NODE_ENV === 'production' ? {} : { otp_demo: o.otp });

/** Báo trùng email / SĐT. so_dien_thoai là SĐT nhập kèm khi đăng ký bằng email. */
async function assertNotDuplicate(client, t, soDienThoai) {
  const phone = t.phone || soDienThoai || null;
  if (t.email) {
    const { rows } = await client.query('SELECT 1 FROM tai_khoan WHERE lower(email) = $1', [t.email]);
    if (rows.length) throw new AppError('Email đã được sử dụng', 409, 'DUPLICATE_DATA', { field: 'email' });
  }
  if (phone) {
    const { rows } = await client.query('SELECT 1 FROM tai_khoan WHERE so_dien_thoai = $1', [phone]);
    if (rows.length) throw new AppError('Số điện thoại đã được sử dụng', 409, 'DUPLICATE_DATA', { field: 'so_dien_thoai' });
  }
}

export async function requestRegisterOtp({ identifier, so_dien_thoai }) {
  const t = target(identifier);
  await assertNotDuplicate({ query }, t, so_dien_thoai);
  const o = await withTx({}, (client) => issueOtp(client, t, 'DANG_KY', null));
  return { ok: true, kenh: t.kenh, het_han_sau_giay: o.het_han_sau_giay, ...demo(o) };
}

export async function register({ ho_ten, identifier, mat_khau, otp, ten_dang_nhap, so_dien_thoai }) {
  const t = target(identifier);
  const hash = await bcrypt.hash(mat_khau, 12);
  const username = ten_dang_nhap || t.email || t.phone;
  const phone = t.phone || so_dien_thoai || null;
  await withTx({}, async (client) => {
    await verifyOtp(client, t, 'DANG_KY', otp);
    await assertNotDuplicate(client, t, so_dien_thoai); // sau verifyOtp: mã sai/đã dùng báo lỗi mã trước; trùng thì rollback nên mã chưa bị tiêu
    const { rows: [vt] } = await client.query(`SELECT ma_vai_tro FROM vai_tro WHERE ten_vai_tro = 'KHACH'`);
    await client.query(
      `INSERT INTO tai_khoan (ma_vai_tro, ho_ten, ten_dang_nhap, mat_khau_ma_hoa, email, so_dien_thoai)
       VALUES ($1,$2,$3,$4,$5,$6)`, [vt.ma_vai_tro, ho_ten, username, hash, t.email, phone]);
  });
  return authService.login({ identifier: username, mat_khau });
}

export async function requestResetOtp({ identifier }) {
  const t = target(identifier);
  const { rows: [u] } = await query(
    `SELECT ma_tai_khoan FROM tai_khoan WHERE ($1::text IS NOT NULL AND lower(email) = $1) OR ($2::text IS NOT NULL AND so_dien_thoai = $2)`,
    [t.email, t.phone]);
  // Luôn trả ok để không lộ tài khoản nào tồn tại.
  if (!u) return { ok: true, kenh: t.kenh };
  const o = await withTx({}, (client) => issueOtp(client, t, 'QUEN_MAT_KHAU', u.ma_tai_khoan));
  return { ok: true, kenh: t.kenh, het_han_sau_giay: o.het_han_sau_giay, ...demo(o) };
}

export async function resetPassword({ identifier, otp, mat_khau_moi }) {
  const t = target(identifier);
  const hash = await bcrypt.hash(mat_khau_moi, 12);
  await withTx({}, async (client) => {
    await verifyOtp(client, t, 'QUEN_MAT_KHAU', otp);
    const { rows: [u] } = await client.query(
      `UPDATE tai_khoan SET mat_khau_ma_hoa = $3, so_lan_dang_nhap_sai = 0, khoa_den = NULL
        WHERE ($1::text IS NOT NULL AND lower(email) = $1) OR ($2::text IS NOT NULL AND so_dien_thoai = $2)
        RETURNING ma_tai_khoan`, [t.email, t.phone, hash]);
    if (!u) throw new AppError('Mã xác thực không hợp lệ', 400, 'OTP_INVALID');
    await client.query('UPDATE phien_dang_nhap SET da_thu_hoi = true, thoi_gian_thu_hoi = now() WHERE ma_tai_khoan = $1 AND da_thu_hoi = false', [u.ma_tai_khoan]);
  });
  return { ok: true };
}

export async function updateProfile(userId, { ho_ten, email, so_dien_thoai }) {
  return withTx({ userId }, async (client) => {
    const { rows: [u] } = await client.query(
      `UPDATE tai_khoan SET ho_ten = COALESCE($2, ho_ten), email = COALESCE($3, email), so_dien_thoai = COALESCE($4, so_dien_thoai)
        WHERE ma_tai_khoan = $1 RETURNING ma_tai_khoan, ho_ten, email, so_dien_thoai`,
      [userId, ho_ten ?? null, email ? email.toLowerCase() : null, so_dien_thoai ?? null]);
    return u;
  });
}

// ─── QUẢN LÝ NHÂN VIÊN (Quản lý) ───
export async function getEmployee(id) {
  const { rows: [u] } = await query(
    `SELECT tk.ma_tai_khoan, tk.ho_ten, tk.ten_dang_nhap, tk.email, tk.so_dien_thoai,
            (CASE WHEN tk.trang_thai_tai_khoan = 'HOAT_DONG' AND tk.khoa_den IS NOT NULL AND tk.khoa_den > now() THEN 'BI_KHOA' ELSE tk.trang_thai_tai_khoan END) AS trang_thai_tai_khoan,
            (tk.trang_thai_tai_khoan = 'HOAT_DONG' AND tk.khoa_den IS NOT NULL AND tk.khoa_den > now()) AS khoa_tam, tk.khoa_den, tk.so_lan_dang_nhap_sai,
            tk.ngay_tao, tk.lan_dang_nhap_cuoi, vt.ten_vai_tro,
            COALESCE((SELECT json_agg(json_build_object('ma_tram', t.ma_tram, 'ten_tram', t.ten_tram))
                        FROM tai_khoan_tram x JOIN tram_che_bien t ON t.ma_tram = x.ma_tram
                       WHERE x.ma_tai_khoan = tk.ma_tai_khoan), '[]') AS tram
       FROM tai_khoan tk JOIN vai_tro vt ON vt.ma_vai_tro = tk.ma_vai_tro
      WHERE tk.ma_tai_khoan = $1 AND vt.ten_vai_tro <> 'KHACH'`, [id]);
  if (!u) throw AppError.notFound('Không tìm thấy nhân viên');
  return u;
}

export async function updateEmployee(id, dto, adminId) {
  return withTx({ userId: adminId }, async (client) => {
    const { rows: [cur] } = await client.query(
      `SELECT tk.ma_tai_khoan, vt.ten_vai_tro FROM tai_khoan tk JOIN vai_tro vt USING (ma_vai_tro) WHERE tk.ma_tai_khoan = $1 FOR UPDATE`, [id]);
    if (!cur || cur.ten_vai_tro === 'KHACH') throw AppError.notFound('Không tìm thấy nhân viên');
    let maVaiTro = null;
    if (dto.ma_vai_tro) {
      const { rows: [v] } = await client.query('SELECT ma_vai_tro FROM vai_tro WHERE ten_vai_tro = $1', [dto.ma_vai_tro]);
      maVaiTro = v.ma_vai_tro;
    }
    await client.query(
      `UPDATE tai_khoan SET ho_ten = COALESCE($2, ho_ten), email = COALESCE($3, email),
              so_dien_thoai = COALESCE($4, so_dien_thoai), ma_vai_tro = COALESCE($5, ma_vai_tro)
        WHERE ma_tai_khoan = $1`,
      [id, dto.ho_ten ?? null, dto.email ? dto.email.toLowerCase() : null, dto.so_dien_thoai ?? null, maVaiTro]);
    if (dto.ma_tram) {
      await client.query('DELETE FROM tai_khoan_tram WHERE ma_tai_khoan = $1', [id]);
      for (const t of dto.ma_tram) {
        await client.query('INSERT INTO tai_khoan_tram (ma_tai_khoan, ma_tram) VALUES ($1,$2) ON CONFLICT DO NOTHING', [id, t]);
      }
    }
    return true;
  }).then(() => getEmployee(id));
}

export async function setEmployeeLock(id, lock, adminId) {
  if (id === adminId) throw new AppError('Không thể tự khóa chính mình', 400, 'CANNOT_LOCK_SELF');
  await withTx({ userId: adminId }, async (client) => {
    const { rows: [u] } = await client.query(
      `UPDATE tai_khoan SET trang_thai_tai_khoan = $2, so_lan_dang_nhap_sai = 0, khoa_den = NULL
        WHERE ma_tai_khoan = $1 RETURNING ma_tai_khoan`, [id, lock ? 'BI_KHOA' : 'HOAT_DONG']);
    if (!u) throw AppError.notFound('Không tìm thấy nhân viên');
    if (lock) {
      await client.query('UPDATE phien_dang_nhap SET da_thu_hoi = true, thoi_gian_thu_hoi = now() WHERE ma_tai_khoan = $1 AND da_thu_hoi = false', [id]);
    }
  });
  return getEmployee(id);
}

export async function resetEmployeePassword(id, matKhauMoi, adminId) {
  const hash = await bcrypt.hash(matKhauMoi, 12);
  await withTx({ userId: adminId }, async (client) => {
    const { rows: [u] } = await client.query('UPDATE tai_khoan SET mat_khau_ma_hoa = $2, so_lan_dang_nhap_sai = 0, khoa_den = NULL WHERE ma_tai_khoan = $1 RETURNING 1', [id, hash]);
    if (!u) throw AppError.notFound('Không tìm thấy nhân viên');
    await client.query('UPDATE phien_dang_nhap SET da_thu_hoi = true, thoi_gian_thu_hoi = now() WHERE ma_tai_khoan = $1 AND da_thu_hoi = false', [id]);
  });
  return { ok: true };
}
