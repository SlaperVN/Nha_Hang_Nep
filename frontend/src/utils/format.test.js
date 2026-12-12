import { describe, expect, it } from 'vitest';
import { formatMoney, formatDateTime, formatDate, formatTime, pad2, minutesBetween, initials, shortName } from './format.js';

describe('formatMoney — định dạng tiền VND', () => {
  it('[NFR-11] 226800 -> "226.800đ" (không khoảng trắng, không ký hiệu ₫)', () => {
    expect(formatMoney(226800)).toBe('226.800đ');
  });
  it('[NFR-11] làm tròn đến đồng', () => {
    expect(formatMoney(226799.6)).toBe('226.800đ');
    expect(formatMoney(15000.4)).toBe('15.000đ');
  });
  it('[NFR-11] số nhỏ, số 0, số lớn và số âm', () => {
    expect(formatMoney(0)).toBe('0đ');
    expect(formatMoney(999)).toBe('999đ');
    expect(formatMoney(24800000)).toBe('24.800.000đ');
    expect(formatMoney(-20000)).toBe('-20.000đ');
  });
  it('giá trị rỗng hoặc không phải số hiện "—"', () => {
    expect(formatMoney(null)).toBe('—');
    expect(formatMoney(undefined)).toBe('—');
    expect(formatMoney('abc')).toBe('—');
  });
});

describe('formatDateTime — dd/MM/yyyy HH:mm theo GMT+7', () => {
  it('[NFR-11] chuỗi có múi giờ +07:00 giữ nguyên giờ địa phương', () => {
    expect(formatDateTime('2026-10-28T19:30:00+07:00')).toBe('28/10/2026 19:30');
  });
  it('[NFR-11] giờ UTC được đổi sang GMT+7 (kể cả qua ngày)', () => {
    expect(formatDateTime('2026-12-31T17:05:00Z')).toBe('01/01/2027 00:05');
  });
  it('formatDate / formatTime tách phần ngày và giờ', () => {
    expect(formatDate('2026-03-05T08:07:00+07:00')).toBe('05/03/2026');
    expect(formatTime('2026-03-05T08:07:00+07:00')).toBe('08:07');
  });
  it('ngày không hợp lệ hiện "—"', () => {
    expect(formatDateTime('khong-phai-ngay')).toBe('—');
  });
});

describe('tiện ích hiển thị', () => {
  it('pad2 thêm số 0 như thiết kế ("02")', () => {
    expect(pad2(2)).toBe('02');
    expect(pad2(12)).toBe('12');
  });
  it('minutesBetween tính số phút chờ, không âm', () => {
    expect(minutesBetween('2026-10-28T19:05:00+07:00', '2026-10-28T19:30:00+07:00')).toBe(25);
    expect(minutesBetween('2026-10-28T19:40:00+07:00', '2026-10-28T19:30:00+07:00')).toBe(0);
  });
  it('initials và shortName cho tên tiếng Việt', () => {
    expect(initials('Phạm Thu Hà')).toBe('TH');
    expect(shortName('Nguyễn Linh An')).toBe('Linh An');
  });
});
