import { z } from 'zod';

export const loginSchema = z.object({
  identifier: z.string().min(1, 'Vui lòng nhập tên đăng nhập, email hoặc SĐT'),
  mat_khau: z.string().min(1, 'Vui lòng nhập mật khẩu'),
});

export const createEmployeeSchema = z.object({
  ho_ten: z.string().min(2, 'Họ tên tối thiểu 2 ký tự'),
  ten_dang_nhap: z.string().min(3, 'Tên đăng nhập tối thiểu 3 ký tự'),
  mat_khau: z.string().min(8, 'Mật khẩu tối thiểu 8 ký tự'),
  email: z.string().email('Email không hợp lệ').optional().or(z.literal('')),
  so_dien_thoai: z.string().optional().or(z.literal('')),
  ma_vai_tro: z.enum(['PHUC_VU', 'DAU_BEP', 'THU_NGAN'], {
    message: 'Chỉ được tạo tài khoản Phục vụ, Đầu bếp hoặc Thu ngân'
  }),
  ma_tram: z.array(z.number()).optional(), // Dành cho Đầu bếp (gán vào trạm nào)
});
const phone = z.string().regex(/^(0|\+84)\d{9,10}$/, 'Số điện thoại không hợp lệ');
const strongPassword = z.string().min(8, 'Mật khẩu tối thiểu 8 ký tự')
  .regex(/[A-Za-z]/, 'Mật khẩu phải có chữ cái').regex(/\d/, 'Mật khẩu phải có chữ số');

export const otpRequestSchema = z.object({
  identifier: z.string().min(1, 'Vui lòng nhập email hoặc số điện thoại'),
  so_dien_thoai: phone.optional(), // SĐT kèm theo khi đăng ký bằng email: kiểm trùng ngay từ bước xin mã
});
export const registerSchema = z.object({
  ho_ten: z.string().trim().min(2, 'Họ tên tối thiểu 2 ký tự'),
  identifier: z.string().min(1),
  mat_khau: strongPassword,
  otp: z.string().regex(/^\d{6}$/, 'Mã xác thực gồm 6 chữ số'),
  ten_dang_nhap: z.string().min(3).max(50).optional(),
  so_dien_thoai: phone.optional(),
});
export const resetPasswordSchema = z.object({
  identifier: z.string().min(1), otp: z.string().regex(/^\d{6}$/, 'Mã xác thực gồm 6 chữ số'), mat_khau_moi: strongPassword,
});
export const updateProfileSchema = z.object({
  ho_ten: z.string().trim().min(2).optional(), email: z.string().email().optional(), so_dien_thoai: phone.optional(),
});
export const updateEmployeeSchema = z.object({
  ho_ten: z.string().trim().min(2).optional(), email: z.string().email().optional(), so_dien_thoai: phone.optional(),
  ma_vai_tro: z.enum(['PHUC_VU', 'DAU_BEP', 'THU_NGAN']).optional(), ma_tram: z.array(z.number().int()).optional(),
});
export const resetEmployeePasswordSchema = z.object({ mat_khau_moi: strongPassword });
