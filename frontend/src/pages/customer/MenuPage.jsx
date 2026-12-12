import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Chips from '../../components/Chips.jsx';
import Button from '../../components/Button.jsx';
import Icon from '../../components/Icon.jsx';
import DishCard from '../../components/DishCard.jsx';
import { SearchInput } from '../../components/Field.jsx';
import { EmptyState, ErrorState, Skeleton } from '../../components/States.jsx';
import { useToast } from '../../components/toastContext.js';
import useCart from '../../hooks/useCart.js';
import { getMenuCategories, getMenuDishes, PRICE_RANGES, SORTS } from '../../api/menu.js';
import { isRealApi, setApiMode } from '../../api/apiMode.js';
import Alert from '../../components/Alert.jsx';
import CartSummary from './CartSummary.jsx';
import ComboSection from './ComboSection.jsx';

/** Thực đơn & đặt món (ảnh "Thực đơn & đặt món"). Bộ lọc lưu trên URL: ?q=&cat=&price=&sort= */
export default function MenuPage() {
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const cat = params.get('cat') ?? 'all';
  const price = params.get('price') ?? 'all';
  const sort = params.get('sort') ?? 'suggested';
  const demo = params.get('demo');

  const [categories, setCategories] = useState([]);
  const [dishes, setDishes] = useState(null);
  const [error, setError] = useState(null);
  const [searchText, setSearchText] = useState(q);
  const [addingId, setAddingId] = useState(null);
  const [nonce, setNonce] = useState(0);
  const toast = useToast();
  const cart = useCart();

  useEffect(() => {
    getMenuCategories()
      .then(setCategories)
      .catch(() => setCategories([]));
  }, [nonce]);

  useEffect(() => setSearchText(q), [q]);

  useEffect(() => {
    let alive = true;
    setDishes(null);
    setError(null);
    if (demo === 'dang-tai') return undefined;
    const req = demo === 'loi' ? Promise.reject(new Error('Kết nối tạm thời gián đoạn.')) : getMenuDishes({ categoryId: cat === 'all' ? undefined : cat, q, price, sort });
    req.then((list) => alive && setDishes(list)).catch((e) => alive && setError(e));
    return () => {
      alive = false;
    };
  }, [cat, q, price, sort, demo, nonce]);

  const update = (key, value, defaultValue) => {
    const next = new URLSearchParams(params);
    if (!value || value === defaultValue) next.delete(key);
    else next.set(key, value);
    setParams(next, { replace: true });
  };

  const catName = useMemo(() => Object.fromEntries(categories.map((c) => [c.id, c.name])), [categories]);
  const available = dishes ? dishes.filter((d) => d.status === 'AVAILABLE').length : 0;

  const onAdd = async (dish) => {
    setAddingId(dish.id);
    try {
      await cart.add(dish);
      toast.show(`Đã thêm ${dish.name} vào giỏ`);
    } catch (e) {
      toast.show(e.message, 'error');
    } finally {
      setAddingId(null);
    }
  };

  const submitSearch = () => update('q', searchText.trim(), '');

  return (
    <div data-testid="menu-page">
      <nav className="breadcrumb" aria-label="Đường dẫn">
        <Link to="/khach">Trang chủ</Link>
        <Icon name="chevronRight" size={12} />
        <span aria-current="page">Thực đơn</span>
      </nav>

      <header className="menu-head">
        <div>
          <p className="eyebrow">Từ gian bếp Nếp</p>
          <h1 className="page-header__title">Chọn vị ngon, gửi chút bếp nhà.</h1>
          <p className="page-header__desc">Những món Việt thân quen, được chuẩn bị tươi ngon khi bạn đặt.</p>
        </div>
        <span className="kitchen-pill">
          <span className="badge__dot" aria-hidden="true" /> Bếp đang mở · Nhận đơn đến 21:30
        </span>
      </header>

      <Chips
        variant="pill"
        label="Danh mục món"
        className="menu-cats"
        value={cat}
        onChange={(v) => update('cat', v, 'all')}
        options={[{ value: 'all', label: 'Tất cả món' }, ...categories.map((c) => ({ value: c.id, label: c.name }))]}
      />

      <ComboSection onAdd={onAdd} addingId={addingId} />
      <div className="menu-layout">
        <section className="menu-main" aria-label="Danh sách món">
          <div className="menu-toolbar">
            <form
              className="menu-search"
              role="search"
              onSubmit={(e) => {
                e.preventDefault();
                submitSearch();
              }}
            >
              <SearchInput
                placeholder="Tìm món ăn, nguyên liệu yêu thích…"
                value={searchText}
                onChange={(e) => {
                  setSearchText(e.target.value);
                  if (e.target.value === '' && q) update('q', '', '');
                }}
                actionLabel="Tìm kiếm"
                onAction={submitSearch}
                data-testid="menu-search"
              />
            </form>
            <label className="select-inline">
              <span className="visually-hidden">Sắp xếp</span>
              <select value={sort} onChange={(e) => update('sort', e.target.value, 'suggested')} data-testid="menu-sort">
                {Object.entries(SORTS).map(([k, label]) => (
                  <option key={k} value={k}>
                    Sắp xếp: {label}
                  </option>
                ))}
              </select>
              <Icon name="chevronDown" size={14} />
            </label>
          </div>

          <div className="menu-price">
            <span className="menu-price__label">
              <Icon name="filter" size={14} /> Khoảng giá
            </span>
            <Chips
              label="Khoảng giá"
              value={price}
              onChange={(v) => update('price', v, 'all')}
              options={Object.entries(PRICE_RANGES).map(([k, r]) => ({ value: k, label: r.label }))}
            />
          </div>

          <div className="row-between menu-count">
            <h2 className="section-header__title">{q ? `Kết quả cho “${q}”` : 'Thực đơn hôm nay'}</h2>
            {dishes ? (
              <span className="subtle" data-testid="menu-count">
                {dishes.length} món · {available} món đang phục vụ
              </span>
            ) : null}
          </div>

          {error ? (
            <>
              <ErrorState
                bannerText="Kết nối tạm thời gián đoạn. Chưa thể tải thực đơn."
                title="Chưa tải được thực đơn"
                description={isRealApi() ? error.message : undefined}
                onRetry={() => setNonce((n) => n + 1)}
              />
              {isRealApi() ? (
                <Alert
                  tone="info"
                  data-testid="backend-fallback"
                  action={
                    <button type="button" className="btn btn--secondary btn--sm" onClick={() => { setApiMode('mock'); setNonce((n) => n + 1); }} data-testid="btn-use-mock">
                      Dùng dữ liệu mô phỏng
                    </button>
                  }
                >
                  Đang dùng thực đơn từ máy chủ thật. Bạn có thể chuyển sang dữ liệu mô phỏng để tiếp tục.
                </Alert>
              ) : null}
            </>
          ) : dishes === null ? (
            <div className="dish-grid" aria-busy="true">
              {[0, 1, 2].map((i) => (
                <div className="card" key={i}>
                  <Skeleton height={150} />
                  <Skeleton width="60%" height={20} style={{ marginTop: 16 }} />
                  <Skeleton height={12} style={{ marginTop: 12 }} />
                </div>
              ))}
            </div>
          ) : dishes.length === 0 ? (
            <EmptyState
              icon="search"
              title="Không tìm thấy món phù hợp"
              description={q ? `Chưa có món nào có tên chứa “${q}”. Thử từ khóa khác hoặc xem toàn bộ thực đơn.` : 'Chưa có món nào trong bộ lọc này.'}
              actionLabel="Xem toàn bộ thực đơn"
              actionIcon="refresh"
              onAction={() => setParams(new URLSearchParams(), { replace: true })}
            />
          ) : (
            <div className="dish-grid">
              {dishes.map((d) => (
                <DishCard
                  key={d.id}
                  dish={d}
                  variant="menu"
                  categoryName={catName[d.categoryId]}
                  detailTo={`/khach/thuc-don/${d.id}`}
                  onAdd={onAdd}
                  adding={addingId === d.id}
                  inCart={cart.lines?.find((l) => l.dishId === d.id)?.qty ?? 0}
                  onRemove={(dish) => cart.remove(dish.id).catch(() => {})}
                />
              ))}
            </div>
          )}
          <p className="menu-note">
            Giá món chưa gồm phí dịch vụ và VAT (tách dòng trên hóa đơn). Vui lòng chia sẻ với Nếp nếu bạn có dị ứng hoặc chế độ ăn đặc
            biệt.
          </p>
        </section>

        <CartSummary cart={cart} />
      </div>
      <div className="menu-mobile-bar">
        <Button to="/khach/gio-hang" block icon="cart" data-testid="mobile-cart-button">
          Xem giỏ hàng ({cart.count})
        </Button>
      </div>
    </div>
  );
}
