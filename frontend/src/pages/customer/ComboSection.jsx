import Button from '../../components/Button.jsx';
import StatusBadge from '../../components/StatusBadge.jsx';
import useLive from '../../hooks/useLive.js';
import { getCombos } from '../../api/menu.js';
import { isRealApi } from '../../api/apiMode.js';
import { formatMoney } from '../../utils/format.js';

/** Combo / set menu theo mục đích (TC-MENU-08); combo có món hết thì không đặt được, hiện lý do (TC-MENU-09). */
export default function ComboSection({ onAdd, addingId }) {
  const res = useLive(() => getCombos(), ['menu-combos', 'menu-dishes', 'menu-status'], []);
  const list = res.data ?? [];
  // Backend thật chưa có combo: không hiện combo mô phỏng (gồm món mẫu, không khớp thực đơn thật).
  if (isRealApi() || !list.length) return null;
  return (
    <section className="combo-section" data-testid="combo-section">
      <h2 className="card-title">Combo &amp; set menu</h2>
      <ul className="booking-list">
        {list.map((c) => (
          <li key={c.id} className="card booking-item" data-testid="combo-card" data-combo-id={c.id} data-status={c.status}>
            <div className="booking-item__head">
              <strong>{c.combo.name}</strong>
              <StatusBadge label={c.combo.purpose} tone="outline" dot={false} />
            </div>
            <p className="cell-sub">{c.combo.servings} người · {c.combo.parts.map((p) => `${p.qty} ${p.name}`).join(', ')}</p>
            <p>
              <strong>{formatMoney(c.price)}</strong> <span className="cell-sub">giá trọn gói</span>
            </p>
            {c.status === 'SOLD_OUT' ? (
              <p className="field__error" data-testid="combo-reason">
                Tạm không đặt được · {c.soldOutReason}
              </p>
            ) : null}
            <Button size="sm" icon="plus" disabled={c.status !== 'AVAILABLE'} loading={addingId === c.id} onClick={() => onAdd(c)} data-testid="btn-add-combo">
              {c.status === 'AVAILABLE' ? 'Thêm combo' : 'Hết món'}
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}
