import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route } from 'react-router-dom';
import PaymentPage from './PaymentPage.jsx';
import PaymentsPage from './PaymentsPage.jsx';
import BillLines from './BillLines.jsx';
import { renderWithRouter, fakeAuth, USERS } from '../../test/utils.jsx';

const payPage = (orderId, user = USERS.server) =>
  renderWithRouter(<Route path="/phuc-vu/thanh-toan/:orderId" element={<PaymentPage base="/phuc-vu/thanh-toan" eyebrow="Phục vụ" />} />, {
    path: `/phuc-vu/thanh-toan/${orderId}`,
    auth: fakeAuth(user),
  });

beforeEach(() => localStorage.clear());

describe('Màn thanh toán', () => {
  it('[PAY-01] BillLines hiện đủ 5 dòng: Tạm tính, Giảm giá, Phí dịch vụ, VAT, Tổng', () => {
    render(<BillLines bill={{ subtotal: 200000, discount: 0, serviceRate: 0.05, serviceFee: 10000, vatRate: 0.08, vat: 16800, total: 226800, portions: 2 }} />);
    const lines = within(screen.getByTestId('bill-lines'));
    expect(lines.getByText('Tạm tính · 2 phần')).toBeInTheDocument();
    expect(screen.getByTestId('bill-discount')).toHaveTextContent('0đ');
    expect(lines.getByText('Phí dịch vụ 5%')).toBeInTheDocument();
    expect(screen.getByTestId('bill-service')).toHaveTextContent('10.000đ');
    expect(lines.getByText('VAT 8%')).toBeInTheDocument();
    expect(screen.getByTestId('bill-vat')).toHaveTextContent('16.800đ');
    expect(screen.getByTestId('bill-total')).toHaveTextContent('226.800đ');
  });

  it('[PAY-12] tiền mặt thiếu: báo thiếu bao nhiêu, khóa nút xác nhận; đủ thì hiện tiền thừa', async () => {
    const user = userEvent.setup();
    payPage('o-k044', USERS.manager);
    await screen.findByTestId('payment-page');
    await user.click(screen.getByTestId('check-early-approval'));
    await user.type(screen.getByTestId('input-approval-reason'), 'Khách về sớm');
    await user.type(screen.getByTestId('input-cash'), '400000');
    expect(screen.getByTestId('cash-short')).toHaveTextContent('Khách đưa thiếu 49.064đ.');
    expect(screen.getByTestId('btn-confirm-cash')).toBeDisabled();
    await user.clear(screen.getByTestId('input-cash'));
    await user.type(screen.getByTestId('input-cash'), '500.000');
    expect(screen.getByTestId('cash-change')).toHaveTextContent('50.936đ');
    expect(screen.getByTestId('btn-confirm-cash')).toBeEnabled();
  });

  it('[PAY-21] còn món chưa phục vụ: Phục vụ thấy cảnh báo và không xác nhận được', async () => {
    const user = userEvent.setup();
    payPage('o-k041');
    expect(await screen.findByTestId('unserved-warning')).toHaveTextContent('Còn 4 phần chưa phục vụ');
    await user.click(screen.getAllByTestId('btn-quick-cash')[0]);
    expect(screen.getByTestId('btn-confirm-cash')).toBeDisabled();
    expect(screen.queryByTestId('check-early-approval')).not.toBeInTheDocument();
  });

  it('[PAY-09] mã không hợp lệ báo lỗi ngay dưới ô nhập', async () => {
    const user = userEvent.setup();
    payPage('o-k039');
    await user.type(await screen.findByTestId('input-voucher'), 'abcxyz');
    await user.click(screen.getByTestId('btn-apply-voucher'));
    expect(await screen.findByTestId('voucher-error')).toHaveTextContent('Mã ABCXYZ không hợp lệ.');
    expect(screen.getByTestId('bill-discount')).toHaveTextContent('0đ');
  });

  it('[PAY-22] danh sách mã khuyến mãi mặc định chỉ hiện mã còn hiệu lực', async () => {
    renderWithRouter(<Route path="/phuc-vu/thanh-toan" element={<PaymentsPage base="/phuc-vu/thanh-toan" eyebrow="Phục vụ" />} />, {
      path: '/phuc-vu/thanh-toan?tab=voucher',
      auth: fakeAuth(USERS.server),
    });
    const rows = await screen.findAllByTestId('voucher-row');
    expect(rows.every((r) => r.dataset.state === 'VALID')).toBe(true);
    expect(rows.map((r) => r.dataset.code)).not.toContain('HETLUOT');
  });
});
