import { useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import Alert from '../../components/Alert.jsx';
import Icon from '../../components/Icon.jsx';
import StatusBadge from '../../components/StatusBadge.jsx';
import OverdueBadge from '../../components/OverdueBadge.jsx';
import DataTable from '../../components/DataTable.jsx';
import { EmptyState, LoadingState } from '../../components/States.jsx';
import useAsync from '../../hooks/useAsync.js';
import { useAuth } from '../../auth/authContext.js';
import { getOrder, orderItemsTotal, orderMoneyLines } from '../../api/orders.js';
import { formatDateTime, formatMoney, formatTime } from '../../utils/format.js';
import CheckoutSteps from './CheckoutSteps.jsx';
import Button from '../../components/Button.jsx';
import useLive from '../../hooks/useLive.js';
import { getMyPayState } from '../../api/payments.js';
import { orderTableNo } from '../../utils/tableCode.js';
import { GuestItemActions, GuestCancelOrder, GuestAddItems, GuestActionError } from '../orders/GuestOrderActions.jsx';

/**
 * Chi tiết đơn của khách (màn mới theo phong cách "Đơn hàng & Thanh toán").
 * Đơn của người khác hoặc không tồn tại: hiện "Không tìm thấy đơn hàng" (TC-MGMT-04).
 */
export default function OrderDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const { state } = useLocation();
  const res = useAsync(() => getOrder(id, user.id));
  const pay = useLive(() => getMyPayState(id, user), ['orders', 'invoices'], [id, user?.id]);
  const [actionError, setActionError] = useState(null);

  if (res.status === 'loading') return <LoadingState message="Đang tải đơn hàng…" cards={2} chart={false} />;
  if (res.status === 'error') {
    return (
      <div data-testid="order-not-found">
        <EmptyState
          icon="receipt"
          title="Không tìm thấy đơn hàng"
          description="Đơn này không tồn tại hoặc không thuộc tài khoản của bạn."
          actionLabel="Về danh sách đơn hàng"
          actionIcon="arrowLeft"
          actionTo="/khach/don-hang"
        />
      </div>
    );
  }

  const o = res.data;
  const total = orderItemsTotal(o);
  const money = orderMoneyLines(o);

  return (
    <div data-testid="order-detail">
      <nav className="breadcrumb" aria-label="Đường dẫn">
        <Link to="/khach">Trang chủ</Link>
        <Icon name="chevronRight" size={12} />
        <Link to="/khach/don-hang">Đơn hàng</Link>
        <Icon name="chevronRight" size={12} />
        <span aria-current="page">{o.code}</span>
      </nav>
      {state?.justPlaced ? (
        <>
          <CheckoutSteps current={2} />
          <Alert tone="success" title="Đặt món thành công" className="checkout-alert" data-testid="order-success">
            {o.backendStatus === 'MOI_TAO'
              ? `Nếp đã nhận đơn ${o.code}. Nhân viên sẽ xác nhận và chuyển xuống bếp; bạn có thể theo dõi trạng thái tại đây.`
              : `Nếp đã nhận đơn ${o.code} và chuyển xuống bếp. Bạn có thể theo dõi trạng thái món tại đây.`}
          </Alert>
        </>
      ) : null}

      <header className="page-header">
        <div className="page-header__text">
          <p className="eyebrow">{o.type === 'TAKEAWAY' ? 'Đơn mang đi' : 'Đơn tại bàn'}</p>
          <h1 className="page-header__title" data-testid="order-code">
            {o.code}
          </h1>
          <p className="page-header__desc">Đặt lúc {formatDateTime(o.createdAt)}</p>
        </div>
        <StatusBadge kind="order" status={o.status} data-testid="order-status" /><OverdueBadge order={o} />
      </header>

      <div className="cart-layout">
        <section>
          <DataTable
            caption="Món trong đơn"
            rowKey="dishId"
            columns={[
              {
                key: 'name',
                header: 'Món ăn',
                render: (i) => (
                  <>
                    <strong>{i.name}</strong>
                    {i.note ? <span className="cell-sub">{i.note}</span> : null}
                  </>
                ),
              },
              { key: 'qty', header: 'Số lượng', render: (i) => `× ${i.qty}` },
              { key: 'price', header: 'Đơn giá', render: (i) => formatMoney(i.price) },
              { key: 'line', header: 'Thành tiền', render: (i) => formatMoney(i.price * i.qty) },
              {
                key: 'status',
                header: 'Trạng thái món',
                render: (i) => (
                  <>
                    <StatusBadge kind="item" status={i.status} data-testid="item-status" />
                    {/* Ý kiến tester 4, 5: món còn chờ bếp thì khách tự sửa số lượng / hủy. */}
                    <GuestItemActions order={o} item={i} actor={user} onError={setActionError} onDone={res.reload} />
                  </>
                ),
              },
            ]}
            rows={o.items}
            footer={
              <>
                <span>Tổng tiền món (chưa gồm phí dịch vụ và VAT)</span>
                <strong data-testid="order-items-total">{formatMoney(total)}</strong>
                {money ? <MoneyLines money={money} /> : null}
              </>
            }
          />
          <GuestActionError error={actionError} />
          {o.cancelReason ? (
            <Alert tone="error" title="Đơn đã hủy" className="checkout-alert">
              Lý do: {o.cancelReason}
            </Alert>
          ) : null}
        </section>
        <aside className="card cart-side" aria-label="Thông tin nhận món">
          <h2 className="card-title">Thông tin nhận món</h2>
          <dl className="account-side__list">
            <div>
              <dt>Loại đơn</dt>
              <dd data-testid="order-type">{o.type === 'TAKEAWAY' ? 'Mang đi' : 'Tại bàn'}</dd>
            </div>
            <div>
              <dt>Bàn</dt>
              <dd data-testid="order-table">{o.table ? orderTableNo(o) : 'Không gắn bàn'}</dd>
            </div>
            {o.type === 'TAKEAWAY' ? (
              <>
                <div>
                  <dt>Người nhận</dt>
                  <dd>{o.customer.name}</dd>
                </div>
                <div>
                  <dt>Số điện thoại</dt>
                  <dd>{o.customer.phone}</dd>
                </div>
                <div>
                  <dt>Giờ lấy</dt>
                  <dd data-testid="order-pickup">{o.pickupAt ? formatTime(o.pickupAt) : '—'}</dd>
                </div>
              </>
            ) : null}
            <div>
              <dt>Thanh toán</dt>
              <dd>{o.paymentStatus === 'PAID' ? 'Đã thanh toán' : 'Chưa thanh toán'}</dd>
            </div>
          </dl>
          {pay.data?.payable ? (
            <Button block icon="grid" to={`/khach/don-hang/${o.id}/thanh-toan`} data-testid="btn-customer-pay">
              Thanh toán QR {formatMoney(pay.data.total)}
            </Button>
          ) : null}
          {pay.data?.invoiceNo ? (
            <Button block variant="secondary" icon="receipt" to={`/khach/don-hang/${o.id}/hoa-don`} data-testid="btn-customer-invoice">
              Xem hóa đơn
            </Button>
          ) : null}
          <GuestAddItems order={o} actor={user} onError={setActionError} onDone={res.reload} />
          <GuestCancelOrder order={o} actor={user} onError={setActionError} onCancelled={res.reload} />
          {o.note ? <p className="subtle">Lời nhắn: {o.note}</p> : null}
          <p className="subtle">Hóa đơn tách dòng tạm tính, giảm giá, phí dịch vụ và VAT khi thanh toán.</p>
          <Link to="/khach/don-hang" className="link-arrow">
            <Icon name="arrowLeft" size={14} /> Về danh sách đơn hàng
          </Link>
        </aside>
      </div>
    </div>
  );
}

/** Phí dịch vụ, VAT, tổng cộng do backend tính (tien_phi_dich_vu, tien_vat, tong_tien). */
function MoneyLines({ money }) {
  return (
    <dl className="order-money" data-testid="order-money-lines">
      {money.serviceFee != null ? (
        <div className="row-between">
          <dt>Phí dịch vụ</dt>
          <dd data-testid="order-service-fee">{formatMoney(money.serviceFee)}</dd>
        </div>
      ) : null}
      {money.vat != null ? (
        <div className="row-between">
          <dt>VAT</dt>
          <dd data-testid="order-vat">{formatMoney(money.vat)}</dd>
        </div>
      ) : null}
      <div className="row-between">
        <dt>Tổng cộng</dt>
        <dd>
          <strong data-testid="order-grand-total">{formatMoney(money.total)}</strong>
        </dd>
      </div>
    </dl>
  );
}
