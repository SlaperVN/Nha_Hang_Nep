// API thanh toán (mô phỏng, chạy trong trình duyệt) — gom các bước thanh toán thành một quy trình (Facade, đặc tả mục 1):
// tính tiền (BR-13), áp voucher (BR-14), ghi nhận phương thức, lập hóa đơn, cập nhật đơn và bàn (BR-07, BR-08, BR-15).
// Dự kiến backend:
//   GET  /orders/:id/bill                     -> hóa đơn tạm tính
//   POST /orders/:id/voucher  {code}          DELETE /orders/:id/voucher
//   POST /orders/:id/payments {method, cashGiven, earlyApproval}   header Idempotency-Key
//   POST /orders/:id/qr-payments              POST /qr-payments/:ref/result {outcome}
//   GET  /invoices  GET /invoices/:no         GET /vouchers?valid=1
import { ApiError, mockRequest, mockStore } from './client.js';
import { readPlaced, writePlaced, CLOSED } from './orders.js';
import { patchTableNow, findTableNow } from './tables.js';
import { now } from './clock.js';
import { seedVouchers } from '../mock/vouchers.js';
import { billingConfigNow } from './config.js';
import { logAction } from './audit.js';
import { seedOpenOrders } from '../mock/orders.js';
import { computeBill, voucherProblem, activeItems, changeOf } from '../utils/billing.js';
import { formatMoney, formatTime } from '../utils/format.js';
import { isRealApi } from './apiMode.js';
import * as realPayments from './real/payments.js';
import * as realOrders from './real/orders.js';
import { notOnBackend } from './real/http.js';
import { notify } from './kitchen.js';

const VOUCHERS_KEY = 'vouchers';
const DRAFTS_KEY = 'payment-drafts';
const INVOICES_KEY = 'invoices';
const QR_KEY = 'qr-payments';
/** Mới nhất trước — so sánh theo thời điểm (chuỗi ISO có thể khác múi: "+07:00" và "Z"). */
const newestFirst = (a, b) => Date.parse(b.paidAt) - Date.parse(a.paidAt);
const STAFF = ['SERVER', 'MANAGER'];
export const QR_TTL_MINUTES = 5;

/**
 * Quyền thanh toán đơn: Nhân viên phục vụ / Quản lý với mọi đơn; Khách hàng chỉ với đơn của chính mình
 * (ma trận phân quyền "Chỉ thanh toán QR đơn của mình"). Khách xem đơn người khác: 404 (không lộ đơn).
 */
function requirePayer(actor, order) {
  if (actor && STAFF.includes(actor.role)) return;
  if (actor?.role === 'CUSTOMER') {
    if (order && order.ownerId === actor.id) return;
    throw new ApiError(404, 'ORDER_NOT_FOUND', 'Không tìm thấy đơn hàng.');
  }
  throw new ApiError(403, 'FORBIDDEN', 'Bạn không có quyền thanh toán đơn này.');
}
const isCustomer = (actor) => actor?.role === 'CUSTOMER';

function requireStaff(actor) {
  if (!actor || !STAFF.includes(actor.role)) throw new ApiError(403, 'FORBIDDEN', 'Chỉ Nhân viên phục vụ hoặc Quản lý được thực hiện thanh toán.');
}

/* ===== Voucher ===== */
export const allVouchersNow = () => mockStore.get(VOUCHERS_KEY, seedVouchers);
const findVoucher = (code) => allVouchersNow().find((v) => v.code === String(code ?? '').trim().toUpperCase()) ?? null;

/** Trạng thái hiển thị của voucher tại thời điểm hiện tại (dùng cho danh sách tra cứu — SERVE-04, TC-PAY-22). */
export function voucherState(v, at = now()) {
  const t = new Date(at).getTime();
  if (v.disabled) return 'DISABLED';
  if (t > new Date(v.endAt).getTime()) return 'EXPIRED';
  if (t < new Date(v.startAt).getTime()) return 'NOT_STARTED';
  if (v.used >= v.usageLimit) return 'USED_UP';
  return 'VALID';
}

