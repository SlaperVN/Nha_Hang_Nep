// Định dạng dùng chung. Quy ước: tiền "226.800đ", ngày giờ "dd/MM/yyyy HH:mm" theo GMT+7.

const VN_OFFSET_MINUTES = 7 * 60;

/** 226800 -> "226.800đ"; -20000 -> "-20.000đ". Làm tròn đến đồng. */
export function formatMoney(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '—';
  const n = Math.round(Number(value));
  const sign = n < 0 ? '-' : '';
  const digits = Math.abs(n)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${sign}${digits}đ`;
}

/** Trả về các thành phần ngày giờ theo GMT+7, không phụ thuộc múi giờ máy. */
function partsVN(input) {
  const d = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(d.getTime())) return null;
  const shifted = new Date(d.getTime() + VN_OFFSET_MINUTES * 60 * 1000);
  const pad = (v) => String(v).padStart(2, '0');
  return {
    dd: pad(shifted.getUTCDate()),
    MM: pad(shifted.getUTCMonth() + 1),
    yyyy: String(shifted.getUTCFullYear()),
    HH: pad(shifted.getUTCHours()),
    mm: pad(shifted.getUTCMinutes()),
  };
}

export function formatDateTime(input) {
  const p = partsVN(input);
  return p ? `${p.dd}/${p.MM}/${p.yyyy} ${p.HH}:${p.mm}` : '—';
}

export function formatDate(input) {
  const p = partsVN(input);
  return p ? `${p.dd}/${p.MM}/${p.yyyy}` : '—';
}

export function formatTime(input) {
  const p = partsVN(input);
  return p ? `${p.HH}:${p.mm}` : '—';
}

/** Số có 2 chữ số như thiết kế: 2 -> "02". */
export function pad2(n) {
  return String(n).padStart(2, '0');
}

/** Số phút giữa hai thời điểm. */
export function minutesBetween(from, to) {
  return Math.max(0, Math.round((new Date(to) - new Date(from)) / 60000));
}

export function initials(name = '') {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 0) return '';
  const last = parts[parts.length - 1] ?? '';
  const prev = parts.length > 1 ? parts[parts.length - 2] : '';
  return `${prev.charAt(0)}${last.charAt(0)}`.toUpperCase();
}

/** Tên gọi thân mật: "Nguyễn Linh An" -> "Linh An". */
export function shortName(name = '') {
  const parts = name.trim().split(/\s+/);
  return parts.slice(-2).join(' ');
}
