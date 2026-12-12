import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import PageHeader from '../../components/PageHeader.jsx';
import Button from '../../components/Button.jsx';
import Alert from '../../components/Alert.jsx';
import Icon from '../../components/Icon.jsx';
import Modal from '../../components/Modal.jsx';
import QrCode from '../../components/LazyQrCode.jsx';
import StatusBadge from '../../components/StatusBadge.jsx';
import OverdueBadge from '../../components/OverdueBadge.jsx';
import { LoadingState, ErrorState } from '../../components/States.jsx';
import useLive from '../../hooks/useLive.js';
import { useAuth } from '../../auth/authContext.js';
import { getBill, applyVoucher, removeVoucher, payOrder, createQrPayment, resolveQrPayment } from '../../api/payments.js';
import { changeOf, parseVnd } from '../../utils/billing.js';
import { formatMoney, formatDateTime, formatTime } from '../../utils/format.js';
import { voucherOffer } from './paymentLabels.js';
import BillLines from './BillLines.jsx';
import { isRealApi } from '../../api/apiMode.js';
import { TextField } from '../../components/Field.jsx';
import { confirmManualPayment } from '../../api/real/payments.js';
import { orderTableNo } from '../../utils/tableCode.js';

/**
 * Thanh toán một đơn (ảnh "Chi tiết và xác nhận thu tiền"): hóa đơn tạm tính BR-13, voucher BR-14,
 * tiền mặt (tiền thừa, chặn đưa thiếu) hoặc QR mô phỏng; còn món chưa phục vụ thì cảnh báo, chỉ Quản lý duyệt (BR-15).
 */
export default function PaymentPage({ base, eyebrow }) {
  const { orderId } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const res = useLive(() => getBill(orderId, user), ['orders', 'payment-drafts', 'vouchers', 'invoices'], [orderId, user?.id]);
  // Tải trước phần mã trang hóa đơn để sau khi thu tiền chuyển trang ngay, không chờ tải thêm.
  useEffect(() => {
    import('./InvoicePage.jsx').catch(() => {});
  }, []);

  if (res.status === 'loading' && !res.data) return <LoadingState message="Đang lập hóa đơn tạm tính…" cards={2} chart={false} />;
  if (res.status === 'error') {
    if (res.error?.status === 404) return <Alert tone="error" title="Không tìm thấy đơn hàng" data-testid="error-message">Đơn không tồn tại hoặc đã bị xóa.</Alert>;
    return <ErrorState onRetry={res.reload} />;
  }
  const data = res.data;
  return <PaymentView key={data.order.id} data={data} base={base} eyebrow={eyebrow} user={user} onPaid={(inv) => navigate(`${base}/hoa-don/${inv.no}`, { state: { justPaid: true, invoice: inv } })} />;
}

