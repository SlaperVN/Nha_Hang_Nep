import { useEffect, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import Chips from '../../components/Chips.jsx';
import Icon from '../../components/Icon.jsx';
import { SearchInput } from '../../components/Field.jsx';
import { EmptyState, Skeleton } from '../../components/States.jsx';
import { useToast } from '../../components/toastContext.js';
import useCart from '../../hooks/useCart.js';
import useLive from '../../hooks/useLive.js';
import { getCategories, getDishes, showStockLabel } from '../../api/menu.js';
import { qrCartKey } from '../../api/cart.js';
import { formatMoney } from '../../utils/format.js';
import WaiterFirstOrderNotice from './WaiterFirstOrderNotice.jsx';
import { isWaiterFirstOrderError } from './waiterFirstOrder.js';

/** Thực đơn tại bàn (QR). Món hết: nhãn "Hết món", nút thêm bị khóa; món ẩn không hiện. */
export default function QrMenuPage() {
  const { code, table, orderError, base } = useOutletContext();
  const cart = useCart(qrCartKey(code));
  const toast = useToast();
  const [cat, setCat] = useState('all');
  const [q, setQ] = useState('');
  const [categories, setCategories] = useState([]);
  const [firstOrderError, setFirstOrderError] = useState(null);
  const dishes = useLive(() => getDishes({ categoryId: cat === 'all' ? undefined : cat, q }), ['menu-status'], [cat, q]);

  useEffect(() => {
    getCategories().then(setCategories);
  }, []);

  const add = async (d) => {
    try {
      await cart.add(d);
      setFirstOrderError(null);
      toast.show(`Đã thêm ${d.name}`);
    } catch (e) {
      if (isWaiterFirstOrderError(e)) setFirstOrderError(e);
      toast.show(e.message, 'error');
    }
  };

  return (
    <div data-testid="qr-menu">
      <h1 className="qr-title">Chào bạn ở {table.name}</h1>
      <p className="qr-sub">Chọn món và gửi thẳng xuống bếp — không cần đăng nhập.</p>
      {isWaiterFirstOrderError(orderError) || isWaiterFirstOrderError(firstOrderError) ? <WaiterFirstOrderNotice tableId={table.id} /> : null}
      <SearchInput placeholder="Tìm món…" value={q} onChange={(e) => setQ(e.target.value)} data-testid="qr-search" className="qr-search" />
      <div className="qr-cats">
        <Chips
          variant="pill"
          label="Danh mục"
          value={cat}
          onChange={setCat}
          options={[{ value: 'all', label: 'Tất cả' }, ...categories.map((c) => ({ value: c.id, label: c.name }))]}
        />
      </div>

      {dishes.status === 'loading' && !dishes.data ? (
        <div aria-busy="true">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} height={84} style={{ marginBottom: 12 }} />
          ))}
        </div>
      ) : dishes.data && dishes.data.length === 0 ? (
        <EmptyState compact icon="search" title="Không có món phù hợp" description="Thử từ khóa hoặc danh mục khác." />
      ) : (
        <ul className="qr-list">
          {(dishes.data ?? []).map((d) => {
            const soldOut = d.status === 'SOLD_OUT';
            const inCart = cart.lines?.find((l) => l.dishId === d.id)?.qty ?? 0;
            return (
              <li key={d.id} className={`qr-dish ${soldOut ? 'is-sold-out' : ''}`} data-testid="dish-card" data-dish-id={d.id}>
                <img src={d.image} alt="" className="qr-dish__img" loading="lazy" />
                <div className="qr-dish__body">
                  <p className="qr-dish__name" data-testid="dish-name">
                    {d.name}
                  </p>
                  <p className="qr-dish__desc">{d.shortDescription}</p>
                  <div className="qr-dish__foot">
                    <strong>{formatMoney(d.price)}</strong>
                    {soldOut ? (
                      <span className="qr-dish__sold" data-testid="sold-out-label">
                        Hết món
                      </span>
                    ) : showStockLabel(d) && !inCart ? (
                      <span className="subtle" data-testid="stock-label">Còn {d.stock} phần</span>
                    ) : inCart ? (
                      <span className="subtle">
                        Đã chọn {inCart} ·{' '}
                        <button type="button" className="link-underline" onClick={() => cart.remove(d.id)} aria-label={`Xóa ${d.name} khỏi giỏ`} data-testid="btn-remove-from-cart">
                          Xóa
                        </button>
                      </span>
                    ) : null}
                  </div>
                </div>
                <button
                  type="button"
                  className="qr-dish__add"
                  onClick={() => add(d)}
                  disabled={soldOut}
                  aria-label={soldOut ? `${d.name} đã hết món` : `Thêm ${d.name}`}
                  data-testid="btn-add-to-cart"
                >
                  <Icon name="plus" size={18} />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <p className="subtle qr-note">Giá chưa gồm phí dịch vụ và VAT (tách dòng trên hóa đơn).</p>

      {cart.count > 0 ? (
        <div className="qr-bar">
          <Link to={`${base}/gio-hang`} className="qr-bar__btn" data-testid="qr-cart-bar">
            <span>
              <Icon name="cart" size={18} /> Giỏ ({cart.count})
            </span>
            <strong>{formatMoney(cart.subtotal)}</strong>
            <span className="qr-bar__go">
              Xem giỏ <Icon name="arrowRight" size={14} />
            </span>
          </Link>
        </div>
      ) : null}
    </div>
  );
}
