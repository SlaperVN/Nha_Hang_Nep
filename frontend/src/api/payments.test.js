import { beforeEach, describe, expect, it } from 'vitest';
import {
  getBill,
  applyVoucher,
  removeVoucher,
  payOrder,
  getVouchers,
  getInvoices,
  getInvoice,
  createQrPayment,
  resolveQrPayment,
  getPaymentBoard,
} from './payments.js';
import { readPlaced, writePlaced, deriveOrderStatus } from './orders.js';
import { findTableNow } from './tables.js';
import { mergeTables, getTableBoard } from './tableOps.js';
import { formatDateTime, formatMoney } from '../utils/format.js';

const SERVER = { id: 'u-phucvu01', fullName: 'Trần Minh Khang', role: 'SERVER' };
const MANAGER = { id: 'u-quanly01', fullName: 'Phạm Thu Hà', role: 'MANAGER' };
const COOK = { id: 'u-daubep01', fullName: 'Lê Hoàng Nam', role: 'KITCHEN' };
const CUSTOMER = { id: 'u-khach01', fullName: 'Nguyễn Linh An', role: 'CUSTOMER' };
const EARLY = { confirmed: true, reason: 'Khách cần về sớm' };

async function errorOf(promise) {
  try {
    await promise;
  } catch (e) {
    return e;
  }
  throw new Error('Mong đợi có lỗi');
}

let seq = 0;
/** Đơn tại bàn dựng sẵn với giá chính xác (để kiểm tra số tiền đúng như test case). */
function makeOrder(lines, { table = 'A01', type = 'DINE_IN' } = {}) {
  seq += 1;
  const id = `o-test-${seq}`;
  const order = {
    id,
    code: `#T${seq}`,
    ownerId: null,
    type,
    table: type === 'DINE_IN' ? table : null,
    customer: type === 'TAKEAWAY' ? { name: 'Lan' } : null,
    createdAt: '2026-10-28T19:00:00+07:00',
    status: 'NEW',
    paymentStatus: 'UNPAID',
    batches: [{ no: 1, at: '2026-10-28T19:00:00+07:00', source: 'STAFF', note: '' }],
    items: lines.map(([price, qty, status = 'SERVED'], i) => ({ id: `${id}-${i + 1}`, dishId: 'm-x', name: `Món ${i + 1}`, price, qty, status, batch: 1 })),
  };
  order.status = deriveOrderStatus(order);
  writePlaced([order, ...readPlaced()]);
  return order;
}

const cash = (orderId, given, actor = SERVER, extra = {}) => payOrder(orderId, { method: 'CASH', cashGiven: given, ...extra }, actor);

beforeEach(() => localStorage.clear());

