// Thanh toán với backend thật. KHÔNG tự tính lại tổng ở FE: số tiền gửi đi và hiển thị là tong_tien backend trả.
import { request } from './http.js';
import { orderTableNo } from '../../utils/tableCode.js';
import { toOrder, toBillView, toVoucher, toVnd, toInvoice } from './adapters.js';
import { getTableSession } from './session.js';
import { withFeeRates } from './settings.js';
import { publish } from '../realtime.js';
import { ApiError } from '../client.js';

// Phương thức: backend chưa công bố tập giá trị (CHECK trong DB). Dùng tên theo chú thích mã nguồn; đối chiếu khi có tài khoản.
export const BACKEND_METHOD = { CASH: 'TIEN_MAT', TRANSFER: 'CHUYEN_KHOAN' };

export const placeOf = (o) => (o.type === 'TAKEAWAY' ? `Mang đi · ${o.customer?.name ?? ''}`.trim() : o.tableName ?? `Bàn ${orderTableNo(o)}`);

export async function getBill(orderId) {
  const order = toOrder(await request('GET', `/orders/${Number(orderId)}`));
  const view = toBillView(order);
  // F1: hóa đơn backend không có %: lấy PHI_DICH_VU_PHAN_TRAM, VAT_PHAN_TRAM từ /settings/public.
  return { ...view, bill: await withFeeRates(view.bill), place: placeOf(order) };
}

export async function getPaymentBoard() {
  const orders = (await request('GET', '/orders')).map(toOrder).filter((o) => !['PAID', 'CANCELLED'].includes(o.status));
  return {
    open: orders.map((o) => ({
      id: o.id,
      code: o.code,
      type: o.type,
      place: placeOf(o),
      table: o.table,
      tableStatus: null,
      status: o.status,
      createdAt: o.createdAt,
      total: o.total,
      unservedPortions: o.items.filter((i) => !['SERVED', 'CANCELLED'].includes(i.status)).reduce((s, i) => s + i.qty, 0),
    })),
    // Hóa đơn trong ngày (giờ Việt Nam): GET /invoices?from=&to= (QUAN_LY, THU_NGAN, PHUC_VU).
    invoices: await listInvoices({ from: todayVN(), to: todayVN() }).catch(() => []),
    invoicesOnBackend: true,
  };
}

const todayVN = () => new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);

/** Danh sách hóa đơn: GET /invoices?q=&from=&to=&limit= (tối đa 100). Không kèm danh sách món. */
export async function listInvoices({ q = '', from = '', to = '', limit = 100 } = {}) {
  const qs = new URLSearchParams({ limit: String(Math.min(100, Number(limit) || 100)) });
  if (String(q).trim()) qs.set('q', String(q).trim());
  if (from) qs.set('from', from);
  if (to) qs.set('to', to);
  const r = await request('GET', `/invoices?${qs}`);
  return (Array.isArray(r) ? r : r?.data ?? []).map(toInvoice);
}

/** Tiền mặt: so_tien = tong_tien backend vừa trả (đọc lại ngay trước khi gửi), tien_khach_dua = tiền khách đưa. */
export async function payCash(orderId, { cashGiven } = {}, actor) {
  const order = toOrder(await request('GET', `/orders/${Number(orderId)}`));
  if (order.status === 'PAID') throw new ApiError(409, 'ALREADY_PAID', `Đơn ${order.code} đã thanh toán.`);
  const given = Number(cashGiven);
  if (!Number.isFinite(given) || given <= 0) throw new ApiError(400, 'CASH_REQUIRED', 'Vui lòng nhập số tiền khách đưa.');
  if (given < order.total) throw new ApiError(400, 'CASH_NOT_ENOUGH', 'Tiền khách đưa thấp hơn tổng thanh toán.');
  const r = await request('POST', `/orders/${Number(orderId)}/payments`, {
    body: { phuong_thuc: BACKEND_METHOD.CASH, so_tien: order.total, tien_khach_dua: given },
  });
  publish('orders');
  publish('invoices');
  publish('tables');
  const inv = r?.invoice ?? {};
  const pay = r?.payment ?? {};
  const invoice = {
    no: inv.so_hoa_don ?? inv.ma_hoa_don_hien_thi ?? `HD-${inv.ma_hoa_don ?? ''}`,
    orderId: order.id,
    orderCode: order.code,
    orderType: order.type,
    place: placeOf(order),
    items: order.items.filter((i) => i.status !== 'CANCELLED').map(({ name, qty, price }) => ({ name, qty, price })),
    subtotal: order.subtotal,
    discount: order.discount,
    serviceFee: order.serviceFee,
    vat: order.vat,
    total: Number(inv.tong_tien_hoa_don ?? order.total) || order.total,
    method: 'CASH',
    cashGiven: given,
    change: pay.tien_thua != null ? Number(pay.tien_thua) : given - order.total,
    paidAt: pay.thoi_gian_thanh_toan ?? new Date().toISOString(),
    cashier: { id: actor?.id, name: actor?.fullName ?? '' },
    source: 'backend',
  };
  return { invoice: await withFeeRates(invoice), order: { ...order, status: 'PAID' } };
}