export function getVouchers({ onlyValid = false } = {}) {
  if (isRealApi()) return realPayments.getVouchers().then((l) => (onlyValid ? l.filter((v) => v.state === 'VALID') : l)); /* 2B */
  return mockRequest(() => {
    const list = allVouchersNow().map((v) => ({ ...v, state: voucherState(v), remaining: Math.max(0, v.usageLimit - v.used) }));
    return onlyValid ? list.filter((v) => v.state === 'VALID') : list;
  });
}

/* ===== Hóa đơn tạm tính ===== */
const findOrder = (orderId) => readPlaced().find((o) => o.id === orderId) ?? null;
const drafts = () => mockStore.get(DRAFTS_KEY, {});

function mustOrder(orderId) {
  const order = findOrder(orderId);
  if (!order) throw new ApiError(404, 'ORDER_NOT_FOUND', 'Không tìm thấy đơn hàng.');
  return order;
}

const unservedOf = (order) => activeItems(order.items).filter((i) => i.status !== 'SERVED');
const placeOf = (order) => (order.type === 'TAKEAWAY' ? `Mang đi · ${order.customer?.name ?? ''}`.trim() : `Bàn ${order.table}`);

/** Hóa đơn tạm tính của đơn: món, voucher đang áp, các dòng tiền, món chưa phục vụ, hóa đơn chính thức nếu đã trả. */
export function billOfNow(order) {
  const draft = drafts()[order.id];
  const voucher = draft?.voucherCode ? findVoucher(draft.voucherCode) : null;
  const bill = computeBill(order.items, { voucher, ...billingConfigNow() });
  return {
    order,
    place: placeOf(order),
    bill,
    voucher,
    unserved: unservedOf(order),
    invoice: order.invoiceNo ? invoicesNow().find((i) => i.no === order.invoiceNo) ?? null : null,
  };
}

export function getBill(orderId, actor) {
  if (isRealApi()) return realPayments.getBill(orderId); /* 2B */
  return mockRequest(() => {
    if (isCustomer(actor)) requirePayer(actor, findOrder(orderId));
    else requireStaff(actor);
    return billOfNow(mustOrder(orderId));
  });
}

function assertPayable(order) {
  if (order.status === 'PAID') {
    throw new ApiError(409, 'ALREADY_PAID', `Đơn ${order.code} đã thanh toán lúc ${formatTime(order.paidAt)} (hóa đơn ${order.invoiceNo}). Không thể thanh toán lại (BR-07).`, {
      invoiceNo: order.invoiceNo,
    });
  }
  if (CLOSED.includes(order.status)) throw new ApiError(409, 'ORDER_CLOSED', `Đơn ${order.code} đã hủy, không thể thanh toán.`);
}

/** Áp voucher: mỗi đơn tối đa một voucher (BR-14, TC-PAY-10). Mã sai/hết hạn/chưa hiệu lực/hết lượt/chưa đạt tối thiểu: 400. */
export function applyVoucher(orderId, code, actor) {
  if (isRealApi()) return realOrders.applyCoupon(orderId, code).then(() => realPayments.getBill(orderId)); /* 2B */
  return mockRequest(() => {
    requirePayer(actor, findOrder(orderId));
    const order = mustOrder(orderId);
    assertPayable(order);
    const typed = String(code ?? '').trim().toUpperCase();
    if (!typed) throw new ApiError(400, 'VOUCHER_REQUIRED', 'Vui lòng nhập mã giảm giá.');
    const current = drafts()[orderId]?.voucherCode;
    if (current) {
      throw new ApiError(409, 'VOUCHER_ALREADY_APPLIED', `Đơn đã áp mã ${current}. Mỗi đơn chỉ dùng một mã — gỡ mã hiện tại trước khi áp mã khác.`);
    }
    const voucher = findVoucher(typed);
    const bill = computeBill(order.items, { ...billingConfigNow() });
    const problem = voucherProblem(voucher, bill.subtotal, now());
    if (problem) throw new ApiError(400, problem.code, voucher ? problem.message : `Mã ${typed} không hợp lệ.`);
    mockStore.set(DRAFTS_KEY, { ...drafts(), [orderId]: { voucherCode: voucher.code, by: actor.fullName ?? actor.id, at: now().toISOString() } });
    logAction(actor, 'DISCOUNT', `Áp mã ${voucher.code} cho đơn ${order.code}`);
    return billOfNow(findOrder(orderId));
  });
}

