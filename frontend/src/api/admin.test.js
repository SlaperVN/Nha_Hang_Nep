import { beforeEach, describe, expect, it } from 'vitest';
import { updateBillingConfig, createVoucher, updateVoucher, setVoucherDisabled, createDish, updateDish, setDishState, createCombo, updateCombo } from './admin.js';
import { getDishes, getCombos, findDishNow } from './menu.js';
import { placeTableOrder, newIdempotencyKey, readPlaced, writePlaced } from './orders.js';
import { getBill, applyVoucher, payOrder, getInvoice } from './payments.js';
import { getAuditLog } from './audit.js';
import { addToCart } from './cart.js';

const MANAGER = { id: 'u-quanly01', fullName: 'Phạm Thu Hà', role: 'MANAGER' };
const SERVER = { id: 'u-phucvu01', fullName: 'Trần Minh Khang', role: 'SERVER' };

async function errorOf(p) {
  try {
    await p;
  } catch (e) {
    return e;
  }
  throw new Error('Mong đợi có lỗi');
}
const order = (dishId, qty = 1, table = 'A05') => placeTableOrder({ tableId: table, items: [{ dishId, qty }] }, { idempotencyKey: newIdempotencyKey() }).then((r) => r.order);
const serveAll = (id) => writePlaced(readPlaced().map((o) => (o.id === id ? { ...o, items: o.items.map((i) => ({ ...i, status: 'SERVED' })) } : o)));
const voucher = { code: 'MOI15', name: 'Khai trương', type: 'PERCENT', value: 15, maxDiscount: '', minOrder: 0, startAt: '2026-10-01T00:00:00+07:00', endAt: '2026-12-31T23:59:00+07:00', usageLimit: 50 };

beforeEach(() => localStorage.clear());

describe('ADMIN-06 · Thực đơn', () => {
  it('[ADM-04] thêm món hợp lệ: món xuất hiện trên thực đơn', async () => {
    const d = await createDish({ name: 'Món thử', price: 30000, categoryId: 'khai-vi' }, MANAGER);
    expect((await getDishes()).map((x) => x.id)).toContain(d.id);
  });

  it('[ADM-10] giá âm, thiếu tên bị từ chối (400); phục vụ không thêm được (403)', async () => {
    const e = await errorOf(createDish({ name: '', price: -1, categoryId: 'khai-vi' }, MANAGER));
    expect(e.status).toBe(400);
    expect(e.details.fields).toEqual({ name: 'Vui lòng nhập tên món.', price: 'Giá phải là số nguyên lớn hơn 0.' });
    expect((await errorOf(createDish({ name: 'X', price: 1000, categoryId: 'khai-vi' }, SERVER))).status).toBe(403);
  });

  it('[ADM-05] [ORD-10] sửa giá: thực đơn hiện giá mới; đơn cũ giữ giá cũ, đơn mới tính giá mới (BR-02)', async () => {
    const old = await order('m-pho-bo', 1);
    expect(old.items[0].price).toBe(98000);
    await updateDish('m-pho-bo', { name: 'Phở bò tái lăn', price: 110000, categoryId: 'mon-chinh' }, MANAGER);
    expect(findDishNow('m-pho-bo').price).toBe(110000);
    expect(readPlaced().find((o) => o.id === old.id).items[0].price).toBe(98000);
    const fresh = await order('m-pho-bo', 1, 'B02');
    expect(fresh.items[0].price).toBe(110000);
  });

  it('[ADM-11] đánh dấu Hết món: khách không đặt được (409)', async () => {
    await setDishState('m-dau-hu', 'SOLD_OUT', MANAGER);
    expect((await errorOf(order('m-dau-hu'))).code).toBe('DISH_SOLD_OUT');
    expect((await errorOf(addToCart({ id: 'm-dau-hu' }, 1))).status).toBe(409);
  });

  it('[ADM-12] xóa món đã có trong đơn cũ: chỉ ẩn khỏi thực đơn, đơn cũ vẫn xem đủ', async () => {
    const old = await order('m-che-sen', 2);
    await setDishState('m-che-sen', 'HIDDEN', MANAGER);
    expect((await getDishes()).map((d) => d.id)).not.toContain('m-che-sen');
    expect(readPlaced().find((o) => o.id === old.id).items[0]).toMatchObject({ name: 'Chè sen nhãn lồng', qty: 2, price: 68000 });
  });
});

