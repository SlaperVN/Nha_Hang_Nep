import { beforeEach, describe, expect, it } from 'vitest';
import { screen, within, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route } from 'react-router-dom';
import TablesPage from './TablesPage.jsx';
import { renderWithRouter, fakeAuth, USERS } from '../../test/utils.jsx';

const managerPage = () =>
  renderWithRouter(<Route path="/quan-ly/ban" element={<TablesPage manage title="Quản lý bàn" eyebrow="Quản lý" ordersBase="/quan-ly/don-hang" />} />, {
    path: '/quan-ly/ban',
    auth: fakeAuth(USERS.manager),
  });
const serverPage = () =>
  renderWithRouter(<Route path="/phuc-vu/so-do-ban" element={<TablesPage title="Sơ đồ bàn" eyebrow="Phục vụ" ordersBase="/phuc-vu/don-mon" />} />, {
    path: '/phuc-vu/so-do-ban',
    auth: fakeAuth(USERS.server),
  });
const ids = () => screen.getAllByTestId('table-card').map((c) => c.dataset.tableId);
const cardOf = (id) => screen.getAllByTestId('table-card').find((c) => c.dataset.tableId === id);

beforeEach(() => localStorage.clear());

describe('TablesPage · sơ đồ bàn', () => {
  it('[TBL-01] hiển thị theo tầng, khu vực; thống kê và chú giải đủ 5 trạng thái', async () => {
    managerPage();
    expect(await screen.findAllByTestId('table-card')).toHaveLength(12);
    expect(screen.getAllByTestId('floor-section').map((s) => s.dataset.floor)).toEqual(['Tầng 1', 'Tầng 2']);
    expect(screen.getAllByTestId('area-section').map((s) => s.dataset.area)).toEqual(['Khu A', 'Khu B']);
    expect(within(screen.getByTestId('table-legend')).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      'Trống',
      'Đã đặt trước',
      'Đang phục vụ',
      'Chờ thanh toán',
      'Đang dọn',
    ]);
    expect(screen.getByTestId('stat-total')).toHaveTextContent('12');
    expect(screen.getByTestId('stat-EMPTY')).toHaveTextContent('02');
    expect(within(cardOf('A03')).getByTestId('table-line')).toHaveTextContent('Đơn #041 · 722.000đ');
    expect(within(cardOf('A06')).getByTestId('table-line')).toHaveTextContent('DB025 · Trần Ngọc Mai · 19:45');
  });

  it('[TBL-01] lọc tầng, trạng thái, sức chứa; không có kết quả thì hiện "Xóa bộ lọc"', async () => {
    const user = userEvent.setup();
    managerPage();
    await screen.findAllByTestId('table-card');
    await user.click(screen.getByRole('button', { name: /^Tầng 2/ }));
    expect(ids()).toEqual(['B01', 'B02', 'B03', 'B04', 'B05', 'B06']);
    await user.selectOptions(screen.getByTestId('filter-status'), 'EMPTY');
    expect(ids()).toEqual(['B05']);
    expect(screen.getByTestId('active-filters')).toHaveTextContent('Tầng 2');
    await user.selectOptions(screen.getByTestId('filter-seats'), '6');
    await user.type(screen.getByTestId('filter-search'), 'C01');
    expect(screen.getByTestId('tables-no-result')).toHaveTextContent('0 kết quả · Tổng số bàn của nhà hàng vẫn là 12');
    await user.click(screen.getByTestId('btn-clear-filters'));
    expect(ids()).toHaveLength(12);
  });

  it('[TBL-12] Phục vụ không có nút tạo, sửa, xóa bàn', async () => {
    const user = userEvent.setup();
    serverPage();
    await screen.findAllByTestId('table-card');
    expect(screen.queryByTestId('btn-create-table')).not.toBeInTheDocument();
    await user.click(within(cardOf('A03')).getByTestId('btn-table-detail'));
    expect(screen.getByTestId('btn-update-status')).toBeInTheDocument();
    expect(screen.getByTestId('btn-transfer')).toBeInTheDocument();
    expect(screen.queryByTestId('btn-edit-table')).not.toBeInTheDocument();
    expect(screen.queryByTestId('btn-delete-table')).not.toBeInTheDocument();
  });

  it('chưa có bàn: Quản lý thấy "Bắt đầu với bàn đầu tiên"', async () => {
    localStorage.setItem('nep.mock.tables', '[]');
    managerPage();
    expect(await screen.findByTestId('tables-empty-first')).toHaveTextContent('Bắt đầu với bàn đầu tiên');
    expect(screen.getByTestId('btn-create-first-table')).toBeInTheDocument();
  });
});

describe('TablesPage · hộp thoại', () => {
  it('[TBL-04] Khách rời đi khi còn đơn chưa thanh toán: báo lỗi trong hộp thoại', async () => {
    const user = userEvent.setup();
    serverPage();
    await screen.findAllByTestId('table-card');
    await user.click(within(cardOf('A03')).getByTestId('btn-table-detail'));
    await user.click(screen.getByTestId('btn-update-status'));
    await user.click(screen.getAllByTestId('status-option').find((o) => o.dataset.action === 'LEAVE'));
    await user.click(screen.getByTestId('btn-confirm-status'));
    expect(await screen.findByTestId('dialog-error')).toHaveTextContent('Bàn A03 còn đơn #041 chưa thanh toán (722.000đ)');
  });

  it('[TBL-10] tạo bàn: kiểm tra dữ liệu trước khi gửi, hợp lệ thì bàn mới xuất hiện', async () => {
    const user = userEvent.setup();
    managerPage();
    await screen.findAllByTestId('table-card');
    await user.click(screen.getByTestId('btn-create-table'));
    await user.click(screen.getByTestId('btn-save-table'));
    expect(screen.getByTestId('form-errors')).toHaveTextContent('Chưa thể tạo bàn · Có 3 lỗi cần sửa.');
    expect(screen.getByText('Vui lòng nhập số bàn.')).toBeInTheDocument();
    await user.type(screen.getByTestId('input-table-id'), 'B07');
    await user.selectOptions(screen.getByTestId('select-table-area'), 'Khu B');
    await user.type(screen.getByTestId('input-table-seats'), '4');
    await user.click(screen.getByTestId('btn-save-table'));
    await waitFor(() => expect(cardOf('B07')).toBeTruthy());
    expect(cardOf('B07')).toHaveAttribute('data-status', 'EMPTY');
    expect(screen.getByTestId('table-qr')).toHaveTextContent('QR-BAN-13');
  });

  it('[TBL-11] xóa bàn có đơn mở: chỉ báo lý do, không có nút xóa', async () => {
    const user = userEvent.setup();
    managerPage();
    await screen.findAllByTestId('table-card');
    await user.click(within(cardOf('A02')).getByTestId('btn-table-detail'));
    await user.click(screen.getByTestId('btn-delete-table'));
    expect(await screen.findByTestId('delete-block')).toHaveTextContent('đơn #039 chưa thanh toán (594.000đ)');
    expect(screen.queryByTestId('btn-confirm-delete')).not.toBeInTheDocument();
  });
});
