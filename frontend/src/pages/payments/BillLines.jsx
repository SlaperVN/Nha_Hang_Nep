import { formatMoney } from '../../utils/format.js';
import { pct } from './paymentLabels.js';

/** Các dòng tiền của hóa đơn theo BR-13: Tạm tính, Giảm giá, Phí dịch vụ, VAT, Tổng. */
export default function BillLines({ bill, voucher, compact = false }) {
  // Backend thật chỉ trả tổng; dòng không có số liệu hiện "—" (FE không tự tính lại).
  const money = (v) => (v == null ? '—' : formatMoney(v));
  return (
    <dl className={`bill-lines ${compact ? 'bill-lines--compact' : ''}`} data-testid="bill-lines">
      <div>
        <dt>Tạm tính · {bill.portions} phần</dt>
        <dd data-testid="bill-subtotal">{money(bill.subtotal)}</dd>
      </div>
      <div>
        <dt>Giảm giá{voucher ? ` (${voucher.code})` : ''}</dt>
        <dd data-testid="bill-discount">{bill.discount ? `-${formatMoney(bill.discount)}` : formatMoney(0)}</dd>
      </div>
      <div>
        <dt>Phí dịch vụ {bill.serviceRate == null ? '' : pct(bill.serviceRate)}</dt>
        <dd data-testid="bill-service">{money(bill.serviceFee)}</dd>
      </div>
      <div>
        <dt>VAT {bill.vatRate == null ? '' : pct(bill.vatRate)}</dt>
        <dd data-testid="bill-vat">{money(bill.vat)}</dd>
      </div>
      <div className="bill-lines__total">
        <dt>Tổng cần thu</dt>
        <dd data-testid="bill-total">{formatMoney(bill.total)}</dd>
      </div>
      {compact ? null : bill.fromBackend ? <p className="field__hint" data-testid="bill-backend-note">Tổng cần thu do backend tính (đã gồm giảm giá, phí, VAT theo cấu hình backend).</p> : <p className="field__hint">Phí dịch vụ tính trên (Tạm tính − Giảm giá); VAT tính trên (Tạm tính − Giảm giá + Phí dịch vụ). Món đã hủy không tính.</p>}
    </dl>
  );
}
