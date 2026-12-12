// Sinh chuỗi VietQR (EMVCo, NAPAS 247) để mọi app ngân hàng quét được và tự điền sẵn số tiền + nội dung.
// Thông tin tài khoản nhận tiền lấy từ BIẾN MÔI TRƯỜNG (đặt trên Render, không ghi vào code/git):
//   QR_BANK_BIN (mã BIN ngân hàng, vd 970436), QR_ACCOUNT_NO (số TÀI KHOẢN, không dùng số thẻ), QR_ACCOUNT_NAME (tùy chọn).
// Không đặt biến => trả null, web hiển thị mã dạng cũ "NEP|..." (chế độ demo).
const tlv = (id, v) => `${id}${String(v.length).padStart(2, '0')}${v}`;
function crc16(s) {
  let c = 0xffff;
  for (let i = 0; i < s.length; i++) {
    c ^= s.charCodeAt(i) << 8;
    for (let b = 0; b < 8; b++) c = c & 0x8000 ? ((c << 1) ^ 0x1021) & 0xffff : (c << 1) & 0xffff;
  }
  return c.toString(16).toUpperCase().padStart(4, '0');
}
const noDiacritics = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').replace(/[^A-Za-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();

export function buildVietQr({ soTien, noiDung, env = process.env }) {
  const bin = (env.QR_BANK_BIN || '').trim();
  const acc = (env.QR_ACCOUNT_NO || '').trim();
  if (!/^\d{6}$/.test(bin) || !/^\d{6,19}$/.test(acc)) return null;
  const merchant = tlv('00', 'A000000727') + tlv('01', tlv('00', bin) + tlv('01', acc)) + tlv('02', 'QRIBFTTA');
  const body =
    tlv('00', '01') + tlv('01', '12') + tlv('38', merchant) + tlv('53', '704') +
    tlv('54', String(Math.round(Number(soTien)))) + tlv('58', 'VN') +
    tlv('62', tlv('08', noDiacritics(noiDung).slice(0, 50)));
  return body + '6304' + crc16(body + '6304');
}
export const tenNguoiNhan = (env = process.env) => (env.QR_ACCOUNT_NAME || '').trim() || null;
