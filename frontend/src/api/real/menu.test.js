import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { toVnd, toStatus, toDish, toDishes, toCategories, DEFAULT_DISH_IMAGE } from './menuAdapter.js';
import { getMenuDishes, getMenuDish, getMenuCategories, findDishNow } from '../menu.js';
import { isRealApi, setApiMode, API_MODE_KEY } from '../apiMode.js';
import { cartStore } from '../cart.js';

// Dữ liệu giả theo đúng hình dạng backend của nhóm (GET /api/v1/menu) — KHÔNG gọi backend thật trong test.
const row = (id, name, price, cat, catName, extra = {}) => ({
  ma_mon_an: id,
  ten_mon_an: name,
  mo_ta: `Mô tả ${name}`,
  don_gia: price,
  duong_dan_hinh_anh: null,
  trang_thai_phuc_vu: 'CON_BAN',
  con_ban: true,
  la_mon_chay: false,
  thanh_phan: 'Rau, thịt',
  thong_tin_di_ung: 'Có đậu phộng',
  thoi_gian_che_bien_du_kien: 12,
  ma_danh_muc: cat,
  ten_danh_muc: catName,
  ma_tram: 1,
  thu_tu_hien_thi: id,
  ...extra,
});
const ROWS = [
  row(1, 'Salad rau củ', '40000.00', 1, 'Khai vị', { la_mon_chay: true }),
  row(2, 'Gỏi cuốn tôm thịt', '45000.00', 1, 'Khai vị', { trang_thai_phuc_vu: 'HET_MON' }),
  row(4, 'Bún chả Hà Nội', '68000.00', 2, 'Món chính', { duong_dan_hinh_anh: '/uploads/bun-cha.jpg' }),
  row(5, 'Cơm tấm sườn bì chả', '70000.00', 2, 'Món chính'),
  row(9, 'Chè khúc bạch', '35000.00', 4, 'Tráng miệng', { trang_thai_phuc_vu: 'AN' }),
];

const ok = (data, status = 200) => ({ ok: status < 400, status, json: async () => ({ success: true, data }) });
const fail = (status, code, message) => ({ ok: false, status, json: async () => ({ success: false, error: { code, message } }) });

