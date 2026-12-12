import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate.js';
import { query } from '../../database/with-tx.js';
import { AppError } from '../../shared/app-error.js';
import { h } from '../../shared/route.js';

const router = Router();
router.use(authenticate);

router.get('/', h(async (req) => {
  const chuaDoc = req.query.chua_doc === 'true';
  const { rows } = await query(
    `SELECT ma_thong_bao, loai_thong_bao, tieu_de, noi_dung, ma_don_hang, da_doc, ngay_tao
       FROM thong_bao WHERE ma_tai_khoan_nhan = $1 ${chuaDoc ? 'AND da_doc = false' : ''}
      ORDER BY ngay_tao DESC, ma_thong_bao DESC LIMIT 100`, [req.user.userId]);
  const { rows: [c] } = await query('SELECT count(*)::int AS n FROM thong_bao WHERE ma_tai_khoan_nhan = $1 AND da_doc = false', [req.user.userId]);
  return { chua_doc: c.n, data: rows };
}));
router.post('/read-all', h(async (req) => {
  await query('UPDATE thong_bao SET da_doc = true WHERE ma_tai_khoan_nhan = $1 AND da_doc = false', [req.user.userId]);
  return { ok: true };
}));
router.post('/:id/read', h(async (req) => {
  const { rows } = await query('UPDATE thong_bao SET da_doc = true WHERE ma_thong_bao = $1 AND ma_tai_khoan_nhan = $2 RETURNING ma_thong_bao',
    [parseInt(req.params.id, 10), req.user.userId]);
  if (!rows[0]) throw AppError.notFound('Không tìm thấy thông báo');
  return { ok: true };
}));
export default router;
