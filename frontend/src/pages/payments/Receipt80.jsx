import { forwardRef } from 'react';
import { formatMoney, formatDateTime } from '../../utils/format.js';
import { METHOD_LABEL, pct } from './paymentLabels.js';

/** Bản in hóa đơn khổ 80mm (dùng chung cho nhân viên và khách — TC-PAY-19). */
const Receipt80 = forwardRef(function Receipt80({ inv }, ref) {
  return (
    <article className="receipt-80" ref={ref} data-testid="receipt">
      <p className="receipt-80__brand">NẾP · BẾP VIỆT ĐƯƠNG ĐẠI</p>
      <p className="receipt-80__sub">Chi nhánh Vườn Gạo · 28 Đường Vườn Gạo</p>
      <p className="receipt-80__title">HÓA ĐƠN THANH TOÁN</p>
      <p data-testid="receipt-no">Số: {inv.no}</p>
      <p>
        Đơn: {inv.orderCode} · {inv.place}
      </p>
      <p data-testid="receipt-time">Thời gian: {formatDateTime(inv.paidAt)}</p>
      <p>Người thu tiền: {inv.cashier.name}</p>
      <hr />
      <table className="receipt-80__items">
        <tbody>
          {inv.items.map((i, idx) => (
            <tr key={idx} data-testid="receipt-item">
              <td>
                {i.qty} x {i.name}
                <span>{formatMoney(i.price)}</span>
              </td>
              <td>{formatMoney(i.price * i.qty)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <hr />
      <dl className="receipt-80__lines">
        <div>
          <dt>Tạm tính</dt>
          <dd>{formatMoney(inv.subtotal)}</dd>
        </div>
        <div>
          <dt>Giảm giá{inv.voucher ? ` (${inv.voucher.code})` : ''}</dt>
          <dd data-testid="receipt-discount">{inv.discount ? `-${formatMoney(inv.discount)}` : formatMoney(0)}</dd>
        </div>
        <div>
          <dt>Phí dịch vụ {pct(inv.serviceRate)}</dt>
          <dd>{formatMoney(inv.serviceFee)}</dd>
        </div>
        <div>
          <dt>VAT {pct(inv.vatRate)}</dt>
          <dd>{formatMoney(inv.vat)}</dd>
        </div>
        <div className="receipt-80__total">
          <dt>TỔNG CỘNG</dt>
          <dd data-testid="receipt-total">{formatMoney(inv.total)}</dd>
        </div>
        <div>
          <dt>{METHOD_LABEL[inv.method]}</dt>
          <dd>{formatMoney(inv.method === 'CASH' ? inv.cashGiven : inv.total)}</dd>
        </div>
        {inv.method === 'CASH' ? (
          <div>
            <dt>Tiền thừa</dt>
            <dd data-testid="receipt-change">{formatMoney(inv.change)}</dd>
          </div>
        ) : null}
      </dl>
      <hr />
      <p className="receipt-80__foot">Cảm ơn quý khách · Hẹn gặp lại tại Nếp</p>
    </article>
  );
});

export default Receipt80;
