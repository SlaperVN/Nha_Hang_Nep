import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate.js';
import { authorize } from '../../middlewares/authorize.js';
import * as controller from './promotion.controller.js';
import * as service from './promotion.service.js';
import { validate } from '../../middlewares/validate.js';
import { h } from '../../shared/route.js';
import { z } from 'zod';

const dt = z.string().datetime({ offset: true });
const base = {
  code: z.string().trim().min(3, 'Mã tối thiểu 3 ký tự').max(50).regex(/^[A-Za-z0-9_-]+$/, 'Mã chỉ gồm chữ, số, _ và -'),
  loai: z.enum(['PHAN_TRAM', 'SO_TIEN']), gia_tri: z.number().positive('Giá trị giảm phải lớn hơn 0'),
  bat_dau: dt.optional(), ket_thuc: dt.optional(), don_toi_thieu: z.number().min(0).optional(),
  giam_toi_da: z.number().min(0).nullable().optional(), so_luot_toi_da: z.number().int().min(0).nullable().optional(),
  mo_ta: z.string().max(255).nullable().optional(),
};
const refine = (d) => !(d.loai === 'PHAN_TRAM' && d.gia_tri > 100);
const createSchema = z.object(base).refine(refine, { message: 'Giảm theo phần trăm tối đa 100%', path: ['gia_tri'] })
  .refine((d) => !d.bat_dau || !d.ket_thuc || new Date(d.ket_thuc) > new Date(d.bat_dau), { message: 'Ngày kết thúc phải sau ngày bắt đầu', path: ['ket_thuc'] });
const updateSchema = z.object(base).partial().extend({ status: z.enum(['HOAT_DONG', 'TAM_NGUNG', 'HET_HAN']).optional() });

const router = Router();
router.use(authenticate, authorize('QUAN_LY'));

router.get('/', controller.getPromotions);
router.get('/:id', h((req) => service.getPromotion(parseInt(req.params.id, 10))));
router.post('/', validate(createSchema), controller.createPromotion);
router.patch('/:id', validate(updateSchema), h((req) => service.updatePromotion(parseInt(req.params.id, 10), req.body, req.user.userId)));
router.patch('/:id/status', controller.updateStatus);

export default router;