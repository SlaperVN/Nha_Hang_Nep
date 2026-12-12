import {
  TABLE_STATUS,
  ITEM_STATUS,
  ORDER_STATUS,
  PAYMENT_STATUS,
  BOOKING_STATUS,
  ACCOUNT_STATUS,
} from '../utils/status.js';

const MAPS = {
  table: TABLE_STATUS,
  item: ITEM_STATUS,
  order: ORDER_STATUS,
  payment: PAYMENT_STATUS,
  booking: BOOKING_STATUS,
  account: ACCOUNT_STATUS,
};

/**
 * Nhãn trạng thái có chấm màu.
 * Dùng kind + status (ví dụ kind="order" status="PREPARING"), hoặc truyền thẳng label + tone.
 */
export default function StatusBadge({ kind, status, label, tone, dot = true, className = '', ...rest }) {
  const def = kind && status ? MAPS[kind]?.[status] : null;
  const text = label ?? def?.label ?? status;
  const t = tone ?? def?.tone ?? 'neutral';
  return (
    <span className={`badge badge--${t} ${className}`} data-status={status} {...rest}>
      {dot ? <span className="badge__dot" aria-hidden="true" /> : null}
      {text}
    </span>
  );
}
