import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import PageHeader, { SectionHeader } from '../../components/PageHeader.jsx';
import StatusBadge from '../../components/StatusBadge.jsx';
import Chips from '../../components/Chips.jsx';
import Button from '../../components/Button.jsx';
import Icon from '../../components/Icon.jsx';
import DishCard from '../../components/DishCard.jsx';
import { SearchInput } from '../../components/Field.jsx';
import { EmptyState, Skeleton } from '../../components/States.jsx';
import useAsync from '../../hooks/useAsync.js';
import { useToast } from '../../components/toastContext.js';
import { notifyCartChanged } from '../../hooks/useCartCount.js';
import { getCustomerHome } from '../../api/dashboard.js';
import { getCategories, getDishes } from '../../api/menu.js';
import { addToCart } from '../../api/cart.js';
import { useAuth } from '../../auth/authContext.js';
import { formatMoney, formatTime, shortName } from '../../utils/format.js';
import { ORDER_TYPE } from '../../utils/status.js';

const STEPS = [
  { status: 'NEW', label: 'Mới' },
  { status: 'PREPARING', label: 'Đang chế biến' },
  { status: 'READY', label: 'Sẵn sàng' },
  { status: 'COMPLETED', label: 'Hoàn tất' },
];

/** Trang chủ Khách hàng (ảnh "Trang chủ khách hàng"). */
export default function CustomerHome() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const home = useAsync(getCustomerHome);
  const [categories, setCategories] = useState([]);
  const [category, setCategory] = useState('featured');
  const [dishes, setDishes] = useState(null);
  const [q, setQ] = useState('');
  const [addingId, setAddingId] = useState(null);

  useEffect(() => {
    getCategories().then(setCategories);
  }, []);

  useEffect(() => {
    let alive = true;
    setDishes(null);
    getDishes(category === 'featured' ? { featuredOnly: true } : { categoryId: category }).then((list) => {
      if (alive) setDishes(list.slice(0, 3));
    });
    return () => {
      alive = false;
    };
  }, [category]);

  const catName = (id) => categories.find((c) => c.id === id)?.name ?? '';

  const onAdd = async (dish) => {
    setAddingId(dish.id);
    try {
      await addToCart(dish);
      notifyCartChanged();
      toast.show(`Đã thêm ${dish.name} vào giỏ`);
    } catch (e) {
      toast.show(e.message, 'error');
    } finally {
      setAddingId(null);
    }
  };

  return (
    <div data-testid="customer-home">
      <PageHeader
        eyebrow="Khách hàng · Trang chủ"
        title={`Chào ${shortName(user.fullName)}, mừng bạn trở lại.`}
        description="Một chút vị quen, một bữa ngon dành riêng cho bạn. Hôm nay bạn muốn thưởng thức gì?"
      />

      <div className="cust-hero-row">
        <section className="cust-hero">
          <img src="/images/hero-mam.jpg" alt="" className="cust-hero__img" />
          <div className="cust-hero__text">
            <p className="eyebrow cust-hero__eyebrow">Từ gian bếp Nếp</p>
            <h2>
              Vị Việt thân quen,
              <br />
              bữa tối thêm ấm.
            </h2>
            <p>Những món ngon được chăm chút từ nguyên liệu tươi theo mùa.</p>
            <Button variant="light" iconRight="arrowUpRight" to="/khach/thuc-don">
              Chọn món ngay
            </Button>
          </div>
        </section>

        <section className="card track-card" aria-label="Đơn đang xử lý">
          {home.status === 'loading' ? (
            <>
              <Skeleton width="60%" height={24} />
              <Skeleton height={12} style={{ marginTop: 18 }} />
              <Skeleton height={12} style={{ marginTop: 12 }} />
              <Skeleton width="40%" height={36} style={{ marginTop: 24 }} />
            </>
          ) : null}
          {home.status === 'error' ? (
            <div className="track-card__error" data-testid="error-message">
              <Icon name="cloudOff" size={28} className="empty-state__icon" />
              <h2 className="card-title">Chưa tải được đơn của bạn</h2>
              <p className="muted">Kết nối tạm thời gián đoạn. Đơn đã đặt vẫn được giữ nguyên.</p>
              <Button icon="refresh" onClick={home.reload}>
                Thử lại
              </Button>
            </div>
          ) : null}
          {home.status !== 'loading' && home.status !== 'error' && !home.data?.activeOrder ? (
            <EmptyState
              compact
              icon="bag"
              title="Chưa có đơn đang xử lý"
              description="Bữa ngon tiếp theo đang chờ bạn. Khám phá thực đơn và chọn món yêu thích."
              actionLabel="Khám phá thực đơn"
              actionTo="/khach/thuc-don"
            />
          ) : null}
          {home.status === 'success' && home.data.activeOrder ? <ActiveOrder order={home.data.activeOrder} /> : null}
        </section>
      </div>

      <SearchInput
        className="cust-search"
        placeholder="Tìm món ăn, nguyên liệu yêu thích…"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && navigate(`/khach/thuc-don?q=${encodeURIComponent(q)}`)}
        actionLabel="Tìm kiếm"
        onAction={() => navigate(`/khach/thuc-don?q=${encodeURIComponent(q)}`)}
      />

      <Chips
        variant="pill"
        className="cust-cats"
        label="Danh mục món"
        value={category}
        onChange={setCategory}
        options={[{ value: 'featured', label: 'Nếp gợi ý' }, ...categories.map((c) => ({ value: c.id, label: c.name }))]}
      />

      <SectionHeader
        title="Món ngon dành cho bạn"
        action={
          <Link to="/khach/thuc-don" className="link-arrow">
            Xem toàn bộ thực đơn <Icon name="arrowRight" size={14} />
          </Link>
        }
      />
      {dishes === null ? (
        <div className="dish-grid">
          {[0, 1, 2].map((i) => (
            <div className="card" key={i}>
              <Skeleton height={170} />
              <Skeleton width="60%" height={20} style={{ marginTop: 18 }} />
              <Skeleton height={12} style={{ marginTop: 12 }} />
            </div>
          ))}
        </div>
      ) : dishes.length === 0 ? (
        <EmptyState compact icon="utensils" title="Chưa có món trong danh mục này" description="Hãy chọn danh mục khác hoặc xem toàn bộ thực đơn." />
      ) : (
        <div className="dish-grid">
          {dishes.map((d) => (
            <DishCard key={d.id} dish={d} categoryName={catName(d.categoryId)} onAdd={onAdd} adding={addingId === d.id} detailTo={`/khach/thuc-don/${d.id}`} />
          ))}
        </div>
      )}

      <section className="book-banner">
        <Icon name="calendar" size={28} className="book-banner__icon" />
        <div>
          <h2>Dành một chiếc bàn cho người bạn thương.</h2>
          <p className="muted">{home.data?.openingHours ?? 'Bữa trưa 11:00–14:30 · Bữa tối 17:30–22:00'}</p>
        </div>
        <Button iconRight="arrowUpRight" to="/khach/dat-ban">
          Đặt bàn
        </Button>
      </section>
    </div>
  );
}

