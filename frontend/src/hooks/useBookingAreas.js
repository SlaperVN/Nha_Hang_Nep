import { useEffect, useState } from 'react';
import { isRealApi } from '../api/apiMode.js';
import { AREAS } from '../mock/tables.js';
import { listAreas } from '../api/real/bookings.js';

const STAFF = ['SERVER', 'MANAGER'];

/**
 * Khu vực cho ô chọn khi đặt bàn / kiểm tra bàn trống.
 * Mô phỏng: AREAS. Backend thật: nhân viên đọc GET /areas (khu_vuc của DB); khách không có quyền gọi -> [] (trang ẩn ô chọn).
 */
export default function useBookingAreas(user) {
  const real = isRealApi();
  const staff = STAFF.includes(user?.role);
  const [areas, setAreas] = useState(real ? [] : AREAS);
  useEffect(() => {
    if (!real || !staff) return undefined;
    let alive = true;
    listAreas()
      .then((list) => alive && setAreas(list))
      .catch(() => alive && setAreas([]));
    return () => {
      alive = false;
    };
  }, [real, staff]);
  return real ? areas : AREAS;
}
