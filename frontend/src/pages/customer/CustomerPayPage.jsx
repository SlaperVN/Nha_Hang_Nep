import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import Button from '../../components/Button.jsx';
import Alert from '../../components/Alert.jsx';
import ClosedNotice from '../../components/ClosedNotice.jsx';
import Icon from '../../components/Icon.jsx';
import QrCode from '../../components/LazyQrCode.jsx';
import StatusBadge from '../../components/StatusBadge.jsx';
import { EmptyState, LoadingState } from '../../components/States.jsx';
import useLive from '../../hooks/useLive.js';
import { useAuth } from '../../auth/authContext.js';
import { getBill, applyVoucher, removeVoucher, createQrPayment, resolveQrPayment } from '../../api/payments.js';
import { formatMoney, formatTime, formatDateTime } from '../../utils/format.js';
import BillLines from '../payments/BillLines.jsx';
import { voucherOffer } from '../payments/paymentLabels.js';
import { isRealApi } from '../../api/apiMode.js';
import { getTableSession } from '../../api/real/session.js';
import TableQrPayment from '../payments/TableQrPayment.jsx';
import { orderTableNo } from '../../utils/tableCode.js';

/**
 * Khách tự thanh toán đơn của mình bằng QR mô phỏng (ảnh "Thanh toán đơn món", "Đang chờ thanh toán", "Thanh toán thất bại").
 * Chỉ đơn của chính khách (đơn khác: "Không tìm thấy đơn hàng"). Dùng lại hóa đơn BR-13, voucher BR-14, QR và khóa Web Locks của 3B.
 */
export default function CustomerPayPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const res = useLive(() => getBill(id, user), ['orders', 'payment-drafts', 'vouchers', 'invoices'], [id, user?.id]);
  useEffect(() => {
    import('./CustomerInvoicePage.jsx').catch(() => {});
  }, []);

  if (res.status === 'loading' && !res.data) return <LoadingState message="Đang lập hóa đơn…" cards={2} chart={false} />;
  if (res.status === 'error') {
    return (
      <div data-testid="order-not-found">
        <EmptyState icon="receipt" title="Không tìm thấy đơn hàng" description="Đơn này không tồn tại hoặc không thuộc tài khoản của bạn." actionLabel="Về danh sách đơn hàng" actionIcon="arrowLeft" actionTo="/khach/don-hang" />
      </div>
    );
  }
  if (isRealApi()) return <RealPayView key={res.data.order.id} data={res.data} />;
  return <PayView key={res.data.order.id} data={res.data} user={user} onPaid={(inv) => navigate(`/khach/don-hang/${id}/hoa-don`, { state: { justPaid: true, invoice: inv } })} />;
}

