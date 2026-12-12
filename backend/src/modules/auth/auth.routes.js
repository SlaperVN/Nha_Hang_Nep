import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { validate } from '../../middlewares/validate.js';
import { authenticate } from '../../middlewares/authenticate.js';
import { authorize } from '../../middlewares/authorize.js';
import * as controller from './auth.controller.js';
import { loginSchema, createEmployeeSchema, otpRequestSchema, registerSchema, resetPasswordSchema, updateProfileSchema, updateEmployeeSchema, resetEmployeePasswordSchema } from './auth.schema.js';
import * as account from './auth.account.service.js';
import { h } from '../../shared/route.js';

const router = Router();

const RATE_MAX = parseInt(process.env.AUTH_RATE_LIMIT_MAX || '10', 10); // chỉnh bằng biến môi trường khi chạy test tự động
const loginLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: RATE_MAX,
  message: { success: false, error: { code: 'RATE_LIMITED', message: 'Quá nhiều lần thử, vui lòng đợi 1 phút' } }
});

router.post('/login', loginLimiter, validate(loginSchema), controller.login);
router.post('/refresh', controller.refresh);

// Đăng ký khách hàng bằng OTP + quên mật khẩu (công khai, có giới hạn tần suất)
const otpLimiter = rateLimit({ windowMs: 60 * 1000, max: RATE_MAX,
  message: { success: false, error: { code: 'RATE_LIMITED', message: 'Quá nhiều lần thử, vui lòng đợi 1 phút' } } });
router.post('/register/otp', otpLimiter, validate(otpRequestSchema), h((req) => account.requestRegisterOtp(req.body)));
router.post('/register', otpLimiter, validate(registerSchema), h((req) => account.register(req.body), 201));
router.post('/forgot-password/otp', otpLimiter, validate(otpRequestSchema), h((req) => account.requestResetOtp(req.body)));
router.post('/reset-password', otpLimiter, validate(resetPasswordSchema), h((req) => account.resetPassword(req.body)));

// Các route bên dưới đều cần login
router.use(authenticate); 
router.post('/logout', controller.logout);
router.post('/change-password', authenticate, controller.changePassword);
router.get('/employees', authorize('QUAN_LY'), controller.getEmployees);
router.post('/employees', authorize('QUAN_LY'), validate(createEmployeeSchema), controller.createEmployee);
router.get('/me', controller.me);
router.patch('/me', validate(updateProfileSchema), h((req) => account.updateProfile(req.user.userId, req.body)));
router.get('/employees/:id', authorize('QUAN_LY'), h((req) => account.getEmployee(parseInt(req.params.id, 10))));
router.patch('/employees/:id', authorize('QUAN_LY'), validate(updateEmployeeSchema), h((req) => account.updateEmployee(parseInt(req.params.id, 10), req.body, req.user.userId)));
router.post('/employees/:id/lock', authorize('QUAN_LY'), h((req) => account.setEmployeeLock(parseInt(req.params.id, 10), true, req.user.userId)));
router.post('/employees/:id/unlock', authorize('QUAN_LY'), h((req) => account.setEmployeeLock(parseInt(req.params.id, 10), false, req.user.userId)));
router.post('/employees/:id/reset-password', authorize('QUAN_LY'), validate(resetEmployeePasswordSchema), h((req) => account.resetEmployeePassword(parseInt(req.params.id, 10), req.body.mat_khau_moi, req.user.userId)));

export default router;