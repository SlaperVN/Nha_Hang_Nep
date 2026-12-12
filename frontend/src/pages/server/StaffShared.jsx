import { useEffect, useMemo, useState } from 'react';
import Button from '../../components/Button.jsx';
import Chips from '../../components/Chips.jsx';
import { SearchInput } from '../../components/Field.jsx';
import Icon from '../../components/Icon.jsx';
import QtyStepper from '../../components/QtyStepper.jsx';
import useLive from '../../hooks/useLive.js';
import { getDishes, getMenuCategories } from '../../api/menu.js';
import { getNotifications } from '../../api/kitchen.js';
import { formatMoney, formatTime } from '../../utils/format.js';

/** Thông báo cho nhân viên phục vụ (món sẵn sàng, bếp báo hết món…) — tự cập nhật. */
export function ServerNotices({ limit = 3 }) {
  const res = useLive(() => getNotifications('SERVER'), ['notifications'], []);
  const list = (res.data ?? []).slice(0, limit);
  if (!list.length) return null;
  return (
    <ul className="notice-list" aria-label="Thông báo mới" data-testid="server-notices">
      {list.map((n) => (
        <li key={n.id} className="alert alert--success alert--flat" data-testid="server-notice">
          <Icon name="bellRing" size={16} className="alert__icon" />
          <div className="alert__body">
            <span className="subtle">{formatTime(n.at)}</span> · {n.text}
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Bỏ dấu + chữ thường để tìm "bun cha" ra "Bún chả". */
const fold = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();

/** Chọn món cho nhân viên (đặt món hộ khách): có ảnh món, ô tìm kiếm, lọc theo danh mục; món hết bị khóa. */
export function DishPicker({ onAdd, disabled = false }) {
  const res = useLive(() => getDishes(), ['menu-status'], []);
  const [cats, setCats] = useState([]);
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('all');
  useEffect(() => {
    let alive = true;
    getMenuCategories().then((c) => alive && setCats(c ?? [])).catch(() => alive && setCats([]));
    return () => {
      alive = false;
    };
  }, []);
  const all = useMemo(() => res.data ?? [], [res.data]);
  const list = useMemo(() => {
    const key = fold(q.trim());
    return all.filter((d) => (cat === 'all' || d.categoryId === cat) && (!key || fold(d.name).includes(key)));
  }, [all, q, cat]);
  const options = [{ value: 'all', label: 'Tất cả', count: all.length }, ...cats.map((c) => ({ value: c.id, label: c.name, count: all.filter((d) => d.categoryId === c.id).length }))];
  return (
    <div className="picker-wrap" data-testid="dish-picker-wrap">
      <SearchInput placeholder="Tìm món theo tên…" value={q} onChange={(e) => setQ(e.target.value)} data-testid="picker-search" />
      {cats.length ? <Chips options={options} value={cat} onChange={setCat} variant="pill" label="Lọc theo danh mục" /> : null}
      <ul className="picker picker--cards" aria-label="Chọn món" data-testid="dish-picker">
        {list.map((d) => {
          const out = d.status === 'SOLD_OUT';
          return (
            <li key={d.id} className={`picker__row ${out ? 'is-out' : ''}`} data-testid="picker-dish" data-dish-id={d.id}>
              {d.image ? <img className="picker__thumb" src={d.image} alt={d.name} loading="lazy" data-testid="picker-thumb" /> : <span className="picker__thumb picker__thumb--empty" aria-hidden="true" />}
              <span className="picker__name">
                {d.name}
                <span className="subtle"> · {formatMoney(d.price)}</span>
              </span>
              {out ? <span className="qr-dish__sold">Hết món</span> : null}
              <Button size="sm" variant="secondary" icon="plus" onClick={() => onAdd(d)} disabled={out || disabled} data-testid="btn-pick" aria-label={out ? `${d.name} đã hết món` : `Thêm ${d.name}`}>
                Thêm
              </Button>
            </li>
          );
        })}
        {!list.length ? (
          <li className="picker__empty muted" data-testid="picker-empty">
            Không có món phù hợp{q ? ` với "${q}"` : ''}.
          </li>
        ) : null}
      </ul>
    </div>
  );
}

/** Danh sách món đang chọn (chưa gửi bếp). */
export function DraftLines({ lines, setLines }) {
  if (!lines.length) return <p className="muted">Chưa chọn món nào.</p>;
  return (
    <ul className="draft-lines">
      {lines.map((l) => (
        <li key={l.dishId} className="draft-line" data-testid="draft-line" data-dish-id={l.dishId}>
          <span className="draft-line__name">{l.name}</span>
          <QtyStepper value={l.qty} size="sm" label={`Số lượng ${l.name}`} onChange={(n) => setLines(lines.map((x) => (x.dishId === l.dishId ? { ...x, qty: n } : x)))} />
          <strong>{formatMoney(l.price * l.qty)}</strong>
          <button type="button" className="icon-btn" onClick={() => setLines(lines.filter((x) => x.dishId !== l.dishId))} aria-label={`Bỏ ${l.name}`}>
            <Icon name="trash" size={16} />
          </button>
        </li>
      ))}
    </ul>
  );
}
