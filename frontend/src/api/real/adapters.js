// Lớp chuyển đổi backend v3 -> hình dạng dữ liệu FE.
// QUY TẮC: chỉ đổi mã DB sang MÃ NỘI BỘ của FE (src/utils/status.js); KHÔNG trả nhãn tiếng Việt (nhãn do status.js lấy).
// Tên cột lấy đúng theo backend-nhom/sql/04_views.sql, giá trị trạng thái theo CHECK trong 01_schema.sql, đơn chi tiết theo
// order.repository.js (v3) và backend-nhom/API-BO-SUNG.md. Backend v3 trả số cho cột numeric/bigint (toVnd vẫn đọc được chuỗi cũ).
import { toVnd } from './menuAdapter.js';
import { ROLES } from '../../mock/users.js';

export { toVnd };

/** Lấy giá trị đầu tiên khác null/undefined/'' trong các tên trường. */
export function pick(row, ...names) {
  if (!row) return undefined;
  for (const n of names) {
    const v = row[n];
    if (v !== undefined && v !== null && v !== '') return v;
  }
  return undefined;
}

const upper = (v) => String(v ?? '').trim().toUpperCase();
const invert = (map) => Object.fromEntries(Object.entries(map).map(([k, v]) => [v, k]));
const num = (v) => (v == null || v === '' ? null : Number(v));
const iso = (v) => {
  if (!v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
};

/* ===== Vai trò (vai_tro.ten_vai_tro) -> 4 vai trò FE (Khách, Phục vụ, Đầu bếp, Quản lý).
   THU_NGAN có trong bảng vai_tro của DB nhưng ngoài phạm vi: coi như Phục vụ (cùng màn, cùng quyền thu tiền), không hiện ở đâu. ===== */
export const BACKEND_ROLE_TO_FE = { QUAN_LY: ROLES.MANAGER, PHUC_VU: ROLES.SERVER, THU_NGAN: ROLES.SERVER, DAU_BEP: ROLES.KITCHEN, KHACH: ROLES.CUSTOMER };
export const toFeRole = (r) => BACKEND_ROLE_TO_FE[upper(r)] ?? null;

export function toUser(u = {}) {
  const backendRole = upper(u.role ?? u.ten_vai_tro);
  return {
    id: String(u.id ?? u.ma_tai_khoan ?? ''),
    username: u.ten_dang_nhap ?? '',
    fullName: u.ho_ten ?? u.ten_dang_nhap ?? '',
    email: u.email ?? '',
    phone: u.so_dien_thoai ?? '',
    role: toFeRole(backendRole),
    backendRole,
    stations: u.stations ?? [],
    status: 'ACTIVE',
    source: 'backend',
  };
}

/* ===== Trạng thái: đúng tập giá trị CHECK của 01_schema.sql ===== */
// don_hang.trang_thai_don
export const ORDER_STATUS = {
  MOI_TAO: 'NEW',
  DA_XAC_NHAN: 'NEW',
  DANG_CHUAN_BI: 'PREPARING',
  SAN_SANG: 'READY',
  DA_PHUC_VU: 'COMPLETED',
  DA_THANH_TOAN: 'PAID',
  DA_HUY: 'CANCELLED',
  DA_GOP: 'CANCELLED',
};
// chi_tiet_don_hang.trang_thai_bep và chi_tiet_phieu_bep.trang_thai_che_bien (cùng tập giá trị)
export const ITEM_STATUS = { CHO_NAU: 'NEW', DANG_NAU: 'COOKING', DA_XONG: 'READY', DA_PHUC_VU: 'SERVED', DA_HUY: 'CANCELLED' };
export const ITEM_STATUS_TO_BACKEND = invert(ITEM_STATUS);
// ban_an.trang_thai_ban
export const TABLE_STATUS = {
  CON_TRONG: 'EMPTY',
  DANG_PHUC_VU: 'SERVING',
  DA_DAT_TRUOC: 'RESERVED',
  CHO_DON_DEP: 'CLEANING', // BR-08: thanh toán xong -> Chờ dọn
  BAO_TRI: 'MAINTENANCE',
};
// phieu_bep.trang_thai_phieu_bep (v_man_hinh_bep chỉ trả 3 giá trị đầu)
export const TICKET_STATUS = { CHO_TIEP_NHAN: 'NEW', DA_TIEP_NHAN: 'PREPARING', DANG_CHE_BIEN: 'PREPARING', HOAN_THANH: 'READY', DA_HUY: 'CANCELLED' };
// don_hang.loai_don (FE không làm giao hàng: gộp vào mang đi)
export const ORDER_TYPE = { TAI_BAN: 'DINE_IN', MANG_DI: 'TAKEAWAY', GIAO_HANG: 'TAKEAWAY' };
// dat_ban.trang_thai_dat_ban -> mã nội bộ (utils/status.js BOOKING_STATUS)
export const BOOKING_STATUS_FROM_BACKEND = { DA_DAT: 'BOOKED', DA_NHAN_BAN: 'CHECKED_IN', QUA_HAN: 'EXPIRED', DA_HUY: 'CANCELLED' };
export const BOOKING_STATUS_TO_BACKEND = Object.fromEntries(Object.entries(BOOKING_STATUS_FROM_BACKEND).map(([k, v]) => [v, k]));
// v_man_hinh_bep.muc_canh_bao
export const ALERT_LEVEL = { BINH_THUONG: 'NORMAL', VANG: 'WARNING', DO: 'LATE' };

// Giá trị lạ (không có trong CHECK) không thể xuất hiện; vẫn chọn mặc định an toàn.
export const toOrderStatus = (s) => ORDER_STATUS[upper(s)] ?? 'NEW';
export const toItemStatus = (s) => ITEM_STATUS[upper(s)] ?? 'NEW';
export const toTableStatus = (s) => TABLE_STATUS[upper(s)] ?? 'EMPTY';

/* ===== Món trong đơn: GET /orders/:id -> items[] (order.repository.js getOrderLines) ===== */
export function toOrderItem(r = {}, orderId = '') {
  const raw = upper(r.trang_thai_bep ?? r.trang_thai);
  return {
    id: String(r.ma_chi_tiet_don_hang ?? ''),
    dishId: r.ma_mon_an != null ? String(r.ma_mon_an) : '',
    // items[] dùng ten_mon_an; danh_sach_mon của v_man_hinh_bep dùng ten_mon
    name: r.ten_mon_an ?? r.ten_mon ?? '',
    price: toVnd(r.don_gia),
    lineTotal: r.thanh_tien != null ? toVnd(r.thanh_tien) : null,
    qty: Number(r.so_luong ?? 0),
    note: r.ghi_chu ?? '',
    status: toItemStatus(raw),
    cancelReason: r.ly_do_huy ?? undefined,
    batch: 1,
    orderId,
    backendStatus: raw,
    // v6.2: da_gui_bep = món đã có phiếu bếp. null = backend cũ không gửi cờ này (không biết).
    sentToKitchen: r.da_gui_bep == null ? null : Boolean(r.da_gui_bep),
  };
}

/* ===== Đơn: v_don_hang_tong_quan (+ ghi_chu, ten_nguoi_nhan, so_dien_thoai_nhan, ly_do_huy, ma_giam_gia_ap_dung, items[]) ===== */
export function toOrder(r = {}) {
  const id = String(r.ma_don_hang ?? '');
  const items = Array.isArray(r.items) ? r.items.map((x) => toOrderItem(x, id)) : [];
  const backendStatus = upper(r.trang_thai_don);
  const createdAt = iso(r.ngay_tao);
  return {
    id,
    code: r.ma_don ?? `#${id}`,
    type: ORDER_TYPE[upper(r.loai_don)] ?? 'DINE_IN',
    table: r.ma_ban != null ? String(r.ma_ban) : null,
    tableName: r.ten_ban ?? null,
    customer: r.ten_nguoi_nhan ? { name: r.ten_nguoi_nhan, phone: r.so_dien_thoai_nhan ?? '' } : null,
    pickupAt: r.thoi_gian_lay_mon ? iso(r.thoi_gian_lay_mon) : null,
    // Backend v6.6: đơn mang đi quá giờ lấy món (cấu hình MON_MANG_DI_QUA_HAN_PHUT) thì qua_han = true.
    overdue: r.qua_han === true,
    createdAt,
    updatedAt: iso(r.ngay_cap_nhat),
    status: toOrderStatus(backendStatus),
    backendStatus,
    paymentStatus: backendStatus === 'DA_THANH_TOAN' ? 'PAID' : 'UNPAID',
    guests: Number(r.so_khach ?? 0),
    note: r.ghi_chu ?? '',
    cancelReason: r.ly_do_huy ?? undefined,
    server: r.ten_phuc_vu ?? null,
    // Dòng tiền do backend tính (BR-13, VAT cộng thêm): FE KHÔNG tự tính lại ở chế độ thật.
    subtotal: num(r.tien_tam_tinh),
    discount: toVnd(r.tien_giam_gia),
    serviceFee: num(r.tien_phi_dich_vu),
    vat: num(r.tien_vat),
    total: toVnd(r.tong_tien),
    voucherCode: r.ma_giam_gia_ap_dung ?? null,
    lineCount: num(r.so_dong_mon),
    waitingLines: num(r.so_mon_cho),
    readyLines: num(r.so_mon_xong),
    // Backend không lưu đợt gọi/nguồn gọi theo từng món: một đợt "Đợt 1", nguồn không rõ (F11: không ghi nhầm "Nhân viên gọi").
    batches: [{ no: 1, at: createdAt, source: 'BACKEND', note: '' }],
    items,
    itemsKnown: Array.isArray(r.items),
    source: 'backend',
  };
}

/* ===== Phiếu bếp: v_man_hinh_bep — một dòng một phiếu, món trong danh_sach_mon (json) ===== */
// View không có ma_ban: chỉ có ten_ban.
/** Phiếu còn việc trên màn bếp: còn ít nhất một món chưa phục vụ (CHO_NAU, DANG_NAU, DA_XONG). */
const stillOnBoard = (t) => t.items.some((i) => !['SERVED', 'CANCELLED'].includes(i.status));

/**
 * Phiếu bếp (v_man_hinh_bep). Backend v5 trả thêm phiếu HOAN_THANH còn món DA_XONG chưa phục vụ:
 * phiếu đó vào cột "Sẵn sàng ra món"; mọi món đã phục vụ (DA_PHUC_VU) hoặc hủy thì phiếu rời màn bếp.
 */
export function toKitchenTickets(rows = []) {
  return toKitchenTicketsAll(rows).filter(stillOnBoard);
}

function toKitchenTicketsAll(rows = []) {
  return (rows ?? []).map((r) => {
    const orderId = String(r.ma_don_hang ?? '');
    const list = Array.isArray(r.danh_sach_mon) ? r.danh_sach_mon : [];
    const items = list.map((x) => toOrderItem(x, orderId));
    const active = items.filter((i) => i.status !== 'CANCELLED');
    // Trạng thái phiếu suy từ món như chế độ mô phỏng (phiếu đổi theo từng món bếp bấm); trạng thái phiếu của backend giữ ở backendStatus.
    const status = active.length && active.every((i) => i.status === 'READY' || i.status === 'SERVED')
      ? 'READY'
      : active.some((i) => i.status !== 'NEW')
        ? 'PREPARING'
        : TICKET_STATUS[upper(r.trang_thai_phieu_bep)] ?? 'NEW';
    const note = items.filter((i) => i.note).map((i) => `${i.name}: ${i.note}`).join(' · ') || undefined;
    return {
      id: `k-${r.ma_phieu_bep}`,
      ticketNo: r.ma_phieu_bep,
      orderId,
      batch: r.lan_gui ?? 1,
      code: r.ma_don ?? `#${orderId}`,
      orderType: ORDER_TYPE[upper(r.loai_don)] ?? 'DINE_IN',
      table: null,
      tableName: r.ten_ban ?? null,
      station: r.ten_tram ?? null,
      priority: Number(r.muc_uu_tien ?? 0),
      enteredAt: iso(r.thoi_gian_tao),
      startedAt: iso(r.thoi_gian_tiep_nhan) ?? undefined,
      cook: r.ten_nguoi_tiep_nhan ? { name: r.ten_nguoi_tiep_nhan } : undefined,
      waitMinutes: num(r.so_phut_cho),
      alertLevel: ALERT_LEVEL[upper(r.muc_canh_bao)] ?? 'NORMAL',
      backendStatus: upper(r.trang_thai_phieu_bep),
      status,
      items,
      note,
      allergy: Boolean(note && /dị ứng|không dùng|không ăn được/i.test(note)),
      source: 'backend',
    };
  });
}

/* ===== Bàn: v_so_do_ban; mã đơn hiển thị ghép từ GET /orders (view không có ma_don) ===== */
export function toTable(r = {}, ordersById = new Map()) {
  const id = String(r.ma_ban ?? '');
  const orderId = r.ma_don_dang_mo != null ? String(r.ma_don_dang_mo) : null;
  const o = orderId ? ordersById.get(orderId) : null;
  return {
    id,
    name: r.ten_ban ?? '',
    area: r.ten_khu_vuc ?? '',
    areaId: r.ma_khu_vuc ?? null,
    floorNo: r.tang ?? null, // số tầng thô; real/tables.js ghép thành chuỗi như dữ liệu mô phỏng
    seats: Number(r.suc_chua ?? 0),
    position: r.vi_tri ?? '',
    // v6: /tables/map trả ma_xac_thuc_qr cho PHUC_VU, QUAN_LY (THU_NGAN nhận null).
    qr: r.ma_xac_thuc_qr ?? null,
    status: toTableStatus(r.trang_thai_ban),
    backendStatus: upper(r.trang_thai_ban),
    guests: Number(r.so_khach_hien_tai ?? 0),
    note: '',
    reservation: null,
    server: r.ten_phuc_vu ?? null,
    order: orderId
      ? {
          id: orderId,
          code: o?.code ?? `#${orderId}`,
          status: o?.status ?? 'NEW',
          createdAt: iso(r.thoi_gian_bat_dau_ngoi),
          minutesSeated: num(r.so_phut_da_ngoi),
          total: toVnd(r.tien_don_hien_tai),
          // Backend đếm theo DÒNG món (so_dong_mon, so_mon_xong), không theo phần: FE hiện "món", không ghi "phần".
          portions: null,
          readyPortions: null,
          lines: o?.lineCount ?? null,
          readyLines: o?.readyLines ?? null,
        }
      : null,
    source: 'backend',
  };
}

/* ===== Hóa đơn tạm tính: chỉ dùng số backend trả (không tính lại) ===== */
export function toBillView(order) {
  const active = order.items.filter((i) => i.status !== 'CANCELLED');
  return {
    order,
    bill: {
      subtotal: order.subtotal,
      discount: order.discount,
      serviceRate: null,
      serviceFee: order.serviceFee,
      vatRate: null,
      vat: order.vat,
      total: order.total,
      portions: active.reduce((s, i) => s + i.qty, 0),
      fromBackend: true,
    },
    voucher: order.voucherCode ? { code: order.voucherCode, name: order.voucherCode } : null,
    unserved: active.filter((i) => i.status !== 'SERVED'),
    invoice: null,
    source: 'backend',
  };
}

/* ===== Voucher (ma_giam_gia): loai PHAN_TRAM|SO_TIEN, trạng thái HOAT_DONG|TAM_NGUNG|HET_HAN ===== */
export const VOUCHER_STATUS_TO_BACKEND = { active: 'HOAT_DONG', disabled: 'TAM_NGUNG' };
const VOUCHER_STATE = { HOAT_DONG: 'VALID', TAM_NGUNG: 'DISABLED', HET_HAN: 'EXPIRED' };

export function toVoucher(r = {}) {
  const state = upper(r.trang_thai_giam_gia);
  return {
    id: String(r.ma_giam_gia ?? ''),
    code: r.ma_code_giam_gia ?? '',
    name: r.ma_code_giam_gia ?? '',
    // Mã loại nội bộ của form voucher: PERCENT | FIXED (trước đây trả AMOUNT nên form sửa báo "Chọn loại giảm").
    type: upper(r.loai_giam_gia) === 'PHAN_TRAM' ? 'PERCENT' : 'FIXED',
    description: r.mo_ta ?? '',
    value: toVnd(r.gia_tri_giam),
    minOrder: toVnd(r.gia_tri_don_toi_thieu),
    maxDiscount: r.giam_toi_da != null ? toVnd(r.giam_toi_da) : null,
    startAt: iso(r.thoi_gian_bat_dau),
    endAt: iso(r.thoi_gian_ket_thuc),
    usageLimit: r.so_luot_toi_da != null ? Number(r.so_luot_toi_da) : null,
    used: r.so_luot_da_dung != null ? Number(r.so_luot_da_dung) : null,
    disabled: state === 'TAM_NGUNG',
    state: VOUCHER_STATE[state] ?? 'VALID',
    backendStatus: state,
    source: 'backend',
  };
}

/* ===== Hóa đơn (invoice.service.js: hoa_don + don_hang + ban_an + thanh_toan) ===== */
// thanh_toan.phuong_thuc_thanh_toan -> mã nội bộ (pages/payments/paymentLabels.js METHOD_LABEL)
export const PAYMENT_METHOD_FROM_BACKEND = { TIEN_MAT: 'CASH', THE: 'CARD', CHUYEN_KHOAN: 'TRANSFER', VI_DIEN_TU: 'EWALLET' };
export function toInvoice(r = {}) {
  const pay = r.thanh_toan ?? {};
  const type = ORDER_TYPE[upper(r.loai_don)] ?? 'DINE_IN';
  return {
    invoiceId: String(r.ma_hoa_don ?? ''),
    no: r.so_hoa_don ?? `HD-${r.ma_hoa_don ?? ''}`,
    orderId: String(r.ma_don_hang ?? ''),
    orderCode: r.ma_don ?? `#${r.ma_don_hang ?? ''}`,
    orderType: type,
    place: type === 'TAKEAWAY' ? `Mang đi${r.ten_khach_hang ? ` · ${r.ten_khach_hang}` : ''}` : r.ten_ban ?? '',
    items: (Array.isArray(r.items) ? r.items : []).map((x) => ({ name: x.ten_mon_an ?? '', qty: Number(x.so_luong ?? 0), price: toVnd(x.don_gia), note: x.ghi_chu ?? '' })),
    subtotal: toVnd(r.tien_tam_tinh),
    discount: toVnd(r.tien_giam_gia),
    serviceFee: toVnd(r.tien_phi_dich_vu),
    vat: toVnd(r.tien_vat),
    total: toVnd(r.tong_tien_hoa_don),
    method: PAYMENT_METHOD_FROM_BACKEND[upper(pay.phuong_thuc_thanh_toan ?? r.phuong_thuc_thanh_toan)] ?? 'CASH',
    cashGiven: pay.tien_khach_dua != null ? toVnd(pay.tien_khach_dua) : null,
    change: pay.tien_thua != null ? toVnd(pay.tien_thua) : null,
    transactionCode: pay.ma_giao_dich ?? '',
    paidAt: iso(pay.thoi_gian_thanh_toan ?? r.ngay_phat_hanh),
    voucher: r.khuyen_mai?.ma_code_giam_gia ? { code: r.khuyen_mai.ma_code_giam_gia, amount: toVnd(r.khuyen_mai.so_tien_giam_thuc_te) } : null,
    printed: Boolean(r.da_in),
    printCount: Number(r.so_lan_in ?? 0),
    status: upper(r.trang_thai_hoa_don),
    restaurant: r.nha_hang ? { name: r.nha_hang.ten_nha_hang ?? '', branch: r.nha_hang.ten_chi_nhanh ?? '', address: r.nha_hang.dia_chi ?? '', hotline: r.nha_hang.hotline ?? '', taxCode: r.nha_hang.ma_so_thue ?? '' } : null,
    // Backend không lưu người thu tiền trong hóa đơn.
    cashier: { id: null, name: '' },
    source: 'backend',
  };
}

/* ===== Đặt bàn (dat_ban + ban_an + khu_vuc; booking.service.js SELECT_BOOKING) ===== */
// Backend không có cột mục đích / set menu / khu vực mong muốn: web ghi vào ghi_chu dạng "Mục đích: … | Set menu: … | Khu vực: … | <ghi chú>".
const NOTE_TAGS = { purpose: 'Mục đích', setMenu: 'Set menu', area: 'Khu vực' };
export function bookingNote({ purpose = '', setMenu = '', area = '', note = '' } = {}) {
  const parts = [];
  const val = { purpose, setMenu, area };
  for (const [k, label] of Object.entries(NOTE_TAGS)) {
    const v = String(val[k] ?? '').replace(/\|/g, '/').trim();
    if (v) parts.push(`${label}: ${v}`);
  }
  const n = String(note ?? '').trim();
  if (n) parts.push(n);
  return parts.join(' | ');
}
export function parseBookingNote(text = '') {
  const out = { purpose: '', setMenu: '', area: '', note: '' };
  const rest = [];
  for (const part of String(text ?? '').split(' | ')) {
    const hit = Object.entries(NOTE_TAGS).find(([, label]) => part.startsWith(`${label}: `));
    if (hit) out[hit[0]] = part.slice(hit[1].length + 2).trim();
    else if (part.trim()) rest.push(part.trim());
  }
  out.note = rest.join(' | ');
  return out;
}

export function toBooking(r = {}) {
  const extra = parseBookingNote(r.ghi_chu);
  return {
    id: String(r.ma_dat_ban ?? ''),
    code: `DB${String(r.ma_dat_ban ?? '').padStart(3, '0')}`,
    ownerId: r.ma_tai_khoan != null ? String(r.ma_tai_khoan) : null,
    customer: { name: r.ten_khach ?? '', phone: r.so_dien_thoai ?? '' },
    purpose: extra.purpose || 'Ăn thường',
    setMenu: extra.setMenu,
    preferredArea: extra.area,
    at: iso(r.thoi_gian_hen),
    endAt: iso(r.thoi_gian_ket_thuc),
    guests: Number(r.so_nguoi ?? 0),
    tableId: r.ma_ban != null ? String(r.ma_ban) : '',
    tableName: r.ten_ban ?? '',
    area: r.ten_khu_vuc ?? '',
    seats: r.suc_chua != null ? Number(r.suc_chua) : null,
    note: extra.note,
    status: BOOKING_STATUS_FROM_BACKEND[upper(r.trang_thai_dat_ban)] ?? 'BOOKED',
    backendStatus: upper(r.trang_thai_dat_ban),
    cancelReason: r.ly_do_huy ?? undefined,
    // Đặt cọc (backend v6.5): null = không thu cọc; PENDING = chưa cọc (chưa được nhận bàn); PAID = đã cọc.
    deposit: r.trang_thai_coc && r.trang_thai_coc !== 'KHONG_COC' ? { status: r.trang_thai_coc === 'DA_COC' ? 'PAID' : 'PENDING', amount: Number(r.tien_coc ?? 0) } : null,
    createdAt: iso(r.ngay_tao),
    source: 'backend',
  };
}

/** Bàn trống của GET /bookings/availability (ban_trong[]: ma_ban, ten_ban, suc_chua, vi_tri, ten_khu_vuc). */
export const toBookingTable = (r = {}) => ({
  id: String(r.ma_ban ?? ''),
  name: r.ten_ban ?? '',
  area: r.ten_khu_vuc ?? '',
  floor: '',
  seats: Number(r.suc_chua ?? 0),
  note: r.vi_tri ?? '',
  status: 'EMPTY',
  source: 'backend',
});

/* ===== Nhân sự (tai_khoan.trang_thai_tai_khoan: HOAT_DONG|BI_KHOA|NGUNG_HOAT_DONG), nhật ký ===== */
// tai_khoan.trang_thai_tai_khoan -> mã nội bộ (utils/status.js ACCOUNT_STATUS)
export const ACCOUNT_STATUS_FROM_BACKEND = { HOAT_DONG: 'ACTIVE', BI_KHOA: 'LOCKED', NGUNG_HOAT_DONG: 'INACTIVE' };
export const ACCOUNT_STATUS_TO_BACKEND = invert(ACCOUNT_STATUS_FROM_BACKEND);
export const toAccountStatus = (s) => ACCOUNT_STATUS_FROM_BACKEND[upper(s)] ?? 'ACTIVE';

/** Khách hàng (backend v4 GET /customers): không có mật khẩu hay hash trong dữ liệu trả về. */
export const toCustomer = (r = {}) => ({
  id: String(r.ma_tai_khoan ?? ''),
  username: r.ten_dang_nhap ?? '',
  fullName: r.ho_ten ?? '',
  email: r.email ?? '',
  phone: r.so_dien_thoai ?? '',
  status: toAccountStatus(r.trang_thai_tai_khoan),
  orderCount: Number(r.so_don ?? 0),
  createdAt: iso(r.ngay_tao),
  role: 'CUSTOMER',
});

export const toStaff = (r = {}) => ({
  ...toUser({ ...r, role: r.ten_vai_tro ?? r.role }),
  status: upper(r.trang_thai_tai_khoan) && upper(r.trang_thai_tai_khoan) !== 'HOAT_DONG' ? 'LOCKED' : 'ACTIVE',
  createdAt: iso(r.ngay_tao),
});

export const toAuditEntry = (r = {}) => ({
  id: String(r.ma_nhat_ky ?? ''),
  at: iso(r.ngay_tao),
  by: r.nguoi_thuc_hien ?? '',
  role: '',
  type: upper(r.hanh_dong) || 'OTHER',
  text: [r.hanh_dong, r.ten_doi_tuong, typeof r.chi_tiet_nhat_ky === 'object' && r.chi_tiet_nhat_ky ? JSON.stringify(r.chi_tiet_nhat_ky) : r.chi_tiet_nhat_ky]
    .filter(Boolean)
    .join(' · '),
});

/* ===== Báo cáo ===== */
// v_dashboard_van_hanh: số liệu vận hành tức thời (KHÔNG có số đơn trong ngày hay tổng số bàn).
export function toDashboard(r = {}) {
  return {
    revenue: toVnd(r.doanh_thu_hom_nay),
    invoices: Number(r.so_hoa_don_hom_nay ?? 0),
    openOrders: Number(r.so_don_dang_mo ?? 0),
    tablesServing: Number(r.so_ban_dang_phuc_vu ?? 0),
    tablesEmpty: Number(r.so_ban_trong ?? 0),
    kitchen: {
      inProgress: Number(r.so_phieu_bep_dang_xu_ly ?? 0),
      late: Number(r.so_phieu_bep_qua_gio ?? 0),
    },
    source: 'backend',
  };
}

/** Ngày YYYY-MM-DD theo giờ Việt Nam: nhận chuỗi "YYYY-MM-DD" (cột date) hoặc mốc thời gian (timestamp). */
export const dayKey = (v) => {
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)) return v;
  const s = iso(v);
  if (!s) return String(v ?? '');
  return new Date(new Date(s).getTime() + 7 * 3600000).toISOString().slice(0, 10);
};

