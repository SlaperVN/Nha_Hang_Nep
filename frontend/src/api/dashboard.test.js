import { describe, expect, it } from 'vitest';
import { updateTicketStatus, getKitchenBoard, getManagerHome, getServerHome, getCustomerHome } from './dashboard.js';
import { addToCart, getCart, MAX_QTY } from './cart.js';
import { getDishes } from './menu.js';
import { ApiError } from './client.js';

const ticket = (status, items = [{ id: 'i1', qty: 2, name: 'Món A', status: status === 'NEW' ? 'NEW' : 'COOKING' }]) => ({
  id: 'k1',
  code: '#001',
  status,
  items,
  enteredAt: '2026-10-28T19:00:00+07:00',
});

async function errorOf(promise) {
  try {
    await promise;
  } catch (e) {
    return e;
  }
  throw new Error('Mong đợi có lỗi');
}

describe('Chuyển trạng thái phiếu bếp', () => {
  it('[KIT-03] Bắt đầu chế biến: phiếu Mới -> Đang chế biến, món -> Đang nấu', async () => {
    const t = await updateTicketStatus(ticket('NEW'), 'PREPARING');
    expect(t.status).toBe('PREPARING');
    expect(t.items.every((i) => i.status === 'COOKING')).toBe(true);
  });

  it('[KIT-05] Đánh dấu sẵn sàng: Đang chế biến -> Sẵn sàng, có giờ ra món', async () => {
    const t = await updateTicketStatus(ticket('PREPARING'), 'READY');
    expect(t.status).toBe('READY');
    expect(t.items.every((i) => i.status === 'READY')).toBe(true);
    expect(t.readyAt).toBeTruthy();
  });

  it('[KIT-06] không được bỏ bước: Mới -> Sẵn sàng bị từ chối', async () => {
    await expect(updateTicketStatus(ticket('NEW'), 'READY')).rejects.toThrow('Không thể chuyển trạng thái này.');
  });

  it('[KIT-06] không được quay ngược: Sẵn sàng -> Đang chế biến bị từ chối', async () => {
    await expect(updateTicketStatus(ticket('READY'), 'PREPARING')).rejects.toThrow();
  });

  it('[KIT-12] món đã hủy giữ trạng thái Đã hủy khi phiếu chuyển bước', async () => {
    const t = await updateTicketStatus(
      ticket('PREPARING', [
        { id: 'i1', qty: 2, name: 'Món A', status: 'COOKING' },
        { id: 'i2', qty: 1, name: 'Món B', status: 'CANCELLED' },
      ]),
      'READY',
    );
    expect(t.items.find((i) => i.id === 'i2').status).toBe('CANCELLED');
  });
});

describe('Dữ liệu mẫu trang chủ', () => {
  it('bảng bếp có ít nhất một phiếu chờ quá 15 phút để kiểm thử cảnh báo [KIT-13]', async () => {
    const board = await getKitchenBoard();
    const late = board.tickets.filter(
      (t) => t.status !== 'READY' && (new Date(board.now) - new Date(t.enteredAt)) / 60000 > board.waitLimitMinutes,
    );
    expect(board.waitLimitMinutes).toBe(15);
    expect(late.map((t) => t.code)).toContain('#041');
  });

  it('[TBL-01] tình trạng bàn ở trang Quản lý dùng đủ 5 trạng thái quy ước', async () => {
    const home = await getManagerHome();
    expect(home.tableStatus.map((t) => t.status).sort()).toEqual(['CLEANING', 'EMPTY', 'RESERVED', 'SERVING', 'WAITING_PAYMENT']);
  });

  it('chế độ trống (demo) trả về danh sách rỗng', async () => {
    expect((await getKitchenBoard({ forceEmpty: true })).tickets).toHaveLength(0);
    expect((await getServerHome({ forceEmpty: true })).orders).toHaveLength(0);
    expect((await getCustomerHome({ forceEmpty: true })).activeOrder).toBeNull();
  });

  it('chế độ lỗi (demo) ném ApiError 503', async () => {
    const e = await errorOf(getManagerHome({ forceError: true }));
    expect(e).toBeInstanceOf(ApiError);
    expect(e.status).toBe(503);
  });
});

describe('Thực đơn và giỏ', () => {
  it('[MENU-06] lọc theo danh mục chỉ trả món thuộc danh mục', async () => {
    const list = await getDishes({ categoryId: 'mon-chinh' });
    expect(list.length).toBeGreaterThan(0);
    expect(list.every((d) => d.categoryId === 'mon-chinh')).toBe(true);
  });

  it('[MENU-04] tìm theo từ khóa: mọi kết quả chứa từ khóa', async () => {
    const list = await getDishes({ q: 'gỏi' });
    expect(list.length).toBeGreaterThan(0);
    expect(list.every((d) => d.name.toLowerCase().includes('gỏi'))).toBe(true);
  });

  it('[MENU-03] món Hết món không thêm được vào giỏ (409)', async () => {
    const [soldOut] = (await getDishes()).filter((d) => d.status === 'SOLD_OUT');
    const e = await errorOf(addToCart(soldOut));
    expect(e.status).toBe(409);
    expect(await getCart()).toHaveLength(0);
  });

  it(`[ORD-08] số lượng tối đa ${MAX_QTY}: 99 được, 100 bị từ chối`, async () => {
    const [dish] = await getDishes({ featuredOnly: true });
    await addToCart(dish, 99);
    const e = await errorOf(addToCart(dish, 1));
    expect(e.code).toBe('QTY_LIMIT');
    expect((await getCart())[0].qty).toBe(99);
  });

  it('thêm cùng một món hai lần thì cộng dồn số lượng', async () => {
    const [dish] = await getDishes({ featuredOnly: true });
    await addToCart(dish);
    await addToCart(dish, 2);
    expect(await getCart()).toEqual([expect.objectContaining({ dishId: dish.id, qty: 3 })]);
  });
});
