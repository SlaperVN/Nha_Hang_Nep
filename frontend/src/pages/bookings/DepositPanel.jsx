import { useEffect, useState } from 'react';
import Button from '../../components/Button.jsx';
import Alert from '../../components/Alert.jsx';
import QrCode from '../../components/LazyQrCode.jsx';
import { getBookingDepositQr } from '../../api/bookings.js';
import { formatMoney } from '../../utils/format.js';

/** Tiền cọc đặt bàn của khách: chưa cọc -> hiện nút lấy mã QR; đã cọc -> báo đã cọc (nhận bàn / quét mã bàn được). */
export default function DepositPanel({ booking: b }) {
  const [qr, setQr] = useState(null);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const d = b.deposit;
  useEffect(() => {
    if (!open || qr || !d) return;
    setBusy(true);
    getBookingDepositQr(b.id).then(setQr).catch((e) => setError(e.message)).finally(() => setBusy(false));
  }, [open, qr, d, b.id]);
  if (!d || b.status !== 'BOOKED') return null;
  if (d.status === 'PAID') {
    return (
      <Alert tone="success" data-testid="deposit-paid">
        Đã đặt cọc {formatMoney(d.amount)}. Bạn có thể nhận bàn và quét mã bàn khi đến nhà hàng.
      </Alert>
    );
  }
  return (
    <div className="deposit-panel" data-testid="deposit-panel">
      <Alert tone="warning" title={`Cần đặt cọc ${formatMoney(d.amount)}`} data-testid="deposit-required">
        Thanh toán cọc trước thì mới được nhận bàn và quét mã bàn để gọi món. Chưa cọc quá thời gian giữ cọc, lượt đặt sẽ tự hủy.
      </Alert>
      <Button size="sm" icon="grid" onClick={() => setOpen((v) => !v)} data-testid="btn-show-deposit-qr">
        {open ? 'Ẩn mã QR đặt cọc' : 'Thanh toán cọc bằng mã QR'}
      </Button>
      {open ? (
        <div className="table-qr-pay__qr" data-testid="deposit-qr-box">
          {busy ? <p className="subtle">Đang tạo mã QR…</p> : null}
          {error ? <p className="field__error" role="alert">{error}</p> : null}
          {qr ? (
            <>
              <QrCode value={qr.qrPayload || qr.reference} size={180} label={`Mã QR đặt cọc ${formatMoney(qr.amount)}`} data-testid="deposit-qr" />
              <dl className="table-qr-pay__info">
                <dt>Số tiền cọc</dt>
                <dd data-testid="deposit-amount">{formatMoney(qr.amount)}</dd>
                <dt>Nội dung chuyển khoản</dt>
                <dd data-testid="deposit-reference">{qr.reference}</dd>
                {qr.payee ? (<><dt>Người nhận</dt><dd>{qr.payee}</dd></>) : null}
              </dl>
              <p className="subtle">Sau khi chuyển khoản, nhân viên sẽ xác nhận đã nhận cọc (hoặc bạn trả tiền mặt tại quầy).</p>
            </>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