function PaymentView({ data, base, eyebrow, user, onPaid }) {
  const { order, bill, voucher, unserved, invoice, place } = data;
  const paid = order.status === 'PAID';
  const [method, setMethod] = useState('CASH');
  const [code, setCode] = useState('');
  const [voucherError, setVoucherError] = useState('');
  const [cashText, setCashText] = useState('');
  const [approve, setApprove] = useState(false);
  const [reason, setReason] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [counted, setCounted] = useState(false);
  const [qr, setQr] = useState(null);

  const isManager = user?.role === 'MANAGER';
  const left = unserved.reduce((s, i) => s + i.qty, 0);
  const blockedByUnserved = left > 0 && !(isManager && approve && reason.trim());
  const given = parseVnd(cashText);
  const change = Number.isNaN(given) ? null : changeOf(bill.total, given);
  const short = !Number.isNaN(given) && given < bill.total;
  const earlyApproval = left > 0 && isManager && approve ? { confirmed: true, reason } : undefined;

  // Backend thật: xác nhận giao dịch khách tạo ở bàn (pay-qr) theo mã giao dịch.
  const [txId, setTxId] = useState('');
  const [confirmed, setConfirmed] = useState('');
  const run = async (fn) => {
    setBusy(true);
    setError(null);
    try {
      return await fn();
    } catch (e) {
      setError(e);
      return undefined;
    } finally {
      setBusy(false);
    }
  };

  const onApply = async () => {
    setVoucherError('');
    try {
      await applyVoucher(order.id, code, user);
      setCode('');
    } catch (e) {
      setVoucherError(e.message);
    }
  };
  const onRemove = async () => {
    setVoucherError('');
    await removeVoucher(order.id, user).catch((e) => setVoucherError(e.message));
  };

  const payCash = () =>
    run(async () => {
      const r = await payOrder(order.id, { method: 'CASH', cashGiven: given, earlyApproval }, user);
      setConfirm(false);
      onPaid(r.invoice);
    }).finally(() => setConfirm(false));

  const makeQr = () => run(async () => setQr(await createQrPayment(order.id, user)));
  const resolveQr = (outcome) =>
    run(async () => {
      try {
        const r = await resolveQrPayment(qr.ref, outcome, user, { earlyApproval });
        onPaid(r.invoice);
      } catch (e) {
        if (['QR_FAILED', 'QR_EXPIRED', 'QR_CLOSED', 'QR_AMOUNT_CHANGED'].includes(e.code)) setQr(null);
        throw e;
      }
    });

  const quick = [bill.total, ...[200000, 300000, 500000, 1000000, 2000000].filter((n) => n > bill.total)].slice(0, 4);

  return (
    <div data-testid="payment-page" data-order-code={order.code}>
      <Link to={base} className="link-arrow">
        <Icon name="arrowLeft" size={14} /> Về danh sách thanh toán
      </Link>
      <PageHeader eyebrow={eyebrow} title={`Thanh toán đơn ${order.code}`} description={`${place} · Tạo lúc ${formatDateTime(order.createdAt)}`} />

      {paid ? (
        <Alert tone="success" title={`Đơn ${order.code} đã thanh toán`} data-testid="order-paid" action={invoice ? <Link className="link-arrow" to={`${base}/hoa-don/${invoice.no}`}>Xem hóa đơn {invoice.no}</Link> : null}>
          Thanh toán lúc {formatDateTime(order.paidAt)}. Đơn đã thanh toán không thể thanh toán lại (BR-07).
        </Alert>
      ) : null}

      <div className="pay-layout">
        <section className="card pay-bill" data-testid="pay-bill">
          <div className="pay-bill__head">
            <h2 className="card-title">Hóa đơn {order.code}</h2>
            <div className="pay-badges">
              <StatusBadge label={paid ? 'Đã thanh toán' : 'Chưa thanh toán'} tone={paid ? 'primary' : 'warning'} />
              <StatusBadge kind="order" status={order.status} /><OverdueBadge order={order} />
            </div>
          </div>
          <dl className="pay-facts">
            <div>
              <dt>{order.type === 'TAKEAWAY' ? 'Mang đi' : 'Bàn'}</dt>
              <dd>{order.type === 'TAKEAWAY' ? `${order.customer?.name ?? ''} · Lấy lúc ${formatTime(order.pickupAt)}` : orderTableNo(order)}</dd>
            </div>
            <div>
              <dt>Giờ tạo</dt>
              <dd>{formatDateTime(order.createdAt)}</dd>
            </div>
            <div>
              <dt>Nhân viên</dt>
              <dd>{user?.fullName}</dd>
            </div>
          </dl>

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
                      {formatMoney(i.price)} / phần{i.status === 'CANCELLED' ? ' · Đã hủy, không tính tiền' : i.status !== 'SERVED' ? ' · Chưa phục vụ' : ''}
                    </span>
                  </td>
                  <td>{i.qty}</td>
                  <td>{i.status === 'CANCELLED' ? <s>{formatMoney(i.price * i.qty)}</s> : formatMoney(i.price * i.qty)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          {!paid ? (
            <div className="pay-voucher">
              <span className="field__label">Mã ưu đãi</span>
              {voucher ? (
                <div className="pay-voucher__applied" data-testid="voucher-applied">
                  <span>
                    <strong>{voucher.code}</strong> · {voucherOffer(voucher)}
                  </span>
                  <Button variant="secondary" size="sm" icon="x" onClick={onRemove} data-testid="btn-remove-voucher">
                    Gỡ mã
                  </Button>
                </div>
              ) : (
                <div className="pay-voucher__form">
                  <input
                    className="input__control pay-voucher__input"
                    placeholder="Nhập mã, ví dụ NEP10"
                    value={code}
                    onChange={(e) => {
                      setCode(e.target.value.toUpperCase());
                      setVoucherError('');
                    }}
                    aria-label="Mã ưu đãi"
                    aria-invalid={voucherError ? true : undefined}
                    data-testid="input-voucher"
                  />
                  <Button variant="secondary" onClick={onApply} disabled={!code.trim()} data-testid="btn-apply-voucher">
                    Áp dụng
                  </Button>
                </div>
              )}
              {voucherError ? (
                <p className="field__error" role="alert" data-testid="voucher-error">
                  {voucherError}
                </p>
              ) : null}
            </div>
          ) : null}

          <BillLines bill={bill} voucher={voucher} />
        </section>

        <aside className="card pay-side" data-testid="pay-side">
          <h2 className="card-title">Thu tiền</h2>
          {left > 0 && !paid ? (
            <Alert tone="warning" title={`Còn ${left} phần chưa phục vụ`} data-testid="unserved-warning">
              {unserved.map((i) => `${i.qty} ${i.name}`).join(', ')}. Theo BR-15 chỉ thanh toán khi mọi món đã phục vụ hoặc đã hủy;{' '}
              {isManager ? 'Quản lý có thể duyệt thanh toán sớm.' : 'cần Quản lý duyệt thanh toán sớm.'}
            </Alert>
          ) : null}
          {left > 0 && !paid && isManager ? (
            <div className="pay-approve">
              <label className="check-line">
                <input type="checkbox" checked={approve} onChange={(e) => setApprove(e.target.checked)} data-testid="check-early-approval" />
                Quản lý duyệt thanh toán sớm
              </label>
              {approve ? (
                <input className="input__control" placeholder="Lý do (bắt buộc), ví dụ: khách cần về sớm" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} aria-label="Lý do duyệt thanh toán sớm" data-testid="input-approval-reason" />
              ) : null}
            </div>
          ) : null}

          {paid ? null : (
            <>
              <fieldset className="option-list" disabled={Boolean(qr)}>
                <legend className="field__label">Phương thức thanh toán *</legend>
                {(isRealApi()
                  ? [
                      ['CASH', 'Tiền mặt', 'Nhập tiền khách đưa, hệ thống tính tiền thừa.'],
                      ['CARD', 'Thẻ (ghi nhận)', 'Khách đã quẹt thẻ tại quầy; hệ thống ghi nhận đúng tổng tiền của đơn.'],
                      ['CONFIRM', 'Xác nhận giao dịch của khách', 'Khách đã tự chuyển khoản bằng điện thoại; nhập mã giao dịch hiện trên màn hình của khách.'],
                    ]
                  : [
                      ['CASH', 'Tiền mặt', 'Nhập tiền khách đưa, hệ thống tính tiền thừa.'],
                      ['QR', 'Thanh toán QR (mô phỏng)', 'Sinh mã QR theo số tiền và mã đơn; không có giao dịch thật.'],
                    ]
                ).map(([value, label, hint]) => (
                  <label key={value} className={`option-row ${method === value ? 'is-selected' : ''}`} data-testid="method-option" data-method={value}>
                    <input type="radio" name="pay-method" value={value} checked={method === value} onChange={() => { setMethod(value); setError(null); }} />
                    <span>
                      <strong>{label}</strong>
                      <span className="option-row__hint">{hint}</span>
                    </span>
                  </label>
                ))}
              </fieldset>

              {method === 'CARD' ? (
                <div className="pay-cash" data-testid="card-record-panel">
                  <p className="subtle">Ghi nhận khách đã trả {formatMoney(bill.total)} bằng thẻ (phương thức THE).</p>
                  <Button block onClick={() => run(async () => onPaid((await payOrder(order.id, { method: 'CARD' }, user)).invoice))} loading={busy} disabled={blockedByUnserved} data-testid="btn-record-card">
                    Ghi nhận thanh toán thẻ
                  </Button>
                </div>
              ) : method === 'CONFIRM' ? (
                <div className="pay-cash" data-testid="confirm-tx-panel">
                  <TextField label="Mã giao dịch khách đọc (chỉ gồm chữ số)" inputMode="numeric" placeholder="Nhập mã khách đưa, ví dụ 15" value={txId} onChange={(e) => setTxId(e.target.value.replace(/\D/g, ''))} data-testid="input-tx-id" />
                  {confirmed ? <Alert tone="success" data-testid="tx-confirmed">Đã xác nhận giao dịch #{confirmed}. Đơn đã thanh toán.</Alert> : null}
                  <Button block onClick={() => run(async () => { await confirmManualPayment(txId); setConfirmed(txId); })} loading={busy} disabled={!txId} data-testid="btn-confirm-tx">
                    Xác nhận đã nhận tiền
                  </Button>
                  <p className="field__hint">Chỉ bấm sau khi đã thấy tiền về tài khoản. Phục vụ, thu ngân và quản lý đều xác nhận được.</p>
                </div>
              ) : method === 'CASH' ? (
                <div className="pay-cash">
                  <label className="field__label" htmlFor="cash-given">
                    Tiền khách đưa
                  </label>
                  <div className={`input ${short ? 'input--error' : ''}`}>
                    <input id="cash-given" className="input__control" inputMode="numeric" placeholder={formatMoney(bill.total)} value={cashText} onChange={(e) => setCashText(e.target.value)} aria-invalid={short ? true : undefined} data-testid="input-cash" />
                  </div>
                  <div className="pay-quick">
                    {quick.map((n) => (
                      <button key={n} type="button" className="chip" onClick={() => setCashText(String(n))} data-testid="btn-quick-cash">
                        {n === bill.total ? `Đúng số tiền · ${formatMoney(n)}` : formatMoney(n)}
                      </button>
                    ))}
                  </div>
                  {short ? (
                    <p className="field__error" role="alert" data-testid="cash-short">
                      Khách đưa thiếu {formatMoney(bill.total - given)}.
                    </p>
                  ) : null}
                  <div className="pay-change">
                    <span>Tiền thừa trả khách</span>
                    <strong data-testid="cash-change">{change === null ? '—' : formatMoney(change)}</strong>
                  </div>
                  <Button block onClick={() => { setCounted(false); setConfirm(true); }} disabled={busy || blockedByUnserved || change === null} data-testid="btn-confirm-cash">
                    Xác nhận đã thu tiền
                  </Button>
                </div>
              ) : (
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
                          <dt>Mã tham chiếu</dt>
                          <dd>{qr.ref}</dd>
                        </div>
                        <div>
                          <dt>Hết hạn lúc</dt>
                          <dd>{formatTime(qr.expiresAt)}</dd>
                        </div>
                      </dl>
                      <StatusBadge label="Đang chờ giao dịch" tone="warning" data-testid="qr-status" />
                      <Button block onClick={() => resolveQr('SUCCESS')} loading={busy} disabled={blockedByUnserved} data-testid="btn-qr-success">
                        Xác nhận đã nhận tiền
                      </Button>
                      <div className="pay-qr__sim">
                        <Button variant="secondary" size="sm" onClick={() => resolveQr('FAILED')} disabled={busy} data-testid="btn-qr-fail">
                          Giả lập thất bại
                        </Button>
                        <Button variant="secondary" size="sm" onClick={() => resolveQr('EXPIRED')} disabled={busy} data-testid="btn-qr-expire">
                          Giả lập hết hạn
                        </Button>
                      </div>
                    </>
                  ) : (
                    <Button block icon="grid" onClick={makeQr} loading={busy} disabled={blockedByUnserved} data-testid="btn-create-qr">
                      Tạo mã QR {formatMoney(bill.total)}
                    </Button>
                  )}
                  <p className="field__hint">Thao tác mô phỏng: không quét, không chuyển tiền thật.</p>
                </div>
              )}
              {blockedByUnserved ? <p className="field__hint" data-testid="blocked-hint">{isManager ? 'Đánh dấu duyệt và nhập lý do để tiếp tục.' : 'Gọi Quản lý duyệt, hoặc xác nhận phục vụ hết món trước khi thanh toán.'}</p> : null}
            </>
          )}
          {error ? (
            <Alert tone="error" title="Chưa thanh toán được" data-testid="pay-error">
              {error.message}
            </Alert>
          ) : null}
        </aside>
      </div>

      {confirm ? (
        <Modal
          title="Xác nhận đã thu tiền?"
          description={`Bạn xác nhận đã nhận đủ tiền cho đơn ${order.code} · ${place}. Thao tác này ghi nhận khoản tiền đã thu và lập hóa đơn.`}
          onClose={() => setConfirm(false)}
          testId="confirm-pay-dialog"
          footer={
            <>
              <Button variant="secondary" onClick={() => setConfirm(false)}>
                Hủy bỏ
              </Button>
              <Button onClick={payCash} loading={busy} disabled={!counted} data-testid="btn-confirm-pay">
                Xác nhận đã thu tiền
              </Button>
            </>
          }
        >
          <dl className="pay-facts">
            <div>
              <dt>Mã đơn</dt>
              <dd>
                {order.code} · {place}
              </dd>
            </div>
            <div>
              <dt>Phương thức</dt>
              <dd>Tiền mặt</dd>
            </div>
            <div>
              <dt>Tổng thanh toán</dt>
              <dd>{formatMoney(bill.total)}</dd>
            </div>
            <div>
              <dt>Khách đưa / Tiền thừa</dt>
              <dd>
                {formatMoney(given)} / {formatMoney(change)}
              </dd>
            </div>
            <div>
              <dt>Người ghi nhận</dt>
              <dd>{user?.fullName}</dd>
            </div>
          </dl>
          <label className="check-line pay-counted">
            <input type="checkbox" checked={counted} onChange={(e) => setCounted(e.target.checked)} data-testid="check-counted" />
            Tôi đã kiểm đếm và nhận đủ {formatMoney(given)} tiền mặt.
          </label>
        </Modal>
      ) : null}
    </div>
  );
}
