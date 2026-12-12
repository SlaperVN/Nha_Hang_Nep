import { uploadSingle } from '../../middlewares/upload.js';
import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate.js';
import { authorize } from '../../middlewares/authorize.js';
import * as controller from './menu.controller.js';
import * as admin from './menu.admin.service.js';
import { validate } from '../../middlewares/validate.js';
import { h } from '../../shared/route.js';
import { z } from 'zod';

const itemBase = {
  ma_danh_muc: z.number().int().positive(),
  ten_mon_an: z.string().trim().min(1, 'Vui lòng nhập tên món').max(150),
  mo_ta: z.string().max(2000).nullable().optional(),
  don_gia: z.number().min(0, 'Giá không được âm').max(100000000),
  ma_tram: z.number().int().positive().nullable().optional(),
  la_mon_chay: z.boolean().optional(),
  thanh_phan: z.string().max(2000).nullable().optional(),
  thong_tin_di_ung: z.string().max(1000).nullable().optional(),
  thoi_gian_che_bien_du_kien: z.number().int().min(0).nullable().optional(),
  trang_thai_phuc_vu: z.enum(['CON_BAN', 'HET_MON', 'AN']).optional(),
  so_luong_ton: z.number().int().min(0).max(100000).nullable().optional(),
};
const itemCreate = z.object(itemBase);
const itemUpdate = z.object(itemBase).partial();
const categorySchema = z.object({
  ten_danh_muc: z.string().trim().min(1).max(100), mo_ta: z.string().max(255).optional(),
  thu_tu_hien_thi: z.number().int().optional(), trang_thai_danh_muc: z.enum(['HIEN_THI', 'AN']).optional(),
});
const comboSchema = z.object({
  ten_combo: z.string().trim().min(1, 'Vui lòng nhập tên combo').max(150),
  mo_ta: z.string().max(2000).optional(), gia: z.number().min(0).max(100000000),
  ma_tram: z.number().int().positive().optional(), duong_dan_hinh_anh: z.string().max(255).optional(),
  thanh_phan: z.array(z.object({ ma_mon_an: z.number().int().positive(), so_luong: z.number().int().positive().max(20).optional() })).min(1, 'Combo cần ít nhất 1 món'),
});
const comboUpdate = comboSchema.partial().extend({ trang_thai_phuc_vu: z.enum(['CON_BAN', 'HET_MON', 'AN']).optional() });

const router = Router();

// Public API
router.get('/', controller.getMenu);
router.get('/categories', h((req) => admin.listCategories(false)));
router.get('/combos', h(() => admin.listCombos(false)));
router.get('/stations', h(() => admin.listStations()));

// Quản trị thực đơn (phải khai báo TRƯỚC '/:id')
router.get('/admin/items', authenticate, authorize('QUAN_LY', 'DAU_BEP', 'PHUC_VU'), h((req) => admin.listAllItems(req.query)));
router.get('/admin/categories', authenticate, authorize('QUAN_LY'), h(() => admin.listCategories(true)));
router.get('/admin/combos', authenticate, authorize('QUAN_LY'), h(() => admin.listCombos(true)));
router.post('/categories', authenticate, authorize('QUAN_LY'), validate(categorySchema), h((req) => admin.createCategory(req.body, req.user.userId), 201));
router.patch('/categories/:id', authenticate, authorize('QUAN_LY'), validate(categorySchema.partial()), h((req) => admin.updateCategory(parseInt(req.params.id, 10), req.body, req.user.userId)));
router.post('/combos', authenticate, authorize('QUAN_LY'), validate(comboSchema), h((req) => admin.createCombo(req.body, req.user.userId), 201));
router.patch('/combos/:id', authenticate, authorize('QUAN_LY'), validate(comboUpdate), h((req) => admin.updateCombo(parseInt(req.params.id, 10), req.body, req.user.userId)));
router.delete('/combos/:id', authenticate, authorize('QUAN_LY'), h((req) => admin.updateCombo(parseInt(req.params.id, 10), { trang_thai_phuc_vu: 'AN' }, req.user.userId)));

router.get('/:id', controller.getMenuItem);

// Admin API
router.patch('/items/:id/status', authenticate, authorize('QUAN_LY', 'DAU_BEP'), controller.updateStatus);
router.post('/items', authenticate, authorize('QUAN_LY'), validate(itemCreate), h((req) => admin.createItem(req.body, req.user.userId), 201));
router.patch('/items/:id', authenticate, authorize('QUAN_LY'), validate(itemUpdate), h((req) => admin.updateItem(parseInt(req.params.id, 10), req.body, req.user.userId)));
router.delete('/items/:id', authenticate, authorize('QUAN_LY'), h((req) => admin.hideItem(parseInt(req.params.id, 10), req.user.userId)));

// Route: PATCH /api/v1/menu/items/:id/image
router.patch('/items/:id/image', authenticate, authorize('QUAN_LY'), uploadSingle('image'), controller.uploadImage);

export default router;