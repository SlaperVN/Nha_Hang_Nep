import { Link } from 'react-router-dom';
import PageHeader from '../../components/PageHeader.jsx';
import StatCard from '../../components/StatCard.jsx';
import StatusBadge from '../../components/StatusBadge.jsx';
import Alert from '../../components/Alert.jsx';
import Icon from '../../components/Icon.jsx';
import { LoadingState, ErrorState } from '../../components/States.jsx';
import useLive from '../../hooks/useLive.js';
import { getKitchenBoard } from '../../api/dashboard.js';
import { getKitchenHistory } from '../../api/kitchen.js';
import { getDishes } from '../../api/menu.js';
import { isRealApi } from '../../api/apiMode.js';
import { displayNow } from '../../api/shiftInfo.js';
import { useAuth } from '../../auth/authContext.js';
import { formatTime, minutesBetween, pad2, shortName } from '../../utils/format.js';

const portions = (t) => t.items.filter((i) => i.status !== 'CANCELLED').reduce((s, i) => s + i.qty, 0);
const where = (t) => (t.orderType === 'TAKEAWAY' ? (t.customer ? `Mang đi · ${t.customer}` : 'Mang đi') : t.tableName ?? `Bàn ${t.table}`);

const SHORTCUTS = [
  { to: '/bep/don-vao-bep', icon: 'clipboard', title: 'Đơn vào bếp', text: 'Nhận phiếu và bắt đầu chế biến' },
  { to: '/bep/mon-dang-lam', icon: 'pot', title: 'Món đang làm', text: 'Theo dõi các phiếu đang nấu' },
  { to: '/bep/lich-su', icon: 'history', title: 'Lịch sử chế biến', text: 'Các phiếu đã nấu xong' },
  { to: '/bep/tinh-trang-mon', icon: 'utensils', title: 'Tình trạng món', text: 'Báo hết hoặc có lại nguyên liệu' },
];

/**
 * Trang chủ bếp = TỔNG QUAN CA (khác màn "Đơn vào bếp" là bảng phiếu để thao tác):
 * số liệu ca, phiếu cần ưu tiên, món đang hết và lối tắt tới các màn làm việc.
 */
