// y kiến 12/12 (mục 4): bếp chọn 1 đơn trong danh sách -> trang chi tiết từng món -> nấu từng món -> "Đã nấu xong hết" / "Gọi phục vụ".
import { describe, expect, it } from 'vitest';
import { Route } from 'react-router-dom';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import KitchenHome from './KitchenHome.jsx';
import KitchenOrderPage from './KitchenOrderPage.jsx';
import { renderWithRouter, fakeAuth, USERS } from '../../test/utils.jsx';
import { getKitchenBoard } from '../../api/dashboard.js';

const auth = fakeAuth(USERS.kitchen);
const multi = async () => (await getKitchenBoard()).tickets.find((t) => t.status === 'NEW' && t.items.filter((i) => i.status === 'NEW').length >= 2);

describe('Bếp · danh sách đơn -> chi tiết đơn', () => {
  it('mỗi phiếu có nút "Mở đơn" dẫn tới trang chi tiết của đơn đó', async () => {
    const t = await multi();
    renderWithRouter(<Route path="/bep/don-vao-bep" element={<KitchenHome title="Đơn vào bếp" />} />, { path: '/bep/don-vao-bep', auth });
    const links = await screen.findAllByTestId('btn-open-ticket');
    expect(links.some((a) => a.getAttribute('href') === `/bep/don-vao-bep/${t.orderId}`)).toBe(true);
  });

  it('trang chi tiết: liệt kê từng món, nấu từng món, xong thì mới gọi phục vụ được, rồi "Đã nấu xong hết"', async () => {
    const t = await multi();
    const user = userEvent.setup();
    renderWithRouter(<Route path="/bep/don-vao-bep/:orderId" element={<KitchenOrderPage />} />, { path: `/bep/don-vao-bep/${t.orderId}`, auth });
    const rows = await screen.findAllByTestId('kitchen-item');
    expect(rows.length).toBeGreaterThanOrEqual(2);
    expect(screen.getByTestId('btn-call-waiter')).toBeDisabled(); // chưa món nào xong
    // nấu món đầu: các món còn lại bị khóa cho tới khi món này xong
    await user.click(screen.getAllByTestId('btn-kitchen-item-start')[0]);
    await screen.findByTestId('btn-kitchen-item-done');
    screen.getAllByTestId('btn-kitchen-item-start').forEach((b) => expect(b).toBeDisabled());
    // xong món đầu: CHỈ món đó xong, món khác vẫn "chờ nấu"
    await user.click(screen.getByTestId('btn-kitchen-item-done'));
    await waitFor(() => expect(screen.getByTestId('btn-call-waiter')).not.toBeDisabled());
    expect(screen.getAllByTestId('btn-kitchen-item-start').length).toBe(rows.length - 1);
    await user.click(screen.getByTestId('btn-call-waiter'));
    expect(await screen.findByText(/Đã gọi nhân viên phục vụ/)).toBeInTheDocument();
    // xong hết cả đơn
    await user.click(screen.getByTestId('btn-finish-all'));
    await waitFor(() => expect(screen.queryAllByTestId('btn-kitchen-item-start')).toHaveLength(0));
    await waitFor(() => expect(screen.getByTestId('btn-finish-all')).toBeDisabled());
  });

  it('đơn không còn trong bếp: báo rõ và có đường về danh sách', async () => {
    renderWithRouter(<Route path="/bep/don-vao-bep/:orderId" element={<KitchenOrderPage />} />, { path: '/bep/don-vao-bep/999999', auth });
    expect(await screen.findByText('Đơn này không còn trong bếp')).toBeInTheDocument();
  });
});