export function removeVoucher(orderId, actor) {
  if (isRealApi()) return realOrders.removeCoupon(orderId).then(() => realPayments.getBill(orderId)); /* 2B */
  return mockRequest(() => {
    requirePayer(actor, findOrder(orderId));
    const order = mustOrder(orderId);
    assertPayable(order);
    const rest = { ...drafts() };
    delete rest[orderId];
    mockStore.set(DRAFTS_KEY, rest);
    return billOfNow(order);
  });
}

/* ===== Hóa đơn chính thức ===== */
const seedInvoices = () => {
  // Hóa đơn của đơn mẫu #037 (đã thanh toán trước giờ mô phỏng) để lịch sử có dữ liệu.
  const o = seedOpenOrders.find((x) => x.code === '#037');
  if (!o) return [];
  const bill = computeBill(o.items, { ...billingConfigNow() });
  const paidAt = '2026-10-28T18:55:00+07:00';
  return [
    {
      no: 'HD20261028-0001',
      orderId: o.id,
      orderCode: o.code,
      orderType: o.type,
      place: placeOf(o),
      items: activeItems(o.items).map(({ name, qty, price }) => ({ name, qty, price })),
      ...bill,
      voucher: null,
      method: 'CASH',
      cashGiven: 500000,
      change: 500000 - bill.total,
      paidAt,
      cashier: { id: 'u-phucvu01', name: 'Trần Minh Khang' },
      earlyApproval: null,
    },
  ];
};
export const invoicesNow = () => mockStore.get(INVOICES_KEY, seedInvoices());

function nextInvoiceNo(at) {
  const day = new Date(new Date(at).getTime() + 7 * 3600000).toISOString().slice(0, 10).replace(/-/g, '');
  const sameDay = invoicesNow().filter((i) => i.no.startsWith(`HD${day}-`)).map((i) => Number(i.no.split('-')[1]));
  return `HD${day}-${String(Math.max(0, ...sameDay) + 1).padStart(4, '0')}`;
}

export function getInvoices({ q = '' } = {}) {
  if (isRealApi()) return realPayments.listInvoices({ q });
  return mockRequest(() => {
    const k = q.trim().toLowerCase();
    return invoicesNow()
      .filter((i) => !k || i.no.toLowerCase().includes(k) || i.orderCode.toLowerCase().includes(k) || i.place.toLowerCase().includes(k))
      .sort(newestFirst);
  });
}

/** In hóa đơn: in ở trình duyệt; backend thật ghi nhận số lần in (POST /invoices/:id/print). Mô phỏng: không cần gọi. */
export function markInvoicePrinted(inv) {
  if (!isRealApi() || !inv?.invoiceId) return Promise.resolve(null);
  return realPayments.markInvoicePrinted(inv.invoiceId);
}

export function getInvoice(no, actor) {
  if (isRealApi()) return realPayments.getInvoice(no); /* 2B */
  return mockRequest(() => {
    const inv = invoicesNow().find((i) => i.no === no);
    // Khách chỉ xem hóa đơn đơn của mình (TC-PAY-19); khác chủ: như không tồn tại.
    if (!inv || (isCustomer(actor) && inv.ownerId !== actor.id)) throw new ApiError(404, 'INVOICE_NOT_FOUND', 'Không tìm thấy hóa đơn.');
    return inv;
  });
}

/* ===== Thanh toán ===== */

