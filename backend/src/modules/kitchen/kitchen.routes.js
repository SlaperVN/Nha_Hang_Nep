import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate.js';
import { authorize } from '../../middlewares/authorize.js';
import * as controller from './kitchen.controller.js';
const router = Router();

// Phân quyền theo từng route: Phục vụ chỉ được ĐỌC tiến độ và lịch sử bếp;
// chỉ Đầu bếp và Quản lý được đổi trạng thái món.
router.get('/tickets', authenticate, authorize('DAU_BEP', 'QUAN_LY', 'PHUC_VU', 'THU_NGAN'), controller.getTickets);
router.get('/history', authenticate, authorize('DAU_BEP', 'QUAN_LY', 'PHUC_VU'), controller.getHistory);
router.patch('/items/:itemId/status', authenticate, authorize('DAU_BEP', 'QUAN_LY'), controller.updateItemStatus);
export default router;
