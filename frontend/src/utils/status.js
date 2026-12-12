// Nhãn và tông màu cho các trạng thái nghiệp vụ (theo quy ước của nhóm, ghi đè nhãn trong ảnh).
// tone: 'neutral' | 'primary' | 'warning' | 'danger' | 'success' | 'info' | 'outline'

export const TABLE_STATUS = {
  EMPTY: { label: 'Trống', tone: 'outline', color: 'var(--table-empty)' },
  RESERVED: { label: 'Đã đặt trước', tone: 'warning', color: 'var(--table-reserved)' },
  SERVING: { label: 'Đang phục vụ', tone: 'primary', color: 'var(--table-serving)' },
  WAITING_PAYMENT: { label: 'Chờ thanh toán', tone: 'info', color: 'var(--table-waiting-payment)' },
  CLEANING: { label: 'Đang dọn', tone: 'danger', color: 'var(--table-cleaning)' },
  // Chỉ có ở backend thật (ban_an.trang_thai_ban = BAO_TRI): bàn không nhận khách, không có thao tác.
  MAINTENANCE: { label: 'Bảo trì', tone: 'neutral', color: 'var(--table-maintenance)' },
};

export const ITEM_STATUS = {
  NEW: { label: 'Mới', tone: 'warning' },
  COOKING: { label: 'Đang nấu', tone: 'neutral' },
  READY: { label: 'Sẵn sàng', tone: 'success' },
  SERVED: { label: 'Đã phục vụ', tone: 'primary' },
  CANCELLED: { label: 'Đã hủy', tone: 'danger' },
};

export const ORDER_STATUS = {
  NEW: { label: 'Mới', tone: 'warning' },
  PREPARING: { label: 'Đang chế biến', tone: 'neutral' },
  READY: { label: 'Sẵn sàng', tone: 'success' },
  COMPLETED: { label: 'Hoàn tất', tone: 'primary' },
  PAID: { label: 'Đã thanh toán', tone: 'outline' },
  CANCELLED: { label: 'Đã hủy', tone: 'danger' },
};

export const PAYMENT_STATUS = {
  UNPAID: { label: 'Chưa thanh toán', tone: 'warning' },
  PAID: { label: 'Đã thanh toán', tone: 'neutral' },
};

// Trạng thái đặt bàn theo đặc tả mục 3.4.4: Đã đặt -> Đã nhận bàn | Đã hủy | Quá hạn.
export const BOOKING_STATUS = {
  BOOKED: { label: 'Đã đặt', tone: 'warning' },
  CHECKED_IN: { label: 'Đã nhận bàn', tone: 'success' },
  CANCELLED: { label: 'Đã hủy', tone: 'danger' },
  EXPIRED: { label: 'Quá hạn', tone: 'danger' },
};

export const ORDER_TYPE = {
  DINE_IN: 'Tại bàn',
  TAKEAWAY: 'Mang đi',
};

export const ACCOUNT_STATUS = {
  ACTIVE: { label: 'Đang hoạt động', tone: 'primary' },
  LOCKED: { label: 'Đã khóa', tone: 'danger' },
  INACTIVE: { label: 'Ngừng hoạt động', tone: 'neutral' },
};
