import { useEffect, useState } from 'react';
import { useLocation, useOutletContext } from 'react-router-dom';
import Button from '../../components/Button.jsx';
import Alert from '../../components/Alert.jsx';
import StatusBadge from '../../components/StatusBadge.jsx';
import { EmptyState } from '../../components/States.jsx';
import { itemsTotal } from '../../api/orders.js';
import { isRealApi } from '../../api/apiMode.js';
import TableQrPayment from '../payments/TableQrPayment.jsx';
import { GuestItemActions, GuestCancelOrder, GuestActionError } from '../orders/GuestOrderActions.jsx';
import { formatMoney, formatTime } from '../../utils/format.js';
import WaiterFirstOrderNotice from './WaiterFirstOrderNotice.jsx';
import { isWaiterFirstOrderError } from './waiterFirstOrder.js';

/**
 * Đơn của bàn: món theo từng đợt gọi, trạng thái từng món tự cập nhật khi bếp/phục vụ đổi (TC-ORD-14),
 * không cần tải lại trang (kênh thời gian thực mô phỏng).
 */
export default function QrOrderPage() {
  const { order, orderError, base, table } = useOutletContext();
  const { state } = useLocation();
  const [updates, setUpdates] = useState(0);
  const [actionError, setActionError] = useState(null);

  // Đếm số lần nhận cập nhật (phục vụ kiểm thử và gỡ lỗi), không đổi giao diện.
  useEffect(() => setUpdates((n) => n + 1), [order]);

  if (!order) {
    return (
      <>
        {isWaiterFirstOrderError(orderError) ? <WaiterFirstOrderNotice tableId={table.id} /> : null}
        <EmptyState
          icon="receipt"
          title={`${table.name} chưa gọi món`}
          description="Chọn món ở thực đơn và gửi xuống bếp, trạng thái món sẽ hiện tại đây."
          actionLabel="Xem thực đơn"
          actionTo={base}
        />
      </>
    );
  }

  return (
    <div data-testid="qr-order">
      {state?.sentBatch ? (
        <Alert tone="success" title={state.sentBatch > 1 ? `Đã gọi thêm đợt ${state.sentBatch}` : isRealApi() ? 'Đã gửi món' : 'Đã gửi món xuống bếp'} className="qr-alert" data-testid="order-success">
          {isRealApi()
            ? 'Đã gửi món tới nhà hàng. Nhân viên xác nhận xong là món chuyển xuống bếp; trạng thái từng món tự cập nhật tại đây.'
            : 'Bếp đã nhận món. Trạng thái từng món sẽ tự cập nhật tại đây.'}
        </Alert>
      ) : null}
      <div className="row-between qr-order__head">
        <div>
          <p className="eyebrow">Đơn tại {table.name}</p>
          <h1 className="qr-title" data-testid="order-code">
            {order.code}
          </h1>
        </div>
        <StatusBadge kind="order" status={order.status} data-testid="order-status" />
      </div>
      <p className="subtle qr-live" aria-live="polite" data-testid="qr-live" data-updates={updates}>
        <span className="qr-live__dot" aria-hidden="true" /> Đang theo dõi · tự cập nhật khi bếp đổi trạng thái
      </p>

      {order.batches.map((b) => {
        const items = order.items.filter((i) => (i.batch ?? 1) === b.no);
        return (
          <section key={b.no} className="qr-batch" data-testid="order-batch" data-batch={b.no} aria-label={`Đợt ${b.no}`}>
            <h2 className="qr-batch__title">
              Đợt {Number(b.no) > 0 ? b.no : 1} <span className="subtle">· {formatTime(b.at)} · {b.source === 'STAFF' ? 'Nhân viên gọi' : 'Khách gọi'}</span>
            </h2>
            <ul className="qr-items">
              {items.map((i) => (
                <li key={i.id} className={`qr-item ${i.status === 'CANCELLED' ? 'is-cancelled' : ''}`} data-testid="order-item" data-item-id={i.id}>
                  <span className="qr-item__qty">{i.qty}×</span>
                  <span className="qr-item__name">
                    {i.name}
                    {i.note ? <span className="subtle qr-item__note">{i.note}</span> : null}
                  </span>
                  <StatusBadge kind="item" status={i.status} data-testid="item-status" />
                  {/* Ý kiến tester 4, 5: món còn chờ bếp thì khách tự sửa số lượng / hủy (Table Token). */}
                  <GuestItemActions order={order} item={i} tableId={table.id} onError={setActionError} />
                </li>
              ))}
            </ul>
          </section>
        );
      })}

      {isWaiterFirstOrderError(actionError) ? <WaiterFirstOrderNotice tableId={table.id} /> : <GuestActionError error={actionError} />}
      <div className="qr-summary">
        {order.source === 'backend' ? (
          <div className="row-between">
            <span className="muted">Tổng cần thanh toán (đã gồm phí dịch vụ và VAT)</span>
            <strong data-testid="order-items-total">{formatMoney(order.total)}</strong>
          </div>
        ) : (
          <div className="row-between">
            <span className="muted">Tổng tiền món (chưa gồm phí dịch vụ và VAT)</span>
            <strong data-testid="order-items-total">{formatMoney(itemsTotal(order))}</strong>
          </div>
        )}
        <Button variant="secondary" block icon="plus" to={base} data-testid="btn-order-more">
          Gọi thêm món
        </Button>
        <GuestCancelOrder order={order} tableId={table.id} onError={setActionError} />
      </div>
      {/* Ý kiến tester 3: chuyển khoản bằng mã QR hoặc gọi nhân viên thanh toán (thật: /public/table-session/pay-qr; mô phỏng tương ứng). */}
      {order.status !== 'PAID' && order.status !== 'CANCELLED' ? <TableQrPayment tableId={table.id} total={isRealApi() ? order.total : undefined} /> : null}
    </div>
  );
}
