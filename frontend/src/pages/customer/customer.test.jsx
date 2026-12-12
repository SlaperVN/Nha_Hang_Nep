import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, within, waitFor, render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route } from 'react-router-dom';
import { useState } from 'react';
import QtyStepper from '../../components/QtyStepper.jsx';
import NoteField from '../../components/NoteField.jsx';
import MenuPage from './MenuPage.jsx';
import CartPage from './CartPage.jsx';
import CheckoutPage from './CheckoutPage.jsx';
import OrderDetailPage from './OrderDetailPage.jsx';
import { addToCart } from '../../api/cart.js';
import { renderWithRouter, fakeAuth, USERS } from '../../test/utils.jsx';

beforeEach(() => localStorage.clear());

describe('QtyStepper', () => {
  function Harness({ initial = 1, onChange }) {
    const [v, setV] = useState(initial);
    return (
      <QtyStepper
        value={v}
        onChange={(n) => {
          onChange?.(n);
          setV(n);
        }}
      />
    );
  }

  it.each(['0', '-1', '1000', '100', 'abc'])('[ORD-07] gõ "%s" bị từ chối, giữ số cũ, hiện lỗi', async (txt) => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Harness initial={3} onChange={onChange} />);
    const input = screen.getByTestId('qty-input');
    await user.clear(input);
    await user.type(input, `${txt}{Enter}`);
    expect(screen.getByTestId('qty-error')).toHaveTextContent('từ 1 đến 99');
    expect(input).toHaveValue('3');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('[ORD-08] gõ 99 được chấp nhận; nút + bị khóa ở 99, nút − bị khóa ở 1', async () => {
    const user = userEvent.setup();
    render(<Harness initial={1} />);
    expect(screen.getByTestId('qty-dec')).toBeDisabled();
    const input = screen.getByTestId('qty-input');
    await user.clear(input);
    await user.type(input, '99{Enter}');
    expect(input).toHaveValue('99');
    expect(screen.queryByTestId('qty-error')).not.toBeInTheDocument();
    expect(screen.getByTestId('qty-inc')).toBeDisabled();
  });
});

describe('NoteField', () => {
  it('[ORD-13] 200 ký tự hợp lệ; 201 ký tự hiện lỗi, không cắt ngầm', () => {
    const { rerender } = render(<NoteField label="Ghi chú" value={'a'.repeat(200)} onChange={() => {}} testId="n" />);
    expect(screen.getByTestId('n-counter')).toHaveTextContent('200 / 200');
    expect(screen.queryByTestId('note-error')).not.toBeInTheDocument();
    rerender(<NoteField label="Ghi chú" value={'a'.repeat(201)} onChange={() => {}} testId="n" />);
    expect(screen.getByTestId('n')).toHaveValue('a'.repeat(201));
    expect(screen.getByTestId('note-error')).toHaveTextContent('tối đa 200 ký tự');
  });
});

describe('Màn thực đơn, giỏ, đặt món', () => {
  const asCustomer = { auth: fakeAuth(USERS.customer) };

  it('[MENU-03] thực đơn: món hết có nhãn và nút khóa, món ẩn không hiện', async () => {
    renderWithRouter(<Route path="/khach/thuc-don" element={<MenuPage />} />, { path: '/khach/thuc-don', ...asCustomer });
    const cards = await screen.findAllByTestId('dish-card');
    expect(cards.map((c) => c.dataset.dishId)).not.toContain('m-canh-chua');
    const sold = cards.find((c) => c.dataset.dishId === 'm-goi-ngo-sen');
    expect(within(sold).getByTestId('sold-out-label')).toHaveTextContent('Hết món');
    expect(within(sold).getByTestId('btn-add-to-cart')).toBeDisabled();
  });

  it('[MENU-04] mở thực đơn với ?q=Phở chỉ hiện món chứa "Phở"', async () => {
    renderWithRouter(<Route path="/khach/thuc-don" element={<MenuPage />} />, { path: '/khach/thuc-don?q=Phở', ...asCustomer });
    const names = (await screen.findAllByTestId('dish-name')).map((n) => n.textContent);
    expect(names.length).toBeGreaterThan(0);
    expect(names.every((n) => n.includes('Phở'))).toBe(true);
  });

  it('[ORD-02] giỏ: tạm tính cập nhật khi tăng số lượng và khi xóa món', async () => {
    const user = userEvent.setup();
    await addToCart({ id: 'm-goi-cuon' });
    await addToCart({ id: 'm-com-nieu' });
    renderWithRouter(<Route path="/khach/gio-hang" element={<CartPage />} />, { path: '/khach/gio-hang', ...asCustomer });
    expect(await screen.findByTestId('cart-subtotal')).toHaveTextContent('326.000đ');
    const lineA = screen.getAllByTestId('cart-line').find((l) => l.dataset.dishId === 'm-goi-cuon');
    await user.click(within(lineA).getByTestId('qty-inc'));
    await waitFor(() => expect(screen.getByTestId('cart-subtotal')).toHaveTextContent('454.000đ'));
    const lineB = screen.getAllByTestId('cart-line').find((l) => l.dataset.dishId === 'm-com-nieu');
    await user.click(within(lineB).getByTestId('btn-remove'));
    await user.click(screen.getByTestId('btn-confirm'));
    await waitFor(() => expect(screen.getByTestId('cart-subtotal')).toHaveTextContent('256.000đ'));
    expect(screen.getAllByTestId('cart-line')).toHaveLength(1);
  });

  it('[ORD-09] giỏ trống: nút đặt món bị khóa và có thông báo', async () => {
    renderWithRouter(<Route path="/khach/dat-mon" element={<CheckoutPage />} />, { path: '/khach/dat-mon', ...asCustomer });
    expect(await screen.findByTestId('btn-place-order')).toBeDisabled();
    expect(screen.getByTestId('empty-cart-message')).toHaveTextContent('Giỏ hàng đang trống');
  });

  it('[ORD-04] thiếu số điện thoại: báo lỗi tại trường, vẫn ở màn đặt món', async () => {
    const user = userEvent.setup();
    await addToCart({ id: 'm-goi-cuon' });
    renderWithRouter(<Route path="/khach/dat-mon" element={<CheckoutPage />} />, { path: '/khach/dat-mon', ...asCustomer });
    const phone = await screen.findByTestId('input-customer-phone');
    await user.clear(phone);
    await user.click(screen.getByTestId('btn-place-order'));
    expect(await screen.findByText('Vui lòng nhập số điện thoại để Nếp liên hệ khi món sẵn sàng.')).toBeInTheDocument();
    expect(screen.getByTestId('checkout-page')).toBeInTheDocument();
  });

  it('[MGMT-04] mở chi tiết đơn của người khác: "Không tìm thấy đơn hàng", không lộ dữ liệu', async () => {
    renderWithRouter(<Route path="/khach/don-hang/:id" element={<OrderDetailPage />} />, { path: '/khach/don-hang/o-261028-050', ...asCustomer });
    expect(await screen.findByTestId('order-not-found')).toHaveTextContent('Không tìm thấy đơn hàng');
    expect(screen.queryByText('Trần Văn Bình')).not.toBeInTheDocument();
    expect(screen.queryByText('NEP-M-261028-050')).not.toBeInTheDocument();
  });
});
