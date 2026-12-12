import { useState } from 'react';
import Button from '../../components/Button.jsx';
import Alert from '../../components/Alert.jsx';
import ConfirmDialog from '../../components/ConfirmDialog.jsx';
import { guestCancelItem, guestCancelOrder, guestUpdateQty, guestAddItems, isPendingItem, canGuestCancelOrder, CALL_STAFF_HINT } from '../../api/guestOrders.js';
import { DishPicker, DraftLines } from '../server/StaffShared.jsx';
import { addLine } from '../server/draftLines.js';

const TITLE = {
  ITEM_NOT_PENDING: 'Bếp đã nhận nấu món này',
  ORDER_NOT_PENDING: 'Bếp đã xử lý một phần đơn',
  OUT_OF_STOCK: 'Món không đủ số phần',
  DISH_UNAVAILABLE: 'Món vừa hết',
  ORDER_ENDED: 'Đơn đã kết thúc',
};

/** Thông báo lỗi thao tác của khách (ITEM_NOT_PENDING / ORDER_NOT_PENDING: gợi ý gọi nhân viên). */
export function GuestActionError({ error }) {
  if (!error) return null;
  const hint = ['ITEM_NOT_PENDING', 'ORDER_NOT_PENDING'].includes(error.code) && !error.message.includes(CALL_STAFF_HINT) ? ` ${CALL_STAFF_HINT}` : '';
  return (
    <Alert tone="error" title={TITLE[error.code] ?? 'Chưa thực hiện được'} data-testid="guest-order-error">
      {error.message}
      {hint}
    </Alert>
  );
}

/**
 * Nút trên từng món của khách (ý kiến tester 4, 5): bớt / thêm số lượng và "Hủy món" — CHỈ khi món còn chờ bếp (Mới / CHO_NAU).
 * Món bếp đã xử lý: không có nút (khách gọi nhân viên).
 */
export function GuestItemActions({ order, item, tableId = null, actor = null, onError, onDone }) {
  const [busy, setBusy] = useState('');
  const [confirm, setConfirm] = useState(false);
  if (!isPendingItem(item) || ['PAID', 'CANCELLED'].includes(order.status)) return null;
  const run = async (kind, fn) => {
    setBusy(kind);
    onError?.(null);
    try {
      await fn();
      onDone?.();
    } catch (e) {
      onError?.(e);
    } finally {
      setBusy('');
    }
  };
  const setQty = (qty) => run(qty > item.qty ? 'inc' : 'dec', () => guestUpdateQty({ orderId: order.id, itemId: item.id, qty, tableId }, actor));
  return (
    <span className="guest-item-acts" data-testid="guest-item-actions">
      <span className="guest-qty" role="group" aria-label={`Số lượng ${item.name}`}>
        <button type="button" className="guest-qty__btn" onClick={() => setQty(item.qty - 1)} disabled={item.qty <= 1 || Boolean(busy)} aria-label={`Bớt một ${item.name}`} data-testid="btn-item-dec">
          −
        </button>
        <span className="guest-qty__val" data-testid="item-qty">
          {item.qty}
        </span>
        <button type="button" className="guest-qty__btn" onClick={() => setQty(item.qty + 1)} disabled={item.qty >= 20 || Boolean(busy)} aria-label={`Thêm một ${item.name}`} data-testid="btn-item-inc">
          +
        </button>
      </span>
      <button type="button" className="btn-remove-line" onClick={() => setConfirm(true)} disabled={Boolean(busy)} data-testid="btn-guest-cancel-item">
        Hủy món
      </button>
      <ConfirmDialog
        open={confirm}
        title={`Hủy ${item.qty} ${item.name}?`}
        description="Món chưa được bếp nấu nên hủy ngay, không tính tiền."
        tone="danger"
        icon="trash"
        confirmLabel="Hủy món"
        cancelLabel="Giữ món"
        onCancel={() => setConfirm(false)}
        onConfirm={async () => {
          setConfirm(false);
          await run('cancel', () => guestCancelItem({ orderId: order.id, itemId: item.id, tableId }, actor));
        }}
      />
    </span>
  );
}

/** "Hủy đơn" khi mọi món còn chờ bếp (ý kiến tester 4). Bếp đã xử lý: hiện gợi ý gọi nhân viên thay cho nút. */
export function GuestCancelOrder({ order, tableId = null, actor = null, onError, onCancelled }) {
  const [confirm, setConfirm] = useState(false);
  if (['PAID', 'CANCELLED'].includes(order.status)) return null;
  if (!canGuestCancelOrder(order)) {
    return (
      <p className="subtle" data-testid="guest-cancel-hint">
        Bếp đã nhận một phần đơn: muốn hủy hoặc đổi món đang nấu, {CALL_STAFF_HINT.charAt(0).toLowerCase() + CALL_STAFF_HINT.slice(1)}
      </p>
    );
  }
  return (
    <>
      <Button variant="danger-outline" block icon="trash" onClick={() => setConfirm(true)} data-testid="btn-guest-cancel-order">
        Hủy đơn
      </Button>
      <ConfirmDialog
        open={confirm}
        title={`Hủy đơn ${order.code}?`}
        description="Bếp chưa nấu món nào nên đơn được hủy ngay, không tính tiền."
        tone="danger"
        icon="trash"
        confirmLabel="Hủy đơn"
        cancelLabel="Giữ đơn"
        onCancel={() => setConfirm(false)}
        onConfirm={async () => {
          setConfirm(false);
          onError?.(null);
          try {
            await guestCancelOrder({ orderId: order.id, tableId }, actor);
            onCancelled?.();
          } catch (e) {
            onError?.(e);
          }
        }}
      />
    </>
  );
}

/**
 * Khách gọi thêm món vào đơn đang mở của mình (ý kiến tester 5): POST /orders/:id/items.
 * Hết món / không đủ số phần: 409 OUT_OF_STOCK / DISH_UNAVAILABLE -> báo "Món X chỉ còn N phần", giữ danh sách đang chọn.
 */
export function GuestAddItems({ order, tableId = null, actor = null, onError, onDone }) {
  const [open, setOpen] = useState(false);
  const [lines, setLines] = useState([]);
  const [busy, setBusy] = useState(false);
  if (['PAID', 'CANCELLED'].includes(order.status)) return null;
  if (!open) {
    return (
      <Button variant="secondary" block icon="plus" onClick={() => setOpen(true)} data-testid="btn-guest-add-items">
        Gọi thêm món
      </Button>
    );
  }
  const send = async () => {
    setBusy(true);
    onError?.(null);
    try {
      await guestAddItems({ orderId: order.id, items: lines, tableId }, actor);
      setLines([]);
      setOpen(false);
      onDone?.();
    } catch (e) {
      onError?.(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="guest-add" aria-label="Gọi thêm món" data-testid="guest-add-items">
      <h3 className="card-title">Gọi thêm món</h3>
      <DishPicker onAdd={(d) => setLines((ls) => addLine(ls, d))} />
      <DraftLines lines={lines} setLines={setLines} />
      <div className="row">
        <Button onClick={send} loading={busy} disabled={!lines.length} icon="arrowRight" data-testid="btn-guest-send-items">
          Gửi thêm món
        </Button>
        <Button variant="ghost" onClick={() => setOpen(false)} data-testid="btn-guest-close-add">
          Đóng
        </Button>
      </div>
    </section>
  );
}
