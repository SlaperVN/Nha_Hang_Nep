import { describe, expect, it } from 'vitest';
import { computeBill, discountOf, voucherProblem, changeOf, parseVnd, roundVnd, subtotalOf } from './billing.js';
import { formatMoney } from './format.js';

const RATES = { serviceRate: 0.05, vatRate: 0.08 };
const AT = '2026-10-28T19:30:00+07:00';
const item = (price, qty, status = 'SERVED') => ({ price, qty, status });
const v = (over) => ({
  code: 'X',
  type: 'PERCENT',
  value: 10,
  maxDiscount: null,
  minOrder: 0,
  startAt: '2026-10-01T00:00:00+07:00',
  endAt: '2026-12-31T23:59:00+07:00',
  usageLimit: 100,
  used: 0,
  ...over,
});

describe('Công thức hóa đơn BR-13', () => {
  it('[PAY-01] tiền món 200.000đ, phí dịch vụ 5%, VAT 8%: 10.000đ, 16.800đ, tổng 226.800đ', () => {
    const bill = computeBill([item(100000, 2)], RATES);
    expect(bill).toMatchObject({ subtotal: 200000, discount: 0, serviceFee: 10000, vat: 16800, total: 226800 });
    expect(formatMoney(bill.total)).toBe('226.800đ');
  });

  it('[PAY-01] món đã hủy 50.000đ không tính vào tiền', () => {
    const bill = computeBill([item(100000, 2), item(50000, 1, 'CANCELLED')], RATES);
    expect(bill).toMatchObject({ subtotal: 200000, total: 226800, portions: 2 });
    expect(subtotalOf([item(50000, 1, 'CANCELLED')])).toBe(0);
  });

  it('[PAY-02] voucher 10% cho đơn 200.000đ: giảm 20.000đ, còn 180.000đ trước phí và VAT', () => {
    const bill = computeBill([item(200000, 1)], { ...RATES, voucher: v({ value: 10 }) });
    expect(bill.discount).toBe(20000);
    expect(bill.subtotal - bill.discount).toBe(180000);
    // Phí DV tính trên (Tạm tính − Giảm giá); VAT tính trên (Tạm tính − Giảm giá + Phí DV).
    expect(bill).toMatchObject({ serviceFee: 9000, vat: 15120, total: 204120 });
  });

  it('[PAY-03] voucher cố định 20.000đ giảm đúng 20.000đ; 500.000đ chỉ giảm tối đa bằng tạm tính, không âm', () => {
    expect(computeBill([item(200000, 1)], { ...RATES, voucher: v({ type: 'FIXED', value: 20000 }) }).discount).toBe(20000);
    const big = computeBill([item(200000, 1)], { ...RATES, voucher: v({ type: 'FIXED', value: 500000 }) });
    expect(big).toMatchObject({ discount: 200000, serviceFee: 0, vat: 0, total: 0 });
  });

  it('[PAY-08] voucher 50% tối đa 30.000đ cho đơn 200.000đ: giảm đúng 30.000đ', () => {
    expect(discountOf(v({ value: 50, maxDiscount: 30000 }), 200000)).toBe(30000);
  });

  it('làm tròn đến đồng ở một chỗ (roundVnd); các dòng luôn cộng đúng bằng tổng', () => {
    const bill = computeBill([item(123456, 1)], RATES);
    expect(bill).toMatchObject({ subtotal: 123456, serviceFee: 6173, vat: 10370 });
    expect(bill.total).toBe(bill.subtotal - bill.discount + bill.serviceFee + bill.vat);
    const pct = computeBill([item(99999, 1)], { ...RATES, voucher: v({ value: 15 }) });
    expect(pct.discount).toBe(15000); // 14.999,85 -> 15.000
    expect(pct.total).toBe(pct.subtotal - pct.discount + pct.serviceFee + pct.vat);
    expect(roundVnd(0.5)).toBe(1);
    expect(roundVnd(1.005 * 1000)).toBe(1005);
    for (const n of [1, 7, 33, 999, 12345, 98765]) {
      const b = computeBill([item(n, 3)], { ...RATES, voucher: v({ value: 7 }) });
      expect(Number.isInteger(b.total) && Number.isInteger(b.vat) && Number.isInteger(b.serviceFee)).toBe(true);
      expect(b.total).toBe(b.subtotal - b.discount + b.serviceFee + b.vat);
    }
  });

  it('đơn sau gộp bàn: tạm tính bằng tổng món chưa hủy của cả hai đơn', () => {
    const a = [item(198000, 2, 'COOKING'), item(68000, 1, 'CANCELLED')];
    const b = [item(128000, 2, 'NEW'), item(198000, 3, 'NEW')];
    const merged = computeBill([...a, ...b], RATES);
    expect(merged.subtotal).toBe(396000 + 850000);
    expect(merged.total).toBe(merged.subtotal + merged.serviceFee + merged.vat);
  });
});

describe('Điều kiện voucher BR-14', () => {
  it('[PAY-04] voucher hết hạn bị từ chối', () => {
    expect(voucherProblem(v({ code: 'CU', endAt: '2026-09-30T23:59:00+07:00' }), 200000, AT)).toEqual({ code: 'VOUCHER_EXPIRED', message: 'Mã CU đã hết hạn.' });
  });

  it('[PAY-05] voucher chưa đến hạn bị từ chối', () => {
    expect(voucherProblem(v({ code: 'MOI', startAt: '2026-11-01T00:00:00+07:00' }), 200000, AT)).toEqual({
      code: 'VOUCHER_NOT_STARTED',
      message: 'Mã MOI chưa có hiệu lực.',
    });
  });

  it('[PAY-06] biên lượt dùng: đã dùng 99/100 còn dùng được, 100/100 bị từ chối', () => {
    expect(voucherProblem(v({ used: 99 }), 200000, AT)).toBeNull();
    expect(voucherProblem(v({ used: 100 }), 200000, AT).code).toBe('VOUCHER_USED_UP');
  });

  it('[PAY-07] biên đơn tối thiểu 300.000đ: 299.999đ bị từ chối, 300.000đ áp dụng được', () => {
    const p = voucherProblem(v({ code: 'MIN', minOrder: 300000 }), 299999, AT);
    expect(p).toEqual({ code: 'VOUCHER_MIN_ORDER', message: 'Mã MIN áp dụng cho đơn từ 300.000đ; đơn hiện có 299.999đ.' });
    expect(voucherProblem(v({ minOrder: 300000 }), 300000, AT)).toBeNull();
  });

  it('[PAY-09] mã không tồn tại: báo mã không hợp lệ, không giảm', () => {
    expect(voucherProblem(null, 200000, AT).code).toBe('VOUCHER_NOT_FOUND');
    expect(discountOf(null, 200000)).toBe(0);
  });
});

describe('Tiền mặt', () => {
  it('[PAY-12] khách đưa thiếu (200.000đ cho tổng 215.000đ) bị từ chối', () => {
    expect(changeOf(215000, 200000)).toBeNull();
    expect(changeOf(215000, 214999)).toBeNull();
  });

  it('[PAY-13] tiền thừa: đưa 500.000đ cho tổng 215.000đ thừa 285.000đ; đưa đúng thì 0đ', () => {
    expect(changeOf(215000, 500000)).toBe(285000);
    expect(changeOf(215000, 215000)).toBe(0);
  });

  it('đọc số tiền người dùng gõ', () => {
    expect(parseVnd('500.000đ')).toBe(500000);
    expect(parseVnd(' 215 000 ')).toBe(215000);
    expect(parseVnd('abc')).toBeNaN();
    expect(parseVnd('')).toBeNaN();
  });
});
