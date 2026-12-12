import { useMemo } from 'react';
import qrcode from 'qrcode-generator';

/**
 * Ảnh mã QR vẽ bằng SVG (thư viện qrcode-generator chỉ tính ma trận ô; không gọi mạng).
 * Dùng cho QR gọi món của bàn và QR thanh toán mô phỏng.
 */
export default function QrCode({ value, size = 168, label, className = '', ...rest }) {
  const { path, count } = useMemo(() => {
    const qr = qrcode(0, 'M');
    qr.addData(String(value ?? ''));
    qr.make();
    const n = qr.getModuleCount();
    let d = '';
    for (let r = 0; r < n; r += 1) {
      for (let c = 0; c < n; c += 1) if (qr.isDark(r, c)) d += `M${c + 4} ${r + 4}h1v1h-1z`;
    }
    return { path: d, count: n + 8 };
  }, [value]);
  return (
    <svg
      className={`qr-code ${className}`}
      viewBox={`0 0 ${count} ${count}`}
      width={size}
      height={size}
      role="img"
      aria-label={label ?? `Mã QR: ${value}`}
      shapeRendering="crispEdges"
      data-qr-value={value}
      {...rest}
    >
      <rect width={count} height={count} fill="#fff" />
      <path d={path} fill="#0f2a22" />
    </svg>
  );
}

