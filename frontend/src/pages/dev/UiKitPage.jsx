import { useState } from 'react';
import Button from '../../components/Button.jsx';
import Alert from '../../components/Alert.jsx';
import StatusBadge from '../../components/StatusBadge.jsx';
import StatCard from '../../components/StatCard.jsx';
import DataTable from '../../components/DataTable.jsx';
import ConfirmDialog from '../../components/ConfirmDialog.jsx';
import Chips from '../../components/Chips.jsx';
import Logo from '../../components/Logo.jsx';
import { TextField, PasswordField, SelectField, TextAreaField, SearchInput } from '../../components/Field.jsx';
import { LoadingState, EmptyState, ErrorState } from '../../components/States.jsx';
import PageHeader, { SectionHeader } from '../../components/PageHeader.jsx';
import { useToast } from '../../components/toastContext.js';
import { TABLE_STATUS, ITEM_STATUS, ORDER_STATUS } from '../../utils/status.js';
import { formatMoney, formatDateTime } from '../../utils/format.js';

/** Trang tham khảo thành phần dùng chung: /ui (chỉ phục vụ phát triển, không có trong menu). */
export default function UiKitPage() {
  const [dialog, setDialog] = useState(null);
  const [chip, setChip] = useState('all');
  const [note, setNote] = useState('Ít cay, mắm gừng để riêng.');
  const toast = useToast();

  return (
    <div className="uikit">
      <PageHeader
        eyebrow="Phát triển · Thành phần dùng chung"
        title="Bộ thành phần Nếp"
        description="Tham khảo nhanh nút, ô nhập, bảng, thẻ chỉ số, nhãn trạng thái, hộp thoại và các trạng thái tải."
        actions={<Logo />}
      />

      <section className="uikit__section">
        <SectionHeader title="Nút" />
        <div className="row wrap">
          <Button>Đăng nhập</Button>
          <Button iconRight="arrowUpRight">Đặt bàn ngay</Button>
          <Button variant="secondary" icon="plus">Thêm vào giỏ</Button>
          <Button variant="danger" icon="x">Hủy món</Button>
          <Button variant="ghost" iconRight="arrowRight">Xem chi tiết</Button>
          <Button loading>Đang xử lý</Button>
          <Button disabled>Hết món</Button>
          <Button size="sm" variant="secondary" icon="refresh">Làm mới</Button>
        </div>
      </section>

      <section className="uikit__section">
        <SectionHeader title="Ô nhập" />
        <div className="uikit__grid">
          <TextField label="Email hoặc tên đăng nhập" placeholder="Nhập email hoặc tên đăng nhập" />
          <PasswordField label="Mật khẩu" placeholder="Nhập mật khẩu của bạn" hint="Ít nhất 8 ký tự, gồm chữ hoa, chữ thường và số." />
          <TextField label="Số điện thoại" defaultValue="09123" error="Nhập số điện thoại gồm 10 chữ số, bắt đầu bằng 0." />
          <SelectField label="Số khách" options={[{ value: 2, label: '02 người' }, { value: 4, label: '04 người' }]} />
          <TextAreaField label="Ghi chú cho bếp" optional="Không bắt buộc" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} />
          <SearchInput placeholder="Tìm món ăn, nguyên liệu yêu thích…" actionLabel="Tìm kiếm" />
        </div>
      </section>

      <section className="uikit__section">
        <SectionHeader title="Thông báo" />
        <div className="stack">
          <Alert tone="error" title="Chưa thể đăng nhập">
            Email, tên đăng nhập hoặc mật khẩu chưa đúng. Vui lòng kiểm tra và thử lại.
          </Alert>
          <Alert tone="success" title="Đã lưu thông tin">Thông tin cá nhân của bạn đã được cập nhật.</Alert>
          <Alert tone="info">Chỉ dành cho khách hàng. Tài khoản nhân viên do quản lý cấp.</Alert>
          <Alert tone="warning" action={<Button variant="ghost" size="sm" iconRight="arrowRight">Xem phiếu</Button>}>
            Ưu tiên #041 · Bàn A03 chờ 25 phút. Ghi chú: không dùng đậu phộng.
          </Alert>
          <div className="row">
            <Button variant="secondary" onClick={() => toast.show('Đã thêm Gỏi cuốn tôm vườn vào giỏ')}>Hiện toast</Button>
            <Button variant="secondary" onClick={() => toast.show('Không thể kết nối máy in', 'error')}>Toast lỗi</Button>
          </div>
        </div>
      </section>

      <section className="uikit__section">
        <SectionHeader title="Nhãn trạng thái" description="Theo quy ước nghiệp vụ: 5 trạng thái bàn, 5 trạng thái món, 6 trạng thái order." />
        <div className="stack">
          <div className="row wrap">{Object.keys(TABLE_STATUS).map((s) => <StatusBadge key={s} kind="table" status={s} />)}</div>
          <div className="row wrap">{Object.keys(ITEM_STATUS).map((s) => <StatusBadge key={s} kind="item" status={s} />)}</div>
          <div className="row wrap">{Object.keys(ORDER_STATUS).map((s) => <StatusBadge key={s} kind="order" status={s} />)}</div>
        </div>
      </section>

      <section className="uikit__section">
        <SectionHeader title="Thẻ chỉ số và bộ lọc" />
        <div className="grid-stats">
          <StatCard label="Doanh thu đã thu" value={formatMoney(24800000)} icon="wallet" note="42 đơn đã thanh toán · Gồm VAT" />
          <StatCard label="Đơn hàng hôm nay" value="48" icon="receipt" note="42 hoàn tất · 6 đang xử lý" />
          <StatCard label="Bàn có khách" value="06 / 12" icon="grid" note="50% công suất" />
          <StatCard label="Chờ lâu nhất" value="25 phút" icon="clock" note="Đơn #041 · Bàn A03" tone="alert" />
        </div>
        <div style={{ marginTop: 16 }}>
          <Chips value={chip} onChange={setChip} options={[{ value: 'all', label: 'Tất cả', count: 12 }, { value: 'a', label: 'Khu A', count: 6 }, { value: 'b', label: 'Khu B', count: 6 }]} />
        </div>
        <div style={{ marginTop: 16 }}>
          <Chips variant="pill" value="goi-y" options={[{ value: 'goi-y', label: 'Nếp gợi ý' }, { value: 'khai-vi', label: 'Khai vị' }, { value: 'mon-chinh', label: 'Món chính' }]} />
        </div>
      </section>

      <section className="uikit__section">
        <SectionHeader title="Bảng" />
        <DataTable
          columns={[
            { key: 'code', header: 'Đơn', render: (r) => <strong data-testid="order-code">{r.code}</strong> },
            { key: 'table', header: 'Bàn' },
            { key: 'time', header: 'Giờ tạo', render: (r) => formatDateTime(r.time) },
            { key: 'total', header: 'Giá trị', render: (r) => formatMoney(r.total) },
            { key: 'status', header: 'Trạng thái', render: (r) => <StatusBadge kind="order" status={r.status} data-testid="order-status" /> },
          ]}
          rows={[
            { id: 1, code: '#048', table: 'B06', time: '2026-10-28T19:28:00+07:00', total: 850000, status: 'NEW' },
            { id: 2, code: '#044', table: 'B02', time: '2026-10-28T19:20:00+07:00', total: 396000, status: 'PREPARING' },
          ]}
          footer={<span>2 đơn đang xử lý</span>}
        />
      </section>

      <section className="uikit__section">
        <SectionHeader title="Hộp thoại xác nhận" />
        <div className="row wrap">
          <Button variant="secondary" icon="logout" onClick={() => setDialog('logout')}>Hộp thoại đăng xuất</Button>
          <Button variant="secondary" icon="x" onClick={() => setDialog('cancel')}>Hủy món (bắt buộc lý do)</Button>
        </div>
        <ConfirmDialog
          open={dialog === 'logout'}
          icon="logout"
          title="Bạn muốn đăng xuất?"
          description="Bạn sẽ trở về trang chủ Nếp. Đơn đã đặt vẫn được lưu."
          confirmLabel="Xác nhận đăng xuất"
          confirmIcon="logout"
          onCancel={() => setDialog(null)}
          onConfirm={() => setDialog(null)}
        />
        <ConfirmDialog
          open={dialog === 'cancel'}
          icon="alertTriangle"
          tone="danger"
          title="Hủy món này?"
          description="Món Cơm niêu sườn nướng x2 sẽ chuyển sang Đã hủy, bếp nhận cảnh báo."
          confirmLabel="Xác nhận hủy"
          requireReason
          reasonLabel="Lý do hủy"
          onCancel={() => setDialog(null)}
          onConfirm={() => setDialog(null)}
        />
      </section>

      <section className="uikit__section">
        <SectionHeader title="Trạng thái đang tải / trống / lỗi" />
        <div className="stack">
          <LoadingState message="Đang tải tổng quan nhà hàng. Bạn vui lòng chờ trong giây lát…" />
          <div className="uikit__grid">
            <EmptyState eyebrow="Khách hàng" icon="bag" title="Chưa có đơn đang xử lý" description="Bữa ngon tiếp theo đang chờ bạn. Khám phá thực đơn và chọn món yêu thích." actionLabel="Khám phá thực đơn" />
            <EmptyState eyebrow="Nhân viên bếp" icon="pot" title="Đã xử lý hết đơn trong bếp" description="Không có phiếu đang chờ. Đơn mới sẽ xuất hiện tại khu vực Đơn vào bếp." actionLabel="Làm mới danh sách" actionIcon="refresh" />
          </div>
          <ErrorState bannerText="Kết nối tạm thời gián đoạn. Chưa thể tải danh sách đơn mới." title="Chưa tải được đơn vào bếp" onRetry={() => {}} note="Đồng bộ gần nhất: 19:28 · Liên hệ quản lý nếu lỗi tiếp tục." />
        </div>
      </section>
    </div>
  );
}
