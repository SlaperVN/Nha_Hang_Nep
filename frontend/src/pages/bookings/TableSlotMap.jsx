import { formatTime } from '../../utils/format.js';
import { tableNo } from '../../utils/tableCode.js';
import StatusBadge from '../../components/StatusBadge.jsx';

const SLOT_STATE_LABEL = {
  FREE: 'Trống',
  BOOKED: 'Đã có người đặt',
  TOO_SMALL: 'Không đủ chỗ',
  MAINTENANCE: 'Bảo trì',
};

const range = (s) => `${formatTime(s.at)}–${s.endAt ? formatTime(s.endAt) : ''}`;

/**
 * Sơ đồ bàn theo khung giờ (ý kiến tester 6). Bàn Đã đặt / Không đủ chỗ / Bảo trì bị làm mờ, không chọn được; bàn Trống chọn được.
 * Mỗi bàn hiện các khung giờ đã đặt trong ngày để khách chọn giờ khác. staff = true: hiện thêm tên khách, SĐT, số khách, trạng thái.
 */
export default function TableSlotMap({ slots, selectedId = '', onSelect, staff = false }) {
  if (!slots) return null;
  const tables = slots.tables ?? [];
  const free = tables.filter((t) => t.state === 'FREE').length;
  return (
    <section className="slot-map" aria-label="Sơ đồ bàn theo khung giờ" data-testid="slot-map">
      <p className="slot-map__head">
        <strong>Sơ đồ bàn {formatTime(slots.at)}{slots.endAt ? `–${formatTime(slots.endAt)}` : ''}</strong>
        <span className="subtle"> · {free} bàn trống · mỗi lượt giữ bàn 2 giờ</span>
      </p>
      <ul className="slot-map__grid">
        {tables.map((t) => {
          const selectable = t.state === 'FREE' && Boolean(onSelect);
          const selected = selectedId === t.id;
          return (
            <li key={t.id} className={`slot-table slot-table--${t.state.toLowerCase()} ${t.state === 'FREE' ? '' : 'is-dim'} ${selected ? 'is-selected' : ''}`} data-testid="slot-table" data-table-id={t.id} data-state={t.state}>
              <button
                type="button"
                className="slot-table__pick"
                onClick={() => selectable && onSelect(t.id)}
                disabled={!selectable}
                aria-pressed={selectable ? selected : undefined}
                aria-label={`Bàn ${tableNo(t)} · ${t.seats} chỗ · ${SLOT_STATE_LABEL[t.state]}`}
                data-testid="btn-slot-table"
              >
                <span className="slot-table__no">{tableNo(t)}</span>
                <span className="slot-table__meta">
                  {t.seats} chỗ{t.area ? ` · ${t.area}` : ''}
                </span>
                <span className="slot-table__state">{SLOT_STATE_LABEL[t.state] ?? t.state}</span>
              </button>
              {t.schedule.length ? (
                <ul className="slot-table__schedule" aria-label={`Lịch đặt bàn ${tableNo(t)} trong ngày`} data-testid="slot-schedule">
                  {t.schedule.map((s, i) => (
                    <li key={s.bookingId ?? i} className={s.overlaps ? 'is-overlap' : ''} data-testid="slot-booking">
                      <span>{range(s)}</span>
                      {staff && s.customer ? (
                        <span className="slot-table__who">
                          {s.customer}
                          {s.phone ? ` · ${s.phone}` : ''}
                          {s.guests ? ` · ${s.guests} khách` : ''}
                          {s.status ? <StatusBadge kind="booking" status={s.status} /> : null}
                        </span>
                      ) : null}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="slot-table__empty subtle">Chưa có lượt đặt trong ngày</p>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
