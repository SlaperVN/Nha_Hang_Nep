import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Button from '../../components/Button.jsx';
import Icon from '../../components/Icon.jsx';
import Chips from '../../components/Chips.jsx';
import Alert from '../../components/Alert.jsx';
import DishCard from '../../components/DishCard.jsx';
import { TextField, SelectField } from '../../components/Field.jsx';
import { Skeleton } from '../../components/States.jsx';
import { getCategories, getDishes, getSetMenus } from '../../api/menu.js';
import { useAuth } from '../../auth/authContext.js';
import { ROLES } from '../../auth/roles.js';
import { formatMoney } from '../../utils/format.js';
import useBookingTimes from '../../hooks/useBookingTimes.js';

function Eyebrow({ children, light = false }) {
  return (
    <p className={`eyebrow eyebrow--spark ${light ? 'eyebrow--light' : ''}`}>
      <Icon name="sparkle" size={14} /> {children}
    </p>
  );
}

/** Trang chủ nhà hàng công khai (ảnh "Trang chủ nhà hàng"). */
export default function HomePage() {
  const bookingTimes = useBookingTimes(30);
  const { user } = useAuth();
  const navigate = useNavigate();
  const [categories, setCategories] = useState([]);
  const [category, setCategory] = useState('featured');
  const [dishes, setDishes] = useState(null);
  const [setMenu, setSetMenu] = useState(null);
  const [booking, setBooking] = useState({ date: '', guests: '2', time: '19:00', name: '', phone: '' });
  const [bookingNotice, setBookingNotice] = useState('');

  useEffect(() => {
    getCategories().then(setCategories);
    getSetMenus().then((list) => setSetMenu(list[0] ?? null));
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

  // Cuộn tới mục khi mở bằng liên kết /#cau-chuyen, /#khong-gian…
  useEffect(() => {
    if (window.location.hash) {
      document.querySelector(window.location.hash)?.scrollIntoView();
    }
  }, []);

  const catName = (id) => categories.find((c) => c.id === id)?.name ?? '';

  // Đặt món/đặt bàn online cần đăng nhập (BR-17, TC-BOOK-06).
  const goCustomer = (path) => {
    if (user?.role === ROLES.CUSTOMER) navigate(path);
    else navigate(`/dang-nhap?next=${encodeURIComponent(path)}`);
  };

  const onBook = (e) => {
    e.preventDefault();
    if (user?.role === ROLES.CUSTOMER) {
      navigate('/khach/dat-ban', { state: { draft: booking } });
    } else if (user) {
      setBookingNotice('Đặt bàn trực tuyến dành cho tài khoản khách hàng. Nhân viên vui lòng dùng Quản lý đặt bàn.');
    } else {
      navigate(`/dang-nhap?next=${encodeURIComponent('/khach/dat-ban')}`);
    }
  };

  return (
    <div className="home">
      {/* Hero */}
      <section className="home-hero">
        <img src="/images/trang-chu-hero.jpg" alt="" className="home-hero__img" />
        <div className="home-hero__inner">
          <Eyebrow light>Nếp • Bếp Việt đương đại</Eyebrow>
          <h1>Vị Việt thân quen, một cách thưởng thức mới.</h1>
          <p>Từ những nguyên liệu mộc mạc, Nếp kể câu chuyện ẩm thực Việt bằng sự tinh tế và lòng hiếu khách.</p>
          <div className="row wrap">
            <Button variant="light" size="lg" iconRight="arrowUpRight" onClick={() => goCustomer('/khach/thuc-don')}>
              Đặt món ngay
            </Button>
            <Button variant="outline-light" size="lg" onClick={() => document.getElementById('dat-ban')?.scrollIntoView()}>
              Đặt bàn ngay
            </Button>
          </div>
          <div className="home-hero__foot">
            <span>Lấy cảm hứng từ Việt Nam • Chăm chút từ tâm</span>
            <a href="#cau-chuyen">
              Khám phá Nếp <Icon name="arrowDown" size={14} />
            </a>
          </div>
        </div>
      </section>

      {/* Câu chuyện */}
      <section className="home-section home-story" id="cau-chuyen">
        <div className="home-story__media">
          <img src="/images/dau-bep.jpg" alt="Đầu bếp Nếp chuẩn bị rau thơm" />
          <div className="home-story__badge">
            <p>
              Giữ hồn Việt.
              <br />
              Thêm chút đương đại.
            </p>
            <span>Tinh thần của Nếp</span>
          </div>
        </div>
        <div className="home-story__text">
          <Eyebrow>Câu chuyện của chúng tôi</Eyebrow>
          <h2>
            Một chút nếp nhà,
            <br />
            một miền thương nhớ.
          </h2>
          <p>
            Nếp bắt đầu từ một điều giản dị: những bữa cơm ngon luôn khiến người ta muốn trở về. Chúng tôi mang ký ức ấy vào
            từng món ăn, với nguyên liệu theo mùa và cách chế biến đầy chăm chút.
          </p>
          <p>Vẫn là hương vị Việt thân thương, được kể lại trong một không gian đương đại, ấm áp và gần gũi.</p>
          <a href="#mon-ngon" className="home-link">
            Khám phá câu chuyện Nếp <Icon name="arrowUpRight" size={14} />
          </a>
        </div>
      </section>

      {/* Giá trị */}
      <section className="home-values">
        <div className="home-values__inner">
          {[
            { icon: 'sprout', title: 'Tươi ngon theo mùa', text: 'Chọn nguyên liệu đúng mùa, giữ trọn vị tự nhiên.' },
            { icon: 'pot', title: 'Chăm chút từng món', text: 'Tôn trọng vị truyền thống, tinh tế trong cách làm.' },
            { icon: 'heart', title: 'Đón tiếp bằng cả tấm lòng', text: 'Để mỗi bữa ăn đều là một dịp đáng nhớ.' },
          ].map((v) => (
            <div className="home-value" key={v.title}>
              <Icon name={v.icon} size={26} className="home-value__icon" />
              <div>
                <h3>{v.title}</h3>
                <p>{v.text}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Món ngon */}
      <section className="home-section" id="mon-ngon">
        <Eyebrow>Tinh hoa từ gian bếp</Eyebrow>
        <div className="home-dishes__head">
          <div>
            <h2>Những món ngon làm nên Nếp</h2>
            <p className="muted">Một chút quen, một chút mới. Món nào cũng gửi gắm sự tận tâm.</p>
          </div>
          <Link to="/thuc-don" className="link-arrow">
            Xem toàn bộ thực đơn <Icon name="arrowUpRight" size={14} />
          </Link>
        </div>
        <Chips
          variant="pill"
          label="Danh mục món"
          value={category}
          onChange={setCategory}
          options={[{ value: 'featured', label: 'Món nổi bật' }, ...categories.map((c) => ({ value: c.id, label: c.name }))]}
        />
        <div className="dish-grid dish-grid--home">
          {dishes === null
            ? [0, 1, 2].map((i) => (
                <div className="card" key={i}>
                  <Skeleton height={260} />
                  <Skeleton width="60%" height={22} style={{ marginTop: 18 }} />
                </div>
              ))
            : dishes.map((d) => (
                <DishCard key={d.id} dish={d} categoryName={catName(d.categoryId)} variant="compact" onAdd={() => goCustomer('/khach/thuc-don')} />
              ))}
        </div>
        <p className="home-note">
          Giá món chưa gồm phí dịch vụ và VAT (được tách dòng trên hóa đơn). Vui lòng chia sẻ với Nếp nếu bạn có dị ứng hoặc chế độ ăn
          đặc biệt.
        </p>
      </section>

      {/* Set menu */}
      {setMenu ? (
        <section className="home-set">
          <div className="home-set__text">
            <Eyebrow light>Một mùa, một hương vị</Eyebrow>
            <h2>
              Hẹn nhau bên
              <br />
              mâm cơm sum vầy.
            </h2>
            <p>{setMenu.description}</p>
            <p className="home-set__price">
              {formatMoney(setMenu.price)} {setMenu.servings ? <span>/ mâm dành cho {setMenu.servings} người</span> : <span>/ mâm</span>}
            </p>
            <Button variant="outline-light" iconRight="arrowUpRight" to="/thuc-don">
              Khám phá mâm cơm Nếp
            </Button>
          </div>
          <img src={setMenu.image} alt={setMenu.name} className="home-set__img" />
        </section>
      ) : null}

      {/* Không gian */}
      <section className="home-section" id="khong-gian">
        <Eyebrow>Không gian của Nếp</Eyebrow>
        <div className="home-space__head">
          <h2>Một khoảng bình yên, giữa phố.</h2>
          <p className="muted">Ánh sáng dịu, chất liệu mộc và những góc xanh. Đủ riêng tư cho cuộc hẹn, đủ ấm áp cho cả gia đình.</p>
        </div>
        <div className="home-space__grid">
          <figure>
            <img src="/images/khong-gian-chung.jpg" alt="Không gian chung của Nếp" />
            <figcaption>
              <span>Không gian chung · Ấm cúng & cởi mở</span>
              <span className="muted">Dành cho những cuộc sum vầy</span>
            </figcaption>
          </figure>
          <figure>
            <img src="/images/phong-rieng.jpg" alt="Góc riêng tư với bàn tròn" />
            <figcaption>
              <span>Góc riêng tư</span>
              <span className="muted">6–10 khách</span>
            </figcaption>
          </figure>
        </div>
      </section>

      {/* Lời nhắn */}
      <section className="home-quote">
        <div className="home-quote__inner">
          <div className="home-quote__label">
            <Eyebrow>Chuyện bên bàn ăn</Eyebrow>
            <h2>
              Bữa ngon còn lại
              <br />
              trong ký ức.
            </h2>
            <p className="subtle">Một lời nhắn trong sổ khách Nếp</p>
          </div>
          <blockquote>
            <p>
              “Có những hương vị không cần cầu kỳ để nhớ. Một niêu cơm nóng, một món cá kho vừa vị — thế là đủ cho một buổi tối thật
              an yên.”
            </p>
            <footer>Linh An · Lời nhắn minh họa</footer>
          </blockquote>
        </div>
      </section>

      {/* Đặt bàn */}
      <section className="home-section home-book" id="dat-ban">
        <div className="home-book__intro">
          <Eyebrow>Nếp đang đợi bạn</Eyebrow>
          <h2>
            Một chiếc bàn xinh,
            <br />
            một bữa ăn thật tình.
          </h2>
          <p className="muted">Dành cho buổi hẹn hai người hay một dịp sum họp. Hãy để Nếp chuẩn bị một chỗ ngồi dành riêng cho bạn.</p>
          <ul className="home-book__info">
            <li>
              <Icon name="clock" size={22} />
              <div>
                <strong>Giờ mở cửa</strong>
                <span>Thứ Hai – Chủ Nhật</span>
                <span>11:00 – 14:30 · 17:30 – 22:00</span>
              </div>
            </li>
            <li>
              <Icon name="mapPin" size={22} />
              <div>
                <strong>Ghé thăm Nếp</strong>
                <span>28 Đường Vườn Gạo, TP. Hồ Chí Minh</span>
                <span>Địa chỉ minh họa cho ý tưởng nhà hàng</span>
              </div>
            </li>
          </ul>
        </div>
        <form className="card home-book__form" onSubmit={onBook} noValidate>
          <h3>Hẹn một bữa ngon</h3>
          <p className="muted">Chọn thời gian của bạn, Nếp lo phần còn lại.</p>
          {bookingNotice ? <Alert tone="info">{bookingNotice}</Alert> : null}
          <div className="form-grid">
            <TextField label="Ngày dùng bữa" type="date" value={booking.date} onChange={(e) => setBooking({ ...booking, date: e.target.value })} />
            <SelectField
              label="Số khách"
              value={booking.guests}
              onChange={(e) => setBooking({ ...booking, guests: e.target.value })}
              options={Array.from({ length: 10 }, (_, i) => ({ value: String(i + 1), label: `${String(i + 1).padStart(2, '0')} người` }))}
            />
            <SelectField
              label="Giờ đến"
              value={booking.time}
              onChange={(e) => setBooking({ ...booking, time: e.target.value })}
              options={bookingTimes.map((t) => ({ value: t, label: t }))}
            />
            <TextField label="Họ và tên" placeholder="Tên của bạn" value={booking.name} onChange={(e) => setBooking({ ...booking, name: e.target.value })} />
            <TextField
              className="form-grid__full"
              label="Số điện thoại"
              placeholder="Nhập số điện thoại liên hệ"
              inputMode="tel"
              value={booking.phone}
              onChange={(e) => setBooking({ ...booking, phone: e.target.value })}
            />
          </div>
          <Button type="submit" size="lg" block iconRight="arrowUpRight">
            Đặt bàn ngay
          </Button>
          <p className="subtle home-book__foot">
            Đặt bàn trực tuyến cần đăng nhập tài khoản khách hàng. Nhóm trên 10 khách? Viết cho chúng tôi tại hello@nep.example
          </p>
        </form>
      </section>
    </div>
  );
}
