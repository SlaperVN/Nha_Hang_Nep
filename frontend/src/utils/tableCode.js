// Mã bàn cho "Ăn tại bàn": nhận mã in trên tem QR hoặc đường dẫn có được khi quét QR.
/** Mã bàn từ ô nhập: "qr-ban-05" hoặc đường dẫn quét QR ".../qr/QR-BAN-05[/...]" -> "QR-BAN-05". */
export function tableCodeOf(input = '') {
  const v = String(input).trim();
  const m = v.match(/\/qr\/([^/?#\s]+)/i);
  return decodeURIComponent(m ? m[1] : v).trim().toUpperCase();
}

/**
 * Mã xác thực QR thật (ma_qr_ban.ma_xac_thuc_qr) từ ô nhập: giữ nguyên chữ hoa/thường (mã của backend có phân biệt),
 * chỉ tách khỏi đường dẫn quét được ".../qr/<mã>[/...]".
 */
export function qrTokenOf(input = '') {
  const v = String(input).trim();
  const m = v.match(/\/qr\/([^/?#\s]+)/i);
  return decodeURIComponent(m ? m[1] : v).trim();
}

/** Số bàn HIỂN THỊ: "Bàn 08" -> "08". Không có tên thì mới dùng id (mock: id = số bàn; thật: id là ma_ban nội bộ, không hiện). */
export function tableNo(t) {
  if (!t) return '';
  const fromName = String(t.name ?? t.tableName ?? '').replace(/^Bàn\s+/i, '').trim();
  return fromName || String(t.id ?? t.table ?? '');
}

/** Số bàn của đơn/phiếu/lượt đặt (có table = mã nội bộ, tableName = tên bàn). */
export const orderTableNo = (o) => (o ? tableNo({ id: o.table ?? o.tableId, name: o.tableName }) : '');
