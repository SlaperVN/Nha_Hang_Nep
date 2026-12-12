// Backend v6.6 (y kiến tester 4, 5, 7, 8): tên thông số dễ hiểu, thời gian chuẩn bị theo cấu hình, đơn mang đi quá hạn.
import { describe, expect, it } from 'vitest';
import { SETTING_LABELS, labelOf } from '../pages/manager/settingLabels.js';
import { isOrderOverdue } from '../utils/orderOverdue.js';
import { toOrder } from './real/adapters.js';
import { prepMinutes, MIN_PREP_MINUTES } from './clock.js';
import { takeawayForCustomer } from './staffTables.js';
import { getKitchenBoard } from './dashboard.js';

describe('Tên thông số cấu hình dễ hiểu', () => {
  it('mọi thông số của backend có tên tiếng Việt, mô tả và không lộ tên biến viết hoa', () => {
    for (const [key, l] of Object.entries(SETTING_LABELS)) {
      expect(l.name, key).toBeTruthy();
      expect(l.desc.length, key).toBeGreaterThan(15);
      expect(l.name, key).not.toMatch(/[A-Z]{3,}_[A-Z]/);
      expect(l.name, key).not.toMatch(/UC-\d+/);
    }
    expect(Object.keys(SETTING_LABELS)).toEqual(expect.arrayContaining(['NGUONG_CANH_BAO_VANG_PHUT', 'MON_MANG_DI_CHUAN_BI_PHUT', 'MON_MANG_DI_QUA_HAN_PHUT', 'COC_MOI_NGUOI']));
  });
  it('khóa lạ dùng mô tả của backend làm tên', () => {
    expect(labelOf('PHI_PHUC_VU', 'Phí phục vụ').name).toBe('Phí phục vụ');
    expect(labelOf('PHI_PHUC_VU', 'x').unknown).toBe(true);
  });
  it('thông số bật/tắt là kiểu toggle', () => {
    expect(SETTING_LABELS.PHUC_VU_GOI_MON_DAU.kind).toBe('toggle');
    expect(SETTING_LABELS.GIA_DA_BAO_GOM_VAT.kind).toBe('toggle');
  });
});

describe('Đơn mang đi quá hạn', () => {
  const base = { type: 'TAKEAWAY', status: 'NEW', pickupAt: '2026-10-28T19:00:00+07:00' }; // "bây giờ" mô phỏng 19:30
  it('quá giờ lấy hơn 30 phút (mô phỏng) -> quá hạn; chưa quá -> không', () => {
    expect(isOrderOverdue({ ...base, pickupAt: '2026-10-28T18:50:00+07:00' })).toBe(true);
    expect(isOrderOverdue(base)).toBe(false);
  });
  it('đơn đã phục vụ/hủy, đơn tại bàn, đơn không có giờ lấy: không quá hạn', () => {
    const late = '2026-10-28T10:00:00+07:00';
    expect(isOrderOverdue({ ...base, pickupAt: late, status: 'SERVED' })).toBe(false);
    expect(isOrderOverdue({ ...base, pickupAt: late, status: 'CANCELLED' })).toBe(false);
    expect(isOrderOverdue({ ...base, pickupAt: late, type: 'DINE_IN' })).toBe(false);
    expect(isOrderOverdue({ ...base, pickupAt: null })).toBe(false);
  });
  it('backend thật trả cờ qua_han -> dùng đúng cờ đó', () => {
    const row = { ma_don_hang: 7, ma_don_hang_hien_thi: 'NEP-M-1', loai_don: 'MANG_DI', trang_thai: 'MOI_TAO', thoi_gian_lay_mon: '2026-10-28T12:00:00Z', qua_han: true, items: [] };
    const o = toOrder(row);
    expect(o.overdue).toBe(true);
    expect(o.pickupAt).toBe('2026-10-28T12:00:00.000Z');
    expect(isOrderOverdue(o)).toBe(true);
    expect(isOrderOverdue(toOrder({ ...row, qua_han: false }))).toBe(false);
  });
});

describe('Thời gian chuẩn bị món mang đi', () => {
  it('mô phỏng cố định 15 phút', () => {
    expect(prepMinutes()).toBe(MIN_PREP_MINUTES);
  });
});

describe('Phục vụ đặt món mang đi hộ khách (mô phỏng)', () => {
  it('tạo đơn mang đi và bếp nhận được phiếu', async () => {
    const dishes = (await import('./menu.js')).getDishes;
    const d = (await dishes()).find((x) => x.status === 'AVAILABLE' || !x.status);
    const { order } = await takeawayForCustomer(
      { customer: { name: 'Khách gọi điện', phone: '0912345678' }, pickupAt: '2026-10-28T20:00:00+07:00', items: [{ dishId: d.id, name: d.name, price: d.price, qty: 1 }] },
      { id: 'u-pv', role: 'SERVER' },
      { idempotencyKey: 'k-v66-1' },
    );
    expect(order).toMatchObject({ type: 'TAKEAWAY', customer: { name: 'Khách gọi điện' } });
    const board = await getKitchenBoard();
    expect(board.tickets.some((t) => t.code === order.code)).toBe(true);
  });
});

describe('Ngoài giờ mở cửa (backend thật)', () => {
  it('mô phỏng luôn mở; thật: trong giờ -> mở, ngoài giờ -> đóng', async () => {
    const { closedNow } = await import('./clock.js');
    const { setApiMode } = await import('./apiMode.js');
    const { resetPublicSettingsForTest } = await import('./real/settings.js');
    expect(closedNow(new Date('2026-12-12T20:00:00Z')).closed).toBe(false); // mô phỏng
    setApiMode('real');
    try {
      resetPublicSettingsForTest({ GIO_MO_CUA: '07:00', GIO_DONG_CUA: '22:00' });
      expect(closedNow(new Date('2026-12-12T03:00:00Z'))).toMatchObject({ closed: false, open: '07:00', close: '22:00' }); // 10:00 VN
      expect(closedNow(new Date('2026-12-12T16:00:00Z')).closed).toBe(true); // 23:00 VN
      expect(closedNow(new Date('2026-12-12T22:00:00Z')).closed).toBe(true); // 05:00 VN
      expect(closedNow(new Date('2026-12-12T15:00:00Z')).closed).toBe(true); // 22:00 VN đúng giờ đóng
      expect(closedNow(new Date('2026-12-12T00:00:00Z')).closed).toBe(false); // 07:00 VN đúng giờ mở
    } finally {
      setApiMode('mock');
      resetPublicSettingsForTest(null);
    }
  });
});
