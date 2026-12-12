// Đặt món hộ khách: ô "Số khách" chỉ hiện với bàn Trống (phục vụ gọi món lần đầu, dẫn khách vào bàn).
import { beforeEach, describe, expect, it } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route } from 'react-router-dom';
import OrderFormPage from './OrderFormPage.jsx';
import { renderWithRouter, fakeAuth, USERS } from '../../test/utils.jsx';

beforeEach(() => localStorage.clear());

describe('OrderFormPage · gọi món lần đầu cho khách', () => {
  it('chọn bàn Trống -> hiện ô Số khách (mặc định 2); bàn đang phục vụ -> không hiện', async () => {
    renderWithRouter(<Route path="/phuc-vu/dat-mon" element={<OrderFormPage base="/phuc-vu/don-hang" eyebrow="Phục vụ" />} />, { path: '/phuc-vu/dat-mon', auth: fakeAuth(USERS.server) });
    const select = await screen.findByTestId('select-table');
    await waitFor(() => expect([...select.options].some((o) => /Trống/.test(o.textContent))).toBe(true));
    expect(screen.queryByTestId('input-guests')).toBeNull();
    const empty = [...select.options].find((o) => /· Trống$/.test(o.textContent));
    await userEvent.setup().selectOptions(select, empty.value);
    const guests = await screen.findByTestId('input-guests');
    expect(guests).toHaveValue(2);
    const serving = [...select.options].find((o) => /Đang phục vụ$/.test(o.textContent));
    await userEvent.setup().selectOptions(select, serving.value);
    await waitFor(() => expect(screen.queryByTestId('input-guests')).toBeNull());
  });
});

describe('OrderFormPage · đặt món mang đi hộ khách', () => {
  it('chọn "Mang đi" -> hiện tên, số điện thoại, giờ lấy; ẩn chọn bàn và số khách', async () => {
    renderWithRouter(<Route path="/phuc-vu/dat-mon" element={<OrderFormPage base="/phuc-vu/don-hang" eyebrow="Phục vụ" />} />, { path: '/phuc-vu/dat-mon', auth: fakeAuth(USERS.server) });
    const mode = await screen.findByTestId('select-order-mode');
    expect(screen.getByTestId('select-table')).toBeInTheDocument();
    await userEvent.setup().selectOptions(mode, 'TAKEAWAY');
    expect(await screen.findByTestId('input-cust-name')).toBeInTheDocument();
    expect(screen.getByTestId('input-cust-phone')).toBeInTheDocument();
    expect(screen.getByTestId('select-pickup')).toBeInTheDocument();
    expect(screen.queryByTestId('select-table')).toBeNull();
    expect(screen.queryByTestId('input-guests')).toBeNull();
  });
});
