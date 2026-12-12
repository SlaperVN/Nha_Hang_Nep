// Tên sự kiện trình duyệt + nội dung toast cho sự kiện socket (tách riêng để chuông thông báo không kéo socket.io-client vào bundle).
/** Sự kiện trình duyệt phát kèm mỗi sự kiện socket (chuông thông báo nghe để hiện toast). */
export const REALTIME_EVENT = 'nep:realtime-event';

// Vai trò FE được nhận toast cho từng sự kiện (backend đã gửi theo phòng ROLE_*, web lọc thêm cho chắc).
const STAFF_FLOOR = ['SERVER', 'MANAGER'];
// Số bàn hiển thị: payload socket chỉ có ma_ban (mã nội bộ) -> tra tên bàn đã tải (sơ đồ bàn); không biết thì bỏ, KHÔNG hiện ma_ban.
const tableNames = new Map();
export function rememberTableNames(tables = []) {
  for (const t of tables) if (t?.id != null && t.name) tableNames.set(String(t.id), String(t.name));
}
const soBan = (d) => String(d?.ten_ban ?? (d?.ma_ban != null ? tableNames.get(String(d.ma_ban)) ?? '' : '')).replace(/^Bàn\s+/i, '').trim();
const ban = (d) => (soBan(d) ? ` · bàn ${soBan(d)}` : '');
const don = (d) => (d?.ma_don_hang != null ? ` #${d.ma_don_hang}` : '');
export const EVENT_NOTICE = {
  'kitchen:newTicket': { roles: ['KITCHEN', 'MANAGER'], title: 'Phiếu bếp mới', text: (d) => `Đơn${don(d)} vừa được gửi xuống bếp.` },
  'item:ready': { roles: STAFF_FLOOR, title: 'Món đã xong', text: (d) => `${d?.ten_mon ?? 'Một món'} đã nấu xong${ban(d)} — mang ra cho khách.` },
  'item:served': { roles: STAFF_FLOOR, title: 'Đã phục vụ món', text: (d) => `Món của đơn${don(d)} đã được mang ra${ban(d)}.` },
  'payment:completed': { roles: STAFF_FLOOR, title: 'Thanh toán xong', text: (d) => `Đơn${don(d)} đã thanh toán.` },
  'table:freed': { roles: STAFF_FLOOR, title: 'Bàn chờ dọn', text: (d) => (soBan(d) ? `Bàn ${soBan(d)} đã thanh toán, chờ dọn.` : 'Một bàn vừa thanh toán, chờ dọn.') },
  'order:updated': {
    roles: [...STAFF_FLOOR, 'KITCHEN'],
    title: 'Đơn vừa thay đổi',
    text: (d) => {
      const who = d?.nguon === 'KHACH' ? 'Khách' : 'Nhân viên';
      const what = { HUY_DON: 'đã hủy đơn', HUY_MON: 'đã hủy một món của đơn', SUA_SO_LUONG: 'đã sửa số lượng món của đơn', GOI_THEM: 'đã gọi thêm món cho đơn' }[d?.hanh_dong] ?? 'đã thay đổi đơn';
      return `${who} ${what}${don(d)}.`;
    },
  },
  'order:created': { roles: STAFF_FLOOR, title: 'Đơn mới', text: (d) => `Có đơn mới${d?.ma_don ? ` ${d.ma_don}` : don(d)}${ban(d)} chờ xác nhận gửi bếp.` },
};