describe('MENU-03 · Combo / set menu', () => {
  it('[MENU-08] combo theo mục đích: danh sách món, số người, giá trọn gói', async () => {
    const list = await getCombos();
    const sn = list.find((c) => c.id === 'set-sinh-nhat');
    expect(sn).toMatchObject({ price: 1180000, status: 'AVAILABLE', combo: { purpose: 'Sinh nhật', servings: 4 } });
    expect(sn.combo.parts.map((p) => `${p.qty} ${p.name}`)).toEqual(['2 Gỏi cuốn tôm vườn', '1 Cá chẽm nướng lá chuối', '2 Cơm niêu sườn nướng', '4 Chè sen nhãn lồng']);
  });

  it('[MENU-09] combo có món hết: không đặt được, có lý do', async () => {
    const mam = (await getCombos()).find((c) => c.id === 'set-mam-com');
    expect(mam.status).toBe('SOLD_OUT');
    expect(mam.soldOutReason).toContain('Gỏi ngó sen');
    expect((await errorOf(order('set-mam-com'))).code).toBe('DISH_SOLD_OUT');
    expect((await order('set-sinh-nhat')).items[0]).toMatchObject({ name: 'Combo · Tiệc sinh nhật', price: 1180000 });
  });

  it('[ADM-13] tạo combo 3 món giá trọn gói, sửa, ngừng bán thì biến mất', async () => {
    const c = await createCombo({ name: 'Bữa trưa', purpose: 'Ăn thường', price: 350000, servings: 2, items: [{ dishId: 'm-goi-cuon', qty: 1 }, { dishId: 'm-com-nieu', qty: 1 }, { dishId: 'm-che-sen', qty: 2 }] }, MANAGER);
    expect((await getCombos()).some((x) => x.id === c.id)).toBe(true);
    await updateCombo(c.id, { price: 320000 }, MANAGER);
    expect(findDishNow(c.id).price).toBe(320000);
    await updateCombo(c.id, { disabled: true }, MANAGER);
    expect((await getCombos()).some((x) => x.id === c.id)).toBe(false);
  });
});

describe('ADMIN-11 · Voucher, phí dịch vụ, VAT', () => {
  it('[ADM-14] tạo voucher dùng được theo điều kiện; mã trùng bị từ chối; vô hiệu thì không áp được', async () => {
    await createVoucher(voucher, MANAGER);
    const o = await order('m-com-nieu', 1);
    expect((await applyVoucher(o.id, 'MOI15', SERVER)).bill.discount).toBe(29700);
    const e = await errorOf(createVoucher(voucher, MANAGER));
    expect(e.details.fields.code).toBe('Mã MOI15 đã tồn tại.');
    await updateVoucher('MOI15', { ...voucher, value: 20 }, MANAGER);
    await setVoucherDisabled('GIAM20K', true, MANAGER);
    const o2 = await order('m-com-nieu', 1, 'B02');
    expect((await errorOf(applyVoucher(o2.id, 'GIAM20K', SERVER))).code).toBe('VOUCHER_DISABLED');
  });

  it('[ADM-15] đổi phí dịch vụ, VAT: hóa đơn mới theo tỷ lệ mới, hóa đơn cũ không đổi', async () => {
    const a = await order('m-com-nieu', 1);
    serveAll(a.id);
    const { invoice: oldInv } = await payOrder(a.id, { method: 'CASH', cashGiven: 500000 }, SERVER);
    await updateBillingConfig({ servicePercent: 10, vatPercent: 10 }, MANAGER);
    const b = await order('m-com-nieu', 1, 'B02');
    expect((await getBill(b.id, SERVER)).bill).toMatchObject({ serviceRate: 0.1, vatRate: 0.1, serviceFee: 19800, vat: 21780, total: 239580 });
    expect(await getInvoice(oldInv.no)).toMatchObject({ serviceRate: 0.05, vatRate: 0.08, total: oldInv.total });
    expect((await errorOf(updateBillingConfig({ servicePercent: -1, vatPercent: 50 }, MANAGER))).details.fields).toEqual({ service: 'Phí dịch vụ từ 0% đến 30%.', vat: 'VAT từ 0% đến 20%.' });
  });

  it('[ADM-20] nhật ký ghi thao tác sửa giá, áp giảm giá (người, thời điểm)', async () => {
    await updateDish('m-pho-bo', { name: 'Phở bò tái lăn', price: 105000, categoryId: 'mon-chinh' }, MANAGER);
    const o = await order('m-com-nieu', 1);
    await applyVoucher(o.id, 'NEP10', SERVER);
    const log = await getAuditLog({}, MANAGER);
    expect(log.map((x) => x.text)).toEqual(expect.arrayContaining(['Sửa giá Phở bò tái lăn: 98000đ → 105000đ', `Áp mã NEP10 cho đơn ${o.code}`]));
    expect(log[0]).toMatchObject({ by: 'Trần Minh Khang', role: 'Phục vụ', type: 'DISCOUNT' });
    expect((await errorOf(getAuditLog({}, SERVER))).status).toBe(403);
  });
});