// v_doanh_thu_ngay
export function toDailyRevenue(rows = []) {
  return (rows ?? []).map((r) => ({
    period: dayKey(r.ngay),
    revenue: toVnd(r.tong_thu),
    invoices: Number(r.so_hoa_don ?? 0),
    cash: toVnd(r.thu_tien_mat),
    transfer: toVnd(r.thu_chuyen_khoan),
  }));
}

// v_mon_ban_chay
export const toBestSelling = (rows = []) =>
  (rows ?? []).map((r) => ({
    name: r.ten_mon_an ?? '',
    category: r.ten_danh_muc ?? '',
    qty: Number(r.so_luong_ban ?? 0),
    revenue: toVnd(r.doanh_thu_mang_lai),
  }));

// v_hieu_suat_bep: một dòng = (trạm, ngày). Gộp theo ngày: cộng số phiếu, TB phút có trọng số theo số phiếu hoàn thành.
export function toKitchenPerformance(rows = [], { from, to } = {}) {
  const byDay = new Map();
  for (const r of rows ?? []) {
    const day = dayKey(r.ngay);
    if ((from && day < from) || (to && day > to)) continue;
    const cur = byDay.get(day) ?? { day, tickets: 0, done: 0, cancelled: 0, minutesSum: 0, maxMinutes: null, stations: [] };
    const done = Number(r.so_hoan_thanh ?? 0);
    cur.tickets += Number(r.so_phieu ?? 0);
    cur.done += done;
    cur.cancelled += Number(r.so_huy ?? 0);
    if (r.tb_phut_hoan_thanh != null) cur.minutesSum += Number(r.tb_phut_hoan_thanh) * done;
    if (r.max_phut_hoan_thanh != null) cur.maxMinutes = Math.max(cur.maxMinutes ?? 0, Number(r.max_phut_hoan_thanh));
    if (r.ten_tram) cur.stations.push(r.ten_tram);
    byDay.set(day, cur);
  }
  return [...byDay.values()]
    .map(({ minutesSum, ...d }) => ({ ...d, avgMinutes: d.done ? Math.round((minutesSum / d.done) * 10) / 10 : null }))
    .sort((a, b) => b.day.localeCompare(a.day));
}