/**
 * Lõi thanh toán (đồng bộ, chạy trong khóa). Kiểm tra lại mọi điều kiện ngay trước khi ghi:
 * đơn chưa thanh toán (BR-07), món đã phục vụ hết hoặc Quản lý duyệt (BR-15), voucher còn dùng được (BR-14),
 * tiền mặt đủ (TC-PAY-12). Ghi: hóa đơn số duy nhất, trừ lượt voucher, đơn Đã thanh toán, bàn Đang dọn (BR-08).
 */
export function payNow(orderId, { method, cashGiven, earlyApproval, qrRef } = {}, actor) {
  requirePayer(actor, findOrder(orderId));
  const order = mustOrder(orderId);
  if (isCustomer(actor) && method !== 'QR') throw new ApiError(400, 'METHOD_NOT_ALLOWED', 'Khách tự thanh toán bằng QR; tiền mặt trả tại quầy qua nhân viên.');
  assertPayable(order);
  const { bill, voucher, unserved } = billOfNow(order);
  if (!['CASH', 'QR'].includes(method)) throw new ApiError(400, 'METHOD_REQUIRED', 'Vui lòng chọn phương thức thanh toán.');
  if (!activeItems(order.items).length) throw new ApiError(409, 'EMPTY_ORDER', `Đơn ${order.code} không còn món để thanh toán.`);

  let approval = null;
  // Ngoại lệ đặc tả (ORDER, mang đi): khách được trả QR trước cho đơn mang đi khi món chưa xong.
  const prepayTakeaway = isCustomer(actor) && order.type === 'TAKEAWAY';
  if (unserved.length && !prepayTakeaway) {
    const left = unserved.reduce((s, i) => s + i.qty, 0);
    if (isCustomer(actor)) {
      throw new ApiError(409, 'NOT_ALL_SERVED', `Đơn ${order.code} còn ${left} phần chưa phục vụ. Bạn có thể thanh toán khi đã nhận đủ món, hoặc gọi nhân viên (BR-15).`, { unserved });
    }
    if (actor.role !== 'MANAGER' || !earlyApproval?.confirmed) {
      throw new ApiError(
        409,
        'NOT_ALL_SERVED',
        `Đơn ${order.code} còn ${left} phần chưa phục vụ. Chỉ thanh toán khi mọi món đã phục vụ hoặc được Quản lý duyệt thanh toán sớm (BR-15).`,
        { unserved },
      );
    }
    if (!String(earlyApproval.reason ?? '').trim()) throw new ApiError(400, 'REASON_REQUIRED', 'Vui lòng nhập lý do duyệt thanh toán sớm.');
    approval = { by: actor.fullName ?? actor.id, reason: earlyApproval.reason.trim(), unservedPortions: left };
  }

  if (voucher) {
    const fresh = findVoucher(voucher.code);
    const problem = voucherProblem(fresh, bill.subtotal, now());
    if (problem) throw new ApiError(409, problem.code, `${problem.message} Vui lòng gỡ mã và thanh toán lại.`);
  }

  let change = null;
  let given = null;
  if (method === 'CASH') {
    given = Number(cashGiven);
    if (!Number.isFinite(given) || given <= 0) throw new ApiError(400, 'CASH_REQUIRED', 'Vui lòng nhập số tiền khách đưa.');
    change = changeOf(bill.total, given);
    if (change === null) {
      throw new ApiError(400, 'CASH_NOT_ENOUGH', `Tiền khách đưa (${formatMoney(given)}) thấp hơn tổng thanh toán (${formatMoney(bill.total)}).`);
    }
  }

  const at = now().toISOString();
  const invoice = {
    no: nextInvoiceNo(at),
    orderId: order.id,
    orderCode: order.code,
    orderType: order.type,
    place: placeOf(order),
    items: activeItems(order.items).map(({ name, qty, price }) => ({ name, qty, price })),
    ...bill,
    voucher: voucher ? { code: voucher.code, name: voucher.name } : null,
    method,
    cashGiven: given,
    change,
    qrRef: qrRef ?? null,
    paidAt: at,
    cashier: { id: actor.id, name: isCustomer(actor) ? `Khách tự thanh toán · ${actor.fullName ?? ''}`.trim() : actor.fullName ?? actor.id },
    ownerId: order.ownerId ?? null,
    earlyApproval: approval,
  };
  mockStore.set(INVOICES_KEY, [invoice, ...invoicesNow()]);
  if (voucher) mockStore.set(VOUCHERS_KEY, allVouchersNow().map((v) => (v.code === voucher.code ? { ...v, used: v.used + 1 } : v)));
  const rest = { ...drafts() };
  delete rest[order.id];
  mockStore.set(DRAFTS_KEY, rest);
  const paid = { ...order, status: 'PAID', paymentStatus: 'PAID', paidAt: at, paidBy: invoice.cashier, invoiceNo: invoice.no, earlyApproval: approval };
  writePlaced(readPlaced().map((o) => (o.id === order.id ? paid : o)));
  if (order.type === 'DINE_IN' && order.table && findTableNow(order.table)) patchTableNow(order.table, { status: 'CLEANING', guests: 0 });
  logAction(actor, 'PAYMENT', `Thanh toán đơn ${order.code} · ${invoice.no} · ${method === 'CASH' ? 'Tiền mặt' : 'QR'} · ${formatMoney(invoice.total)}${approval ? ` · Duyệt sớm: ${approval.reason}` : ''}`);
  return { invoice, order: paid };
}

