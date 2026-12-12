import { useRef, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import PageHeader from '../../components/PageHeader.jsx';
import Button from '../../components/Button.jsx';
import Alert from '../../components/Alert.jsx';
import Icon from '../../components/Icon.jsx';
import StatusBadge from '../../components/StatusBadge.jsx';
import OverdueBadge from '../../components/OverdueBadge.jsx';
import QtyStepper from '../../components/QtyStepper.jsx';
import ConfirmDialog from '../../components/ConfirmDialog.jsx';
import { EmptyState, LoadingState } from '../../components/States.jsx';
import { useToast } from '../../components/toastContext.js';
import useLive from '../../hooks/useLive.js';
import { useAuth } from '../../auth/authContext.js';
import { getStaffOrder, updateItemQty, cancelItem, confirmServed, addItemsToOrder, cancelOrder, sendToKitchen } from '../../api/kitchen.js';
import { isRealApi } from '../../api/apiMode.js';
import { newIdempotencyKey, orderItemsTotal, orderMoneyLines } from '../../api/orders.js';
import { formatMoney, formatTime } from '../../utils/format.js';
import { DishPicker, DraftLines, ServerNotices } from './StaffShared.jsx';
import { addLine } from './draftLines.js';
import { useReadOnlyStaff } from '../../auth/readOnly.js';
import { orderTableNo } from '../../utils/tableCode.js';
import { ticketCount, batchText, sentToKitchenNotice } from '../../utils/kitchenSend.js';

/**
 * Cập nhật đơn tại chỗ (ảnh "Biểu mẫu tạo và cập nhật đơn").
 * - Gọi thêm món: đợt mới, bếp nhận phiếu mới (TC-MGMT-05). Đơn đã thanh toán: không thêm món (MGMT-14).
 * - Số lượng: món Mới đổi được; món đang nấu chỉ Quản lý được đổi (TC-MGMT-08).
 * - Hủy món bắt buộc lý do; món đã nấu chỉ Quản lý hủy (BR-12).
 */
export default function OrderEditorPage({ base, eyebrow, payBase }) {
  const { id } = useParams();
  const { user } = useAuth();
  const readOnly = useReadOnlyStaff();
  const toast = useToast();
  const { state } = useLocation();
  const res = useLive(() => getStaffOrder(id), ['orders'], [id]);
  const [lines, setLines] = useState([]);
  const [addError, setAddError] = useState('');
  const [busy, setBusy] = useState(false);
  const [cancelling, setCancelling] = useState(null);
  const [cancelAll, setCancelAll] = useState(false);
  const keyRef = useRef(newIdempotencyKey());
  const isManager = user.role === 'MANAGER';

  if (res.status === 'loading' && !res.data) return <LoadingState message="Đang tải đơn…" cards={2} chart={false} />;
  if (res.status === 'error') {
    return <EmptyState icon="receipt" title="Không tìm thấy đơn hàng" description="Đơn không tồn tại." actionLabel="Về danh sách đơn" actionTo={base} />;
  }
  const o = res.data;
  const closed = o.status === 'PAID' || o.status === 'CANCELLED';
  // Món đã vào bếp (đang nấu / đã xong): theo BR-12 chỉ Quản lý được hủy.
  const inKitchen = o.items.some((i) => i.status === 'COOKING' || i.status === 'READY');
  const br12Note = isRealApi() && !isManager && !readOnly && !closed && inKitchen;

  const act = async (fn, ok) => {
    try {
      await fn();
      if (ok) toast.show(ok);
    } catch (e) {
      toast.show(e.message, 'error');
      throw e;
    }
  };

  const sendNow = async () => {
    try {
      const r = await sendToKitchen(o.id);
      const msg = sentToKitchenNotice(o.code, r);
      toast.show(msg.text, msg.tone);
    } catch (e) {
      toast.show(e.message, 'error');
      throw e;
    }
  };

  const addMore = async () => {
    setBusy(true);
    setAddError('');
    try {
      const r = await addItemsToOrder(o.id, lines, user, { idempotencyKey: keyRef.current });
      setLines([]);
      keyRef.current = newIdempotencyKey();
      // F12: chỉ báo "bếp đã nhận phiếu" khi gửi bếp thành công (thật: confirm trả so_phieu > 0; mô phỏng: gọi thêm = gửi bếp).
      const n = ticketCount(r);
      toast.show(n === 0 ? `Đã gọi thêm ${batchText(r.batch)} · không có món mới cần gửi bếp` : `Đã gọi thêm ${batchText(r.batch)} · bếp đã nhận phiếu`, n === 0 ? 'info' : 'success');
    } catch (e) {
      if (e.code === 'IDEMPOTENCY_KEY_MISMATCH') keyRef.current = newIdempotencyKey();
      setAddError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div data-testid="order-editor">
      <Link to={base} className="link-arrow">
        <Icon name="arrowLeft" size={14} /> Về danh sách đơn
      </Link>
      <PageHeader
        eyebrow={eyebrow}
        title={
          <span>
            <span data-testid="order-code">{o.code}</span> · {o.type === 'TAKEAWAY' ? `Mang đi · ${o.customer?.name ?? ''}` : `Bàn ${orderTableNo(o)}`}
          </span>
        }
        description={`Tạo lúc ${formatTime(o.createdAt)} · ${o.batches.length} đợt gọi món`}
        actions={
          <span className="editor-head-actions">
            <StatusBadge kind="order" status={o.status} data-testid="order-status" /><OverdueBadge order={o} />
            {/* Backend thật (v6.1): đơn còn mở có món chờ bếp (CHO_NAU) -> nhân viên gửi bếp, gọi được nhiều lần (F12). */}
            {/* v6.2: chỉ khi còn món chờ bếp CHƯA có phiếu (da_gui_bep = false; backend cũ không có cờ thì coi như chưa biết). */}
            {isRealApi() && !closed && !readOnly && o.items.some((i) => i.status === 'NEW' && i.sentToKitchen !== true) ? (
              <Button icon="pot" onClick={() => sendNow().catch(() => {})} data-testid="btn-send-kitchen">
                Gửi bếp
              </Button>
            ) : null}
            {payBase && !closed ? (
              <Button icon="wallet" to={`${payBase}/${o.id}`} data-testid="btn-go-pay">
                Thanh toán
              </Button>
            ) : null}
            {/* BR-12: Quản lý hủy mọi trạng thái; Phục vụ (chế độ thật, backend v6.2) chỉ hủy đơn khi mọi món còn chờ bếp. */}
            {!closed && !readOnly && (isManager || (isRealApi() && !inKitchen)) ? (
              <Button variant="danger-outline" icon="trash" onClick={() => setCancelAll(true)} data-testid="btn-cancel-order">
                Hủy toàn bộ đơn
              </Button>
            ) : null}
            {payBase && o.invoiceNo ? (
              <Button variant="secondary" icon="receipt" to={`${payBase}/hoa-don/${o.invoiceNo}`} data-testid="btn-view-invoice">
                Xem hóa đơn
              </Button>
            ) : null}
          </span>
        }
      />
      {state?.message ? (
        <Alert tone="success" className="checkout-alert" data-testid="order-success">
          {state.message}
        </Alert>
      ) : null}
      {closed ? (
        <Alert tone="info" className="checkout-alert" data-testid="order-closed">
          {o.status === 'PAID' ? 'Đơn đã thanh toán — chỉ xem, không thêm hoặc sửa món.' : 'Đơn đã hủy — chỉ xem.'}
        </Alert>
      ) : null}
      {br12Note ? (
        <p className="subtle" data-testid="br12-note">
          Chỉ Quản lý được hủy món đã vào bếp (BR-12). Món đang nấu hoặc đã xong không có nút "Hủy món".
        </p>
      ) : null}
      <ServerNotices />

      <div className="cart-layout cart-layout--staff">
        <section>
          {o.batches.map((b) => (
            <div key={b.no} className="table-card editor-batch" data-testid="editor-batch" data-batch={b.no}>
              <div className="editor-batch__head">
                <strong>Đợt {Number(b.no) > 0 ? b.no : 1}</strong>
                <span className="subtle">
                  {formatTime(b.at)}
                  {b.source === 'QR' ? ' · Khách gọi' : b.source === 'ONLINE' ? ' · Đặt online' : b.source === 'STAFF' ? ' · Nhân viên gọi' : ''}
                  {b.cook ? ` · Bếp: ${b.cook.name}` : ''}
                </span>
              </div>
              <ul className="editor-items">
                {o.items
                  .filter((i) => (i.batch ?? 1) === b.no)
                  .map((i) => {
                    const locked = closed || i.status === 'SERVED' || i.status === 'CANCELLED' || (i.status !== 'NEW' && !isManager);
                    return (
                      <li key={i.id} className={`editor-item ${i.status === 'CANCELLED' ? 'is-cancelled' : ''}`} data-testid="editor-item" data-item-id={i.id} data-dish-id={i.dishId}>
                        <div className="editor-item__name">
                          <strong>{i.name}</strong>
                          <span className="subtle">{formatMoney(i.price)} / phần{i.note ? ` · ${i.note}` : ''}</span>
                          {i.cancelReason ? <span className="field__error">Đã hủy · Lý do: {i.cancelReason}</span> : null}
                        </div>
                        <StatusBadge kind="item" status={i.status} data-testid="item-status" />
                        {i.status === 'CANCELLED' || i.status === 'SERVED' || closed ? (
                          <span className="editor-item__qty">× {i.qty}</span>
                        ) : (
                          <div className="editor-item__qty">
                            <QtyStepper
                              value={i.qty}
                              size="sm"
                              label={`Số lượng ${i.name}`}
                              disabled={locked}
                              onChange={(n) => act(() => updateItemQty(o.id, i.id, n, user), `Đã đổi số lượng ${i.name} thành ${n}`)}
                            />
                            {locked && i.status !== 'NEW' ? (
                              <span className="subtle" data-testid="qty-locked">
                                Món đang {i.status === 'COOKING' ? 'nấu' : 'chờ ra'} — chỉ Quản lý được đổi số lượng
                              </span>
                            ) : null}
                          </div>
                        )}
                        <div className="editor-item__acts">
                          {i.status === 'READY' && !closed && !readOnly ? (
                            <Button size="sm" icon="checkDouble" onClick={() => act(() => confirmServed(o.id, i.id, user), `Đã phục vụ ${i.name}`).catch(() => {})} data-testid="btn-serve-item">
                              Đã phục vụ
                            </Button>
                          ) : null}
                          {!readOnly && !closed && i.status !== 'SERVED' && i.status !== 'CANCELLED' && (i.status === 'NEW' || isManager) ? (
                            <Button size="sm" variant="ghost" icon="x" onClick={() => setCancelling(i)} data-testid="btn-cancel-item">
                              Hủy món
                            </Button>
                          ) : null}
                        </div>
                      </li>
                    );
                  })}
              </ul>
            </div>
          ))}
          <div className="row-between editor-total">
            <span className="muted">Tổng tiền món (chưa gồm phí dịch vụ và VAT)</span>
            <strong data-testid="order-items-total">{formatMoney(orderItemsTotal(o))}</strong>
          </div>
          {orderMoneyLines(o) ? (
            <div className="editor-money" data-testid="order-money-lines">
              {orderMoneyLines(o).serviceFee != null ? (
                <div className="row-between">
                  <span className="muted">Phí dịch vụ</span>
                  <span data-testid="order-service-fee">{formatMoney(orderMoneyLines(o).serviceFee)}</span>
                </div>
              ) : null}
              {orderMoneyLines(o).vat != null ? (
                <div className="row-between">
                  <span className="muted">VAT</span>
                  <span data-testid="order-vat">{formatMoney(orderMoneyLines(o).vat)}</span>
                </div>
              ) : null}
              <div className="row-between">
                <span className="muted">Tổng cộng</span>
                <strong data-testid="order-grand-total">{formatMoney(orderMoneyLines(o).total)}</strong>
              </div>
            </div>
          ) : null}
        </section>

        <aside className="card cart-side" aria-label="Gọi thêm món">
          <h2 className="card-title">Gọi thêm món</h2>
          {!closed && o.items.length === 0 ? (
            <p className="subtle" data-testid="first-order-guide">
              Bàn mới mở chưa có món: chọn món lần đầu cho khách và gửi xuống bếp. Sau đó khách có thể quét mã QR trên bàn để tự gọi thêm.
            </p>
          ) : null}
          {addError ? (
            <Alert tone="error" data-testid="error-message">
              {addError}
            </Alert>
          ) : null}
          <DishPicker onAdd={(d) => setLines((ls) => addLine(ls, d))} disabled={closed} />
          <DraftLines lines={lines} setLines={setLines} />
          {!readOnly ? (
            <Button block iconRight="arrowRight" onClick={addMore} loading={busy} disabled={!lines.length || closed} data-testid="btn-add-items">
              Gửi thêm xuống bếp
            </Button>
          ) : (
            <p className="subtle" data-testid="read-only-note">Thu ngân chỉ xem đơn, không gọi thêm món.</p>
          )}
          {closed ? <p className="subtle">Không thể thêm món vào đơn đã thanh toán hoặc đã hủy.</p> : null}
        </aside>
      </div>

      <ConfirmDialog
        open={cancelAll}
        icon="alertTriangle"
        tone="danger"
        title={`Hủy toàn bộ đơn ${o.code}?`}
        description="Mọi món chưa phục vụ chuyển Đã hủy (món đang nấu ghi hao hụt), bếp nhận cảnh báo dừng chế biến, bàn chuyển Đang dọn."
        confirmLabel="Hủy toàn bộ đơn"
        requireReason
        reasonLabel="Lý do hủy đơn"
        onCancel={() => setCancelAll(false)}
        onConfirm={async (reason) => {
          await act(() => cancelOrder(o.id, reason, user), `Đã hủy toàn bộ đơn ${o.code}`).catch(() => {});
          setCancelAll(false);
        }}
      />
      <ConfirmDialog
        open={Boolean(cancelling)}
        icon="alertTriangle"
        tone="danger"
        title={`Hủy ${cancelling?.name ?? ''}?`}
        description={cancelling ? `${cancelling.qty} × ${cancelling.name} sẽ chuyển "Đã hủy", tổng tiền được tính lại và bếp nhận cảnh báo.` : ''}
        confirmLabel="Xác nhận hủy"
        requireReason
        reasonLabel="Lý do hủy"
        onCancel={() => setCancelling(null)}
        onConfirm={async (reason) => {
          await act(() => cancelItem(o.id, cancelling.id, reason, user), `Đã hủy ${cancelling.name}`).catch(() => {});
          setCancelling(null);
        }}
      />
    </div>
  );
}
