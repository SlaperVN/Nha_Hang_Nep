import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CardPaymentForm } from './CardPayment.jsx';
import TableQrPayment from './TableQrPayment.jsx';
import { setApiMode } from '../../api/apiMode.js';
import { resetRealSessionForTest, setTableSession } from '../../api/real/session.js';

// Thanh toán thẻ tượng trưng (lỗi 8). fetch GIẢ, không gọi backend thật.
const ok = (data, status = 200) => ({ status, ok: status < 400, json: async () => ({ success: true, data }) });

async function fillCard(user, { number = '4111 1111 1111 1111', holder = 'nguyen van a', expiry = '1130', cvv = '123' } = {}) {
  await user.type(screen.getByTestId('input-card-number'), number);
  await user.type(screen.getByTestId('input-card-holder'), holder);
  await user.type(screen.getByTestId('input-card-expiry'), expiry);
  await user.type(screen.getByTestId('input-card-cvv'), cvv);
}

describe('Form thẻ tượng trưng', () => {
  it('sai định dạng: báo lỗi từng ô, không gọi onPay', async () => {
    const onPay = vi.fn();
    const user = userEvent.setup();
    render(<CardPaymentForm amount={100000} onPay={onPay} />);
    await fillCard(user, { number: '1234 5678', holder: '1', expiry: '01', cvv: '1' });
    await user.click(screen.getByTestId('btn-card-pay'));
    expect(screen.getByText('Số thẻ không hợp lệ.')).toBeInTheDocument();
    expect(screen.getByText('Nhập hạn thẻ dạng MM/YY.')).toBeInTheDocument();
    expect(screen.getByText('CVV gồm 3 hoặc 4 chữ số.')).toBeInTheDocument();
    expect(onPay).not.toHaveBeenCalled();
  });

  it('hợp lệ: chỉ trả 4 số cuối đã che; số thẻ và CVV bị xóa khỏi form', async () => {
    const onPay = vi.fn();
    const user = userEvent.setup();
    render(<CardPaymentForm amount={100000} onPay={onPay} />);
    await fillCard(user);
    expect(screen.getByTestId('input-card-expiry')).toHaveValue('11/30');
    await user.click(screen.getByTestId('btn-card-pay'));
    expect(onPay).toHaveBeenCalledWith({ last4: '1111', masked: '•••• •••• •••• 1111', holder: 'NGUYEN VAN A' });
    expect(screen.getByTestId('input-card-number')).toHaveValue('');
    expect(screen.getByTestId('input-card-cvv')).toHaveValue('');
  });
});

// Yêu cầu đổi (final8, ý kiến tester 3): khách tại bàn không còn "thanh toán thẻ"; [PAY-14] nay kiểm "Chuyển khoản bằng mã QR".
describe('[PAY-14] Khách tại bàn chuyển khoản bằng mã QR (backend thật)', () => {
  beforeEach(() => {
    resetRealSessionForTest();
    setApiMode('real');
    setTableSession('5', { tableToken: 'tbl-5', code: 'QR-BAN-05', at: Date.now() });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    setApiMode('mock');
  });

  it('POST /public/table-session/pay-qr bằng table token, hiện mã QR, số tiền, nội dung chuyển khoản, đếm ngược con_lai_giay', async () => {
    const fetchMock = vi.fn(async () => ok({ ma_thanh_toan: 15, ma_don_hang: 33, ma_don: 'DH-0033', so_tien: 122472, noi_dung_chuyen_khoan: 'NEP DH-0033', trang_thai: 'CHO_XU_LY', het_han_luc: '2026-11-15T03:05:00Z', con_lai_giay: 300 }, 201));
    vi.stubGlobal('fetch', fetchMock);
    const user = userEvent.setup();
    render(<TableQrPayment tableId="5" total={122472} />);
    expect(screen.queryByTestId('input-card-number')).toBeNull();
    await user.click(screen.getByTestId('btn-pay-qr'));
    const box = await screen.findByTestId('table-payment');
    expect(box).toHaveAttribute('data-status', 'PENDING');
    expect(screen.getByTestId('table-pay-reference')).toHaveTextContent('NEP DH-0033');
    expect(screen.getByTestId('table-pay-countdown')).toHaveTextContent('05:00');
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toContain('/api/v1/public/table-session/pay-qr');
    expect(init.headers.Authorization).toBe('Bearer tbl-5');
    expect(init.body).toBe('{}');
  });
});
