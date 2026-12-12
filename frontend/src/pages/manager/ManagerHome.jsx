import { Link } from 'react-router-dom';
import PageHeader, { SectionHeader } from '../../components/PageHeader.jsx';
import StatCard from '../../components/StatCard.jsx';
import StatusBadge from '../../components/StatusBadge.jsx';
import DataTable from '../../components/DataTable.jsx';
import BarChart from '../../components/BarChart.jsx';
import Icon from '../../components/Icon.jsx';
import Button from '../../components/Button.jsx';
import { LoadingState, EmptyState, ErrorState } from '../../components/States.jsx';
import useAsync from '../../hooks/useAsync.js';
import { getManagerHome } from '../../api/dashboard.js';
import { useAuth } from '../../auth/authContext.js';
import { formatMoney, formatTime, formatDate, pad2, shortName } from '../../utils/format.js';
import { TABLE_STATUS } from '../../utils/status.js';
import { displayNow } from '../../api/shiftInfo.js';
import { isRealApi } from '../../api/apiMode.js';

/** Trang chủ Quản lý (ảnh "Trang chủ quản lý"). */
export default function ManagerHome() {
  const { user } = useAuth();
  const { status, data, reload } = useAsync(getManagerHome);

  return (
    <div data-testid="manager-home">
      <PageHeader
        eyebrow="Quản lý · Trang chủ"
        title={`Chào ${shortName(user.fullName)}, chúc một ca tốt lành.`}
        description={`Tổng quan hoạt động nhà hàng hôm nay · ${isRealApi() ? "Dữ liệu hệ thống" : "Chi nhánh Vườn Gạo"} · Cập nhật ${formatTime(data?.updatedAt ?? displayNow())}`}
        actions={
          <Button variant="secondary" icon="calendar" size="lg">
            {formatDate(data?.updatedAt ?? displayNow())}
          </Button>
        }
      />

      {status === 'loading' ? <LoadingState message="Đang tải tổng quan nhà hàng. Bạn vui lòng chờ trong giây lát…" /> : null}
      {status === 'error' ? (
        <ErrorState
          bannerText="Kết nối tạm thời gián đoạn. Chưa thể tải tổng quan nhà hàng."
          title="Chưa tải được tổng quan"
          description="Kiểm tra kết nối và thử lại. Số liệu đã ghi nhận vẫn được giữ nguyên."
          onRetry={reload}
        />
      ) : null}
      {status === 'empty' ? (
        <EmptyState
          eyebrow="Quản lý"
          icon="chart"
          title="Chưa có hoạt động hôm nay"
          description="Chưa ghi nhận đơn hàng hoặc doanh thu trong ngày đã chọn. Bạn có thể xem ngày khác."
          actionLabel="Chọn ngày khác"
        />
      ) : null}
      {status === 'success' ? <ManagerDashboard data={data} /> : null}
    </div>
  );
}

