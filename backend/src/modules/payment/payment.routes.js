import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate.js';
import { authorize } from '../../middlewares/authorize.js';
import { validate } from '../../middlewares/validate.js';
import { paySchema } from './payment.schema.js';
import * as controller from './payment.controller.js';
import * as qr from './payment.qr.js';
import { requireOpenForPayment } from '../../middlewares/require-open.js';
import { sendSuccess } from '../../shared/response.js';
const router = Router();

// Xác thực theo từng route (không dùng router.use ở gốc, để đường dẫn
// không tồn tại trả 404 thay vì 401 và không chặn các router đăng ký sau).
router.post('/orders/:id/payments', authenticate, authorize('THU_NGAN', 'QUAN_LY', 'PHUC_VU'), requireOpenForPayment, validate(paySchema), controller.pay);
router.patch('/payments/:id/confirm', authenticate, authorize('THU_NGAN', 'QUAN_LY', 'PHUC_VU'), requireOpenForPayment, controller.confirmManual);

// Khách (đơn của mình) và nhân viên: tạo mã QR chuyển khoản cho một đơn, theo dõi trạng thái. Thu ngân xác nhận bằng PATCH /payments/:id/confirm.
const h = (fn, code = 200) => async (req, res, next) => { try { sendSuccess(res, await fn(req), code); } catch (e) { next(e); } };
router.post('/orders/:id/pay-qr', authenticate, authorize('KHACH', 'THU_NGAN', 'QUAN_LY', 'PHUC_VU'), requireOpenForPayment, h((req) => qr.createOrderQr(parseInt(req.params.id, 10), req.user), 201));
router.get('/orders/:id/pay-qr/:pid', authenticate, authorize('KHACH', 'THU_NGAN', 'QUAN_LY', 'PHUC_VU'), h((req) => qr.getOrderQr(parseInt(req.params.id, 10), parseInt(req.params.pid, 10), req.user)));

export default router;
