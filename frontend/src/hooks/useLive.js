import { useCallback, useEffect, useRef, useState } from 'react';
import { subscribe } from '../api/realtime.js';

/**
 * Tải dữ liệu bằng hàm async và tự tải lại khi các khóa dữ liệu `keys` đổi (kênh thời gian thực mô phỏng).
 * Trả về { status: 'loading'|'success'|'error', data, error, reload }.
 * deps: giá trị đầu vào của fn (ví dụ mã bàn).
 */
export default function useLive(fn, keys, deps = []) {
  const [state, setState] = useState({ status: 'loading', data: null, error: null });
  const fnRef = useRef(fn);
  fnRef.current = fn;

  const load = useCallback((silent = false) => {
    if (!silent) setState((s) => ({ ...s, status: 'loading' }));
    return fnRef
      .current()
      .then((data) => setState({ status: 'success', data, error: null }))
      .catch((error) => setState({ status: 'error', data: null, error }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  useEffect(() => {
    load();
    const off = subscribe(keys, () => load(true));
    return off;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load, ...(keys ?? [])]);

  return { ...state, reload: () => load() };
}
