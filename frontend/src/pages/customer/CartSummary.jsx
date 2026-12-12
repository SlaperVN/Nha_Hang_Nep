import { Link } from 'react-router-dom';
import Button from '../../components/Button.jsx';
import Icon from '../../components/Icon.jsx';
import QtyStepper from '../../components/QtyStepper.jsx';
import { Skeleton } from '../../components/States.jsx';
import { formatMoney } from '../../utils/format.js';

/** Khối "Giỏ hàng của bạn" bên phải trang Thực đơn (theo ảnh "Thực đơn & đặt món"). */
export default function CartSummary({ cart }) {
  const { lines, count, subtotal } = cart;
  return (
    <aside className="card cart-mini" aria-label="Giỏ hàng của bạn" data-testid="cart-summary">
      <div className="row-between">
        <h2 className="card-title cart-mini__title">Giỏ hàng của bạn</h2>
        <span className="cart-mini__count" data-testid="cart-summary-count">
          {count} phần
        </span>
      </div>
      <p className="cart-mini__mode">
        <Icon name="bag" size={16} /> Mang đi · Tự đến lấy tại Nếp
      </p>
      {lines === null ? (
        <Skeleton height={80} />
      ) : lines.length === 0 ? (
        <p className="muted cart-mini__empty">Giỏ hàng đang trống. Chọn món ở danh sách bên trái để bắt đầu.</p>
      ) : (
        <ul className="cart-mini__list">
          {lines.map((l) => (
            <li key={l.dishId} className="cart-mini__item" data-testid="cart-mini-line" data-dish-id={l.dishId}>
              <img src={l.image} alt="" />
              <div className="cart-mini__info">
                <p className="cart-mini__name">{l.name}</p>
                <p className="subtle">{formatMoney(l.price)} / phần</p>
                <div className="row-between">
                  <QtyStepper value={l.qty} size="sm" label={`Số lượng ${l.name}`} onChange={(n) => cart.setQty(l.dishId, n)} />
                  <strong>{formatMoney(l.price * l.qty)}</strong>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
      <div className="cart-mini__total">
        <span className="muted">Tạm tính ({count} phần)</span>
        <strong data-testid="cart-summary-subtotal">{formatMoney(subtotal)}</strong>
      </div>
      <p className="subtle">Phí dịch vụ và VAT được tách dòng trên hóa đơn khi thanh toán.</p>
      <Button to={count ? '/khach/dat-mon' : undefined} disabled={!count} block iconRight="arrowRight" data-testid="btn-go-checkout">
        Đặt món mang đi
      </Button>
      <Link to="/khach/gio-hang" className="link-arrow cart-mini__link">
        Xem giỏ hàng đầy đủ <Icon name="arrowRight" size={14} />
      </Link>
    </aside>
  );
}
