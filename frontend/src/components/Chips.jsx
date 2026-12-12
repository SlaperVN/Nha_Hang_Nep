/**
 * Nhóm nút lọc. variant 'pill' (bo tròn, như danh mục món) hoặc 'tab' (vuông, như "Tất cả (12)").
 * options: [{ value, label, count? }]
 */
export default function Chips({ options, value, onChange, variant = 'tab', label = 'Bộ lọc', className = '' }) {
  return (
    <div className={`chips chips--${variant} ${className}`} role="group" aria-label={label}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            className={`chip ${active ? 'is-active' : ''}`}
            aria-pressed={active}
            onClick={() => onChange?.(o.value)}
          >
            {o.label}
            {o.count !== undefined ? ` (${o.count})` : ''}
          </button>
        );
      })}
    </div>
  );
}
