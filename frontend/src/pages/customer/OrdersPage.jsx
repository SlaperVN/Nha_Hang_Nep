import { useState } from 'react';
import { Link } from 'react-router-dom';
import Button from '../../components/Button.jsx';
import Icon from '../../components/Icon.jsx';
import StatCard from '../../components/StatCard.jsx';
import StatusBadge from '../../components/StatusBadge.jsx';
import OverdueBadge from '../../components/OverdueBadge.jsx';
import { SearchInput, SelectField } from '../../components/Field.jsx';
import { EmptyState, ErrorState, LoadingState } from '../../components/States.jsx';
import { useToast } from '../../components/toastContext.js';
import useAsync from '../../hooks/useAsync.js';
import useCart from '../../hooks/useCart.js';
import { useAuth } from '../../auth/authContext.js';
import { getMyOrders, orderTotal, orderItemsTotal } from '../../api/orders.js';
import { ORDER_STATUS } from '../../utils/status.js';
import { formatDateTime, formatMoney, formatTime, pad2 } from '../../utils/format.js';

const IN_PROGRESS = ['NEW', 'PREPARING', 'READY'];
const DONE = ['COMPLETED', 'PAID'];

/** Đơn hàng & Thanh toán · Đơn hàng (ảnh cùng tên). Chỉ hiện đơn của chính khách. */
export default function OrdersPage() {
  const { user } = useAuth();
  const [status, setStatus] = useState('all');
  const [q, setQ] = useState('');
  const all = useAsync((opts) => getMyOrders(user.id, {}, opts), { isEmpty: (d) => d.length === 0 });

  const list = (all.data ?? [])
    .filter((o) => status === 'all' || o.status === status)
    .filter((o) => {
      const k = q.trim().toLowerCase();
      return !k || o.code.toLowerCase().includes(k) || o.items.some((i) => i.name.toLowerCase().includes(k));
    });
  const orders = all.data ?? [];
  const inProgress = orders.filter((o) => IN_PROGRESS.includes(o.status)).length;
  const unpaid = orders.filter((o) => o.paymentStatus === 'UNPAID' && o.status !== 'CANCELLED');
  const done = orders.filter((o) => DONE.includes(o.status)).length;

  return (
    <div data-testid="orders-page">
      <nav className="breadcrumb" aria-label="Đường dẫn">
        <Link to="/khach">Trang chủ</Link>
        <Icon name="chevronRight" size={12} />
        <span aria-current="page">Đơn hàng</span>
      </nav>
      <p className="eyebrow">Những bữa ngon, một nơi theo dõi</p>
      <h1 className="page-header__title">Đơn hàng & Thanh toán</h1>
      <p className="page-header__desc">Theo dõi món ngon đang chuẩn bị, xem lại đơn cũ và quản lý thanh toán của bạn.</p>

      <div className="tabs" role="tablist">
        <span className="tabs__item is-active" role="tab" aria-selected="true">
          Đơn hàng
        </span>
        <Link to="/khach/dat-ban" className="tabs__item" role="tab" aria-selected="false">
          Lịch sử đặt bàn
        </Link>
      </div>

      {all.status === 'loading' ? <LoadingState message="Đang tải đơn hàng của bạn…" cards={3} chart={false} /> : null}
      {all.status === 'error' ? <ErrorState bannerText="Kết nối tạm thời gián đoạn. Chưa thể tải đơn hàng." title="Chưa tải được đơn hàng" onRetry={all.reload} /> : null}
      {all.status === 'empty' ? (
        <EmptyState icon="bag" title="Chưa có đơn hàng" description="Bữa ngon tiếp theo đang chờ bạn. Khám phá thực đơn và chọn món yêu thích." actionLabel="Khám phá thực đơn" actionTo="/khach/thuc-don" />
      ) : null}

      {all.status === 'success' ? (
        <div className="dash">
          <div className="grid-stats" style={{ '--cols': 3 }}>
            <StatCard label="Đơn đang xử lý" value={pad2(inProgress)} note="Mới, đang chế biến hoặc sẵn sàng" />
            <StatCard label="Đơn chưa thanh toán" value={formatMoney(unpaid.reduce((s, o) => s + orderItemsTotal(o), 0))} note={`${unpaid.length} đơn · tiền món, chưa gồm phí và VAT`} />
            <StatCard label="Đơn đã hoàn tất" value={pad2(done)} note="Hoàn tất hoặc đã thanh toán" />
          </div>

          <div className="orders-toolbar">
            <SearchInput placeholder="Tìm mã đơn hàng, tên món ăn…" value={q} onChange={(e) => setQ(e.target.value)} data-testid="orders-search" />
            <SelectField
              label="Trạng thái"
              className="orders-toolbar__status"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              options={[{ value: 'all', label: 'Tất cả trạng thái' }, ...Object.entries(ORDER_STATUS).map(([k, v]) => ({ value: k, label: v.label }))]}
              data-testid="orders-status-filter"
            />
          </div>

          {list.length === 0 ? (
            <EmptyState compact icon="search" title="Không có đơn phù hợp" description="Thử đổi trạng thái hoặc từ khóa tìm kiếm." />
          ) : (
            <ul className="order-list">
              {list.map((o) => (
                <OrderCard key={o.id} order={o} />
              ))}
            </ul>
          )}
          <p className="subtle" data-testid="orders-count">
            Hiển thị {list.length} / {orders.length} đơn hàng · Mới nhất trước
          </p>
          <div className="alert alert--neutral">
            <Icon name="info" size={18} className="alert__icon" />
            <div className="alert__body">
              <p className="alert__title">Trạng thái đơn hàng khác với trạng thái thanh toán</p>
              <p className="alert__text">Đơn đang chế biến vẫn có thể trả khi nhận món. Chỉ trạng thái "Đã thanh toán" mới thể hiện khoản tiền đã được ghi nhận.</p>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function OrderCard({ order }) {
  const cart = useCart();
  const toast = useToast();
  const total = orderTotal(order);
  const portions = order.items.filter((i) => i.status !== 'CANCELLED').reduce((s, i) => s + i.qty, 0);
  // GET /orders/mine (backend v3) không kèm danh sách món: hiện số món backend đếm (so_dong_mon), món xem ở trang chi tiết.
  const listOnly = order.source === 'backend' && !order.itemsKnown;
  const canReorder = !listOnly && ['COMPLETED', 'PAID', 'CANCELLED'].includes(order.status);

  const reorder = async () => {
    let added = 0;
    const skipped = [];
    for (const i of order.items) {
      try {
        await cart.add({ id: i.dishId, name: i.name }, i.qty);
        added += 1;
      } catch {
        skipped.push(i.name);
      }
    }
    if (added) toast.show(`Đã thêm ${added} món vào giỏ${skipped.length ? ` · ${skipped.join(', ')} không còn phục vụ` : ''}`);
    else toast.show(`${skipped.join(', ')} không còn phục vụ`, 'error');
  };

  return (
    <li className="order-card" data-testid="order-card" data-order-id={order.id}>
      <header className="order-card__head">
        <strong data-testid="order-code">{order.code}</strong>
        <span className="subtle">{formatDateTime(order.createdAt)}</span>
        <StatusBadge kind="order" status={order.status} data-testid="order-status" className="order-card__status" /><OverdueBadge order={order} />
      </header>
      <div className="order-card__body">
        <div className="order-card__info">
          <p>{listOnly ? 'Xem chi tiết đơn để thấy các món.' : order.items.map((i) => `${i.name} ×${i.qty}`).join(', ')}</p>
          <p className="subtle">
            {order.type === 'TAKEAWAY' ? `Mang đi${order.pickupAt ? ` · Lấy lúc ${formatTime(order.pickupAt)}` : ''}` : order.tableName ?? `Tại bàn ${order.table}`} · {listOnly ? `${order.lineCount ?? 0} món` : `${portions} phần`} ·{' '}
            {order.paymentStatus === 'PAID' ? 'Đã thanh toán' : order.status === 'CANCELLED' ? 'Không cần thanh toán' : 'Chưa thanh toán'}
          </p>
        </div>
        <div className="order-card__side">
          <p className="order-card__total">{formatMoney(total)}</p>
          <div className="row">
            <Button variant="secondary" to={`/khach/don-hang/${order.id}`} data-testid="btn-order-detail">
              Xem chi tiết
            </Button>
            {canReorder ? (
              <Button variant="secondary" onClick={reorder} data-testid="btn-reorder">
                Đặt lại
              </Button>
            ) : null}
          </div>
        </div>
      </div>
    </li>
  );
}
