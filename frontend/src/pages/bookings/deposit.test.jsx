// Đặt cọc đặt bàn (backend v6.5): adapter, bảng QR của khách, thông báo lỗi.
import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { toBooking } from '../../api/real/adapters.js';
import { bookingError } from '../../api/real/bookings.js';
import { ApiError } from '../../api/client.js';

vi.mock('../../api/bookings.js', () => ({
  getBookingDepositQr: vi.fn(async () => ({ bookingId: '7', amount: 200000, status: 'CHO_COC', reference: 'NEP COC 7', qrPayload: null, payee: 'NHA HANG NEP' })),
}));
vi.mock('../../components/LazyQrCode.jsx', () => ({ default: ({ value, ...p }) => <div data-testid={p['data-testid']} data-value={value} /> }));
const { default: DepositPanel } = await import('./DepositPanel.jsx');

describe('Đặt cọc', () => {
  it('adapter: CHO_COC -> PENDING, DA_COC -> PAID, KHONG_COC -> null', () => {
    expect(toBooking({ ma_dat_ban: 7, trang_thai_coc: 'CHO_COC', tien_coc: 200000 }).deposit).toEqual({ status: 'PENDING', amount: 200000 });
    expect(toBooking({ ma_dat_ban: 7, trang_thai_coc: 'DA_COC', tien_coc: 200000 }).deposit).toEqual({ status: 'PAID', amount: 200000 });
    expect(toBooking({ ma_dat_ban: 7, trang_thai_coc: 'KHONG_COC', tien_coc: 0 }).deposit).toBeNull();
    expect(toBooking({ ma_dat_ban: 7 }).deposit).toBeNull();
  });

  it('lỗi DEPOSIT_REQUIRED được dịch ra câu tiếng Việt dễ hiểu', () => {
    const e = bookingError(new ApiError(409, 'DEPOSIT_REQUIRED', 'Cần thanh toán cọc 200.000đ trước khi nhận bàn'));
    expect(e.message).toMatch(/cọc/);
    expect(e.message).toMatch(/nhận bàn/);
  });

  it('chưa cọc: báo số tiền, bấm lấy mã QR -> hiện QR, số tiền, nội dung chuyển khoản, người nhận', async () => {
    render(<DepositPanel booking={{ id: '7', status: 'BOOKED', deposit: { status: 'PENDING', amount: 200000 } }} />);
    expect(screen.getByTestId('deposit-required')).toHaveTextContent('200.000');
    await userEvent.setup().click(screen.getByTestId('btn-show-deposit-qr'));
    await waitFor(() => expect(screen.getByTestId('deposit-qr')).toBeInTheDocument());
    expect(screen.getByTestId('deposit-qr')).toHaveAttribute('data-value', 'NEP COC 7');
    expect(screen.getByTestId('deposit-reference')).toHaveTextContent('NEP COC 7');
    expect(screen.getByTestId('deposit-amount')).toHaveTextContent('200.000');
  });

  it('đã cọc: báo đã cọc, không hiện nút QR; không có cọc hoặc đã hủy: không hiện gì', () => {
    const { rerender, container } = render(<DepositPanel booking={{ id: '7', status: 'BOOKED', deposit: { status: 'PAID', amount: 200000 } }} />);
    expect(screen.getByTestId('deposit-paid')).toBeInTheDocument();
    expect(screen.queryByTestId('btn-show-deposit-qr')).toBeNull();
    rerender(<DepositPanel booking={{ id: '7', status: 'BOOKED', deposit: null }} />);
    expect(container).toBeEmptyDOMElement();
    rerender(<DepositPanel booking={{ id: '7', status: 'CANCELLED', deposit: { status: 'PENDING', amount: 1 } }} />);
    expect(container).toBeEmptyDOMElement();
  });
});