/**
 * Thanh toán có khóa theo đơn giữa các tab/phiên (Web Locks, như nhận phiếu bếp) — hai phiên cùng thanh toán
 * một đơn: chỉ một phiên thành công, phiên kia nhận 409 (TC-PAY-23, BR-10).
 */
export async function payOrder(orderId, payload, actor) {
  if (isRealApi()) return realPayments.pay(orderId, payload, actor); /* 2B */
  await mockRequest(() => null, { delay: 300 });
  const locks = typeof navigator !== 'undefined' ? navigator.locks : undefined;
  if (!locks) return payNow(orderId, payload, actor);
  return locks.request(`nep-pay-${orderId}`, { ifAvailable: true }, async (lock) => {
    if (!lock) {
      const code = findOrder(orderId)?.code ?? '';
      throw new ApiError(409, 'PAYMENT_IN_PROGRESS', `Đơn ${code} đang được thanh toán ở phiên khác. Vui lòng chờ rồi kiểm tra lại.`);
    }
    // Giữ khóa thêm một nhịp để phiên gửi cùng lúc chắc chắn thấy khóa đang bận.
    await new Promise((r) => setTimeout(r, 50));
    return payNow(orderId, payload, actor);
  });
}

/* ===== QR mô phỏng ===== */
const qrList = () => mockStore.get(QR_KEY, []);
const saveQr = (rec) => mockStore.set(QR_KEY, [rec, ...qrList().filter((q) => q.ref !== rec.ref)]);

/** Sinh mã QR mô phỏng gắn đúng số tiền và mã đơn; trạng thái chờ giao dịch (TC-PAY-14). */
export function createQrPayment(orderId, actor) {
  if (isRealApi()) return Promise.reject(notOnBackend('Thanh toán QR')); /* 2B */
  return mockRequest(() => {
    requirePayer(actor, findOrder(orderId));
    const order = mustOrder(orderId);
    assertPayable(order);
    const { bill } = billOfNow(order);
    const at = now();
    const ref = `QR${order.code.replace(/\W/g, '')}-${Date.now().toString(36).toUpperCase()}`;
    const rec = {
      ref,
      orderId,
      orderCode: order.code,
      amount: bill.total,
      payload: `NEP|DON:${order.code}|TIEN:${bill.total}|REF:${ref}`,
      status: 'PENDING',
      createdAt: at.toISOString(),
      expiresAt: new Date(at.getTime() + QR_TTL_MINUTES * 60000).toISOString(),
    };
    saveQr(rec);
    return rec;
  });
}