let fetchMock;
beforeEach(() => {
  localStorage.clear();
  fetchMock = vi.fn(async (url) => {
    if (String(url).endsWith('/api/v1/menu')) return ok(ROWS);
    const m = String(url).match(/\/api\/v1\/menu\/(\d+)$/);
    const r = m && ROWS.find((x) => String(x.ma_mon_an) === m[1]);
    return r ? ok(r) : fail(404, 'NOT_FOUND', 'Không tìm thấy món ăn');
  });
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe('Lớp chuyển đổi thực đơn backend → FE', () => {
  it('don_gia dạng chuỗi "40000.00" thành số 40000; giá trị lỗi thành 0', () => {
    expect(toVnd('40000.00')).toBe(40000);
    expect(toVnd('68000.5')).toBe(68001);
    expect(toVnd(70000)).toBe(70000);
    expect(toVnd(null)).toBe(0);
    expect(toVnd('abc')).toBe(0);
  });

  it('[MENU-03] trạng thái CON_BAN / HET_MON / HET_HANG / AN thành AVAILABLE / SOLD_OUT / HIDDEN; con_ban=false là hết món', () => {
    expect(toStatus({ trang_thai_phuc_vu: 'CON_BAN' })).toBe('AVAILABLE');
    expect(toStatus({ trang_thai_phuc_vu: 'HET_MON' })).toBe('SOLD_OUT');
    expect(toStatus({ trang_thai_phuc_vu: 'HET_HANG' })).toBe('SOLD_OUT');
    expect(toStatus({ trang_thai_phuc_vu: 'AN' })).toBe('HIDDEN');
    expect(toStatus({ trang_thai_phuc_vu: 'CON_BAN', con_ban: false })).toBe('SOLD_OUT');
    expect(toStatus({ trang_thai_phuc_vu: 'LA' })).toBe('SOLD_OUT');
  });

  it('[MENU-05] món đúng hình dạng FE: id chuỗi, danh mục, ảnh mặc định hoặc gắn gốc backend, thời gian chế biến, món chay', () => {
    const d = toDish(ROWS[0], { base: 'http://localhost:5000', index: 0 });
    expect(d).toMatchObject({ id: '1', name: 'Salad rau củ', categoryId: 'dm-1', price: 40000, image: DEFAULT_DISH_IMAGE, status: 'AVAILABLE', prepTime: '12 phút', tag: 'Món chay', allergyNote: 'Có đậu phộng', ingredients: 'Rau, thịt', featured: true });
    expect(toDish(ROWS[2], { base: 'http://localhost:5000' }).image).toBe('http://localhost:5000/uploads/bun-cha.jpg');
    expect(toDish({ ...ROWS[3], mo_ta: '' }).description).toBe('Chưa có mô tả.');
    // DB có đường dẫn /images/mon/<tên>.jpg nhưng backend không phục vụ thư mục này: web dùng ảnh riêng của món (v6.5), tên lạ -> ảnh mặc định.
    expect(toDish({ ...ROWS[0], duong_dan_hinh_anh: '/images/mon/salad.jpg' }).image).toBe('/images/mon/salad.svg');
    expect(toDish({ ...ROWS[0], duong_dan_hinh_anh: '/images/mon/goi-cuon.jpg' }).image).toBe('/images/goi-cuon.jpg');
    expect(toDish({ ...ROWS[0], duong_dan_hinh_anh: '/images/mon/mon-la-hoac.jpg' }).image).toBe(DEFAULT_DISH_IMAGE);
    expect(toDish({ ...ROWS[0], duong_dan_hinh_anh: 'https://cdn.example/x.jpg' }).image).toBe('https://cdn.example/x.jpg');
    expect(toDishes(ROWS).map((x) => x.id)).toEqual(['1', '2', '4', '5', '9']);
  });

  it('[MENU-06] danh mục ghép từ món, giữ thứ tự, không trùng', () => {
    expect(toCategories(ROWS)).toEqual([
      { id: 'dm-1', name: 'Khai vị' },
      { id: 'dm-2', name: 'Món chính' },
      { id: 'dm-4', name: 'Tráng miệng' },
    ]);
  });
});

describe('Công tắc nguồn dữ liệu', () => {
  it('mặc định là mô phỏng: thực đơn mẫu của FE, không gọi mạng', async () => {
    expect(isRealApi()).toBe(false);
    const list = await getMenuDishes();
    expect(list.some((d) => d.id === 'm-com-nieu')).toBe(true);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('[MENU-03] chế độ backend: lấy từ GET /api/v1/menu, ẩn món AN, món hết xếp cuối', async () => {
    setApiMode('real');
    expect(isRealApi()).toBe(true);
    const list = await getMenuDishes();
    expect(fetchMock).toHaveBeenCalledWith('/api/v1/menu', expect.objectContaining({ method: 'GET' }));
    expect(list.map((d) => d.name)).toEqual(['Salad rau củ', 'Bún chả Hà Nội', 'Cơm tấm sườn bì chả', 'Gỏi cuốn tôm thịt']);
    expect(list.at(-1).status).toBe('SOLD_OUT');
  });

  it('[MENU-04] [MENU-06] chế độ backend: tìm theo từ khóa và lọc danh mục làm ở FE', async () => {
    setApiMode('real');
    expect((await getMenuDishes({ q: 'bún' })).map((d) => d.name)).toEqual(['Bún chả Hà Nội']);
    expect((await getMenuDishes({ q: 'pizza' })).length).toBe(0);
    expect((await getMenuDishes({ categoryId: 'dm-2' })).every((d) => d.categoryId === 'dm-2')).toBe(true);
    expect((await getMenuCategories()).map((c) => c.name)).toEqual(['Khai vị', 'Món chính', 'Tráng miệng']);
  });

  it('[MENU-05] chế độ backend: chi tiết món qua GET /api/v1/menu/:id; không có hoặc món ẩn thì 404', async () => {
    setApiMode('real');
    expect(await getMenuDish('4')).toMatchObject({ id: '4', name: 'Bún chả Hà Nội', price: 68000 });
    await expect(getMenuDish('999')).rejects.toMatchObject({ status: 404, message: 'Không tìm thấy món ăn' });
    await expect(getMenuDish('9')).rejects.toMatchObject({ status: 404, code: 'DISH_NOT_FOUND' });
  });

  it('backend tắt: lỗi thân thiện BACKEND_UNREACHABLE; chuyển về mô phỏng thì có lại thực đơn', async () => {
    setApiMode('real');
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    await expect(getMenuDishes()).rejects.toMatchObject({ code: 'BACKEND_UNREACHABLE' });
    setApiMode('mock');
    expect(localStorage.getItem(API_MODE_KEY)).toBe('mock');
    expect((await getMenuDishes()).length).toBeGreaterThan(0);
  });

  it('[MENU-03] món từ backend thêm vào giỏ (vẫn mô phỏng) được; món hết bị từ chối', async () => {
    setApiMode('real');
    const list = await getMenuDishes();
    expect(findDishNow('4')).toMatchObject({ name: 'Bún chả Hà Nội' });
    const cart = cartStore('cart-test');
    const lines = await cart.addToCart(list.find((d) => d.id === '4'), 2);
    expect(lines[0]).toMatchObject({ dishId: '4', qty: 2, price: 68000 });
    await expect(cart.addToCart(list.find((d) => d.id === '2'), 1)).rejects.toMatchObject({ status: 409 });
  });
});
