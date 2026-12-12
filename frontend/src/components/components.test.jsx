import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import StatusBadge from './StatusBadge.jsx';
import ConfirmDialog from './ConfirmDialog.jsx';
import DishCard from './DishCard.jsx';
import OtpInput from './OtpInput.jsx';
import DataTable from './DataTable.jsx';
import Button from './Button.jsx';
import Alert from './Alert.jsx';
import StatCard from './StatCard.jsx';
import { TextField, PasswordField, TextAreaField } from './Field.jsx';
import { LoadingState, EmptyState, ErrorState } from './States.jsx';
import { TABLE_STATUS, ITEM_STATUS, ORDER_STATUS } from '../utils/status.js';
import { useState } from 'react';

describe('StatusBadge — nhãn trạng thái theo quy ước', () => {
  it('[TBL-01] đủ 5 trạng thái bàn với đúng nhãn', () => {
    render(
      <>
        {Object.keys(TABLE_STATUS).map((s) => (
          <StatusBadge key={s} kind="table" status={s} />
        ))}
      </>,
    );
    for (const label of ['Trống', 'Đã đặt trước', 'Đang phục vụ', 'Chờ thanh toán', 'Đang dọn']) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }
  });
  it('đủ 5 trạng thái món và 6 trạng thái order', () => {
    expect(Object.values(ITEM_STATUS).map((s) => s.label)).toEqual(['Mới', 'Đang nấu', 'Sẵn sàng', 'Đã phục vụ', 'Đã hủy']);
    expect(Object.values(ORDER_STATUS).map((s) => s.label)).toEqual(['Mới', 'Đang chế biến', 'Sẵn sàng', 'Hoàn tất', 'Đã thanh toán', 'Đã hủy']);
  });
  it('gắn data-status và lớp tông màu', () => {
    render(<StatusBadge kind="order" status="PREPARING" data-testid="order-status" />);
    const el = screen.getByTestId('order-status');
    expect(el).toHaveTextContent('Đang chế biến');
    expect(el).toHaveAttribute('data-status', 'PREPARING');
    expect(el.className).toContain('badge--neutral');
  });
});

