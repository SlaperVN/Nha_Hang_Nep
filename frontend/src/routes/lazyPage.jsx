import { lazy, Suspense } from 'react';
import { LoadingState } from '../components/States.jsx';

/** Trang tải theo route: hiện khung "Đang tải" trong lúc tải phần mã của trang. */
export function lazyPage(loader) {
  const Page = lazy(loader);
  return function LazyPage(props) {
    return (
      <Suspense fallback={<LoadingState message="Đang tải trang…" cards={3} chart={false} />}>
        <Page {...props} />
      </Suspense>
    );
  };
}
