import { Link } from 'react-router-dom';
import PageHeader, { SectionHeader } from '../../components/PageHeader.jsx';
import StatCard from '../../components/StatCard.jsx';
import StatusBadge from '../../components/StatusBadge.jsx';
import DataTable from '../../components/DataTable.jsx';
import Button from '../../components/Button.jsx';
import Icon from '../../components/Icon.jsx';
import { LoadingState, EmptyState, ErrorState } from '../../components/States.jsx';
import useAsync from '../../hooks/useAsync.js';
import { getServerHome } from '../../api/dashboard.js';
import { useAuth } from '../../auth/authContext.js';
import { formatDateTime, formatMoney, formatTime, formatDate, pad2, shortName } from '../../utils/format.js';
import useShift from '../../hooks/useShift.js';
import { displayNow } from '../../api/shiftInfo.js';
import { useReadOnlyStaff } from '../../auth/readOnly.js';

/** Trang chủ Nhân viên phục vụ (ảnh "Tổng quan phục vụ mới"). */
export default function ServerHome() {
  const { user } = useAuth();
  const readOnly = useReadOnlyStaff();
  const shift = useShift();
  const { status, data, reload } = useAsync(getServerHome, { isEmpty: (d) => d.orders.length === 0 && d.bookings.length === 0 });

  return (
    <div data-testid="server-home">
      <PageHeader
        eyebrow="Nhân viên phục vụ · Trang chủ"
        title={`Chào ${shortName(user.fullName)}, chúc một ca tốt lành.`}
        description={`${data?.area ?? 'Khu vực A & B'} · ${shift.name} ${shift.start}–${shift.end} · ${formatDate(shift.date)} · Cập nhật lúc ${formatTime(
          data?.updatedAt ?? displayNow(),
        )}`}
        actions={
          readOnly ? null : (
            <Button icon="plus" size="lg" to="/phuc-vu/don-mon/tao" data-testid="btn-create-order">
              Đặt món hộ khách
            </Button>
          )
        }
      />
      {status === 'loading' ? <LoadingState message="Đang tải tổng quan phục vụ…" cards={5} chart={false} /> : null}
      {status === 'error' ? (
        <ErrorState
          bannerText="Kết nối tạm thời gián đoạn. Chưa thể tải đơn và đặt bàn."
          title="Chưa tải được tổng quan phục vụ"
          onRetry={reload}
        />
      ) : null}
      {status === 'empty' ? (
        <EmptyState
          eyebrow="Nhân viên phục vụ"
          icon="serving"
          title="Chưa có đơn phục vụ"
          description="Khu vực của bạn chưa có đơn tại bàn. Tạo đơn mới khi khách sẵn sàng gọi món."
          actionLabel="Tạo đơn mới"
          actionTo="/phuc-vu/don-mon/tao"
        />
      ) : null}
      {status === 'success' ? <ServerDashboard data={data} /> : null}
    </div>
  );
}

