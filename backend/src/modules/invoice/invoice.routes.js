import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate.js';
import { authorize } from '../../middlewares/authorize.js';
import { h } from '../../shared/route.js';
import * as svc from './invoice.service.js';

const router = Router();
router.use(authenticate, authorize('QUAN_LY', 'THU_NGAN', 'PHUC_VU'));
router.get('/', h((req) => svc.listInvoices(req.query)));
router.get('/:id', h((req) => svc.getInvoice(parseInt(req.params.id, 10))));
router.post('/:id/print', h((req) => svc.printInvoice(parseInt(req.params.id, 10), req.user.userId)));
export default router;
