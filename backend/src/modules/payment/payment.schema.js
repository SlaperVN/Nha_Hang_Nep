import { z } from 'zod';

// Kiểm tra dữ liệu đầu vào khi thu tiền.
// Lưu ý: chưa so khớp so_tien với tổng đơn ở server (cần xác nhận cột tong_tien/trigger của DB).
export const paySchema = z.object({
  phuong_thuc: z.enum(['TIEN_MAT', 'CHUYEN_KHOAN', 'VI_DIEN_TU', 'THE'], { message: 'Phương thức thanh toán không hợp lệ' }),
  so_tien: z.coerce.number().positive('Số tiền phải lớn hơn 0'),
  tien_khach_dua: z.coerce.number().nonnegative('Tiền khách đưa không hợp lệ').nullable().optional(),
});