function ManagerDashboard({ data }) {
  const s = data.stats;
  const totalTables = data.tableStatus.reduce((sum, t) => sum + t.count, 0);
  return (
    <div className="dash">
      <div className="grid-stats">
        <StatCard label="Doanh thu đã thu" icon="wallet" value={formatMoney(s.revenue)} note={`${s.paidOrders} đơn đã thanh toán · Gồm phí dịch vụ và VAT`} />
        <StatCard label="Đơn hàng hôm nay" icon="receipt" value={s.ordersToday} note={`${s.ordersCompleted} hoàn tất · ${s.ordersInProgress} đang xử lý`} />
        <StatCard
          label="Bàn đang phục vụ"
          icon="grid"
          value={`${pad2(s.tablesServing)} / ${s.tablesTotal}`}
          note={`${Math.round((s.tablesServing / s.tablesTotal) * 100)}% công suất · ${s.guestsAtTables} khách tại bàn`}
        />
        <StatCard label="Khách đã đón" icon="users" value={s.guestsToday} note={`Trong ngày · Tính đến ${formatTime(data.updatedAt)}`} />
      </div>

      <div className="dash__split">
        <section className="card dash__chart">
          <div className="row-between">
            <div>
              <h2 className="card-title">Nhịp nhà hàng hôm nay</h2>
              <p className="muted dash__chart-sub">Doanh thu đã thu theo khung giờ · Triệu đồng</p>
            </div>
            <Link to="/quan-ly/bao-cao" className="link-arrow">
              Báo cáo chi tiết <Icon name="arrowRight" size={14} />
            </Link>
          </div>
          <BarChart
            data={data.revenueByHour}
            max={6}
            ticks={[0, 3, 6]}
            valueFormat={(v) => v.toFixed(1).replace('.', ',')}
            label="Biểu đồ doanh thu theo khung giờ"
          />
          <div className="dash__chart-foot">
            <span>
              Tại bàn <strong>{formatMoney(data.revenueByType.dineIn)}</strong>
            </span>
            <span className="muted">Mang đi · {formatMoney(data.revenueByType.takeaway)}</span>
          </div>
        </section>

        <section className="card">
          <div className="row-between">
            <h2 className="card-title">Tình trạng bàn</h2>
            <Link to="/quan-ly/ban" className="link-arrow">
              Chi tiết <Icon name="arrowRight" size={14} />
            </Link>
          </div>
          <div className="table-bar" aria-hidden="true">
            {data.tableStatus.map((t) => (
              <span
                key={t.status}
                className={`table-bar__seg table-bar__seg--${t.status}`}
                style={{ flexGrow: t.count }}
              />
            ))}
          </div>
          <ul className="legend">
            {data.tableStatus.map((t) => (
              <li key={t.status}>
                <span className={`legend__dot table-dot--${t.status}`} aria-hidden="true" />
                <span className="legend__label">{TABLE_STATUS[t.status].label}</span>
                <strong>{pad2(t.count)} bàn</strong>
              </li>
            ))}
          </ul>
          <p className="subtle">Tổng {totalTables} bàn · Khu vực A & B</p>
          <div className="note-box">
            <Icon name="clock" size={16} /> {data.tableNote}
          </div>
        </section>
      </div>

      <div className="dash__split">
        <section>
          <SectionHeader
            title="Đơn hàng gần đây"
            action={
              <Link to="/quan-ly/don-hang" className="link-arrow">
                Quản lý đơn hàng <Icon name="arrowRight" size={14} />
              </Link>
            }
          />
          <DataTable
            caption="Đơn hàng gần đây"
            columns={[
              { key: 'code', header: 'Đơn', render: (r) => <strong data-testid="order-code">{r.code}</strong> },
              { key: 'table', header: 'Bàn' },
              { key: 'createdAt', header: 'Giờ tạo', render: (r) => formatTime(r.createdAt) },
              { key: 'total', header: 'Giá trị', render: (r) => formatMoney(r.total) },
              {
                key: 'status',
                header: 'Trạng thái',
                render: (r) => <StatusBadge kind="order" status={r.status} data-testid="order-status" />,
              },
            ]}
            rows={data.recentOrders}
            empty="Chưa có đơn hàng trong ca."
            footer={<span>{data.recentOrdersNote}</span>}
          />
        </section>

        <section>
          <SectionHeader title="Cần lưu ý trong ca" />
          <ul className="card timeline">
            {data.attention.map((n) => (
              <li key={n.id} className={`timeline__item ${n.tone ? `timeline__item--${n.tone}` : ''}`}>
                <Icon name={n.icon} size={18} className="timeline__icon" />
                <div>
                  <p className="timeline__time">{formatTime(n.time)}</p>
                  <p className="timeline__title">{n.title}</p>
                  <p className="timeline__text">{n.text}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section>
        <SectionHeader title="Quản lý nhanh" />
        <div className="quick-links">
          {[
            { to: '/quan-ly/thuc-don', icon: 'utensils', label: 'Thực đơn & giá món' },
            { to: '/quan-ly/ban', icon: 'calendar', label: 'Bàn & đặt chỗ' },
            { to: '/quan-ly/nhan-su', icon: 'users', label: 'Nhân sự & ca làm' },
            { to: '/quan-ly/bao-cao', icon: 'chart', label: 'Báo cáo doanh thu' },
          ].map((q) => (
            <Link key={q.to} to={q.to} className="quick-link">
              <Icon name={q.icon} size={18} className="quick-link__icon" />
              <span>{q.label}</span>
              <Icon name="arrowUpRight" size={16} />
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
