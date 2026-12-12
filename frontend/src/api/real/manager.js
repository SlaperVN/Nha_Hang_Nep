// Quản lý với backend thật: báo cáo, khuyến mãi, cấu hình, nhật ký, nhân viên (đều chỉ QUAN_LY).
import { request, downloadFile } from './http.js';
import { toDashboard, toDailyRevenue, toBestSelling, toKitchenPerformance, toVoucher, toStaff, toAuditEntry, pick, VOUCHER_STATUS_TO_BACKEND } from './adapters.js';
import { publish } from '../realtime.js';
import { ApiError } from '../client.js';

export const getDashboard = async () => toDashboard((await request('GET', '/reports/dashboard')) ?? {});

/**
 * Báo cáo (backend v4):
 *   GET /reports/revenue?group=day|week|month&from=&to=  -> [{ ky, so_hoa_don, tong_thu, thu_tien_mat, thu_chuyen_khoan, ... }]
 *   GET /reports/summary?from=&to=                          -> { tong_don, don_hoan_tat, don_huy, don_da_gop, don_dang_mo, doanh_thu, ... }
 *   GET /reports/best-selling, /reports/kitchen-performance (không nhận khoảng ngày: hiệu suất bếp lọc ở FE).
 * Backend cũ không có /reports/revenue -> dùng /reports/revenue/daily và lọc khoảng ngày ở FE như trước.
 */
export async function getReport({ from, to, group = 'day' } = {}) {
  const g = ['day', 'week', 'month'].includes(group) ? group : 'day';
  const qs = new URLSearchParams({ group: g });
  if (from) qs.set('from', from);
  if (to) qs.set('to', to);
  const range = new URLSearchParams();
  if (from) range.set('from', from);
  if (to) range.set('to', to);
  const [grouped, summary, best, perf] = await Promise.all([
    request('GET', `/reports/revenue?${qs}`).catch((e) => (e.status === 404 ? null : Promise.reject(e))),
    request('GET', `/reports/summary${range.toString() ? `?${range}` : ''}`).catch((e) => (e.status === 404 ? null : Promise.reject(e))),
    request('GET', '/reports/best-selling'),
    request('GET', '/reports/kitchen-performance'),
  ]);
  const series = grouped
    ? toDailyRevenue(grouped.map((r) => ({ ...r, ngay: r.ky ?? r.ngay })))
    : toDailyRevenue(await request('GET', '/reports/revenue/daily')).filter((d) => (!from || d.period >= from) && (!to || d.period <= to));
  const merged = Number(summary?.don_da_gop ?? 0);
  return {
    from,
    to,
    group: grouped ? g : 'day',
    revenue: series.reduce((s, d) => s + d.revenue, 0),
    invoices: series.reduce((s, d) => s + d.invoices, 0),
    series,
    topDishes: toBestSelling(best).slice(0, 5),
    kitchenPerformance: toKitchenPerformance(perf, { from, to }),
    // Backend gom theo nhóm (hoàn tất / hủy / đang mở), không theo từng trạng thái chế biến.
    byStatus: summary ? { PAID: Number(summary.don_hoan_tat ?? 0), CANCELLED: Number(summary.don_huy ?? 0) } : {},
    openOrders: summary ? Number(summary.don_dang_mo ?? 0) : null,
    mergedExcluded: merged,
    totalOrders: summary ? Number(summary.tong_don ?? 0) - merged : null,
    empty: series.length === 0 && !(summary && Number(summary.tong_don ?? 0)),
    source: 'backend',
  };
}

/** Xuất Excel doanh thu: GET /reports/revenue/export (file .xlsx, cần token Quản lý). */
export async function exportRevenueExcel() {
  return downloadFile('/reports/revenue/export', 'BaoCaoDoanhThu.xlsx');
}

export const getPromotions = async () => (await request('GET', '/promotions')).map(toVoucher);