function PayView({ data, user, onPaid }) {
  const { order, bill, voucher, unserved, invoice } = data;
  const paid = order.status === 'PAID';
  const [code, setCode] = useState('');
  const [voucherError, setVoucherError] = useState('');
  const [qr, setQr] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const left = unserved.reduce((s, i) => s + i.qty, 0);
  const blocked = left > 0 && order.type !== 'TAKEAWAY';

  const run = async (fn) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e);
      if (['QR_FAILED', 'QR_EXPIRED', 'QR_CLOSED', 'QR_AMOUNT_CHANGED'].includes(e.code)) setQr(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div data-testid="customer-pay" data-order-code={order.code}>
      <nav className="breadcrumb" aria-label="Đường dẫn">
        <Link to="/khach">Trang chủ</Link>
        <Icon name="chevronRight" size={12} />
        <Link to="/khach/don-hang">Đơn hàng &amp; Thanh toán</Link>
        <Icon name="chevronRight" size={12} />
        <Link to={`/khach/don-hang/${order.id}`}>{order.code}</Link>
        <Icon name="chevronRight" size={12} />
        <span aria-current="page">Thanh toán</span>
      </nav>
      <header className="page-header">
        <div>
          <p className="eyebrow">Bữa ngon sắp hoàn tất</p>
          <h1 className="page-header__title">Thanh toán đơn món</h1>
          <p className="page-header__desc">
            {order.code} · {order.type === 'TAKEAWAY' ? `Mang đi · Lấy lúc ${formatTime(order.pickupAt)}` : `Bàn ${orderTableNo(order)}`} · Đặt lúc {formatDateTime(order.createdAt)}
          </p>
        </div>
      </header>

      {paid ? (
        <Alert tone="success" title="Đơn đã thanh toán" data-testid="order-paid" action={invoice ? <Link className="link-arrow" to={`/khach/don-hang/${order.id}/hoa-don`}>Xem hóa đơn</Link> : null}>
          Thanh toán lúc {formatDateTime(order.paidAt)}. Đơn đã thanh toán không thể thanh toán lại.
        </Alert>
      ) : null}

      <div className="pay-layout">
        <section className="card pay-bill">
          <h2 className="card-title">Món ngon đã chọn</h2>
          <table className="pay-items">
            <thead>
              <tr>
                <th scope="col">Món ăn</th>
                <th scope="col">SL</th>
                <th scope="col">Thành tiền</th>
              </tr>
            </thead>
            <tbody>
              {order.items.map((i) => (
                <tr key={i.id} className={i.status === 'CANCELLED' ? 'is-cancelled' : ''} data-testid="pay-item">
                  <td>
                    {i.name}
                    <span className="cell-sub">
                      {formatMoney(i.price)} / phần{i.status === 'CANCELLED' ? ' · Đã hủy, không tính tiền' : ''}
                    </span>
                  </td>
                  <td>{i.qty}</td>
                  <td>{i.status === 'CANCELLED' ? <s>{formatMoney(i.price * i.qty)}</s> : formatMoney(i.price * i.qty)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <aside className="card pay-side">
          <h2 className="card-title">Bữa ngon của bạn</h2>
          {!paid ? (
            <div className="pay-voucher">
              <span className="field__label">Mã ưu đãi</span>
              {voucher ? (
                <div className="pay-voucher__applied" data-testid="voucher-applied">
                  <span>
                    <strong>{voucher.code}</strong> · {voucherOffer(voucher)}
                  </span>
                  <Button variant="secondary" size="sm" icon="x" disabled={Boolean(qr)} onClick={() => removeVoucher(order.id, user).catch((e) => setVoucherError(e.message))} data-testid="btn-remove-voucher">
                    Gỡ mã
                  </Button>
                </div>
              ) : (
                <div className="pay-voucher__form">
                  <input className="input__control pay-voucher__input" placeholder="Nhập mã, ví dụ NEP10" value={code} disabled={Boolean(qr)} onChange={(e) => { setCode(e.target.value.toUpperCase()); setVoucherError(''); }} aria-label="Mã ưu đãi" data-testid="input-voucher" />
                  <Button variant="secondary" disabled={!code.trim() || Boolean(qr)} onClick={() => applyVoucher(order.id, code, user).then(() => setCode('')).catch((e) => setVoucherError(e.message))} data-testid="btn-apply-voucher">
                    Áp dụng
                  </Button>
                </div>
              )}
              {voucherError ? <p className="field__error" role="alert" data-testid="voucher-error">{voucherError}</p> : null}
            </div>
          ) : null}
          <BillLines bill={bill} voucher={voucher} compact />
          <StatusBadge label={paid ? 'Đã thanh toán' : `Chưa thanh toán · Đã trả 0đ`} tone={paid ? 'primary' : 'warning'} />

          {!paid && blocked ? (
            <Alert tone="warning" title={`Còn ${left} phần chưa phục vụ`} data-testid="unserved-warning">
              Bạn có thể thanh toán khi đã nhận đủ món, hoặc gọi nhân viên để thanh toán tại bàn.
            </Alert>
          ) : null}

          {!paid ? (
            <div className="pay-qr" data-testid="qr-panel">
              {qr ? (
                <>
                  <QrCode value={qr.payload} size={176} label={`Mã QR thanh toán ${formatMoney(qr.amount)} cho đơn ${qr.orderCode}`} data-testid="qr-image" />
                  <dl className="pay-facts">
                    <div>
                      <dt>Số tiền</dt>
                      <dd data-testid="qr-amount">{formatMoney(qr.amount)}</dd>
                    </div>
                    <div>
                      <dt>Mã đơn</dt>
                      <dd data-testid="qr-order">{qr.orderCode}</dd>
                    </div>
                    <div>
                      <dt>Nội dung chuyển khoản</dt>
                      <dd>{qr.ref}</dd>
                    </div>
                    <div>
                      <dt>Hết hạn lúc</dt>
                      <dd>{formatTime(qr.expiresAt)}</dd>
                    </div>
                  </dl>
                  <Alert tone="warning" title="Đang chờ thanh toán" data-testid="qr-status">
                    Chưa ghi nhận thanh toán. Không thanh toán lại để tránh trả trùng.
                  </Alert>
                  <Button block onClick={() => run(async () => { const r = await resolveQrPayment(qr.ref, 'SUCCESS', user); onPaid(r.invoice); })} loading={busy} data-testid="btn-qr-success">
                    Tôi đã chuyển khoản (giả lập thành công)
                  </Button>
                  <div className="pay-qr__sim">
                    <Button variant="secondary" size="sm" onClick={() => run(() => resolveQrPayment(qr.ref, 'FAILED', user))} disabled={busy} data-testid="btn-qr-fail">
                      Giả lập thất bại
                    </Button>
                    <Button variant="secondary" size="sm" onClick={() => run(() => resolveQrPayment(qr.ref, 'EXPIRED', user))} disabled={busy} data-testid="btn-qr-expire">
                      Giả lập hết hạn
                    </Button>
                  </div>
                </>
              ) : (
                <Button block icon="grid" onClick={() => run(async () => setQr(await createQrPayment(order.id, user)))} loading={busy} disabled={blocked} data-testid="btn-create-qr">
                  Thanh toán QR {formatMoney(bill.total)}
                </Button>
              )}
              <p className="field__hint">Thao tác mô phỏng thanh toán QR, không trừ tiền thật. Tiền mặt thanh toán tại quầy.</p>
            </div>
          ) : null}
          {error ? (
            <Alert tone="error" title={error.code === 'QR_FAILED' || error.code === 'QR_EXPIRED' ? 'Thanh toán thất bại' : 'Chưa thanh toán được'} data-testid="pay-error">
              {error.message}
            </Alert>
          ) : null}
        </aside>
      </div>
    </div>
  );
}

/**
 * Backend thật (v3): khách KHÔNG tự ghi nhận thanh toán được — POST /orders/:id/payments chỉ cho nhân viên.
 * - Đơn tại bàn còn phiên QR (table token): "Chuyển khoản bằng mã QR" (/public/table-session/pay-qr) hoặc "Gọi nhân viên thanh toán".
 * - Đơn mang đi: backend chưa có API khách tự trả bằng QR -> "Thanh toán tại quầy" (thu ngân thu khi nhận món).
 */
function RealPayView({ data }) {
  const { order, bill, voucher } = data;
  const closed = ['PAID', 'CANCELLED'].includes(order.status);
  const tableSession = order.type === 'DINE_IN' && order.table ? getTableSession(order.table) : null;
  return (
    <div data-testid="customer-pay-page">
      <nav className="breadcrumb" aria-label="Đường dẫn">
        <Link to="/khach/don-hang">Đơn hàng</Link>
        <Icon name="chevronRight" size={12} />
        <Link to={`/khach/don-hang/${order.id}`}>{order.code}</Link>
        <Icon name="chevronRight" size={12} />
        <span aria-current="page">Thanh toán</span>
      </nav>
      <div className="row-between cart-head">
        <div>
          <p className="eyebrow">{order.type === 'TAKEAWAY' ? 'Đơn mang đi' : 'Đơn tại bàn'}</p>
          <h1 className="page-header__title">Thanh toán đơn {order.code}</h1>
        </div>
        <StatusBadge kind="order" status={order.status} data-testid="order-status" />
      </div>
      <ClosedNotice doing="thanh toán" />
      <div className="cart-layout">
        <section className="card" aria-label="Hóa đơn">
          <h2 className="card-title">Hóa đơn tạm tính</h2>
          <BillLines bill={bill} voucher={voucher} />
        </section>
        <aside className="card cart-side" aria-label="Thanh toán">
          {closed ? (
            <Alert tone="info">Đơn này {order.status === 'PAID' ? 'đã thanh toán' : 'đã hủy'}.</Alert>
          ) : tableSession ? (
            <TableQrPayment tableId={order.table} total={bill.total} />
          ) : order.type === 'TAKEAWAY' ? (
            <TableQrPayment orderId={order.id} total={bill.total} />
          ) : (
            <Alert tone="info" title="Thanh toán tại quầy" data-testid="pay-at-counter">
              Tổng cần thanh toán {formatMoney(bill.total)}. Khi nhận món, đọc mã đơn <strong>{order.code}</strong> cho thu ngân để thanh toán bằng tiền mặt
              hoặc chuyển khoản tại quầy.
            </Alert>
          )}
        </aside>
      </div>
    </div>
  );
}
