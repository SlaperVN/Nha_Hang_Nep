/** Biểu đồ cột đơn giản bằng CSS (đủ cho dashboard mẫu; đợt sau có thể thay thư viện). */
export default function BarChart({ data, max, ticks = [0, 3, 6], highlightLast = true, valueFormat = (v) => v, label }) {
  const top = max ?? Math.max(...data.map((d) => d.value), 1);
  return (
    <figure className="bar-chart" aria-label={label} role="img">
      <div className="bar-chart__axis" aria-hidden="true">
        {[...ticks].reverse().map((t) => (
          <span key={t}>{t.toFixed(1).replace('.', ',')}</span>
        ))}
      </div>
      <div className="bar-chart__bars">
        {data.map((d, i) => (
          <div className="bar-chart__col" key={d.label}>
            <span className="bar-chart__value">{valueFormat(d.value)}</span>
            <span
              className={`bar-chart__bar ${highlightLast && i === data.length - 1 ? 'is-highlight' : ''}`}
              style={{ height: `${(d.value / top) * 100}%` }}
              title={`${d.label}: ${valueFormat(d.value)}`}
            />
          </div>
        ))}
      </div>
      <div className="bar-chart__labels" aria-hidden="true">
        {data.map((d) => (
          <span key={d.label}>{d.label}</span>
        ))}
      </div>
    </figure>
  );
}