describe('Chức năng ADMIN-03 · Hóa đơn tạm tính và voucher', () => {
  it('[PAY-01] hóa đơn tạm tính 200.000đ: phí dịch vụ 10.000đ, VAT 16.800đ, tổng 226.800đ; món hủy không tính', async () => {
    const o = makeOrder([[100000, 2], [50000, 1, 'CANCELLED']]);
    const { bill, place } = await getBill(o.id, SERVER);
    expect(bill).toMatchObject({ subtotal: 200000, serviceFee: 10000, vat: 16800, total: 226800 });
    expect(place).toBe('Bàn A01');
  });

  it('[PAY-02] áp mã NEP10 cho đơn 200.000đ: giảm 20.000đ', async () => {
    const o = makeOrder([[200000, 1]]);
    const { bill, voucher } = await applyVoucher(o.id, 'nep10', SERVER);
    expect(voucher.code).toBe('NEP10');
    expect(bill.discount).toBe(20000);
    expect(bill.subtotal - bill.discount).toBe(180000);
  });

  it('[PAY-03] voucher cố định 20.000đ rồi 500.000đ: giảm 20.000đ; tối đa bằng 200.000đ', async () => {
    const o = makeOrder([[200000, 1]]);
    expect((await applyVoucher(o.id, 'GIAM20K', SERVER)).bill.discount).toBe(20000);
    await removeVoucher(o.id, SERVER);
    const big = await applyVoucher(o.id, 'GIAM500K', SERVER);
    expect(big.bill).toMatchObject({ discount: 200000, total: 0 });
  });

  it('[PAY-04] [PAY-05] [PAY-09] mã hết hạn, chưa hiệu lực, không tồn tại: báo lỗi, không giảm', async () => {
    const o = makeOrder([[200000, 1]]);
    const cases = [
      ['THANG9', 'VOUCHER_EXPIRED', 'Mã THANG9 đã hết hạn.'],
      ['TET2027', 'VOUCHER_NOT_STARTED', 'Mã TET2027 chưa có hiệu lực.'],
      ['ABCXYZ', 'VOUCHER_NOT_FOUND', 'Mã ABCXYZ không hợp lệ.'],
    ];
    for (const [code, err, msg] of cases) {
      const e = await errorOf(applyVoucher(o.id, code, SERVER));
      expect([e.status, e.code, e.message]).toEqual([400, err, msg]);
    }
    expect((await getBill(o.id, SERVER)).bill.discount).toBe(0);
  });

  it('[PAY-06] voucher 100 lượt: đã dùng 99 vẫn áp được; sau khi thanh toán (100/100) bị từ chối', async () => {
    const a = makeOrder([[200000, 1]]);
    await applyVoucher(a.id, 'CONMOTLUOT', SERVER);
    await cash(a.id, 1000000);
    const v = (await getVouchers()).find((x) => x.code === 'CONMOTLUOT');
    expect(v).toMatchObject({ used: 100, state: 'USED_UP', remaining: 0 });
    const b = makeOrder([[200000, 1]], { table: 'B05' });
    const e = await errorOf(applyVoucher(b.id, 'CONMOTLUOT', SERVER));
    expect(e.code).toBe('VOUCHER_USED_UP');
    expect((await errorOf(applyVoucher(b.id, 'HETLUOT', SERVER))).code).toBe('VOUCHER_USED_UP');
  });

  it('[PAY-07] đơn tối thiểu 300.000đ: 299.999đ bị từ chối, 300.000đ áp dụng được', async () => {
    const low = makeOrder([[299999, 1]]);
    const e = await errorOf(applyVoucher(low.id, 'TOITHIEU300', SERVER));
    expect(e.code).toBe('VOUCHER_MIN_ORDER');
    const ok = makeOrder([[300000, 1]], { table: 'B05' });
    expect((await applyVoucher(ok.id, 'TOITHIEU300', SERVER)).bill.discount).toBe(45000);
  });

  it('[PAY-08] voucher 50% tối đa 30.000đ cho đơn 200.000đ: giảm đúng 30.000đ', async () => {
    const o = makeOrder([[200000, 1]]);
    expect((await applyVoucher(o.id, 'SINHNHAT50', SERVER)).bill.discount).toBe(30000);
  });

  it('[PAY-10] mỗi order chỉ một voucher: mã thứ hai bị từ chối, tổng chỉ giảm theo mã đầu; gỡ rồi áp mã khác được', async () => {
    const o = makeOrder([[200000, 1]]);
    await applyVoucher(o.id, 'NEP10', SERVER);
    const e = await errorOf(applyVoucher(o.id, 'GIAM20K', SERVER));
    expect([e.status, e.code]).toEqual([409, 'VOUCHER_ALREADY_APPLIED']);
    expect(e.message).toMatch(/Đơn đã áp mã NEP10/);
    expect((await getBill(o.id, SERVER)).bill.discount).toBe(20000);
    await removeVoucher(o.id, SERVER);
    expect((await applyVoucher(o.id, 'GIAM20K', SERVER)).bill.discount).toBe(20000);
    expect((await getBill(o.id, SERVER)).voucher.code).toBe('GIAM20K');
  });

  it('[PAY-22] danh sách voucher: chỉ hiện mã còn hạn, còn lượt, kèm điều kiện', async () => {
    const valid = await getVouchers({ onlyValid: true });
    const codes = valid.map((x) => x.code);
    expect(codes).toEqual(expect.arrayContaining(['NEP10', 'GIAM20K', 'SINHNHAT50', 'TOITHIEU300', 'CONMOTLUOT']));
    for (const bad of ['HETLUOT', 'THANG9', 'TET2027']) expect(codes).not.toContain(bad);
    const all = await getVouchers();
    expect(Object.fromEntries(all.map((x) => [x.code, x.state]))).toMatchObject({ HETLUOT: 'USED_UP', THANG9: 'EXPIRED', TET2027: 'NOT_STARTED', NEP10: 'VALID' });
    expect(valid.find((x) => x.code === 'TOITHIEU300')).toMatchObject({ minOrder: 300000, remaining: 95 });
  });
});