export default function KitchenOverview() {
  const { user } = useAuth();
  const board = useLive(() => getKitchenBoard(), ['orders'], []);
  const dishes = useLive(() => getDishes(), ['menu-status'], []);
  const history = useLive(() => getKitchenHistory({ limit: 100 }).catch(() => null), ['orders'], []);

  const header = (
    <PageHeader
      eyebrow="Nhân viên bếp · Trang chủ"
      title={`Chào ${shortName(user.fullName)}, chúc một ca tốt lành.`}
      description="Tổng quan ca bếp hôm nay: việc cần ưu tiên, món đang hết và lối tắt tới các màn làm việc."
      actions={
        <span className="badge badge--neutral kitchen-open">
          <span className="badge__dot" /> Bếp đang mở · {formatTime(board.data?.now ?? displayNow())}
        </span>
      }
    />
  );

  if (board.status === 'loading' && !board.data) return <div data-testid="kitchen-overview">{header}<LoadingState message="Đang tải tổng quan ca bếp…" chart={false} /></div>;
  if (board.status === 'error' && !board.data) {
    return (
      <div data-testid="kitchen-overview">
        {header}
        <ErrorState bannerText={board.error?.message ?? 'Kết nối tạm thời gián đoạn.'} title="Chưa tải được tổng quan ca bếp" description="Kiểm tra kết nối và thử lại." onRetry={board.reload} />
      </div>
    );
  }

  const { tickets = [], now: nowAt, waitLimitMinutes: limit = 15 } = board.data ?? {};
  const waitOf = (t) => minutesBetween(t.enteredAt, t.readyAt && t.status === 'READY' ? t.readyAt : nowAt);
  const ofStatus = (s) => tickets.filter((t) => t.status === s);
  const pending = tickets.filter((t) => t.status !== 'READY').sort((a, b) => waitOf(b) - waitOf(a));
  const late = pending.filter((t) => waitOf(t) > limit);
  const priority = pending.slice(0, 3);
  const special = tickets.filter((t) => t.note && t.status !== 'READY');
  const soldOut = (dishes.data ?? []).filter((d) => d.status === 'SOLD_OUT');
  const sameDay = (iso) => iso && nowAt && new Date(iso).toDateString() === new Date(nowAt).toDateString();
  const done = history.data ? history.data.filter((h) => sameDay(h.doneAt)) : null;
  const avg = done && done.length ? Math.round(done.filter((h) => h.minutes != null).reduce((s, h) => s + h.minutes, 0) / Math.max(1, done.filter((h) => h.minutes != null).length)) : null;

  return (
    <div data-testid="kitchen-overview">
      {header}
      <div className="dash">
        {late.length ? (
          <Alert tone="warning" icon="alertTriangle" data-testid="overview-late">
            {late.length} phiếu chờ quá {limit} phút. Phiếu lâu nhất: {late[0].code} · {where(late[0])} ({waitOf(late[0])} phút).
          </Alert>
        ) : null}

        <div className="grid-stats">
          <StatCard label="Phiếu đang chờ" icon="clipboard" value={pad2(ofStatus('NEW').length)} note={`${ofStatus('NEW').reduce((s, t) => s + portions(t), 0)} phần chưa bắt đầu`} data-testid="stat-new" />
          <StatCard label="Đang chế biến" icon="pot" value={pad2(ofStatus('PREPARING').length)} note={`${ofStatus('PREPARING').reduce((s, t) => s + portions(t), 0)} phần đang làm`} data-testid="stat-preparing" />
          <StatCard label="Đã xong hôm nay" icon="checkDouble" value={done ? pad2(done.length) : '—'} note={avg != null ? `Trung bình ${avg} phút / phiếu` : 'Chưa có số liệu'} data-testid="stat-done" />
          <StatCard label="Món đang hết" icon="alertTriangle" value={pad2(soldOut.length)} note={soldOut.length ? 'Xem ở Tình trạng món' : 'Tất cả món đang có'} tone={soldOut.length ? 'alert' : undefined} data-testid="stat-soldout" />
        </div>

        <div className="overview-grid">
          <section className="card" aria-label="Cần ưu tiên" data-testid="overview-priority">
            <h2 className="card-title">Cần ưu tiên</h2>
            {priority.length ? (
              <ul className="overview-list">
                {priority.map((t) => (
                  <li key={t.id} className="overview-list__row" data-testid="overview-ticket">
                    <span>
                      <strong>{t.code}</strong> · {where(t)} · {portions(t)} phần
                      {t.note ? <span className="subtle"> · {t.note}</span> : null}
                    </span>
                    <span className="overview-list__meta">
                      <StatusBadge status={t.status} />
                      <span className={waitOf(t) > limit ? undefined : 'subtle'} style={waitOf(t) > limit ? { color: 'var(--color-danger, #9b2c2c)', fontWeight: 600 } : undefined}>{waitOf(t)} phút</span>
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted">Không có phiếu nào đang chờ. Phiếu mới sẽ báo ở đây ngay khi vào bếp.</p>
            )}
            <Link to="/bep/don-vao-bep" className="link-arrow">
              Mở Đơn vào bếp <Icon name="arrowRight" size={14} />
            </Link>
          </section>

          <section className="card" aria-label="Món đang hết" data-testid="overview-soldout">
            <h2 className="card-title">Món đang hết</h2>
            {soldOut.length ? (
              <ul className="overview-list">
                {soldOut.slice(0, 6).map((d) => (
                  <li key={d.id} className="overview-list__row">
                    <span>{d.name}</span>
                    <span className="subtle">Hết món</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted">Tất cả món đang có thể phục vụ.</p>
            )}
            <Link to="/bep/tinh-trang-mon" className="link-arrow">
              Mở Tình trạng món <Icon name="arrowRight" size={14} />
            </Link>
            {special.length ? <p className="subtle" data-testid="overview-special">Có {special.length} phiếu kèm ghi chú đặc biệt, kiểm tra trước khi làm.</p> : null}
          </section>
        </div>

        <section aria-label="Lối tắt" data-testid="overview-shortcuts">
          <h2 className="card-title">Lối tắt</h2>
          <div className="overview-shortcuts">
            {SHORTCUTS.map((s) => (
              <Link key={s.to} to={s.to} className="card overview-shortcut">
                <Icon name={s.icon} size={20} />
                <strong>{s.title}</strong>
                <span className="subtle">{s.text}</span>
              </Link>
            ))}
          </div>
        </section>
        {!isRealApi() ? null : <p className="subtle">Số liệu tự cập nhật khi có phiếu mới.</p>}
      </div>
    </div>
  );
}