/** Xác nhận chuyển khoản thủ công (THU_NGAN, QUAN_LY): PATCH /payments/:id/confirm. */
export async function confirmManualPayment(paymentId) {
  await request('PATCH', `/payments/${Number(paymentId)}/confirm`, { body: {} });
  publish('orders');
  publish('invoices');
  publish('tables');
  return { ok: true };
}

/** Voucher: GET /promotions chỉ Quản lý gọi được. */
export async function getVouchers() {
  return (await request('GET', '/promotions')).map(toVoucher);
}

/* Hóa đơn vừa lập trong phiên này (backend chưa có API xem lại hóa đơn). */
const recentInvoices = new Map();

export async function pay(orderId, payload = {}, actor) {
  if (payload.method === 'CARD') return payCard(orderId, actor);
  if (payload.method !== 'CASH') throw new ApiError(501, 'NOT_ON_BACKEND', 'Thanh toán QR mô phỏng chưa có trên backend; dùng tiền mặt, thẻ hoặc xác nhận giao dịch của khách.');
  const r = await payCash(orderId, payload, actor);
  recentInvoices.set(r.invoice.no, r.invoice);
  return r;
}

/**
 * Xem lại hóa đơn theo số hóa đơn (so_hoa_don): tìm bằng GET /invoices?q=<số> rồi đọc chi tiết GET /invoices/:ma_hoa_don.
 * Hóa đơn vừa lập trong phiên này có thêm tiền khách đưa và người thu (backend không lưu người thu trong hóa đơn).
 */
export async function getInvoice(no) {
  const recent = recentInvoices.get(no);
  let full = null;
  try {
    const found = (await listInvoices({ q: no, limit: 20 })).find((i) => i.no === no);
    if (found) full = await withFeeRates(toInvoice(await request('GET', `/invoices/${Number(found.invoiceId)}`)));
  } catch (e) {
    // Hóa đơn vừa lập trong phiên: vẫn hiện được khi tra lại trên backend lỗi; còn lại báo đúng lỗi của server.
    if (!recent) throw e;
  }
  if (!full) {
    if (recent) return recent;
    throw new ApiError(404, 'INVOICE_NOT_FOUND', 'Không tìm thấy hóa đơn.');
  }
  return recent ? { ...full, cashier: recent.cashier, cashGiven: full.cashGiven ?? recent.cashGiven, change: full.change ?? recent.change } : full;
}

/* ===== Khách tự thanh toán (backend v3) ===== */
// Backend v3: POST /orders/:id/payments chỉ cho nhân viên (THU_NGAN, QUAN_LY, PHUC_VU). Khách KHÔNG tự ghi nhận được.
// Khách ngồi tại bàn có điểm cuối công khai theo table token: POST /public/table-session/pay-qr tạo giao dịch CHO_XU_LY
// đúng bằng tong_tien; nhân viên xác nhận bằng PATCH /payments/:id/confirm (THU_NGAN, QUAN_LY).

const PAY_STATUS = { CHO_XU_LY: 'PENDING', THANH_CONG: 'SUCCESS', THAT_BAI: 'FAILED', DA_HOAN_TIEN: 'REFUNDED' };
const toTablePayment = (r = {}) => ({
  paymentId: String(r.ma_thanh_toan ?? ''),
  orderId: String(r.ma_don_hang ?? ''),
  orderCode: r.ma_don ?? '',
  amount: toVnd(r.so_tien),
  reference: r.noi_dung_chuyen_khoan ?? '',
  qrPayload: r.ma_qr ?? null, // chuỗi VietQR thật khi backend có cấu hình tài khoản nhận tiền
  payee: r.ten_nguoi_nhan ?? null,
  transactionCode: r.ma_giao_dich ?? '',
  status: PAY_STATUS[String(r.trang_thai ?? '').toUpperCase()] ?? 'PENDING',
  expiresAt: r.het_han_luc ?? null,
  secondsLeft: r.con_lai_giay != null ? Number(r.con_lai_giay) : null,
});

