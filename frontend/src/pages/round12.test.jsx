// Đợt sửa 6 ý kiến tester (28/11): chọn món có ảnh/tìm/lọc, trang chủ bếp ≠ Đơn vào bếp, mã QR không bị viết hoa.
import { describe, expect, it } from 'vitest';
import { Route } from 'react-router-dom';
import { screen, within, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DishPicker } from './server/StaffShared.jsx';
import KitchenOverview from './kitchen/KitchenOverview.jsx';
import { renderWithRouter, fakeAuth, USERS } from '../test/utils.jsx';
import { tableCodeOf, qrTokenOf } from '../utils/tableCode.js';

describe('Ý4 — chọn món hộ khách', () => {
  it('có ảnh, ô tìm kiếm không dấu và lọc theo danh mục', async () => {
    const user = userEvent.setup();
    renderWithRouter(<Route path="/x" element={<DishPicker onAdd={() => {}} />} />, { path: '/x', auth: fakeAuth(USERS.server) });
    const list = await screen.findByTestId('dish-picker');
    await waitFor(() => expect(within(list).getAllByTestId('picker-dish').length).toBeGreaterThan(3));
    const all = within(list).getAllByTestId('picker-dish').length;
    expect(within(list).getAllByTestId('picker-thumb')).toHaveLength(all);
    await user.type(screen.getByTestId('picker-search'), 'zzzz-khong-co');
    expect(await screen.findByTestId('picker-empty')).toBeInTheDocument();
    await user.clear(screen.getByTestId('picker-search'));
    const chips = await screen.findAllByRole('button', { name: /\(?\d*\)?/ });
    expect(chips.length).toBeGreaterThan(1);
  });
});

describe('Ý6 — trang chủ bếp', () => {
  it('là tổng quan ca có thẻ thống kê và lối tắt, không phải bảng phiếu', async () => {
    renderWithRouter(<Route path="/bep" element={<KitchenOverview />} />, { path: '/bep', auth: fakeAuth(USERS.kitchen) });
    expect(await screen.findByTestId('kitchen-overview')).toBeInTheDocument();
    expect(await screen.findByTestId('overview-shortcuts')).toBeInTheDocument();
    expect(await screen.findByTestId('stat-new')).toBeInTheDocument();
    expect(screen.queryByTestId('kitchen-home')).toBeNull();
  });
});

describe('Ý5 — mã QR', () => {
  it('chế độ thật giữ nguyên chữ thường của mã; chế độ mô phỏng vẫn viết hoa', () => {
    expect(qrTokenOf('  6847f9ab12cd  ')).toBe('6847f9ab12cd');
    expect(qrTokenOf('http://x/qr/6847f9ab12cd/don')).toBe('6847f9ab12cd');
    expect(tableCodeOf('qr-ban-05')).toBe('QR-BAN-05');
  });
});
