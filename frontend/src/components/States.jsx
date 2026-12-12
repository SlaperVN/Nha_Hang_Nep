import Icon from './Icon.jsx';
import Button from './Button.jsx';

/** Khối xương (skeleton) xám nhạt. */
export function Skeleton({ width = '100%', height = 14, className = '', style }) {
  return <span className={`skeleton ${className}`} style={{ width, height, ...style }} aria-hidden="true" />;
}

/** Trạng thái đang tải: dải thông báo + lưới khung xương (theo ảnh "Trạng thái đang tải"). */
export function LoadingState({ message = 'Đang tải dữ liệu. Bạn vui lòng chờ trong giây lát…', cards = 4, chart = true }) {
  return (
    <div className="loading-state" aria-busy="true">
      <div className="loading-banner" role="status">
        <span className="spinner spinner--dark" aria-hidden="true" />
        <span>{message}</span>
      </div>
      <div className="grid-stats" style={{ '--cols': cards }}>
        {Array.from({ length: cards }).map((_, i) => (
          <div className="stat-card" key={i}>
            <Skeleton width="48%" height={12} />
            <Skeleton width="62%" height={28} style={{ marginTop: 20 }} />
            <Skeleton width="40%" height={10} style={{ marginTop: 18 }} />
          </div>
        ))}
      </div>
      {chart ? (
        <div className="loading-state__split">
          <div className="card loading-state__chart">
            <Skeleton width="36%" height={20} />
            <div className="loading-state__bars">
              {[34, 58, 46, 72, 62, 80].map((h, i) => (
                <Skeleton key={i} height={`${h}%`} />
              ))}
            </div>
          </div>
          <div className="card">
            <Skeleton width="70%" height={20} />
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} height={12} style={{ marginTop: 22 }} />
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

/** Trạng thái trống: biểu tượng vàng đồng, tiêu đề serif, mô tả và một hành động. */
export function EmptyState({ eyebrow, icon = 'bag', title, description, actionLabel, actionIcon = 'arrowRight', onAction, actionTo, compact = false }) {
  return (
    <div className={`empty-state ${compact ? 'empty-state--compact' : ''}`} data-testid="empty-state">
      {eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}
      <Icon name={icon} size={30} className="empty-state__icon" strokeWidth={1.3} />
      <h3 className="empty-state__title">{title}</h3>
      {description ? <p className="empty-state__desc">{description}</p> : null}
      {actionLabel ? (
        <Button variant="secondary" icon={actionIcon} onClick={onAction} to={actionTo}>
          {actionLabel}
        </Button>
      ) : null}
    </div>
  );
}

/** Trạng thái lỗi tải (theo ảnh "Lỗi tải đơn và thử lại"). */
export function ErrorState({
  bannerText = 'Kết nối tạm thời gián đoạn. Chưa thể tải dữ liệu.',
  title = 'Chưa tải được dữ liệu',
  description = 'Kiểm tra kết nối và thử lại. Dữ liệu đã lưu trước đó vẫn được giữ nguyên.',
  note,
  onRetry,
  retrying = false,
}) {
  return (
    <div className="error-state-wrap">
      <div className="alert alert--error alert--flat" role="alert" data-testid="error-message">
        <Icon name="wifiOff" size={18} className="alert__icon" />
        <div className="alert__body">
          <div className="alert__text">{bannerText}</div>
        </div>
      </div>
      <div className="error-state">
        <Icon name="cloudOff" size={36} className="empty-state__icon" strokeWidth={1.3} />
        <h3 className="error-state__title">{title}</h3>
        <p className="empty-state__desc">{description}</p>
        {onRetry ? (
          <Button icon="refresh" onClick={onRetry} loading={retrying}>
            Thử lại
          </Button>
        ) : null}
        {note ? <p className="subtle">{note}</p> : null}
      </div>
    </div>
  );
}
