import { useLocation } from 'react-router-dom';
import PageHeader from '../components/PageHeader.jsx';
import Icon from '../components/Icon.jsx';
import { PLACEHOLDER_PAGES } from '../auth/roles.js';

/** Trang tạm cho các màn của đợt sau, để menu không bị lỗi. */
export default function PlaceholderPage({ title, eyebrow }) {
  const { pathname } = useLocation();
  const codes = PLACEHOLDER_PAGES[pathname] ?? [];
  return (
    <div data-testid="placeholder-page">
      <PageHeader eyebrow={eyebrow} title={title} />
      <div className="placeholder">
        <Icon name="sparkle" size={28} className="empty-state__icon" />
        <h2 className="placeholder__title">Màn hình đang được chuẩn bị</h2>
        <p className="muted">Màn hình này thuộc phạm vi đợt sau. Menu và đường dẫn đã sẵn sàng để nối giao diện.</p>
        {codes.length ? (
          <p className="placeholder__codes">
            Chức năng liên quan:{' '}
            {codes.map((c) => (
              <span key={c} className="badge badge--outline">
                {c}
              </span>
            ))}
          </p>
        ) : null}
      </div>
    </div>
  );
}
