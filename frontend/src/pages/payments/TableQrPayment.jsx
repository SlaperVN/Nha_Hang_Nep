import { useEffect, useState } from 'react';
import Button from '../../components/Button.jsx';
import Alert from '../../components/Alert.jsx';
import QrCode from '../../components/LazyQrCode.jsx';
import { startTableQrPayment, getTableQrPayment, callStaffToPay, startOrderQrPayment, getOrderQrPayment } from '../../api/payments.js';
import { formatMoney } from '../../utils/format.js';

const STATUS_TEXT = {
  PENDING: { tone: 'info', title: 'Đang chờ chuyển khoản', text: 'Quét mã bằng ứng dụng ngân hàng, giữ đúng nội dung chuyển khoản. Nhân viên sẽ xác nhận khi nhận được tiền.' },
  SUCCESS: { tone: 'success', title: 'Thanh toán thành công', text: 'Nhân viên đã xác nhận. Cảm ơn bạn đã dùng bữa tại Nếp!' },
  FAILED: { tone: 'error', title: 'Mã QR đã hết hạn', text: 'Mã hết hạn trước khi nhận được tiền. Bấm tạo mã mới hoặc gọi nhân viên.' },
  REFUNDED: { tone: 'info', title: 'Giao dịch đã hoàn tiền', text: '' },
};

const mmss = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

/**
 * Khách tại bàn thanh toán (ý kiến tester 3): "Chuyển khoản bằng mã QR" hoặc "Gọi nhân viên thanh toán".
 * Thật: POST /public/table-session/pay-qr, theo dõi GET /public/table-session/payments/:id mỗi 5 giây (đếm ngược con_lai_giay),
 * POST /public/table-session/request-payment. Không có thanh toán thẻ.
 */
export default function TableQrPayment({ tableId, orderId, total }) {
  // orderId: đơn mang đi của khách đã đăng nhập (không có phiên bàn) -> dùng API theo đơn.
  const byOrder = orderId != null && !tableId;
  const [payment, setPayment] = useState(null);
  const [left, setLeft] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [called, setCalled] = useState(false);

  // Kiểm tra trạng thái mỗi 5 giây khi còn chờ.
  useEffect(() => {
    if (!payment || payment.status !== 'PENDING') return undefined;
    const t = setInterval(() => {
      (byOrder ? getOrderQrPayment(orderId, payment.paymentId) : getTableQrPayment(tableId, payment.paymentId)).then(setPayment).catch(() => {});
    }, 5000);
    return () => clearInterval(t);
  }, [tableId, orderId, byOrder, payment]);

  // Đếm ngược theo con_lai_giay backend trả về.
  useEffect(() => {
    setLeft(payment?.status === 'PENDING' && payment.secondsLeft != null ? payment.secondsLeft : null);
  }, [payment]);
  useEffect(() => {
    if (left == null || left <= 0) return undefined;
    const t = setTimeout(() => setLeft((s) => (s == null ? s : Math.max(0, s - 1))), 1000);
    return () => clearTimeout(t);
  }, [left]);

  const run = async (kind, fn) => {
    setBusy(kind);
    setError('');
    try {
      await fn();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy('');
    }
  };
  const startQr = () => run('qr', async () => setPayment(await (byOrder ? startOrderQrPayment(orderId) : startTableQrPayment(tableId))));
  const callStaff = () =>
    run('staff', async () => {
      await callStaffToPay(tableId);
      setCalled(true);
    });

  const status = payment?.status === 'PENDING' && left === 0 ? 'FAILED' : payment?.status;
  const s = status ? STATUS_TEXT[status] ?? STATUS_TEXT.PENDING : null;

  return (
    <section className="card table-qr-pay" aria-label="Thanh toán" data-testid="table-qr-payment">
      <h2 className="card-title">Thanh toán</h2>
      {error ? (
        <Alert tone="error" data-testid="table-pay-error">
          {error}
        </Alert>
      ) : null}
      {payment && s ? (
        <div data-testid="table-payment" data-status={status}>
          <Alert tone={s.tone} title={s.title}>
            {s.text}
          </Alert>
          {status === 'PENDING' ? (
            <div className="table-qr-pay__qr">
              <QrCode value={payment.qrPayload || payment.reference || `NEP|${payment.paymentId}`} size={180} label={`Mã QR chuyển khoản ${formatMoney(payment.amount)}`} data-testid="table-pay-qr" />
              <dl className="table-qr-pay__info">
                <dt>Số tiền</dt>
                <dd data-testid="table-pay-amount">{formatMoney(payment.amount)}</dd>
                <dt>Nội dung chuyển khoản</dt>
                <dd data-testid="table-pay-reference">{payment.reference || `#${payment.paymentId}`}</dd>
                {payment.payee ? (
                  <>
                    <dt>Người nhận</dt>
                    <dd data-testid="table-pay-payee">{payment.payee}</dd>
                  </>
                ) : null}
                {byOrder ? (
                  <>
                    <dt>Mã giao dịch (đọc cho nhân viên)</dt>
                    <dd data-testid="table-pay-txid">{payment.paymentId}</dd>
                  </>
                ) : null}
                <dt>Còn hiệu lực</dt>
                <dd data-testid="table-pay-countdown">{left != null ? mmss(left) : '—'}</dd>
              </dl>
            </div>
          ) : null}
          {status === 'FAILED' ? (
            <Button variant="secondary" block icon="refresh" onClick={startQr} loading={busy === 'qr'} data-testid="btn-new-qr">
              Tạo mã QR mới
            </Button>
          ) : null}
        </div>
      ) : (
        <>
          <p className="subtle">Tổng cần thanh toán {total != null ? formatMoney(total) : ''} (đã gồm phí dịch vụ và VAT).</p>
          <Button block size="lg" icon="wallet" onClick={startQr} loading={busy === 'qr'} data-testid="btn-pay-qr">
            Chuyển khoản bằng mã QR
          </Button>
        </>
      )}
      {byOrder && status !== 'SUCCESS' ? (
        <p className="subtle" data-testid="takeaway-counter-hint">Cũng có thể trả tiền mặt hoặc chuyển khoản tại quầy khi nhận món: đọc mã đơn cho thu ngân.</p>
      ) : null}
      {!byOrder && status !== 'SUCCESS' ? (
        called ? (
          <Alert tone="success" data-testid="staff-called">
            Đã báo nhân viên. Nhân viên sẽ đến bàn để thanh toán cho bạn.
          </Alert>
        ) : (
          <Button variant="secondary" block icon="bell" onClick={callStaff} loading={busy === 'staff'} data-testid="btn-call-staff-pay">
            Gọi nhân viên thanh toán
          </Button>
        )
      ) : null}
    </section>
  );
}