const tableTokenOf = (tableId) => {
  const s = getTableSession(String(tableId));
  if (!s?.tableToken) throw new ApiError(401, 'TABLE_TOKEN_MISSING', 'Phiên tại bàn đã hết. Vui lòng quét lại mã QR trên bàn.');
  return s.tableToken;
};

/** Ghi nhận yêu cầu thanh toán của khách tại bàn (sau khi kiểm tra thẻ tượng trưng ở trình duyệt). Không gửi dữ liệu thẻ. */
export async function requestTablePayment(tableId) {
  const r = await request('POST', '/public/table-session/pay-qr', { auth: 'table', tableToken: tableTokenOf(tableId), body: {} });
  publish('orders');
  return toTablePayment(r);
}

export async function getTablePayment(tableId, paymentId) {
  return toTablePayment(await request('GET', `/public/table-session/payments/${Number(paymentId)}`, { auth: 'table', tableToken: tableTokenOf(tableId) }));
}

/** Khách đã đăng nhập (đơn mang đi của mình) tạo mã QR chuyển khoản: POST /orders/:id/pay-qr (backend v6.5). Thu ngân xác nhận sau. */
export async function requestOrderPayment(orderId) {
  const r = await request('POST', `/orders/${Number(orderId)}/pay-qr`, { body: {} });
  publish('orders');
  return toTablePayment(r);
}

export async function getOrderPayment(orderId, paymentId) {
  const r = toTablePayment(await request('GET', `/orders/${Number(orderId)}/pay-qr/${Number(paymentId)}`));
  if (r.status === 'SUCCESS') { publish('orders'); publish('invoices'); }
  return r;
}

/** Trạng thái thanh toán của khách đã đăng nhập (đơn của chính mình). Khách chưa tự ghi nhận được trên backend. */
export async function getMyPayState(orderId) {
  const o = toOrder(await request('GET', `/orders/${Number(orderId)}`));
  return { payable: !['PAID', 'CANCELLED'].includes(o.status), invoiceNo: null, total: o.total, selfPayOnBackend: false };
}

/** Nhân viên ghi nhận khách đã trả bằng THẺ tại quầy: POST /orders/:id/payments { phuong_thuc: 'THE', so_tien = tong_tien }. */
export async function payCard(orderId, actor) {
  const order = toOrder(await request('GET', `/orders/${Number(orderId)}`));
  if (order.status === 'PAID') throw new ApiError(409, 'ALREADY_PAID', `Đơn ${order.code} đã thanh toán.`);
  const r = await request('POST', `/orders/${Number(orderId)}/payments`, { body: { phuong_thuc: 'THE', so_tien: order.total } });
  publish('orders');
  publish('invoices');
  publish('tables');
  const inv = r?.invoice ?? {};
  const invoice = {
    no: inv.so_hoa_don ?? `HD-${inv.ma_hoa_don ?? ''}`,
    orderId: order.id,
    orderCode: order.code,
    orderType: order.type,
    place: placeOf(order),
    items: order.items.filter((i) => i.status !== 'CANCELLED').map(({ name, qty, price }) => ({ name, qty, price })),
    subtotal: order.subtotal,
    discount: order.discount,
    serviceFee: order.serviceFee,
    vat: order.vat,
    total: Number(inv.tong_tien_hoa_don ?? order.total) || order.total,
    method: 'CARD',
    cashGiven: null,
    change: null,
    paidAt: r?.payment?.thoi_gian_thanh_toan ?? new Date().toISOString(),
    cashier: { id: actor?.id, name: actor?.fullName ?? '' },
    source: 'backend',
  };
  recentInvoices.set(invoice.no, invoice);
  return { invoice: await withFeeRates(invoice), order: { ...order, status: 'PAID' } };
}

/** Ghi nhận đã in hóa đơn: POST /invoices/:id/print (đánh dấu da_in, tăng so_lan_in). */
export async function markInvoicePrinted(invoiceId) {
  const r = await request('POST', `/invoices/${Number(invoiceId)}/print`, { body: {} });
  publish('invoices');
  return toInvoice(r);
}

/** Khách tại bàn bấm "Gọi nhân viên thanh toán": POST /public/table-session/request-payment (table token) -> thông báo cho Phục vụ. */
export async function requestStaffPayment(tableId) {
  await request('POST', '/public/table-session/request-payment', { auth: 'table', tableToken: tableTokenOf(tableId), body: {} });
  return { ok: true };
}
