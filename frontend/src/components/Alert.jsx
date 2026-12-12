import Icon from './Icon.jsx';

const ICONS = {
  error: 'alertCircle',
  success: 'checkCircle',
  info: 'info',
  warning: 'alertTriangle',
  neutral: 'info',
};

/**
 * Hộp thông báo trong trang (lỗi, thành công, thông tin, cảnh báo).
 * tone: 'error' | 'success' | 'info' | 'warning' | 'neutral'
 */
export default function Alert({ tone = 'info', title, children, icon, action, className = '', ...rest }) {
  const role = tone === 'error' ? 'alert' : 'status';
  return (
    <div className={`alert alert--${tone} ${className}`} role={role} {...rest}>
      <Icon name={icon ?? ICONS[tone]} size={18} className="alert__icon" />
      <div className="alert__body">
        {title ? <p className="alert__title">{title}</p> : null}
        {children ? <div className="alert__text">{children}</div> : null}
      </div>
      {action ? <div className="alert__action">{action}</div> : null}
    </div>
  );
}
