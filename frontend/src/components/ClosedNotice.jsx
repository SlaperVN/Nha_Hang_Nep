import Alert from './Alert.jsx';
import { closedNow } from '../api/clock.js';

/** Cảnh báo "Nhà hàng đã đóng cửa" (backend thật): ngoài giờ mở cửa không đặt món, không thanh toán được. */
export default function ClosedNotice({ doing = 'đặt món và thanh toán' }) {
  const s = closedNow();
  if (!s.closed) return null;
  return (
    <Alert tone="warning" title="Nhà hàng đã đóng cửa" data-testid="closed-notice">
      {`Giờ mở cửa: ${s.open} – ${s.close}. Ngoài giờ này chưa ${doing} được.`}
    </Alert>
  );
}
