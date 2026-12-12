import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../../middlewares/authenticate.js';
import { authorize } from '../../middlewares/authorize.js';
import { validate } from '../../middlewares/validate.js';
import { h } from '../../shared/route.js';
import { AppError } from '../../shared/app-error.js';
import * as svc from './booking.service.js';

const router = Router();
// Trong query string dấu + (múi giờ) bị đổi thành khoảng trắng: chuẩn hóa lại trước khi kiểm tra.
const normTime = (v) => (typeof v === 'string' ? v.trim().replace(' ', '+') : v);
const validTime = (v) => typeof normTime(v) === 'string' && z.string().datetime({ offset: true }).safeParse(normTime(v)).success;
const phone = z.string().regex(/^(0|\+84)\d{9,10}$/, 'Số điện thoại không hợp lệ');
const createSchema = z.object({
  ten_khach: z.string().trim().min(2, 'Vui lòng nhập tên khách'),
  so_dien_thoai: phone,
  so_nguoi: z.number().int().positive('Số người phải lớn hơn 0').max(50),
  thoi_gian_hen: z.string().datetime({ offset: true, message: 'Giờ hẹn phải là ISO 8601 có múi giờ' }),
  ma_ban: z.number().int().positive().optional(),
  ma_tai_khoan: z.number().int().positive().optional(),
  ghi_chu: z.string().max(500).optional(),
});
const updateSchema = createSchema.partial();
const cancelSchema = z.object({ ly_do: z.string().max(500).optional() });

router.use(authenticate, authorize('KHACH', 'PHUC_VU', 'QUAN_LY', 'THU_NGAN'));
// Thu ngân chỉ được ĐỌC đặt bàn (B1).
router.use((req, res, next) => (req.user.role === 'THU_NGAN' && req.method !== 'GET'
  ? res.status(403).json({ success: false, error: { code: 'FORBIDDEN', message: 'Không có quyền' } }) : next()));
router.get('/availability', h((req) => {
  const so_nguoi = parseInt(req.query.so_nguoi, 10);
  if (!so_nguoi || !validTime(req.query.thoi_gian_hen)) throw AppError.badRequest('Thiếu hoặc sai thoi_gian_hen (ISO 8601 có múi giờ) / so_nguoi');
  return svc.availability({ thoi_gian_hen: normTime(req.query.thoi_gian_hen), so_nguoi });
}));
// Sơ đồ bàn theo khung giờ + các khung giờ đã đặt trong ngày (khách và nhân viên đều xem được; khách không thấy thông tin người đặt).
router.get('/table-slots', h((req) => {
  if (!validTime(req.query.thoi_gian_hen)) throw AppError.badRequest('Thiếu hoặc sai thoi_gian_hen (ISO 8601 có múi giờ)');
  const so_nguoi = req.query.so_nguoi ? parseInt(req.query.so_nguoi, 10) : null;
  if (req.query.so_nguoi && !(so_nguoi > 0)) throw AppError.badRequest('so_nguoi không hợp lệ');
  return svc.tableSlots({ thoi_gian_hen: normTime(req.query.thoi_gian_hen), so_nguoi }, req.user);
}));
router.post('/check-in-qr', validate(z.object({ ma_xac_thuc_qr: z.string().min(1).max(200) })), h((req) => svc.checkInByQr(req.body.ma_xac_thuc_qr, req.user)));
router.get('/mine', h((req) => svc.listBookings({ ...req.query }, { ...req.user, role: 'KHACH' })));
router.get('/', h((req) => svc.listBookings(req.query, req.user)));
router.post('/', validate(createSchema), h((req) => svc.createBooking(req.body, req.user), 201));
router.get('/:id/deposit-qr', h((req) => svc.getDepositQr(parseInt(req.params.id, 10), req.user)));
router.post('/:id/deposit/confirm', authorize('PHUC_VU', 'QUAN_LY'), h((req) => svc.confirmDeposit(parseInt(req.params.id, 10), req.user)));
router.get('/:id', h((req) => svc.getBooking(parseInt(req.params.id, 10), req.user)));
router.patch('/:id', validate(updateSchema), h((req) => svc.updateBooking(parseInt(req.params.id, 10), req.body, req.user)));
router.post('/:id/cancel', validate(cancelSchema), h((req) => svc.cancelBooking(parseInt(req.params.id, 10), req.body.ly_do, req.user)));
router.post('/:id/check-in', authorize('PHUC_VU', 'QUAN_LY'), h((req) => svc.checkIn(parseInt(req.params.id, 10), req.user)));

export default router;
