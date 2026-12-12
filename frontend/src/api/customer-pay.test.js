import { beforeEach, describe, expect, it } from 'vitest';
import { getBill, applyVoucher, createQrPayment, resolveQrPayment, payOrder, getInvoice, getMyPayState } from './payments.js';
import { placeTakeawayOrder, placeTableOrder, newIdempotencyKey } from './orders.js';
import { findTableNow } from './tables.js';

const ME = { id: 'u-khach01', fullName: 'Nguyễn Linh An', role: 'CUSTOMER' };
const OTHER = { id: 'u-khach-khac', fullName: 'Khách khác', role: 'CUSTOMER' };
const SERVER = { id: 'u-phucvu01', fullName: 'Trần Minh Khang', role: 'SERVER' };
const PICKUP = '2026-10-28T20:00:00+07:00';

async function errorOf(p) {
  try {
    await p;
  } catch (e) {
    return e;
  }
  throw new Error('Mong đợi có lỗi');
}

/** Đơn mang đi của khách: 1 cơm niêu 198.000đ -> tổng 224.532đ (phí 5%, VAT 8%). */
async function myTakeaway(owner = ME) {
  const { order } = await placeTakeawayOrder(
    { customer: { name: 'Lan', phone: '0912345678' }, pickupAt: PICKUP, items: [{ dishId: 'm-com-nieu', qty: 1 }] },
    { idempotencyKey: newIdempotencyKey(), userId: owner.id },
  );
  return order;
}

beforeEach(() => localStorage.clear());

describe('Khách tự thanh toán QR đơn của mình', () => {
  it('[PAY-14] khách tạo mã QR cho đơn của mình: đúng số tiền và mã đơn, trạng thái chờ', async () => {
    const o = await myTakeaway();
    const { bill } = await getBill(o.id, ME);
    expect(bill.total).toBe(224532);
    const qr = await createQrPayment(o.id, ME);
    expect(qr).toMatchObject({ amount: 224532, orderCode: o.code, status: 'PENDING' });
    expect(qr.payload).toContain(`DON:${o.code}|TIEN:224532`);
  });

  it('[PAY-14] khách khác không thấy và không trả được đơn (404); khách không trả tiền mặt', async () => {
    const o = await myTakeaway();
    for (const p of [getBill(o.id, OTHER), createQrPayment(o.id, OTHER), applyVoucher(o.id, 'NEP10', OTHER), getMyPayState(o.id, OTHER)]) {
      expect((await errorOf(p)).status).toBe(404);
    }
    expect((await errorOf(payOrder(o.id, { method: 'CASH', cashGiven: 500000 }, ME))).code).toBe('METHOD_NOT_ALLOWED');
  });

  it('[PAY-15] QR thành công: đơn Đã thanh toán, có hóa đơn của khách; đơn tại bàn thì bàn Đang dọn', async () => {
    const o = await myTakeaway();
    await applyVoucher(o.id, 'NEP10', ME);
    const qr = await createQrPayment(o.id, ME);
    const { invoice, order } = await resolveQrPayment(qr.ref, 'SUCCESS', ME);
    expect(order.status).toBe('PAID');
    expect(invoice).toMatchObject({ method: 'QR', ownerId: ME.id, discount: 19800, voucher: { code: 'NEP10' } });
    expect((await getMyPayState(o.id, ME)).invoiceNo).toBe(invoice.no);

    const { order: dine } = await placeTableOrder({ tableId: 'A05', items: [{ dishId: 'm-com-nieu', qty: 1 }] }, { idempotencyKey: newIdempotencyKey(), userId: ME.id });
    // Tại bàn: phải phục vụ đủ món trước (BR-15) — khách không duyệt sớm được.
    expect((await errorOf(createQrPayment(dine.id, ME).then((q) => resolveQrPayment(q.ref, 'SUCCESS', ME)))).code).toBe('NOT_ALL_SERVED');
    expect(findTableNow('A05').status).toBe('SERVING');
  });

  it('[PAY-16] QR thất bại / hết hạn: đơn giữ nguyên chưa thanh toán, tạo mã mới được', async () => {
    const o = await myTakeaway();
    const q1 = await createQrPayment(o.id, ME);
    expect((await errorOf(resolveQrPayment(q1.ref, 'FAILED', ME))).code).toBe('QR_FAILED');
    const q2 = await createQrPayment(o.id, ME);
    expect((await errorOf(resolveQrPayment(q2.ref, 'EXPIRED', ME))).code).toBe('QR_EXPIRED');
    expect((await getBill(o.id, ME)).order.status).not.toBe('PAID');
    const q3 = await createQrPayment(o.id, ME);
    expect((await resolveQrPayment(q3.ref, 'SUCCESS', ME)).order.status).toBe('PAID');
  });

  it('[PAY-19] khách chỉ xem hóa đơn của mình; hóa đơn đúng món, giảm giá, phí, VAT, tổng', async () => {
    const o = await myTakeaway();
    await applyVoucher(o.id, 'GIAM20K', ME);
    const qr = await createQrPayment(o.id, ME);
    const { invoice } = await resolveQrPayment(qr.ref, 'SUCCESS', ME);
    const mine = await getInvoice(invoice.no, ME);
    expect(mine).toMatchObject({ items: [{ name: 'Cơm niêu sườn nướng', qty: 1, price: 198000 }], subtotal: 198000, discount: 20000, serviceFee: 8900, vat: 14952, total: 201852 });
    expect((await errorOf(getInvoice(invoice.no, OTHER))).status).toBe(404);
    expect((await errorOf(getInvoice('HD20261028-0001', ME))).status).toBe(404);
  });

  it('khách và nhân viên cùng trả một đơn: chỉ một bên thành công; trả lại bị từ chối', async () => {
    const o = await myTakeaway();
    const qr = await createQrPayment(o.id, ME);
    const r = await Promise.allSettled([resolveQrPayment(qr.ref, 'SUCCESS', ME), payOrder(o.id, { method: 'CASH', cashGiven: 500000, earlyApproval: { confirmed: true, reason: 'x' } }, { ...SERVER, role: 'MANAGER' })]);
    expect(r.filter((x) => x.status === 'fulfilled')).toHaveLength(1);
    expect((await errorOf(createQrPayment(o.id, ME))).code).toBe('ALREADY_PAID');
  });
});