/* ===== Thông báo: GET /notifications -> { chua_doc, data: [thong_bao] } (notification.routes.js) ===== */
export const toNotification = (r = {}) => ({
  id: String(r.ma_thong_bao ?? ''),
  type: String(r.loai_thong_bao ?? '').toUpperCase(),
  title: r.tieu_de ?? '',
  text: r.noi_dung || r.tieu_de || '',
  orderId: r.ma_don_hang != null ? String(r.ma_don_hang) : null,
  read: Boolean(r.da_doc),
  at: iso(r.ngay_tao),
  source: 'backend',
});

/* ===== Lịch sử chế biến: GET /kitchen/history (ĐỀ XUẤT ĐX-A, backend v3 CHƯA có) =====
   Hợp đồng đề xuất: mỗi dòng một phiếu HOAN_THANH — { ma_phieu_bep, ma_don_hang, ma_don, ten_tram, ten_ban, loai_don,
   thoi_gian_tao, thoi_gian_tiep_nhan, thoi_gian_hoan_thanh, ten_nguoi_tiep_nhan, so_phut_hoan_thanh,
   danh_sach_mon: [{ ma_chi_tiet_don_hang, ten_mon, so_luong, ghi_chu, trang_thai }] } */
export const toKitchenHistory = (rows = []) =>
  (rows ?? []).map((r) => ({
    id: `h-${r.ma_phieu_bep}`,
    ticketNo: r.ma_phieu_bep,
    orderId: String(r.ma_don_hang ?? ''),
    code: r.ma_don ?? `#${r.ma_don_hang ?? ''}`,
    orderType: ORDER_TYPE[upper(r.loai_don)] ?? 'DINE_IN',
    tableName: r.ten_ban ?? null,
    station: r.ten_tram ?? null,
    batch: r.lan_gui != null ? Number(r.lan_gui) : null,
    // v4: ten_nguoi_lam, so_phut_che_bien (tên cột đề xuất cũ: ten_nguoi_tiep_nhan, so_phut_hoan_thanh)
    cook: r.ten_nguoi_lam ?? r.ten_nguoi_tiep_nhan ?? null,
    enteredAt: iso(r.thoi_gian_tao),
    startedAt: iso(r.thoi_gian_tiep_nhan),
    doneAt: iso(r.thoi_gian_hoan_thanh),
    minutes: num(r.so_phut_che_bien ?? r.so_phut_hoan_thanh),
    items: (Array.isArray(r.danh_sach_mon) ? r.danh_sach_mon : []).map((x) => toOrderItem(x, String(r.ma_don_hang ?? ''))),
    source: 'backend',
  }));
