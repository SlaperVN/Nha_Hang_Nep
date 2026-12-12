import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate.js';
import { authorize } from '../../middlewares/authorize.js';
import { authenticateTable } from '../../middlewares/authenticate-table.js';
import { validate } from '../../middlewares/validate.js';
import { AppError } from '../../shared/app-error.js';
import { createOrderSchema, addItemsSchema, updateQtySchema } from './order.schema.js';
import * as controller from './order.controller.js';
import { requireOpenForOrdering } from '../../middlewares/require-open.js';

const router = Router();

// Middleware linh hoạt: Cho phép cả nhân viên HOẶC khách (table token)
function allowStaffOrGuest(req, res, next) {
  if (req.headers.authorization) {
    // Thử auth cho nhân viên trước
    authenticate(req, res, (err) => {
      if (!err) return next();
      // Nếu nhân viên fail -> thử auth cho khách
      authenticateTable(req, res, next);
    });
  } else {
    next(AppError.unauthorized('Thiếu token xác thực'));
  }
}

// Xác định người thao tác: nhân viên (staffRoles), khách đăng nhập (KHACH) hoặc khách ngồi bàn (Table Token).
// Quyền chi tiết (đơn của ai, món còn chờ bếp không) kiểm trong service.
function resolveActor(...staffRoles) {
  return (req, res, next) => {
    if (!req.headers.authorization) return next(AppError.unauthorized('Thiếu token xác thực'));
    authenticate(req, res, (err) => {
      if (!err) {
        if (staffRoles.includes(req.user.role)) req.actor = { kind: 'staff', userId: req.user.userId, role: req.user.role };
        else if (req.user.role === 'KHACH') req.actor = { kind: 'customer', userId: req.user.userId, role: 'KHACH' };
        else return next(AppError.forbidden('Bạn không có quyền thực hiện thao tác này', 'ROLE_NOT_ALLOWED'));
        return next();
      }
      authenticateTable(req, res, (err2) => {
        if (err2) return next(err.code === 'SESSION_REVOKED' ? err : err2);
        req.actor = { kind: 'table', maBan: req.table.maBan };
        next();
      });
    });
  };
}

router.post('/', allowStaffOrGuest, requireOpenForOrdering, validate(createOrderSchema), controller.createOrder);

// Các route dành cho nhân viên
router.get('/', authenticate, authorize('PHUC_VU', 'QUAN_LY', 'THU_NGAN'), controller.getOrders);
router.get('/mine', authenticate, authorize('KHACH'), controller.getMyOrders);
router.get('/:id', authenticate, controller.getOrderById);
router.post('/:id/confirm', authenticate, authorize('PHUC_VU', 'QUAN_LY'), controller.confirmOrder);
router.patch(
  '/items/:itemId/serve', 
  authenticate, 
  authorize('PHUC_VU', 'QUAN_LY'), 
  controller.serveItem
);
router.post('/:id/cancel', resolveActor('PHUC_VU', 'QUAN_LY'), controller.cancelOrder);
router.post('/:id/items', resolveActor('PHUC_VU', 'QUAN_LY'), requireOpenForOrdering, validate(addItemsSchema), controller.addItems);
router.post('/items/:itemId/cancel', resolveActor('PHUC_VU', 'QUAN_LY', 'DAU_BEP'), controller.cancelItem);
router.patch('/items/:itemId', resolveActor('PHUC_VU', 'QUAN_LY'), validate(updateQtySchema), controller.updateItemQuantity);
router.post('/:id/coupons', authenticate, authorize('PHUC_VU', 'QUAN_LY', 'THU_NGAN'), controller.applyCoupon);
router.delete('/:id/coupons', authenticate, authorize('PHUC_VU', 'QUAN_LY', 'THU_NGAN'), controller.removeCoupon);

export default router;