/**
 * Kết quả giao dịch QR mô phỏng (nút giả lập trên màn hình): SUCCESS -> thanh toán như tiền mặt nhưng phương thức QR;
 * FAILED / EXPIRED -> báo lỗi, đơn giữ nguyên chưa thanh toán, chọn lại phương thức (TC-PAY-15, TC-PAY-16).
 */
export async function resolveQrPayment(ref, outcome, actor, { earlyApproval } = {}) {
  if (isRealApi()) return Promise.reject(notOnBackend('Thanh toán QR')); /* 2B */
  await mockRequest(() => null);
  {
    const rec = qrList().find((q) => q.ref === ref);
    if (!rec) throw new ApiError(404, 'QR_NOT_FOUND', 'Không tìm thấy giao dịch QR.');
    requirePayer(actor, findOrder(rec.orderId));
    if (rec.status !== 'PENDING') throw new ApiError(409, 'QR_CLOSED', `Giao dịch ${ref} đã kết thúc (${rec.status}). Vui lòng tạo mã mới.`);
    if (outcome === 'SUCCESS') {
      const { bill } = billOfNow(mustOrder(rec.orderId));
      if (bill.total !== rec.amount) {
        saveQr({ ...rec, status: 'FAILED', reason: 'Số tiền đơn đã thay đổi' });
        throw new ApiError(409, 'QR_AMOUNT_CHANGED', 'Tổng tiền đơn đã thay đổi sau khi tạo mã. Vui lòng tạo mã QR mới.');
      }
      const res = await payOrder(rec.orderId, { method: 'QR', qrRef: ref, earlyApproval }, actor);
      saveQr({ ...rec, status: 'SUCCESS', resolvedAt: now().toISOString() });
      return res;
    }
    const status = outcome === 'EXPIRED' ? 'EXPIRED' : 'FAILED';
    saveQr({ ...rec, status, resolvedAt: now().toISOString() });
    throw new ApiError(
      409,
      status === 'EXPIRED' ? 'QR_EXPIRED' : 'QR_FAILED',
      status === 'EXPIRED'
        ? `Mã QR cho đơn ${rec.orderCode} đã hết hạn. Đơn vẫn chưa thanh toán — chọn lại tiền mặt hoặc tạo mã QR mới.`
        : `Giao dịch QR cho đơn ${rec.orderCode} thất bại. Đơn vẫn chưa thanh toán — chọn lại tiền mặt hoặc tạo mã QR mới.`,
    );
  }
}

/* ===== Hàng chờ thanh toán ===== */

/** Đơn chưa thanh toán (tại bàn và mang đi) kèm tổng cần thu; và các hóa đơn đã lập. */
export function getPaymentBoard(actor) {
  if (isRealApi()) return realPayments.getPaymentBoard(); /* 2B */
  return mockRequest(() => {
    requireStaff(actor);
    const open = readPlaced()
      .filter((o) => !CLOSED.includes(o.status))
      .map((o) => {
        const { bill, unserved } = billOfNow(o);
        return {
          id: o.id,
          code: o.code,
          type: o.type,
          place: placeOf(o),
          table: o.table,
          tableStatus: o.table ? findTableNow(o.table)?.status ?? null : null,
          status: o.status,
          createdAt: o.createdAt,
          total: bill.total,
          unservedPortions: unserved.reduce((s, i) => s + i.qty, 0),
        };
      });
    return { open, invoices: invoicesNow().slice().sort(newestFirst) };
  });
}

/** Trạng thái thanh toán của đơn với khách: có trả online được không, hóa đơn (nếu đã trả). Đơn lịch sử chỉ xem. */
export function getMyPayState(orderId, actor) {
  if (isRealApi()) return realPayments.getMyPayState(orderId); /* v3: GET /orders/:id (khách chưa tự ghi nhận được) */
  return mockRequest(() => {
    const order = findOrder(orderId);
    if (!order) return { payable: false, invoiceNo: null };
    requirePayer(actor, order);
    return { payable: !CLOSED.includes(order.status), invoiceNo: order.invoiceNo ?? null, total: billOfNow(order).bill.total };
  });
}

