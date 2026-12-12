import { useEffect, useState } from 'react';
import { isRealApi } from '../api/apiMode.js';
import { loadPublicSettings } from '../api/real/settings.js';
import { bookingTimes } from '../api/bookings.js';

/** Giờ chọn được khi đặt bàn; chế độ thật tải GET /settings/public một lần (GIO_MO_CUA, GIO_DONG_CUA) rồi vẽ lại. */
export default function useBookingTimes(step = 15) {
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!isRealApi()) return undefined;
    let alive = true;
    loadPublicSettings().then(() => alive && setTick((n) => n + 1));
    return () => {
      alive = false;
    };
  }, []);
  return bookingTimes(step);
}
