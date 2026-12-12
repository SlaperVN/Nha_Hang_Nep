import { useRef, useState } from 'react';
import { Link, useNavigate, useOutletContext } from 'react-router-dom';
import Button from '../../components/Button.jsx';
import Icon from '../../components/Icon.jsx';
import Alert from '../../components/Alert.jsx';
import ClosedNotice from '../../components/ClosedNotice.jsx';
import QtyStepper from '../../components/QtyStepper.jsx';
import NoteField from '../../components/NoteField.jsx';
import { EmptyState, Skeleton } from '../../components/States.jsx';
import useCart from '../../hooks/useCart.js';
import { qrCartKey, validateNote } from '../../api/cart.js';
import { placeTableOrder, newIdempotencyKey } from '../../api/orders.js';
import { formatMoney } from '../../utils/format.js';
import WaiterFirstOrderNotice from './WaiterFirstOrderNotice.jsx';
import { isWaiterFirstOrderError } from './waiterFirstOrder.js';

/**
 * Giỏ tại bàn + gửi món xuống bếp. Bàn đã có đơn mở thì món được thêm vào đơn đó thành đợt mới (TC-ORD-15).
 * Khóa chống trùng: bấm "Gửi món" nhiều lần chỉ tạo một đợt (BR-03).
 */
export default function QrCartPage() {
  const { code, table, order, orderError, base } = useOutletContext();
  const cart = useCart(qrCartKey(code));
  const navigate = useNavigate();
  const [editing, setEditing] = useState(null);
  const [draft, setDraft] = useState('');
  const [failure, setFailure] = useState(null);
  const [sending, setSending] = useState(false);
  const keyRef = useRef(newIdempotencyKey());
  const inFlight = useRef(false);

  const send = async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setSending(true);
    setFailure(null);
    try {
      const res = await placeTableOrder({ tableId: table.id, items: cart.lines, source: 'QR' }, { idempotencyKey: keyRef.current });
      await cart.clear();
      navigate(`${base}/don`, { replace: true, state: { sentBatch: res.batch } });
    } catch (e) {
      if (e.code === 'IDEMPOTENCY_KEY_MISMATCH') keyRef.current = newIdempotencyKey();
      setFailure(e);
      inFlight.current = false;
      setSending(false);
    }
  };

  const empty = cart.lines !== null && cart.lines.length === 0;

  return (
    <div data-testid="qr-cart">
      <Link to={base} className="link-arrow qr-back">
        <Icon name="arrowLeft" size={14} /> Chọn thêm món
      </Link>
      <h1 className="qr-title">Giỏ của {table.name}</h1>
      <p className="qr-sub">{order ? `Bàn đang có đơn ${order.code}: món sẽ được gọi thêm thành đợt mới.` : 'Món sẽ được gửi xuống bếp ngay khi bạn xác nhận.'}</p>

      <ClosedNotice doing="gọi món" />
      {isWaiterFirstOrderError(failure) || isWaiterFirstOrderError(orderError) ? (
        <WaiterFirstOrderNotice tableId={table.id} />
      ) : failure ? (
        <Alert tone="error" title={failure.code === 'DISH_SOLD_OUT' || failure.code === 'DISH_UNAVAILABLE' ? 'Có món vừa hết' : failure.code === 'OUT_OF_STOCK' ? 'Món không đủ số phần' : 'Chưa gửi được món'} data-testid="error-message" className="qr-alert">
          {failure.message}
        </Alert>
      ) : null}

      {cart.lines === null ? (
        <Skeleton height={160} />
      ) : empty ? (
        <EmptyState compact icon="cart" title="Giỏ đang trống" description="Chọn món ở thực đơn để bắt đầu." actionLabel="Xem thực đơn" actionTo={base} />
      ) : (
        <ul className="qr-lines">
          {cart.lines.map((l) => (
            <li key={l.dishId} className="qr-line" data-testid="cart-line" data-dish-id={l.dishId}>
              <div className="qr-line__top">
                <div>
                  <p className="qr-dish__name">{l.name}</p>
                  <p className="subtle">{formatMoney(l.price)} / phần</p>
                </div>
                <button type="button" className="btn-remove-line" onClick={() => cart.remove(l.dishId)} aria-label={`Bỏ ${l.name}`} data-testid="btn-remove">
                  <Icon name="trash" size={16} /> Xóa
                </button>
              </div>
              {editing === l.dishId ? (
                <div className="cart-note-editor">
                  <NoteField label="Ghi chú cho bếp" value={draft} onChange={setDraft} rows={2} testId="input-item-note" />
                  <div className="row">
                    <Button
                      size="sm"
                      disabled={Boolean(validateNote(draft))}
                      onClick={async () => {
                        await cart.setNote(l.dishId, draft);
                        setEditing(null);
                      }}
                      data-testid="btn-save-note"
                    >
                      Lưu
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setEditing(null)}>
                      Hủy
                    </Button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  className="link-underline cart-dish__edit"
                  onClick={() => {
                    setDraft(l.note ?? '');
                    setEditing(l.dishId);
                  }}
                  data-testid="btn-edit-note"
                >
                  {l.note ? `Ghi chú: ${l.note}` : 'Thêm ghi chú'}
                </button>
              )}
              <div className="qr-line__bottom">
                <QtyStepper value={l.qty} size="sm" label={`Số lượng ${l.name}`} onChange={(n) => cart.setQty(l.dishId, n)} />
                <strong data-testid="cart-line-total">{formatMoney(l.price * l.qty)}</strong>
              </div>
            </li>
          ))}
        </ul>
      )}

      <div className="qr-summary">
        <div className="row-between">
          <span className="muted">Tạm tính ({cart.count} phần)</span>
          <strong data-testid="cart-subtotal">{formatMoney(cart.subtotal)}</strong>
        </div>
        <p className="subtle">Giảm giá, phí dịch vụ và VAT tách dòng trên hóa đơn khi thanh toán.</p>
        <Button block size="lg" iconRight="arrowRight" onClick={send} loading={sending} disabled={empty || cart.lines === null} data-testid="btn-place-order">
          {order ? 'Gọi thêm món' : 'Gửi món xuống bếp'}
        </Button>
        {empty ? (
          <p className="field__error" role="alert" data-testid="empty-cart-message">
            Giỏ đang trống. Vui lòng chọn món trước khi gửi.
          </p>
        ) : null}
      </div>
    </div>
  );
}
