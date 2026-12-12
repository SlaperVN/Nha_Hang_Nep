import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import Chips from '../../components/Chips.jsx';
import { SearchInput } from '../../components/Field.jsx';
import { useAuth } from '../../auth/authContext.js';
import { ORDER_STATUS } from '../../utils/status.js';
import PageHeader from '../../components/PageHeader.jsx';
import Button from '../../components/Button.jsx';
import StatusBadge from '../../components/StatusBadge.jsx';
import OverdueBadge from '../../components/OverdueBadge.jsx';
import DataTable from '../../components/DataTable.jsx';
import Icon from '../../components/Icon.jsx';
import { LoadingState } from '../../components/States.jsx';
import useLive from '../../hooks/useLive.js';
import { getOpenOrders, getAllOrders } from '../../api/kitchen.js';
import { orderItemsTotal } from '../../api/orders.js';
import { formatMoney, formatTime } from '../../utils/format.js';
import { ServerNotices } from './StaffShared.jsx';
import { useReadOnlyStaff } from '../../auth/readOnly.js';

/** Đơn đang mở tại nhà hàng (ảnh "Quản lý đơn món mới") — dùng cho phục vụ (/phuc-vu/don-mon) và quản lý (/quan-ly/don-hang). */
export default function StaffOrdersPage({ base, eyebrow, payBase, allStatuses = false }) {
  const { user } = useAuth();
  const readOnly = useReadOnlyStaff();
  // Quản lý: mọi đơn, lọc theo trạng thái, tìm theo mã đơn hoặc số bàn (TC-MGMT-01). Phục vụ: đơn đang mở.
  const res = useLive(() => (allStatuses ? getAllOrders({}, user) : getOpenOrders()), ['orders'], [allStatuses, user?.id]);
  const [status, setStatus] = useState('all');
  const [q, setQ] = useState('');
  const k = q.trim().toLowerCase();
  const shown = (res.data ?? []).filter((o) => (status === 'all' || o.status === status) && (!k || o.code.toLowerCase().includes(k) || `bàn ${o.table ?? ''}`.toLowerCase().includes(k) || (o.table ?? '').toLowerCase() === k));
  const { state } = useLocation();
  return (
    <div data-testid="staff-orders">
      <PageHeader
        eyebrow={eyebrow}
        title="Đơn món đang phục vụ"
        description="Tạo đơn cho khách tại chỗ, gọi thêm món và theo dõi trạng thái từng món."
        actions={
          <span className="editor-head-actions">
            {payBase ? (
              <Button variant="secondary" size="lg" icon="wallet" to={payBase} data-testid="btn-payments">
                Thanh toán &amp; hóa đơn
              </Button>
            ) : null}
            {!readOnly ? (
              <Button icon="plus" size="lg" to={`${base}/tao`} data-testid="btn-create-order">
                Đặt món hộ khách
              </Button>
            ) : null}
          </span>
        }
      />
      {state?.message ? <p className="alert alert--success alert--flat">{state.message}</p> : null}
      <ServerNotices />
      {allStatuses ? (
        <div className="pay-toolbar">
          <Chips label="Trạng thái đơn" value={status} onChange={setStatus} options={[{ value: 'all', label: 'Tất cả', count: (res.data ?? []).length }, ...Object.keys(ORDER_STATUS).map((s) => ({ value: s, label: ORDER_STATUS[s].label, count: (res.data ?? []).filter((o) => o.status === s).length }))]} />
          <SearchInput placeholder="Tìm mã đơn hoặc số bàn…" value={q} onChange={(e) => setQ(e.target.value)} className="pay-search" data-testid="orders-search" />
        </div>
      ) : null}
      {res.status === 'loading' && !res.data ? (
        <LoadingState message="Đang tải đơn…" cards={2} chart={false} />
      ) : (
        <DataTable
          caption="Đơn đang mở"
          columns={[
            {
              key: 'code',
              header: 'Đơn / Bàn',
              render: (o) => (
                <>
                  <strong data-testid="order-code">{o.code}</strong>
                  <span className="cell-sub">{o.type === 'TAKEAWAY' ? `Mang đi · ${o.customer?.name ?? ''}` : o.tableName ?? `Bàn ${o.table}`}</span>
                </>
              ),
            },
            {
              key: 'items',
              header: 'Món / Số lượng',
              // F4: GET /orders (danh sách) không trả items -> hiện so_dong_mon (số dòng món) của backend.
              render: (o) =>
                o.items.length ? (
                  <span className="cell-lines">
                    {o.items.filter((i) => i.status !== 'CANCELLED').map((i) => (
                      <span key={i.id}>
                        {i.qty}× {i.name}
                      </span>
                    ))}
                  </span>
                ) : o.source === 'backend' ? (
                  <span className="cell-sub" data-testid="order-line-count">
                    {o.lineCount ?? 0} dòng món{o.readyLines ? ` · ${o.readyLines} đã xong` : ''}
                  </span>
                ) : null,
            },
            { key: 'at', header: 'Giờ', render: (o) => formatTime(o.createdAt) },
            // F4: tiền món = tien_tam_tinh của backend (danh sách không có items); mô phỏng cộng từ món.
            { key: 'total', header: 'Tiền món', render: (o) => <span data-testid="order-items-total">{formatMoney(orderItemsTotal(o))}</span> },
            { key: 'status', header: 'Trạng thái', render: (o) => (<><StatusBadge kind="order" status={o.status} data-testid="order-status" /><OverdueBadge order={o} /></>) },
            {
              key: 'act',
              header: 'Thao tác',
              render: (o) => (
                <Link to={`${base}/${o.id}`} className="link-arrow" data-testid="btn-open-order">
                  Cập nhật <Icon name="arrowRight" size={14} />
                </Link>
              ),
            },
          ]}
          rows={shown.slice().sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))}
          rowProps={(o) => ({ 'data-testid': 'staff-order-row', 'data-order-code': o.code })}
          empty="Chưa có đơn đang mở."
          footer={<span>{allStatuses ? `${shown.length} / ${(res.data ?? []).length} đơn` : `${(res.data ?? []).length} đơn đang mở`}</span>}
        />
      )}
    </div>
  );
}