function ActiveOrder({ order }) {
  const current = STEPS.findIndex((s) => s.status === order.status);
  return (
    <div className="track" data-testid="active-order">
      <div className="row-between">
        <h2 className="card-title">Bữa ngon đang đến</h2>
        <StatusBadge kind="order" status={order.status} data-testid="order-status" />
      </div>
      <p className="subtle track__code">
        <span data-testid="order-code">{order.code}</span> · Đặt lúc {formatTime(order.createdAt)}
      </p>
      <ol className="steps" aria-label="Tiến trình đơn">
        {STEPS.map((s, i) => (
          <li key={s.status} className={`steps__item ${i <= current ? 'is-done' : ''} ${i === current ? 'is-current' : ''}`}>
            {s.label}
          </li>
        ))}
      </ol>
      <p className="track__eta">
        <Icon name="clock" size={18} />
        {ORDER_TYPE[order.orderType]} · Giờ lấy dự kiến: {formatTime(order.pickupAt)}
      </p>
      <p className="subtle">
        {order.portions} phần · {formatMoney(order.total)} · {order.paymentStatus === 'PAID' ? 'Đã thanh toán' : 'Chưa thanh toán'}
      </p>
      <Button variant="secondary" icon="arrowRight" to={`/khach/don-hang/${order.id}`}>
        Theo dõi đơn hàng
      </Button>
    </div>
  );
}
