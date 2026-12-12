import StatusBadge from './StatusBadge.jsx';
import { isOrderOverdue } from '../utils/orderOverdue.js';

/** Nhãn đỏ "Quá hạn" cạnh trạng thái của đơn mang đi quá giờ lấy món. Không hiện gì nếu đơn chưa quá hạn. */
export default function OverdueBadge({ order, className = '' }) {
  if (!isOrderOverdue(order)) return null;
  return <StatusBadge label="Quá hạn" tone="danger" className={className} title="Quá giờ lấy món mà khách chưa đến lấy" data-testid="order-overdue" />;
}
