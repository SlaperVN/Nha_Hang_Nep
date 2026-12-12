import { Link } from 'react-router-dom';
import Button from './Button.jsx';
import Icon from './Icon.jsx';
import { formatMoney } from '../utils/format.js';
import { showStockLabel } from '../api/menu.js';

/**
 * Thẻ món. Món hết: hiện nhãn "Hết món" và khóa nút thêm (TC-MENU-03).
 * variant:
 *  - 'default': nút viền "Thêm vào giỏ" (trang chủ khách)
 *  - 'compact': nút tròn "+" (trang chủ nhà hàng)
 *  - 'menu':    nhãn trạng thái trên ảnh, liên kết "Chi tiết", nút đặc rộng hết thẻ (trang Thực đơn)
 */
export default function DishCard({ dish, categoryName, onAdd, adding = false, variant = 'default', detailTo, inCart = 0, onRemove }) {
  const soldOut = dish.status === 'SOLD_OUT';
  const addLabel = soldOut ? `${dish.name} đã hết món` : `Thêm ${dish.name} vào giỏ`;
  return (
    <article className={`dish-card dish-card--${variant} ${soldOut ? 'is-sold-out' : ''}`} data-testid="dish-card" data-dish-id={dish.id}>
      <div className="dish-card__media">
        {detailTo ? (
          <Link to={detailTo} tabIndex={-1} aria-hidden="true">
            <img src={dish.image} alt="" loading="lazy" />
          </Link>
        ) : (
          <img src={dish.image} alt={dish.name} loading="lazy" />
        )}
        {soldOut ? (
          <span className="dish-card__tag dish-card__tag--sold-out" data-testid="sold-out-label">
            Hết món
          </span>
        ) : showStockLabel(dish) ? (
          // Số phần còn lại (so_luong_ton) khi còn ít: 1..LOW_STOCK.
          <span className="dish-card__tag dish-card__tag--status" data-testid="stock-label">
            <span className="badge__dot" aria-hidden="true" /> Còn {dish.stock} phần
          </span>
        ) : variant === 'menu' ? (
          <span className="dish-card__tag dish-card__tag--status">
            <span className="badge__dot" aria-hidden="true" /> Đang phục vụ
          </span>
        ) : dish.tag && variant === 'compact' ? (
          <span className="dish-card__tag">{dish.tag}</span>
        ) : null}
      </div>
      <div className="dish-card__body">
        <p className="dish-card__category">{categoryName}</p>
        <h3 className="dish-card__name">
          {detailTo ? (
            <Link to={detailTo} data-testid="dish-name">
              {dish.name}
            </Link>
          ) : (
            dish.name
          )}
        </h3>
        <p className="dish-card__desc">{variant === 'compact' ? dish.description : dish.shortDescription}</p>
        <div className="dish-card__foot">
          <span className="dish-card__price">{formatMoney(dish.price)}</span>
          {variant === 'compact' ? (
            <button
              type="button"
              className="dish-card__plus"
              onClick={() => onAdd?.(dish)}
              disabled={soldOut}
              aria-label={addLabel}
              data-testid="btn-add-to-cart"
            >
              +
            </button>
          ) : null}
          {variant === 'default' ? (
            <Button
              variant="secondary"
              icon={soldOut ? undefined : 'plus'}
              onClick={() => onAdd?.(dish)}
              disabled={soldOut}
              loading={adding}
              data-testid="btn-add-to-cart"
              aria-label={addLabel}
            >
              {soldOut ? 'Hết món' : 'Thêm vào giỏ'}
            </Button>
          ) : null}
          {variant === 'menu' && detailTo ? (
            <Link to={detailTo} className="dish-card__detail" data-testid="dish-detail-link">
              Chi tiết <Icon name="arrowUpRight" size={12} />
            </Link>
          ) : null}
        </div>
        {variant === 'menu' ? (
          <Button
            block
            className="dish-card__add"
            onClick={() => onAdd?.(dish)}
            disabled={soldOut}
            loading={adding}
            data-testid="btn-add-to-cart"
            aria-label={addLabel}
          >
            {soldOut ? 'Hết món' : 'Thêm vào giỏ'}
          </Button>
        ) : null}
        {/* Ý kiến tester 2: bỏ món đã chọn ngay trên màn đặt món. */}
        {inCart > 0 && onRemove ? (
          <p className="dish-card__incart" data-testid="dish-in-cart">
            <span>Đã chọn {inCart}</span>
            <button type="button" className="link-underline" onClick={() => onRemove(dish)} aria-label={`Xóa ${dish.name} khỏi giỏ`} data-testid="btn-remove-from-cart">
              Xóa khỏi giỏ
            </button>
          </p>
        ) : null}
      </div>
    </article>
  );
}