/** Ngày giờ từ form (yyyy-MM-dd hoặc yyyy-MM-ddTHH:mm, giờ Việt Nam) -> ISO có múi giờ cho zod datetime({ offset: true }). */
const toIsoVN = (v) => {
  const s = String(v ?? '').trim();
  if (!s) return undefined;
  const local = /^\d{4}-\d{2}-\d{2}$/.test(s) ? `${s}T00:00:00+07:00` : /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(s) ? `${s}:00+07:00` : s;
  const t = Date.parse(local);
  return Number.isNaN(t) ? undefined : new Date(t).toISOString();
};
// Trường tùy chọn chỉ gửi khi form có (giữ nguyên thân yêu cầu cũ khi không có).
function voucherBody(v, { partial = false } = {}) {
  const body = {};
  if (!partial || v.code != null) body.code = String(v.code ?? '').trim().toUpperCase();
  if (!partial || v.type != null) body.loai = v.type === 'PERCENT' ? 'PHAN_TRAM' : 'SO_TIEN';
  if (!partial || v.value != null) body.gia_tri = Number(v.value);
  if (!partial || v.minOrder != null) body.don_toi_thieu = Number(v.minOrder ?? 0);
  if (!partial || v.maxDiscount !== undefined) body.giam_toi_da = v.maxDiscount != null && v.maxDiscount !== '' ? Number(v.maxDiscount) : null;
  const start = toIsoVN(v.startAt);
  const end = toIsoVN(v.endAt);
  if (start) body.bat_dau = start;
  if (end) body.ket_thuc = end;
  if (v.usageLimit != null && v.usageLimit !== '') body.so_luot_toi_da = Number(v.usageLimit);
  if (v.name != null && String(v.name).trim()) body.mo_ta = String(v.name).trim().slice(0, 255);
  return body;
}

export async function createPromotion(v) {
  const r = await request('POST', '/promotions', { body: voucherBody(v) });
  publish('vouchers');
  return toVoucher(r);
}

/** Sửa voucher theo mã: tra ma_giam_gia rồi PATCH /promotions/:id (không đổi mã). */
export async function updatePromotionByCode(code, v) {
  const prev = (await getPromotions()).find((x) => x.code === String(code ?? '').trim().toUpperCase());
  if (!prev) throw new ApiError(404, 'VOUCHER_NOT_FOUND', 'Không tìm thấy mã giảm giá trên backend.');
  const { code: _omit, ...body } = voucherBody({ ...v, code }, { partial: true });
  void _omit;
  const r = await request('PATCH', `/promotions/${Number(prev.id)}`, { body });
  publish('vouchers');
  return toVoucher(r);
}

export async function setPromotionStatus(id, disabled) {
  const r = await request('PATCH', `/promotions/${Number(id)}/status`, { body: { status: disabled ? VOUCHER_STATUS_TO_BACKEND.disabled : VOUCHER_STATUS_TO_BACKEND.active } });
  publish('vouchers');
  return toVoucher(r);
}

/** Cấu hình dạng khóa–giá trị (cau_hinh_he_thong). */
export async function getSettings() {
  return (await request('GET', '/settings')).map((r) => ({
    key: pick(r, 'khoa_cau_hinh') ?? '',
    value: pick(r, 'gia_tri') ?? '',
    description: pick(r, 'mo_ta') ?? '',
    updatedAt: pick(r, 'ngay_cap_nhat') ?? null,
  }));
}

export async function updateSetting(key, value) {
  const r = await request('PATCH', `/settings/${encodeURIComponent(key)}`, { body: { gia_tri: value } });
  publish('billing-config');
  publish('restaurant-config');
  return r;
}

/** Giờ mở / đóng cửa (HH:MM): PATCH /settings/opening-hours (backend v6.6, chỉ Quản lý). */
export async function updateOpeningHours({ open, close }) {
  const r = await request('PATCH', '/settings/opening-hours', { body: { gio_mo_cua: open, gio_dong_cua: close } });
  publish('restaurant-config');
  return { open: r?.gio_mo_cua ?? open, close: r?.gio_dong_cua ?? close };
}

export async function getAuditLog({ page = 1 } = {}) {
  return (await request('GET', `/audit-logs?page=${Number(page) || 1}`)).map(toAuditEntry);
}