describe('Chức năng ADMIN-03 · Thanh toán', () => {
  it('[PAY-11] tiền mặt đủ tiền: order Đã thanh toán, có hóa đơn', async () => {
    const o = makeOrder([[100000, 2]]);
    const { invoice, order } = await cash(o.id, 226800);
    expect(order).toMatchObject({ status: 'PAID', paymentStatus: 'PAID', invoiceNo: invoice.no });
    expect(invoice).toMatchObject({ method: 'CASH', total: 226800, cashGiven: 226800, change: 0, orderCode: o.code, cashier: { name: 'Trần Minh Khang' } });
    expect((await getInvoice(invoice.no)).items).toEqual([{ name: 'Món 1', qty: 2, price: 100000 }]);
  });

  it('[PAY-12] tiền khách đưa thấp hơn tổng bị từ chối (400), order vẫn chưa thanh toán', async () => {
    const o = makeOrder([[100000, 2]]);
    const e = await errorOf(cash(o.id, 200000));
    expect([e.status, e.code]).toEqual([400, 'CASH_NOT_ENOUGH']);
    expect(e.message).toBe('Tiền khách đưa (200.000đ) thấp hơn tổng thanh toán (226.800đ).');
    expect((await getBill(o.id, SERVER)).order.status).not.toBe('PAID');
  });

  it('[PAY-13] tiền thừa: đưa 500.000đ cho tổng 226.800đ thừa 273.200đ', async () => {
    const o = makeOrder([[100000, 2]]);
    expect((await cash(o.id, 500000)).invoice.change).toBe(273200);
  });

  it('[PAY-17] thanh toán lại order đã thanh toán bị từ chối (409, BR-07)', async () => {
    const o = makeOrder([[100000, 2]]);
    await cash(o.id, 300000);
    const e = await errorOf(cash(o.id, 300000));
    expect([e.status, e.code]).toEqual([409, 'ALREADY_PAID']);
    expect((await errorOf(payOrder('o-k037', { method: 'CASH', cashGiven: 1000000 }, SERVER))).code).toBe('ALREADY_PAID');
    expect((await errorOf(applyVoucher(o.id, 'NEP10', SERVER))).code).toBe('ALREADY_PAID');
  });

  it('[PAY-18] mỗi order một hóa đơn, số hóa đơn duy nhất', async () => {
    const a = makeOrder([[100000, 1]]);
    const b = makeOrder([[150000, 1]], { table: 'B05' });
    const ia = (await cash(a.id, 200000)).invoice;
    const ib = (await cash(b.id, 200000)).invoice;
    expect(ia.no).not.toBe(ib.no);
    expect([ia.no, ib.no]).toEqual(['HD20261028-0002', 'HD20261028-0003']);
    const list = await getInvoices();
    // Mới nhất trước, so theo thời điểm (hóa đơn mẫu lưu "+07:00", hóa đơn mới lưu "Z").
    expect(list.map((i) => i.no)).toEqual(['HD20261028-0003', 'HD20261028-0002', 'HD20261028-0001']);
    const nos = list.map((i) => i.no);
    expect(new Set(nos).size).toBe(nos.length);
    for (const id of [a.id, b.id, 'o-k037']) expect(list.filter((i) => i.orderId === id)).toHaveLength(1);
  });

  it('[PAY-20] thanh toán order tại bàn: bàn chuyển Đang dọn, không còn Đang phục vụ (BR-08); đơn mang đi không đụng bàn', async () => {
    const o = makeOrder([[100000, 2]], { table: 'A01' });
    await cash(o.id, 300000);
    expect(findTableNow('A01').status).toBe('CLEANING');
    expect((await getTableBoard()).find((t) => t.id === 'A01').order).toBeNull();
    const before = JSON.stringify((await getTableBoard()).map((t) => t.status));
    const take = makeOrder([[100000, 1]], { type: 'TAKEAWAY' });
    await cash(take.id, 200000);
    expect(JSON.stringify((await getTableBoard()).map((t) => t.status))).toBe(before);
  });

  it('[PAY-21] còn món chưa phục vụ: cảnh báo, Phục vụ không thanh toán được; chỉ tiếp tục khi Quản lý duyệt (BR-15)', async () => {
    const o = makeOrder([[100000, 1], [100000, 1, 'COOKING']]);
    const e = await errorOf(cash(o.id, 300000));
    expect([e.status, e.code]).toEqual([409, 'NOT_ALL_SERVED']);
    expect(e.message).toMatch(/còn 1 phần chưa phục vụ/);
    expect((await errorOf(cash(o.id, 300000, MANAGER))).code).toBe('NOT_ALL_SERVED');
    expect((await errorOf(cash(o.id, 300000, MANAGER, { earlyApproval: { confirmed: true, reason: ' ' } }))).code).toBe('REASON_REQUIRED');
    const { invoice } = await cash(o.id, 300000, MANAGER, { earlyApproval: EARLY });
    expect(invoice.earlyApproval).toEqual({ by: 'Phạm Thu Hà', reason: 'Khách cần về sớm', unservedPortions: 1 });
  });

  it('[PAY-23] hai phiên cùng thanh toán một order: chỉ một phiên thành công', async () => {
    const o = makeOrder([[100000, 2]]);
    const results = await Promise.allSettled([cash(o.id, 300000), cash(o.id, 300000, MANAGER)]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const failed = results.find((r) => r.status === 'rejected').reason;
    expect(['ALREADY_PAID', 'PAYMENT_IN_PROGRESS']).toContain(failed.code);
    expect((await getInvoices()).filter((i) => i.orderId === o.id)).toHaveLength(1);
  });

  it('Đầu bếp và người chưa đăng nhập không gọi được thanh toán (403); khách với đơn không phải của mình: 404 (từ 3C)', async () => {
    const o = makeOrder([[100000, 2]]);
    for (const p of [getBill(o.id, CUSTOMER), cash(o.id, 300000, CUSTOMER), applyVoucher(o.id, 'NEP10', CUSTOMER)]) {
      expect((await errorOf(p)).status).toBe(404);
    }
    for (const actor of [COOK, null]) {
      expect((await errorOf(getBill(o.id, actor))).status).toBe(403);
      expect((await errorOf(cash(o.id, 300000, actor))).status).toBe(403);
      expect((await errorOf(applyVoucher(o.id, 'NEP10', actor))).status).toBe(403);
    }
  });

  it('hóa đơn có voucher: ghi mã, trừ lượt; tổng khớp công thức', async () => {
    const o = makeOrder([[200000, 1]]);
    await applyVoucher(o.id, 'NEP10', SERVER);
    const { invoice } = await cash(o.id, 500000);
    expect(invoice).toMatchObject({ discount: 20000, serviceFee: 9000, vat: 15120, total: 204120, voucher: { code: 'NEP10' } });
    expect((await getVouchers()).find((x) => x.code === 'NEP10').used).toBe(38);
    expect((await getBill(o.id, SERVER)).invoice.no).toBe(invoice.no);
  });

  it('đơn sau gộp bàn: hóa đơn gồm món của cả hai bàn, món hủy không tính', async () => {
    await mergeTables('B06', 'B01', SERVER);
    const { bill } = await getBill('o-k048', SERVER);
    expect(bill.subtotal).toBe(850000 + 396000);
  });

  it('[NFR-11] hóa đơn: tiền dạng 226.800đ, ngày giờ dd/MM/yyyy HH:mm theo GMT+7', async () => {
    const o = makeOrder([[100000, 2]]);
    const { invoice } = await cash(o.id, 226800);
    expect(formatMoney(invoice.total)).toBe('226.800đ');
    expect(formatDateTime(invoice.paidAt)).toBe('28/10/2026 19:30');
    const seed = await getInvoice('HD20261028-0001');
    expect(formatDateTime(seed.paidAt)).toBe('28/10/2026 18:55');
  });
});

describe('Thanh toán QR mô phỏng', () => {
  it('[PAY-14] sinh mã QR gắn đúng số tiền và mã đơn, trạng thái chờ', async () => {
    const o = makeOrder([[100000, 2]]);
    const qr = await createQrPayment(o.id, SERVER);
    expect(qr).toMatchObject({ amount: 226800, orderCode: o.code, status: 'PENDING' });
    expect(qr.payload).toBe(`NEP|DON:${o.code}|TIEN:226800|REF:${qr.ref}`);
  });

  it('[PAY-15] QR thành công: order Đã thanh toán, có hóa đơn, bàn Đang dọn', async () => {
    const o = makeOrder([[100000, 2]], { table: 'A01' });
    const qr = await createQrPayment(o.id, SERVER);
    const { invoice, order } = await resolveQrPayment(qr.ref, 'SUCCESS', SERVER);
    expect(order.status).toBe('PAID');
    expect(invoice).toMatchObject({ method: 'QR', qrRef: qr.ref, total: 226800 });
    expect(findTableNow('A01').status).toBe('CLEANING');
  });

  it('[PAY-16] QR thất bại hoặc hết hạn: báo lỗi, order giữ nguyên, chọn lại tiền mặt được', async () => {
    const o = makeOrder([[100000, 2]]);
    const q1 = await createQrPayment(o.id, SERVER);
    expect((await errorOf(resolveQrPayment(q1.ref, 'FAILED', SERVER))).code).toBe('QR_FAILED');
    const q2 = await createQrPayment(o.id, SERVER);
    const e = await errorOf(resolveQrPayment(q2.ref, 'EXPIRED', SERVER));
    expect(e.code).toBe('QR_EXPIRED');
    expect(e.message).toMatch(/Đơn vẫn chưa thanh toán/);
    expect((await errorOf(resolveQrPayment(q2.ref, 'SUCCESS', SERVER))).code).toBe('QR_CLOSED');
    expect((await getBill(o.id, SERVER)).order.status).not.toBe('PAID');
    expect((await cash(o.id, 226800)).order.status).toBe('PAID');
  });
});

describe('Hàng chờ thanh toán', () => {
  it('liệt kê đơn chưa thanh toán (tại bàn và mang đi) kèm tổng cần thu; hóa đơn đã lập', async () => {
    const { open, invoices } = await getPaymentBoard(SERVER);
    expect(open.map((o) => o.code)).toEqual(expect.arrayContaining(['#039', '#041', '#M12']));
    expect(open.some((o) => o.code === '#037')).toBe(false);
    expect(open.find((o) => o.code === '#039')).toMatchObject({ place: 'Bàn A02', tableStatus: 'WAITING_PAYMENT' });
    expect(invoices.map((i) => i.no)).toEqual(['HD20261028-0001']);
  });
});