/* ===== Khách tại bàn: chuyển khoản bằng mã QR (ý kiến tester 3) =====
 * Thật: POST /public/table-session/pay-qr -> GET /public/table-session/payments/:id (con_lai_giay, trang_thai);
 *       POST /public/table-session/request-payment (gọi nhân viên). Nhân viên xác nhận ở màn thanh toán.
 * Mô phỏng: cùng hình dạng { paymentId, amount, reference, status, expiresAt, secondsLeft }; đơn được nhân viên thu tiền -> SUCCESS. */
const tableOpenOrder = (tableId) => readPlaced().find((o) => o.type === 'DINE_IN' && o.table === tableId && !CLOSED.includes(o.status)) ?? null;
const secondsTo = (iso) => Math.max(0, Math.round((new Date(iso) - now()) / 1000));
function tableQrView(rec) {
  const order = findOrder(rec.orderId);
  let status = rec.status === 'SUCCESS' || order?.status === 'PAID' ? 'SUCCESS' : rec.status;
  if (status === 'PENDING' && secondsTo(rec.expiresAt) === 0) status = 'FAILED';
  return { paymentId: rec.ref, orderId: rec.orderId, orderCode: rec.orderCode, amount: rec.amount, reference: rec.payload, status, expiresAt: rec.expiresAt, secondsLeft: status === 'PENDING' ? secondsTo(rec.expiresAt) : 0 };
}

export function startTableQrPayment(tableId) {
  if (isRealApi()) return realPayments.requestTablePayment(tableId);
  return mockRequest(() => {
    const order = tableOpenOrder(tableId);
    if (!order) throw new ApiError(404, 'ORDER_NOT_FOUND', 'Bàn chưa có đơn cần thanh toán.');
    assertPayable(order);
    const { bill } = billOfNow(order);
    // Đang có mã còn hạn đúng số tiền: dùng lại (giống backend).
    const live = qrList().find((q) => q.orderId === order.id && q.status === 'PENDING' && secondsTo(q.expiresAt) > 0 && q.amount === bill.total);
    if (live) return tableQrView(live);
    const at = now();
    const ref = `QR${order.code.replace(/\W/g, '')}-${Date.now().toString(36).toUpperCase()}`;
    const rec = { ref, orderId: order.id, orderCode: order.code, amount: bill.total, payload: `NEP|DON:${order.code}|TIEN:${bill.total}|REF:${ref}`, status: 'PENDING', createdAt: at.toISOString(), expiresAt: new Date(at.getTime() + QR_TTL_MINUTES * 60000).toISOString() };
    saveQr(rec);
    return tableQrView(rec);
  });
}

export function getTableQrPayment(tableId, paymentId) {
  if (isRealApi()) return realPayments.getTablePayment(tableId, paymentId);
  return mockRequest(() => {
    const rec = qrList().find((q) => q.ref === paymentId);
    if (!rec) throw new ApiError(404, 'QR_NOT_FOUND', 'Không tìm thấy giao dịch.');
    return tableQrView(rec);
  }, { delay: 0 });
}

/** Khách đã đăng nhập thanh toán đơn mang đi của mình bằng QR chuyển khoản (chỉ chế độ backend thật; backend v6.5). */
export function startOrderQrPayment(orderId) {
  if (isRealApi()) return realPayments.requestOrderPayment(orderId);
  return Promise.reject(notOnBackend('Thanh toán QR đơn mang đi'));
}
export function getOrderQrPayment(orderId, paymentId) {
  if (isRealApi()) return realPayments.getOrderPayment(orderId, paymentId);
  return Promise.reject(notOnBackend('Thanh toán QR đơn mang đi'));
}

export function callStaffToPay(tableId) {
  if (isRealApi()) return realPayments.requestStaffPayment(tableId);
  return mockRequest(() => {
    const t = findTableNow(tableId);
    notify('SERVER', `Khách ${t?.name ?? `bàn ${tableId}`} yêu cầu thanh toán.`, { tableId });
    return { ok: true };
  });
}