export async function getEmployees({ role, search, page = 1, limit = 100 } = {}) {
  const qs = new URLSearchParams({ page: String(page), limit: String(limit) });
  if (role) qs.set('role', role);
  if (search) qs.set('search', search);
  const r = await request('GET', `/auth/employees?${qs}`);
  const rows = Array.isArray(r) ? r : pick(r, 'data', 'items', 'rows', 'employees') ?? [];
  return rows.map(toStaff);
}

// Phạm vi nghiệp vụ chỉ có 4 vai trò: web chỉ tạo Phục vụ / Đầu bếp (THU_NGAN có trong DB nhưng web không tạo, coi như Phục vụ).
const FE_ROLE_TO_BACKEND = { SERVER: 'PHUC_VU', KITCHEN: 'DAU_BEP' };

export async function createEmployee(s) {
  const r = await request('POST', '/auth/employees', {
    body: {
      ho_ten: s.fullName,
      ten_dang_nhap: s.username,
      mat_khau: s.password,
      email: s.email ?? '',
      so_dien_thoai: s.phone ?? '',
      ma_vai_tro: s.backendRole ?? FE_ROLE_TO_BACKEND[s.role] ?? s.role,
    },
  });
  publish('users');
  publish('users-v2');
  return toStaff(r);
}

/** Sửa nhân viên: PATCH /auth/employees/:id { ho_ten?, email?, so_dien_thoai?, ma_vai_tro? } (không đổi được sang Quản lý). */
export async function updateEmployee(id, s) {
  const body = {};
  if (String(s.fullName ?? '').trim()) body.ho_ten = String(s.fullName).trim();
  if (String(s.email ?? '').trim()) body.email = String(s.email).trim();
  if (String(s.phone ?? '').trim()) body.so_dien_thoai = String(s.phone).replace(/\s/g, '');
  const role = FE_ROLE_TO_BACKEND[s.role];
  if (role) body.ma_vai_tro = role;
  const r = await request('PATCH', `/auth/employees/${Number(id)}`, { body }).catch((e) => {
    if (e.details?.fields) e.details.fields = Object.fromEntries(Object.entries(e.details.fields).map(([k, v]) => [{ ho_ten: 'fullName', so_dien_thoai: 'phone', ma_vai_tro: 'role' }[k] ?? k, v]));
    throw e;
  });
  publish('users');
  publish('users-v2');
  return toStaff(r);
}

/** Khóa / mở khóa nhân viên: POST /auth/employees/:id/lock | /unlock (khóa thu hồi mọi phiên). */
export async function setEmployeeLocked(id, locked) {
  const r = await request('POST', `/auth/employees/${Number(id)}/${locked ? 'lock' : 'unlock'}`, { body: {} });
  publish('users');
  publish('users-v2');
  return r ? toStaff(r) : { id: String(id), status: locked ? 'LOCKED' : 'ACTIVE' };
}

/* ===== Phí dịch vụ, VAT: khóa PHI_DICH_VU_PHAN_TRAM, VAT_PHAN_TRAM của cau_hinh_he_thong (GET /settings, PATCH /settings/:khoa) ===== */
export async function getBillingConfig() {
  const list = await getSettings();
  const val = (k) => Number(list.find((x) => x.key === k)?.value);
  const sp = val('PHI_DICH_VU_PHAN_TRAM');
  const vp = val('VAT_PHAN_TRAM');
  return { serviceRate: Number.isFinite(sp) ? sp / 100 : 0, vatRate: Number.isFinite(vp) ? vp / 100 : 0, source: 'backend' };
}

export async function updateBillingConfig({ servicePercent, vatPercent }) {
  await updateSetting('PHI_DICH_VU_PHAN_TRAM', String(Number(servicePercent)));
  await updateSetting('VAT_PHAN_TRAM', String(Number(vatPercent)));
  return getBillingConfig();
}

/** FE bật/tắt voucher theo mã; backend theo ma_giam_gia (số) -> tra danh sách. */
export async function setPromotionStatusByCode(code, disabled) {
  const v = (await getPromotions()).find((x) => x.code === String(code ?? '').trim().toUpperCase());
  if (!v) throw new ApiError(404, 'VOUCHER_NOT_FOUND', 'Không tìm thấy mã giảm giá trên backend.');
  return setPromotionStatus(v.id, disabled);
}
