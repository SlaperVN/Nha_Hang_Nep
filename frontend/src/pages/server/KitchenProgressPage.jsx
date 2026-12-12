import { useState } from 'react';
import PageHeader from '../../components/PageHeader.jsx';
import StatusBadge from '../../components/StatusBadge.jsx';
import Icon from '../../components/Icon.jsx';
import { LoadingState, EmptyState } from '../../components/States.jsx';
import Alert from '../../components/Alert.jsx';
import Button from '../../components/Button.jsx';
import { useToast } from '../../components/toastContext.js';
import useLive from '../../hooks/useLive.js';
import { useAuth } from '../../auth/authContext.js';
import { getKitchenBoard } from '../../api/dashboard.js';
import { confirmServed } from '../../api/kitchen.js';
import { formatTime, minutesBetween, pad2 } from '../../utils/format.js';
import { ServerNotices } from './StaffShared.jsx';
import { useReadOnlyStaff } from '../../auth/readOnly.js';

const COLUMNS = [
  { status: 'NEW', title: 'Chờ bếp nhận' },
  { status: 'PREPARING', title: 'Đang chế biến' },
  { status: 'READY', title: 'Sẵn sàng ra món' },
];

/**
 * Tiến độ bếp cho nhân viên phục vụ (ảnh "Tiến độ bếp mới") — theo dữ liệu đơn thật, tự cập nhật.
 * "Đã phục vụ" chỉ bấm được khi món Sẵn sàng (TC-KIT-07); món chưa sẵn sàng bị từ chối (TC-KIT-08).
 */
export default function KitchenProgressPage() {
  const { user } = useAuth();
  const readOnly = useReadOnlyStaff();
  const toast = useToast();
  const res = useLive(() => getKitchenBoard(), ['orders'], []);
  const [busy, setBusy] = useState(null);

  const serve = async (t, item) => {
    setBusy(item.id);
    try {
      await confirmServed(t.orderId, item.id, user);
      toast.show(`Đã phục vụ ${item.qty} ${item.name} · ${t.orderType === 'TAKEAWAY' ? 'Mang đi' : t.tableName ?? `Bàn ${t.table}`}`);
    } catch (e) {
      toast.show(e.message, 'error');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div data-testid="kitchen-progress">
      <PageHeader eyebrow="Nhân viên phục vụ · Tiến độ bếp" title="Tiến độ bếp" description="Theo dõi chế biến theo thời gian thực và xác nhận đã mang món ra bàn." />
      <ServerNotices />
      {res.status === 'loading' && !res.data ? <LoadingState message="Đang tải tiến độ bếp…" chart={false} /> : null}
      {/* Backend v4 cho Phục vụ đọc GET /kitchen/tickets (ĐX-B). Backend cũ (v3) trả 403 -> báo rõ thay vì để trang trống. */}
      {res.status === 'error' ? (
        <Alert
          tone="error"
          title={res.error?.status === 403 ? 'Vai trò Phục vụ chưa được phép xem tiến độ bếp' : 'Chưa tải được tiến độ bếp'}
          data-testid="progress-error"
          action={<Button variant="ghost" icon="refresh" onClick={res.reload}>Thử lại</Button>}
        >
          {res.error?.status === 403
            ? 'Backend đang chạy chỉ cho Đầu bếp và Quản lý đọc danh sách phiếu bếp (GET /kitchen/tickets). Backend v4 đã cho Phục vụ xem (chỉ đọc): hãy chạy backend v4. Trong lúc chờ, theo dõi món đã xong qua chuông thông báo và màn "Quản lý đơn món".'
            : res.error?.message}
        </Alert>
      ) : null}
      {res.data && res.data.tickets.length === 0 ? <EmptyState icon="pot" title="Bếp chưa có phiếu" description="Phiếu mới sẽ hiện tại đây ngay khi khách hoặc nhân viên gửi món." /> : null}
      {res.data && res.data.tickets.length ? (
        <div className="kanban">
          {COLUMNS.map((col) => {
            const list = res.data.tickets.filter((t) => t.status === col.status);
            return (
              <section key={col.status} className={`kanban__col kanban__col--${col.status}`} aria-label={col.title}>
                <header className="kanban__head">
                  <h2>{col.title}</h2>
                  <span className="kanban__count">{pad2(list.length)}</span>
                </header>
                <div className="kanban__list">
                  {list.map((t) => (
                    <article key={t.id} className="ticket" data-testid="progress-ticket" data-order-code={t.code}>
                      <header className="ticket__head">
                        <strong className="ticket__code">{t.code}</strong>
                        <strong>{t.orderType === 'TAKEAWAY' ? (t.customer ? `Mang đi · ${t.customer}` : 'Mang đi') : t.tableName ?? `Bàn ${t.table}`}</strong>
                      </header>
                      <div className="ticket__meta">
                        <span>Vào bếp {formatTime(t.enteredAt)}</span>
                        <span>{t.status === 'READY' ? `Ra món ${formatTime(t.readyAt)}` : `${minutesBetween(t.enteredAt, res.data.now)} phút`}</span>
                      </div>
                      <ul className="ticket__items">
                        {t.items.map((i) => (
                          <li key={i.id} className={i.status === 'CANCELLED' ? 'is-cancelled' : ''} data-testid="progress-item" data-item-id={i.id}>
                            <span className="ticket__qty">{i.qty}×</span>
                            <span className="ticket__name">{i.name}</span>
                            <StatusBadge kind="item" status={i.status} dot={false} data-testid="item-status" />
                            {i.status !== 'CANCELLED' && i.status !== 'SERVED' && !readOnly ? (
                              <button
                                type="button"
                                className="ticket__done"
                                onClick={() => serve(t, i)}
                                disabled={i.status !== 'READY' || busy === i.id}
                                title={i.status === 'READY' ? 'Xác nhận đã mang món ra' : 'Món chưa sẵn sàng'}
                                data-testid="btn-serve-item"
                              >
                                <Icon name="checkDouble" size={12} /> {i.status === 'READY' ? 'Đã phục vụ' : 'Chưa sẵn sàng'}
                              </button>
                            ) : null}
                          </li>
                        ))}
                      </ul>
                    </article>
                  ))}
                  {list.length === 0 ? <p className="kanban__empty">Không có phiếu.</p> : null}
                </div>
              </section>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
