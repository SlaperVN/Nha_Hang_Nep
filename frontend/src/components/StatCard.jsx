import Icon from './Icon.jsx';

/** Thẻ chỉ số: nhãn + biểu tượng, số lớn kiểu serif, dòng phụ. */
export default function StatCard({ label, value, unit, note, icon, tone, className = '', ...rest }) {
  return (
    <div className={`stat-card ${tone ? `stat-card--${tone}` : ''} ${className}`} {...rest}>
      <div className="stat-card__head">
        <span className="stat-card__label">{label}</span>
        {icon ? <Icon name={icon} size={20} className="stat-card__icon" /> : null}
      </div>
      <p className="stat-card__value">
        {value}
        {unit ? <span className="stat-card__unit"> {unit}</span> : null}
      </p>
      {note ? <p className="stat-card__note">{note}</p> : null}
    </div>
  );
}