function ServerDashboard({ data }) {
  const s = data.stats;
  return (
    <div className="dash">
      <div className="grid-stats" style={{ '--cols': 5 }}>
        <StatCard label="Đặt bàn hôm nay" icon="calendar" value={pad2(s.bookingsToday)} note={s.bookingsNote} />
        <StatCard label="Đơn mới" icon="clipboard" value={pad2(s.ordersNew)} note={s.ordersNewNote} />
        <StatCard label="Đang chế biến" icon="pot" value={pad2(s.ordersPreparing)} note={s.ordersPreparingNote} />
        <StatCard label="Sẵn sàng" icon="checkDouble" value={pad2(s.ordersReady)} note={s.ordersReadyNote} />
        <StatCard label="Chưa thanh toán" icon="wallet" value={pad2(s.unpaid)} note={`Tổng ${formatMoney(s.unpaidAmount)} chưa thu`} />
      </div>

      {data.readyNotice ? (
        <div className="alert alert--success alert--flat ready-notice" role="status">
          <Icon name="bellRing" size={18} className="alert__icon" />
          <div className="alert__body">
            Bàn {data.readyNotice.table} · {data.readyNotice.orderCode} có {data.readyNotice.portions} phần đã sẵn sàng. Vui lòng nhận
            món tại quầy bếp.
          </div>
          <Link to="/phuc-vu/tien-do-bep" className="link-arrow">
            Xem tiến độ bếp <Icon name="arrowRight" size={14} />
          </Link>
        </div>
      ) : null}

      <div className="dash__split">
        <section>
          <SectionHeader
            title="Đặt bàn hôm nay"
            action={
              <Link to="/phuc-vu/dat-ban" className="link-arrow">
                Quản lý đặt bàn <Icon name="arrowRight" size={14} />
              </Link>
            }
          />
          <DataTable
            caption="Đặt bàn hôm nay"
            columns={[
              {
                key: 'customer',
                header: 'Mã / Khách hàng',
                render: (r) => (
                  <>
                    <strong>{r.customer}</strong>
                    <span className="cell-sub">{r.id}</span>
                  </>
                ),
              },
              { key: 'at', header: 'Lịch hẹn', render: (r) => formatDateTime(r.at) },
              { key: 'table', header: 'Bàn / Khách', render: (r) => `${r.table} · ${r.guests} khách` },
              { key: 'status', header: 'Trạng thái', render: (r) => <StatusBadge kind="booking" status={r.status} /> },
              {
                key: 'action',
                header: 'Thao tác',
                render: (r) => (
                  <Link to="/phuc-vu/dat-ban" className="link-arrow">
                    {r.status === 'BOOKED' ? 'Nhận bàn' : 'Chi tiết'} <Icon name="arrowRight" size={14} />
                  </Link>
                ),
              },
            ]}
            rows={data.bookings}
            empty="Chưa có đặt bàn hôm nay."
            footer={<span>{data.bookingsFooter}</span>}
          />
        </section>
        <section>
          <SectionHeader
            title="Nhịp gian bếp"
            action={
              <Link to="/phuc-vu/tien-do-bep" className="link-arrow">
                Chi tiết <Icon name="arrowRight" size={14} />
              </Link>
            }
          />
          <ul className="card timeline">
            {data.kitchenPulse.map((p) => (
              <li key={p.id} className={`timeline__item timeline__item--plain ${p.tone ? `timeline__item--${p.tone}` : ''}`}>
                <div>
                  <p className="timeline__time">{formatTime(p.time)}</p>
                  <p className="timeline__title">{p.title}</p>
                  <p className="timeline__text">{p.text}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <div className="dash__split">
        <section>
          <SectionHeader
            title="Đơn món đang phục vụ"
            action={
              <Link to="/phuc-vu/don-mon" className="link-arrow">
                Quản lý đơn món <Icon name="arrowRight" size={14} />
              </Link>
            }
          />
          <DataTable
            caption="Đơn món đang phục vụ"
            columns={[
              {
                key: 'code',
                header: 'Đơn / Bàn',
                render: (r) => (
                  <strong>
                    <span data-testid="order-code">{r.code}</span> · {r.table}
                  </strong>
                ),
              },
              {
                key: 'items',
                header: 'Món / Số lượng',
                render: (r) => (
                  <span className="cell-lines">
                    {r.items.map((i) => (
                      <span key={i}>{i}</span>
                    ))}
                  </span>
                ),
              },
              { key: 'at', header: 'Giờ', render: (r) => formatTime(r.at) },
              {
                key: 'status',
                header: 'Trạng thái',
                render: (r) => <StatusBadge kind="order" status={r.status} data-testid="order-status" />,
              },
              {
                key: 'action',
                header: 'Thao tác',
                render: () => (
                  <Link to="/phuc-vu/don-mon" className="link-arrow">
                    Xem đơn <Icon name="arrowRight" size={14} />
                  </Link>
                ),
              },
            ]}
            rows={data.orders}
            empty="Chưa có đơn đang phục vụ."
            footer={<span>{data.ordersFooter}</span>}
          />
        </section>
        <section>
          <SectionHeader
            title="Thanh toán"
            action={
              <Link to="/phuc-vu/thanh-toan" className="link-arrow">
                Quản lý <Icon name="arrowRight" size={14} />
              </Link>
            }
          />
          <div className="card pay-card">
            <div className="row-between">
              <span className="muted">Chưa thanh toán · {data.payment.unpaidCount} đơn</span>
              <StatusBadge kind="payment" status="UNPAID" label="Chưa thu" />
            </div>
            <p className="pay-card__amount">{formatMoney(data.payment.unpaidAmount)}</p>
            {data.payment.highlight ? (
              <div className="pay-card__row">
                <div>
                  <strong>
                    {data.payment.highlight.code} · {data.payment.highlight.table ? `Bàn ${data.payment.highlight.table}` : 'Mang đi'}
                  </strong>
                  <p className="subtle">{data.payment.highlight.note}</p>
                </div>
                <strong>{formatMoney(data.payment.highlight.amount)}</strong>
              </div>
            ) : null}
            <Button variant="secondary" to="/phuc-vu/thanh-toan">
              Xem chi tiết thanh toán
            </Button>
            <div className="pay-card__row pay-card__row--top">
              <span className="muted">Đã thu · {data.payment.paidCount} giao dịch</span>
              <strong>{formatMoney(data.payment.paidAmount)}</strong>
            </div>
            <p className="subtle">Món sẵn sàng hay đã phục vụ không đồng nghĩa với đã thanh toán. Kiểm tra số tiền trước khi xác nhận.</p>
          </div>
        </section>
      </div>
    </div>
  );
}
