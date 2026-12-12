import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate.js';
import { authorize } from '../../middlewares/authorize.js';
import { h } from '../../shared/route.js';
import * as svc from './customer.service.js';

const router = Router();
router.use(authenticate, authorize('QUAN_LY'));

router.get('/', h((req) => svc.listCustomers(req.query)));
router.get('/:id', h((req) => svc.getCustomer(parseInt(req.params.id, 10))));
router.post('/:id/lock', h((req) => svc.setCustomerLock(parseInt(req.params.id, 10), true, req.user.userId)));
router.post('/:id/unlock', h((req) => svc.setCustomerLock(parseInt(req.params.id, 10), false, req.user.userId)));

export default router;