describe('ConfirmDialog — hộp thoại xác nhận', () => {
  it('đóng khi bấm Hủy hoặc phím Esc, không gọi onConfirm', async () => {
    const user = userEvent.setup();
    const onCancel = vi.fn();
    const onConfirm = vi.fn();
    render(<ConfirmDialog open title="Bạn muốn đăng xuất?" onCancel={onCancel} onConfirm={onConfirm} />);
    expect(screen.getByRole('dialog', { name: 'Bạn muốn đăng xuất?' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Hủy' }));
    await user.keyboard('{Escape}');
    expect(onCancel).toHaveBeenCalledTimes(2);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('[MGMT-13] bắt buộc nhập lý do: để trống thì từ chối, có lý do thì xác nhận kèm lý do', async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    render(<ConfirmDialog open title="Hủy món này?" requireReason reasonLabel="Lý do hủy" onCancel={() => {}} onConfirm={onConfirm} confirmLabel="Xác nhận hủy" />);
    await user.click(screen.getByTestId('btn-confirm'));
    expect(onConfirm).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent('Vui lòng nhập lý do');
    await user.type(screen.getByTestId('input-cancel-reason'), '  Khách đổi ý  ');
    await user.click(screen.getByTestId('btn-confirm'));
    expect(onConfirm).toHaveBeenCalledWith('Khách đổi ý');
  });

  it('không render khi open = false', () => {
    render(<ConfirmDialog open={false} title="X" />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('DishCard — thẻ món', () => {
  const dish = { id: 'd1', name: 'Gỏi cuốn tôm vườn', price: 128000, image: '/x.jpg', shortDescription: 'Mô tả', status: 'AVAILABLE' };

  it('hiện giá dạng 128.000đ và gọi onAdd khi bấm Thêm vào giỏ', async () => {
    const user = userEvent.setup();
    const onAdd = vi.fn();
    render(<DishCard dish={dish} categoryName="Khai vị" onAdd={onAdd} />);
    expect(screen.getByText('128.000đ')).toBeInTheDocument();
    await user.click(screen.getByTestId('btn-add-to-cart'));
    expect(onAdd).toHaveBeenCalledWith(dish);
  });

  it('[MENU-03] món hết: nhãn "Hết món", nút thêm bị khóa, không gọi onAdd', async () => {
    const user = userEvent.setup();
    const onAdd = vi.fn();
    render(<DishCard dish={{ ...dish, status: 'SOLD_OUT' }} categoryName="Khai vị" onAdd={onAdd} />);
    expect(screen.getByTestId('sold-out-label')).toHaveTextContent('Hết món');
    const btn = screen.getByTestId('btn-add-to-cart');
    expect(btn).toBeDisabled();
    expect(btn).toHaveAccessibleName('Gỏi cuốn tôm vườn đã hết món');
    await user.click(btn);
    expect(onAdd).not.toHaveBeenCalled();
  });

  it('[MENU-03] biến thể nút tròn "+" cũng bị khóa khi hết món', () => {
    render(<DishCard dish={{ ...dish, status: 'SOLD_OUT' }} variant="compact" />);
    expect(screen.getByTestId('btn-add-to-cart')).toBeDisabled();
  });
});

describe('OtpInput — 6 ô mã OTP', () => {
  function Harness() {
    const [v, setV] = useState('');
    return (
      <>
        <OtpInput value={v} onChange={setV} />
        <output data-testid="value">{v}</output>
      </>
    );
  }

  it('gõ từng số thì tự chuyển ô; Backspace lùi ô', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const cells = within(screen.getByTestId('input-otp')).getAllByRole('textbox');
    expect(cells).toHaveLength(6);
    await user.click(cells[0]);
    await user.keyboard('123');
    expect(screen.getByTestId('value')).toHaveTextContent('123');
    expect(cells[3]).toHaveFocus();
    await user.keyboard('{Backspace}');
    expect(screen.getByTestId('value')).toHaveTextContent('12');
  });

  it('dán cả mã vào một ô và bỏ ký tự không phải số', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const cells = within(screen.getByTestId('input-otp')).getAllByRole('textbox');
    await user.click(cells[0]);
    await user.paste('63-48 21');
    expect(screen.getByTestId('value')).toHaveTextContent('634821');
  });
});

describe('Ô nhập, nút, thông báo', () => {
  it('TextField hiện lỗi theo trường và gắn aria-invalid', () => {
    render(<TextField label="Email" error="Email chưa đúng định dạng." data-testid="email" />);
    expect(screen.getByTestId('email')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('Email')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Email chưa đúng định dạng.');
  });

  it('PasswordField bật/tắt hiện mật khẩu', async () => {
    const user = userEvent.setup();
    render(<PasswordField label="Mật khẩu" />);
    const input = screen.getByLabelText('Mật khẩu');
    expect(input).toHaveAttribute('type', 'password');
    await user.click(screen.getByRole('button', { name: 'Hiện mật khẩu' }));
    expect(input).toHaveAttribute('type', 'text');
  });

  it('[ORD-13] ô ghi chú giới hạn 200 ký tự và hiện bộ đếm', () => {
    render(<TextAreaField label="Ghi chú cho bếp" maxLength={200} value={'a'.repeat(26)} onChange={() => {}} />);
    expect(screen.getByLabelText('Ghi chú cho bếp')).toHaveAttribute('maxLength', '200');
    expect(screen.getByText('26 / 200')).toBeInTheDocument();
  });

  it('Button loading thì bị khóa và có aria-busy; to= thì là liên kết', () => {
    render(
      <MemoryRouter>
        <Button loading>Đăng nhập</Button>
        <Button to="/dang-ky">Đăng ký</Button>
      </MemoryRouter>,
    );
    expect(screen.getByRole('button', { name: 'Đăng nhập' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Đăng nhập' })).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByRole('link', { name: 'Đăng ký' })).toHaveAttribute('href', '/dang-ky');
  });

  it('Alert lỗi dùng role="alert", thông tin dùng role="status"', () => {
    render(
      <>
        <Alert tone="error" title="Chưa thể đăng nhập">Sai</Alert>
        <Alert tone="info">Lưu ý</Alert>
      </>,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Chưa thể đăng nhập');
    expect(screen.getByRole('status')).toHaveTextContent('Lưu ý');
  });

  it('StatCard hiện nhãn, giá trị, ghi chú', () => {
    render(<StatCard label="Đơn hàng hôm nay" value="48" note="42 hoàn tất" />);
    expect(screen.getByText('Đơn hàng hôm nay')).toBeInTheDocument();
    expect(screen.getByText('48')).toBeInTheDocument();
  });
});

describe('DataTable', () => {
  const columns = [
    { key: 'code', header: 'Đơn' },
    { key: 'table', header: 'Bàn' },
  ];
  it('render tiêu đề cột và từng dòng', () => {
    render(<DataTable columns={columns} rows={[{ id: 1, code: '#048', table: 'B06' }]} footer="1 đơn" />);
    expect(screen.getByRole('columnheader', { name: 'Đơn' })).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: '#048' })).toBeInTheDocument();
    expect(screen.getByText('1 đơn')).toBeInTheDocument();
  });
  it('hiện thông báo khi không có dòng', () => {
    render(<DataTable columns={columns} rows={[]} empty="Chưa có đơn hàng trong ca." />);
    expect(screen.getByRole('cell', { name: 'Chưa có đơn hàng trong ca.' })).toBeInTheDocument();
  });
});

describe('Trạng thái đang tải / trống / lỗi', () => {
  it('LoadingState có aria-busy và thông điệp', () => {
    const { container } = render(<LoadingState message="Đang tải tổng quan nhà hàng…" />);
    expect(container.firstChild).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByRole('status')).toHaveTextContent('Đang tải tổng quan nhà hàng…');
  });
  it('EmptyState gọi hành động', async () => {
    const user = userEvent.setup();
    const onAction = vi.fn();
    render(<EmptyState title="Đã xử lý hết đơn trong bếp" actionLabel="Làm mới danh sách" onAction={onAction} />);
    await user.click(screen.getByRole('button', { name: 'Làm mới danh sách' }));
    expect(onAction).toHaveBeenCalled();
  });
  it('ErrorState có thông báo lỗi và nút Thử lại', async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();
    render(<ErrorState title="Chưa tải được đơn vào bếp" onRetry={onRetry} />);
    expect(screen.getByTestId('error-message')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Thử lại' }));
    expect(onRetry).toHaveBeenCalled();
  });
});
