import { useEffect, useId, useState } from 'react';
import Button from '../../components/Button.jsx';
import Alert from '../../components/Alert.jsx';
import Icon from '../../components/Icon.jsx';
import { printTicket } from '../../api/kitchen.js';
import { formatDateTime } from '../../utils/format.js';
import { orderTableNo } from '../../utils/tableCode.js';

/**
 * Xem trước và in phiếu bếp khổ 80mm (bổ sung ngoài thiết kế).
 * Phiếu gồm: bàn hoặc loại đơn, giờ vào bếp, tên món, số lượng, ghi chú (TC-KIT-09).
 * Máy in lỗi: báo lỗi, cho "In lại"; phiếu vẫn còn trên bảng bếp (TC-KIT-10).
 */
export default function PrintDialog({ ticket, actor, onClose, onPrinted }) {
  const titleId = useId();
  const [state, setState] = useState({ busy: false, error: '', attempts: 0 });

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const print = async () => {
    setState((s) => ({ ...s, busy: true, error: '' }));
    try {
      await printTicket(ticket.id, actor);
      setState((s) => ({ ...s, busy: false }));
      onPrinted(ticket);
    } catch (e) {
      setState((s) => ({ busy: false, error: e.message, attempts: s.attempts + 1 }));
    }
  };

  const active = ticket.items.filter((i) => i.status !== 'CANCELLED');
  return (
    <div className="dialog-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="dialog print-dialog" role="dialog" aria-modal="true" aria-labelledby={titleId} data-testid="print-dialog">
        <div className="dialog__head">
          <span className="dialog__icon">
            <Icon name="printer" size={22} />
          </span>
          <button type="button" className="dialog__close" onClick={onClose} aria-label="Đóng">
            <Icon name="x" size={18} />
          </button>
        </div>
        <h2 className="dialog__title" id={titleId}>
          In phiếu bếp
        </h2>
        <p className="dialog__desc">Xem trước phiếu khổ 80mm trước khi gửi tới máy in bếp.</p>

        <div className="print-preview">
          <div className="ticket-80" data-testid="print-preview">
            <p className="ticket-80__brand">NẾP · PHIẾU BẾP</p>
            <p className="ticket-80__code">{ticket.code}</p>
            <p className="ticket-80__where" data-testid="print-where">
              {ticket.orderType === 'TAKEAWAY' ? `MANG ĐI · ${ticket.customer ?? ''}` : `BÀN ${orderTableNo(ticket)}`}
            </p>
            <p className="ticket-80__time" data-testid="print-time">
              Vào bếp: {formatDateTime(ticket.enteredAt)}
            </p>
            {ticket.orderType === 'TAKEAWAY' && ticket.pickupAt ? <p className="ticket-80__time">Giờ lấy: {formatDateTime(ticket.pickupAt)}</p> : null}
            <hr />
            <ul className="ticket-80__items">
              {active.map((i) => (
                <li key={i.id} data-testid="print-item">
                  <span className="ticket-80__qty">{i.qty} x</span>
                  <span>
                    {i.name}
                    {i.note ? <em className="ticket-80__note">* {i.note}</em> : null}
                  </span>
                </li>
              ))}
            </ul>
            {ticket.note ? (
              <>
                <hr />
                <p className="ticket-80__note-all" data-testid="print-note">
                  GHI CHÚ: {ticket.note}
                </p>
              </>
            ) : null}
            <hr />
            <p className="ticket-80__foot">
              {active.reduce((s, i) => s + i.qty, 0)} phần · {active.length} món
            </p>
          </div>
        </div>

        {state.error ? (
          <Alert tone="error" title="Chưa in được phiếu" data-testid="print-error">
            {state.error} Phiếu {ticket.code} vẫn được giữ trên bảng bếp.
          </Alert>
        ) : null}

        <div className="dialog__actions">
          <Button variant="secondary" onClick={onClose} disabled={state.busy}>
            Đóng
          </Button>
          <Button icon={state.error ? 'refresh' : 'printer'} onClick={print} loading={state.busy} data-testid={state.error ? 'btn-reprint' : 'btn-print'}>
            {state.error ? 'In lại' : 'In phiếu'}
          </Button>
        </div>
      </div>
    </div>
  );
}
