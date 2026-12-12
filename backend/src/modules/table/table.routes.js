import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate.js';
import { authorize } from '../../middlewares/authorize.js';
import { authenticateTable } from '../../middlewares/authenticate-table.js';
import * as controller from './table.controller.js';
import * as admin from './table.admin.service.js';
import * as svc from './table.service.js';
import { validate } from '../../middlewares/validate.js';
import { h } from '../../shared/route.js';
import { z } from 'zod';
import { requireOpenForOrdering } from '../../middlewares/require-open.js';

const tableSchema = z.object({
  ten_ban: z.string().trim().min(1, 'Vui lòng nhập tên bàn').max(50),
  suc_chua: z.number().int().positive('Sức chứa phải lớn hơn 0').max(100),
  vi_tri: z.string().max(100).optional(),
  ma_khu_vuc: z.number().int().positive().optional(),
});
const openSchema = z.object({ so_khach: z.number().int().positive().max(100).optional(), ghi_chu: z.string().max(500).optional() }).default({});
const statusSchema = z.object({ trang_thai: z.enum(['CON_TRONG', 'BAO_TRI']) });

const router = Router();

// PUBLIC API (Dành cho khách)
// Đường dẫn: /api/v1/public/qr/:token
router.get('/public/qr/:token', controller.guestQr);
router.post('/public/table-session/call-staff', authenticateTable, controller.callStaff);
router.post('/public/table-session/claim', authenticateTable, h((req) => svc.claimTable(req.table.maBan)));
router.get('/public/table-session/order', authenticateTable, controller.tableSessionOrder);
router.post('/public/table-session/request-payment', authenticateTable, h((req) => admin.requestPayment(req.table.maBan)));
router.post('/public/table-session/pay-qr', authenticateTable, h((req) => admin.createQrPayment(req.table.maBan), 201));
router.get('/public/table-session/payments/:id', authenticateTable, h((req) => admin.getQrPayment(req.table.maBan, parseInt(req.params.id, 10))));

// NHÂN VIÊN API
// Đường dẫn: /api/v1/tables/map
router.get('/tables/map', authenticate, authorize('PHUC_VU', 'QUAN_LY', 'THU_NGAN'), controller.getTableMap);
router.get('/areas', authenticate, authorize('PHUC_VU', 'QUAN_LY', 'THU_NGAN'), h(() => admin.listAreas()));
router.get('/tables', authenticate, authorize('PHUC_VU', 'QUAN_LY', 'THU_NGAN'), h((req) => admin.listTables(req.query, req.user.role)));
router.post('/tables', authenticate, authorize('QUAN_LY'), validate(tableSchema), h((req) => admin.createTable(req.body, req.user.userId), 201));
router.get('/tables/:id', authenticate, authorize('PHUC_VU', 'QUAN_LY', 'THU_NGAN'), h((req) => admin.getTable(parseInt(req.params.id, 10), req.user.role)));
router.patch('/tables/:id', authenticate, authorize('QUAN_LY'), validate(tableSchema.partial()), h((req) => admin.updateTable(parseInt(req.params.id, 10), req.body, req.user.userId)));
router.delete('/tables/:id', authenticate, authorize('QUAN_LY'), h((req) => admin.deleteTable(parseInt(req.params.id, 10), req.user.userId)));
router.patch('/tables/:id/status', authenticate, authorize('PHUC_VU', 'QUAN_LY'), validate(statusSchema), h((req) => admin.setTableStatus(parseInt(req.params.id, 10), req.body.trang_thai, req.user)));
router.post('/tables/:id/open', authenticate, authorize('PHUC_VU', 'QUAN_LY'), requireOpenForOrdering, validate(openSchema), h((req) => admin.openTable(parseInt(req.params.id, 10), req.body, req.user.userId), 201));
router.post('/tables/:id/qr', authenticate, authorize('QUAN_LY'), h((req) => admin.regenerateQr(parseInt(req.params.id, 10), req.user.userId), 201));
router.post('/transfer-order', authenticate, authorize('PHUC_VU', 'QUAN_LY'), controller.transferOrder);
router.post('/merge-orders', authenticate, authorize('PHUC_VU', 'QUAN_LY'), controller.mergeOrders);

export default router;