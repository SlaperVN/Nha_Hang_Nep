// Thanh toán thẻ TƯỢNG TRƯNG (demo): chỉ kiểm tra định dạng ở trình duyệt.
// KHÔNG lưu, KHÔNG gửi số thẻ hay CVV đi đâu (không localStorage, không gọi API, không ghi log); chỉ giữ 4 số cuối để hiển thị.

const digits = (v = '') => String(v).replace(/\D/g, '');

/** Kiểm tra Luhn (số thẻ 13–19 chữ số). */
export function luhnOk(number) {
  const d = digits(number);
  if (d.length < 13 || d.length > 19) return false;
  let sum = 0;
  for (let i = 0; i < d.length; i += 1) {
    let n = Number(d[d.length - 1 - i]);
    if (i % 2 === 1) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
  }
  return sum % 10 === 0;
}

/** "4111111111111111" -> "•••• •••• •••• 1111". */
export const maskCard = (number) => `•••• •••• •••• ${digits(number).slice(-4)}`;

/** Định dạng khi gõ: nhóm 4 chữ số. */
export const formatCardInput = (v) => digits(v).slice(0, 19).replace(/(\d{4})(?=\d)/g, '$1 ');

/** Định dạng hạn MM/YY khi gõ. */
export const formatExpiryInput = (v) => {
  const d = digits(v).slice(0, 4);
  return d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d;
};

/**
 * Kiểm tra form thẻ. at: thời điểm so hạn thẻ (thẻ còn dùng được đến hết tháng ghi trên thẻ).
 * Trả { fields } (rỗng = hợp lệ) và last4 để hiển thị.
 */
export function validateCard({ number = '', holder = '', expiry = '', cvv = '' } = {}, at = new Date()) {
  const fields = {};
  if (!digits(number)) fields.number = 'Vui lòng nhập số thẻ.';
  else if (!luhnOk(number)) fields.number = 'Số thẻ không hợp lệ.';
  const name = holder.trim();
  if (!name) fields.holder = 'Vui lòng nhập tên chủ thẻ.';
  else if (!/^[\p{L} .'-]{2,}$/u.test(name)) fields.holder = 'Tên chủ thẻ chỉ gồm chữ cái và khoảng trắng.';
  const m = String(expiry).match(/^(\d{2})\/(\d{2})$/);
  if (!m) fields.expiry = 'Nhập hạn thẻ dạng MM/YY.';
  else {
    const month = Number(m[1]);
    const year = 2000 + Number(m[2]);
    if (month < 1 || month > 12) fields.expiry = 'Tháng hết hạn không hợp lệ.';
    else {
      const endOfMonth = new Date(Date.UTC(year, month, 1)); // đầu tháng kế tiếp
      if (endOfMonth.getTime() <= at.getTime()) fields.expiry = 'Thẻ đã hết hạn.';
    }
  }
  if (!/^\d{3,4}$/.test(String(cvv))) fields.cvv = 'CVV gồm 3 hoặc 4 chữ số.';
  return { fields, last4: digits(number).slice(-4) };
}
