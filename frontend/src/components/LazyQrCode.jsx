import { lazy, Suspense } from 'react';

// Thư viện tạo QR tách thành phần tải riêng: chỉ tải khi màn có mã QR được mở (giữ bundle chính gọn).
const QrCode = lazy(() => import('./QrCode.jsx'));

export default function LazyQrCode(props) {
  const size = props.size ?? 168;
  return (
    <Suspense fallback={<span className="qr-code qr-code--loading" style={{ width: size, height: size }} aria-label="Đang tạo mã QR" />}>
      <QrCode {...props} />
    </Suspense>
  );
}
