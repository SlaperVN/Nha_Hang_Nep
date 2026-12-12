import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import Button from '../../components/Button.jsx';
import Icon from '../../components/Icon.jsx';
import Alert from '../../components/Alert.jsx';
import QtyStepper from '../../components/QtyStepper.jsx';
import NoteField from '../../components/NoteField.jsx';
import StatusBadge from '../../components/StatusBadge.jsx';
import { EmptyState, Skeleton } from '../../components/States.jsx';
import { useToast } from '../../components/toastContext.js';
import useCart from '../../hooks/useCart.js';
import { getMenuCategories, getMenuDish } from '../../api/menu.js';
import { validateNote } from '../../api/cart.js';
import { formatMoney } from '../../utils/format.js';

/** Chi tiết món ăn (ảnh "Chi tiết món ăn"). */
export default function DishDetailPage() {
  const { id } = useParams();
  const [dish, setDish] = useState(null);
  const [notFound, setNotFound] = useState(false);
  const [catName, setCatName] = useState('');
  const [qty, setQty] = useState(1);
  const [note, setNote] = useState('');
  const [adding, setAdding] = useState(false);
  const [added, setAdded] = useState(false);
  const cart = useCart();
  const toast = useToast();

  useEffect(() => {
    let alive = true;
    setDish(null);
    setNotFound(false);
    Promise.all([getMenuDish(id), getMenuCategories()])
      .then(([d, cats]) => {
        if (!alive) return;
        setDish(d);
        setCatName(cats.find((c) => c.id === d.categoryId)?.name ?? '');
      })
      .catch(() => alive && setNotFound(true));
    return () => {
      alive = false;
    };
  }, [id]);

  if (notFound) {
    return (
      <EmptyState
        icon="utensils"
        title="Không tìm thấy món"
        description="Món này không còn trên thực đơn hoặc đường dẫn chưa đúng."
        actionLabel="Trở về thực đơn"
        actionIcon="arrowLeft"
        actionTo="/khach/thuc-don"
      />
    );
  }

  const soldOut = dish?.status === 'SOLD_OUT';
  const noteError = validateNote(note);

  const onAdd = async () => {
    if (noteError) return;
    setAdding(true);
    try {
      await cart.add(dish, qty, note.trim());
      toast.show(`Đã thêm ${qty} × ${dish.name} vào giỏ`);
      setAdded(true);
    } catch (e) {
      toast.show(e.message, 'error');
    } finally {
      setAdding(false);
    }
  };

  return (
    <div data-testid="dish-detail">
      <nav className="breadcrumb" aria-label="Đường dẫn">
        <Link to="/khach">Trang chủ</Link>
        <Icon name="chevronRight" size={12} />
        <Link to="/khach/thuc-don">Thực đơn</Link>
        <Icon name="chevronRight" size={12} />
        <span aria-current="page">{dish?.name ?? '…'}</span>
      </nav>
      <div className="row-between detail-top">
        <Link to="/khach/thuc-don" className="link-arrow">
          <Icon name="arrowLeft" size={14} /> Trở về thực đơn
        </Link>
        <Link to="/khach/gio-hang" className="link-arrow" data-testid="detail-cart-link">
          <Icon name="cart" size={16} /> Giỏ hàng · {cart.count} phần · {formatMoney(cart.subtotal)} <Icon name="arrowRight" size={14} />
        </Link>
      </div>

      {dish === null ? (
        <div className="detail-grid" aria-busy="true">
          <Skeleton height={420} />
          <div>
            <Skeleton width="60%" height={40} />
            <Skeleton height={14} style={{ marginTop: 24 }} />
            <Skeleton height={14} style={{ marginTop: 12 }} />
          </div>
        </div>
      ) : (
        <div className="detail-grid">
          <div>
            <div className="detail-media">
              <img src={dish.image} alt={dish.name} data-testid="dish-image" />
              {soldOut ? (
                <span className="dish-card__tag dish-card__tag--sold-out" data-testid="sold-out-label">
                  Hết món
                </span>
              ) : dish.tag ? (
                <span className="detail-media__tag">
                  <Icon name="sparkle" size={12} /> {dish.tag}
                </span>
              ) : null}
            </div>
            <ul className="detail-facts">
              <li>
                <Icon name="users" size={16} /> Dành cho {dish.servings}
              </li>
              <li>
                <Icon name="clock" size={16} /> Chuẩn bị {dish.prepTime}
              </li>
              <li>
                <Icon name="sprout" size={16} /> {dish.spicy}
              </li>
            </ul>
            {dish.chefNote ? (
              <div className="detail-quote">
                <p className="eyebrow">Lời nhắn từ bếp</p>
                <p className="detail-quote__text">“{dish.chefNote}”</p>
              </div>
            ) : null}
          </div>

          <div className="detail-info">
            <div className="row-between">
              <p className="eyebrow">{catName}</p>
              <StatusBadge
                label={soldOut ? 'Hết món' : 'Đang phục vụ'}
                tone={soldOut ? 'danger' : 'neutral'}
                data-testid="dish-status"
              />
            </div>
            <h1 className="detail-info__name" data-testid="dish-name">
              {dish.name}
            </h1>
            <p className="detail-info__price">
              <strong data-testid="dish-price">{formatMoney(dish.price)}</strong>
              <span className="muted"> / phần · Chưa gồm phí dịch vụ và VAT</span>
            </p>
            <p className="detail-info__desc" data-testid="dish-description">
              {dish.description}
            </p>
            <hr className="auth-divider" />
            <h2 className="detail-info__sub">Nguyên liệu</h2>
            <p className="muted">{dish.ingredients}</p>
            <Alert tone="info">{dish.allergyNote}</Alert>

            <NoteField label="Ghi chú cho bếp" value={note} onChange={setNote} placeholder="Ví dụ: ít cay, sốt để riêng…" testId="input-dish-note" />

            <div className="detail-buy">
              <div>
                <p className="field__label">Số lượng</p>
                <QtyStepper value={qty} onChange={setQty} disabled={soldOut} label="Số lượng" />
              </div>
              <div className="detail-buy__total">
                <p className="subtle">Thành tiền</p>
                <p className="detail-buy__amount" data-testid="dish-line-total">
                  {formatMoney(dish.price * qty)}
                </p>
              </div>
            </div>
            <Button
              size="lg"
              block
              iconRight={soldOut ? undefined : 'arrowRight'}
              onClick={onAdd}
              disabled={soldOut || Boolean(noteError)}
              loading={adding}
              data-testid="btn-add-to-cart"
            >
              {soldOut ? 'Hết món' : 'Thêm vào giỏ'}
            </Button>
            {soldOut ? <p className="subtle">Món tạm hết trong hôm nay. Bạn có thể chọn món khác trên thực đơn.</p> : null}
            {added ? (
              <Alert tone="success" title="Đã thêm vào giỏ" action={<Button variant="ghost" to="/khach/gio-hang" iconRight="arrowRight">Xem giỏ</Button>}>
                Bạn có thể tiếp tục chọn món hoặc mở giỏ hàng để đặt mang đi.
              </Alert>
            ) : (
              <p className="subtle detail-info__foot">Nếp chuẩn bị từng món mới, ngay sau khi bạn xác nhận đơn.</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
