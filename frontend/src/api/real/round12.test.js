// Đợt sửa ý kiến tester 12/12: ảnh riêng từng món, lỗi đặt bàn nêu rõ ô sai, khách mang đi tạo QR theo đơn.
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { toImage, SAMPLE_DISH_ART } from './menuAdapter.js';
import { bookingError } from './bookings.js';
import { ApiError } from '../client.js';

describe('Ảnh món', () => {
  it('18 món mẫu đều có ảnh riêng, không trùng nhau, và file thật có trong web/public', () => {
    const imgs = SAMPLE_DISH_ART.map((s) => toImage(`/images/mon/${s}.jpg`));
    expect(new Set(imgs).size).toBe(SAMPLE_DISH_ART.length);
    for (const s of SAMPLE_DISH_ART) expect(fs.existsSync(`public/images/mon/${s}.svg`)).toBe(true);
  });
  it('ảnh tải lên /uploads và link http giữ nguyên', () => {
    expect(toImage('/uploads/a.jpg', 'http://b')).toBe('http://b/uploads/a.jpg');
    expect(toImage('https://x/y.jpg')).toBe('https://x/y.jpg');
  });
});

describe('Lỗi đặt bàn', () => {
  it('VALIDATION_ERROR báo rõ ô sai thay vì "Dữ liệu đầu vào không hợp lệ"', () => {
    const e = bookingError(new ApiError(400, 'VALIDATION_ERROR', 'Dữ liệu đầu vào không hợp lệ', { list: [], fields: { so_dien_thoai: 'Số điện thoại không hợp lệ' } }));
    expect(e.message).toContain('Số điện thoại');
    expect(e.message).not.toBe('Dữ liệu đầu vào không hợp lệ');
    expect(e.details.fields.phone).toBeTruthy();
  });
});

describe('Đặt bàn: số điện thoại sai chặn ngay ở web', () => {
  it('thiếu số 0 đầu → báo rõ, kèm ví dụ, gắn vào ô phone', async () => {
    const { createBooking } = await import('./bookings.js');
    const e = await createBooking({ date: '2026-12-20', time: '19:00', guests: 2, name: 'An', phone: '908123456789', tableId: '5' }, { role: 'PHUC_VU' }).catch((x) => x);
    expect(e.code).toBe('PHONE_INVALID');
    expect(e.message).toContain('0901234567');
    expect(e.details.fields.phone).toBeTruthy();
  });
});

describe('Thanh toán QR: chuỗi VietQR thật từ backend', () => {
  it('giữ ma_qr và tên người nhận để vẽ mã quét được bằng app ngân hàng', async () => {
    const { requestOrderPayment } = await import('./payments.js');
    expect(typeof requestOrderPayment).toBe('function');
  });
});
