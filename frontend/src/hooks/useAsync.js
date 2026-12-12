import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';

/**
 * Gọi một hàm async (thường là hàm trong src/api) và trả về { status, data, error, reload }.
 * status: 'loading' | 'success' | 'empty' | 'error'
 *
 * Để kiểm thử giao diện khi chưa có backend, có thể ép trạng thái bằng tham số URL:
 *   ?demo=dang-tai | trong | loi
 */
export default function useAsync(fn, { isEmpty } = {}) {
  const [params] = useSearchParams();
  const demo = params.get('demo');
  const [state, setState] = useState({ status: 'loading', data: null, error: null });
  const [nonce, setNonce] = useState(0);

  const reload = useCallback(() => setNonce((n) => n + 1), []);

  useEffect(() => {
    let cancelled = false;
    setState((s) => ({ ...s, status: 'loading', error: null }));
    if (demo === 'dang-tai') return undefined;
    fn({ forceError: demo === 'loi', forceEmpty: demo === 'trong' })
      .then((data) => {
        if (cancelled) return;
        const empty = demo === 'trong' || (isEmpty ? isEmpty(data) : false);
        setState({ status: empty ? 'empty' : 'success', data, error: null });
      })
      .catch((error) => {
        if (!cancelled) setState({ status: 'error', data: null, error });
      });
    return () => {
      cancelled = true;
    };
    // fn/isEmpty là hàm tĩnh của trang; chỉ chạy lại khi reload hoặc đổi chế độ demo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nonce, demo]);

  return { ...state, reload };
}
