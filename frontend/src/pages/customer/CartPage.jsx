import { useState } from 'react';
import { Link } from 'react-router-dom';
import Button from '../../components/Button.jsx';
import Icon from '../../components/Icon.jsx';
import QtyStepper from '../../components/QtyStepper.jsx';
import NoteField from '../../components/NoteField.jsx';
import ConfirmDialog from '../../components/ConfirmDialog.jsx';
import { EmptyState, Skeleton } from '../../components/States.jsx';
import { useToast } from '../../components/toastContext.js';
import useCart from '../../hooks/useCart.js';
import { validateNote } from '../../api/cart.js';
import { formatMoney } from '../../utils/format.js';
import CheckoutSteps from './CheckoutSteps.jsx';

/** Giỏ hàng (ảnh "Giỏ hàng"): tăng giảm, xóa, ghi chú từng món (≤200 ký tự), tạm tính. */
export default function CartPage() {
  const cart = useCart();
  const toast = useToast();
  const [removing, setRemoving] = useState(null);
  const { lines, count, subtotal } = cart;

  return (
    <div data-testid="cart-page">
      <nav className="breadcrumb" aria-label="Đường dẫn">
        <Link to="/khach">Trang chủ</Link>
        <Icon name="chevronRight" size={12} />
        <Link to="/khach/thuc-don">Thực đơn</Link>
        <Icon name="chevronRight" size={12} />
        <span aria-current="page">Giỏ hàng</span>
      </nav>
      <CheckoutSteps current={0} />

      <div className="row-between cart-head">
        <div>
          <p className="eyebrow">Một bữa ngon đang đợi</p>
          <h1 className="page-header__title">Giỏ hàng của bạn</h1>
          <p className="page-header__desc" data-testid="cart-head-count">
            {lines ? `${lines.length} món ăn · ${count} phần, được chuẩn bị từ gian bếp Nếp.` : '…'}
          </p>
        </div>
        <Link to="/khach/thuc-don" className="link-arrow">
          <Icon name="arrowLeft" size={14} /> Chọn thêm món
        </Link>
      </div>

      {lines === null ? (
        <Skeleton height={240} />
      ) : lines.length === 0 ? (
        <EmptyState
          icon="cart"
          title="Giỏ hàng đang trống"
          description="Chưa có món nào trong giỏ. Khám phá thực đơn và chọn món bạn yêu thích."
          actionLabel="Khám phá thực đơn"
          actionTo="/khach/thuc-don"
        />
      ) : (
        <div className="cart-layout">
          <section>
            <div className="table-card">
              <div className="table-scroll">
                <table className="table cart-table">
                  <caption className="visually-hidden">Các món trong giỏ</caption>
                  <thead>
                    <tr>
                      <th scope="col">Món ăn</th>
                      <th scope="col">Đơn giá</th>
                      <th scope="col">Số lượng</th>
                      <th scope="col">Thành tiền</th>
                      <th scope="col">
                        <span className="visually-hidden">Xóa</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {lines.map((l) => (
                      <CartLine key={l.dishId} line={l} cart={cart} onRemove={() => setRemoving(l)} />
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            <div className="alert alert--neutral cart-info">
              <Icon name="pot" size={18} className="alert__icon" />
              <div className="alert__body">
                <p className="alert__title">Chăm chút từ bếp đến bàn ăn</p>
                <p className="alert__text">Món được làm mới khi xác nhận đơn. Hãy cho Nếp biết nếu bạn có dị ứng thực phẩm.</p>
              </div>
            </div>
          </section>

          <aside className="card cart-side" aria-label="Bữa ngon của bạn">
            <h2 className="card-title">Bữa ngon của bạn</h2>
            <p className="field__label">Hình thức nhận món</p>
            <div className="choice is-active" aria-checked="true" role="radio">
              <Icon name="bag" size={16} /> Mang đi · Tự đến lấy
            </div>
            <p className="subtle">Ăn tại nhà hàng? Quét mã QR trên bàn để gọi món tại bàn.</p>
            <hr className="auth-divider" />
            <div className="row-between">
              <span className="muted">Tạm tính ({count} phần)</span>
              <strong data-testid="cart-subtotal">{formatMoney(subtotal)}</strong>
            </div>
            <p className="subtle">Giảm giá, phí dịch vụ và VAT được tách dòng trên hóa đơn khi thanh toán.</p>
            <Button to="/khach/dat-mon" size="lg" block iconRight="arrowRight" data-testid="btn-go-checkout">
              Tiếp tục: thông tin nhận món
            </Button>
            <p className="subtle center">Cần hỗ trợ? 028 0000 2026</p>
          </aside>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(removing)}
        icon="x"
        tone="danger"
        title="Bỏ món khỏi giỏ?"
        description={removing ? `${removing.name} × ${removing.qty} sẽ được bỏ khỏi giỏ hàng.` : ''}
        confirmLabel="Bỏ khỏi giỏ"
        onCancel={() => setRemoving(null)}
        onConfirm={async () => {
          const name = removing.name;
          await cart.remove(removing.dishId);
          setRemoving(null);
          toast.show(`Đã bỏ ${name} khỏi giỏ`);
        }}
      />
    </div>
  );
}

function CartLine({ line, cart, onRemove }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(line.note ?? '');
  const [saveError, setSaveError] = useState('');
  const noteError = validateNote(draft);

  const save = async () => {
    if (noteError) return;
    try {
      await cart.setNote(line.dishId, draft);
      setEditing(false);
      setSaveError('');
    } catch (e) {
      setSaveError(e.message);
    }
  };

  return (
    <tr data-testid="cart-line" data-dish-id={line.dishId}>
      <td>
        <div className="cart-dish">
          <img src={line.image} alt="" />
          <div className="cart-dish__text">
            <p className="cart-dish__name">{line.name}</p>
            {editing ? (
              <div className="cart-note-editor">
                <NoteField label="Ghi chú cho bếp" value={draft} onChange={setDraft} rows={2} testId="input-item-note" />
                {saveError ? (
                  <p className="field__error" role="alert">
                    {saveError}
                  </p>
                ) : null}
                <div className="row">
                  <Button size="sm" onClick={save} disabled={Boolean(noteError)} data-testid="btn-save-note">
                    Lưu ghi chú
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setDraft(line.note ?? '');
                      setEditing(false);
                    }}
                  >
                    Hủy
                  </Button>
                </div>
              </div>
            ) : (
              <>
                {line.note ? (
                  <p className="subtle" data-testid="cart-line-note">
                    {line.note}
                  </p>
                ) : null}
                <button type="button" className="link-underline cart-dish__edit" onClick={() => setEditing(true)} data-testid="btn-edit-note">
                  {line.note ? 'Sửa ghi chú' : 'Thêm ghi chú'}
                </button>
              </>
            )}
          </div>
        </div>
      </td>
      <td className="nowrap">{formatMoney(line.price)}</td>
      <td>
        <QtyStepper value={line.qty} label={`Số lượng ${line.name}`} onChange={(n) => cart.setQty(line.dishId, n)} />
      </td>
      <td className="nowrap">
        <strong data-testid="cart-line-total">{formatMoney(line.price * line.qty)}</strong>
      </td>
      <td>
        <button type="button" className="btn-remove-line" onClick={onRemove} aria-label={`Bỏ ${line.name} khỏi giỏ`} data-testid="btn-remove">
          <Icon name="trash" size={16} /> Xóa
        </button>
      </td>
    </tr>
  );
}
