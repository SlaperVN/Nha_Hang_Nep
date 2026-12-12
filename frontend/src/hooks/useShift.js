import { useEffect, useState } from 'react';
import { isRealApi } from '../api/apiMode.js';
import { loadPublicSettings } from '../api/real/settings.js';
import { currentShift } from '../api/shiftInfo.js';

/** Ca hiện tại (F6). Chế độ thật tải GET /settings/public một lần (giờ mở cửa) rồi vẽ lại. */
export default function useShift() {
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!isRealApi()) return undefined;
    let alive = true;
    loadPublicSettings().then(() => alive && setTick((n) => n + 1));
    return () => {
      alive = false;
    };
  }, []);
  return currentShift();
}
