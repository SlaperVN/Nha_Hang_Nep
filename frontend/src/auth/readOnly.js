// Thu ngân (THU_NGAN, có trong DB) đăng nhập vào khu Phục vụ nhưng CHỈ ĐỌC (backend v5 cho THU_NGAN đọc
// GET /orders, /orders/:id, /tables/map, /tables, /areas, /bookings, /kitchen/tickets; không cho ghi).
// Web ẩn các nút ghi (đổi trạng thái bàn, chuyển/gộp bàn, gửi bếp, gọi thêm món, đã phục vụ, hủy món, tạo/nhận/hủy đặt bàn).
// Thu tiền vẫn mở cho thu ngân (POST /orders/:id/payments cho THU_NGAN từ trước).
import { useAuth } from './authContext.js';

export const isReadOnlyStaff = (user) => String(user?.backendRole ?? '').toUpperCase() === 'THU_NGAN';

export function useReadOnlyStaff() {
  const { user } = useAuth();
  return isReadOnlyStaff(user);
}
