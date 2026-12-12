import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import PageHeader from '../../components/PageHeader.jsx';
import StatusBadge from '../../components/StatusBadge.jsx';
import Alert from '../../components/Alert.jsx';
import Button from '../../components/Button.jsx';
import Icon from '../../components/Icon.jsx';
import { LoadingState, EmptyState } from '../../components/States.jsx';
import { useToast } from '../../components/toastContext.js';
import { getKitchenBoard } from '../../api/dashboard.js';
import { markTicketReady, changeItemStatus, notify } from '../../api/kitchen.js';
import { subscribe } from '../../api/realtime.js';
import { isRealApi } from '../../api/apiMode.js';
import { useAuth } from '../../auth/authContext.js';
import { formatTime, minutesBetween } from '../../utils/format.js';

const REFRESH_MS = 15000;
const where = (t) => (t.orderType === 'TAKEAWAY' ? (t.customer ? `Mang đi · ${t.customer}` : 'Mang đi') : t.tableName ?? `Bàn ${t.table}`);

/**
 * Chi tiết một đơn trong bếp (y kiến 12/12): đầu bếp chọn 1 hóa đơn từ danh sách đơn của từng bàn, thấy từng món cần nấu,
 * chọn món để nấu, nấu xong báo phục vụ mang đi. Có nút "Đã nấu xong hết" và "Gọi phục vụ báo món sẵn sàng".
 */
export default function KitchenOrderPage() {
  const { orderId } = useParams();
  const { user } = useAuth();
  const toast = useToast();
  const [board, setBoard] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');

  const load = useCallback(async () => {
    try {
      setBoard(await getKitchenBoard());
      setError('');
    } catch (e) {
      setError(e.message);
    }
  }, []);
  useEffect(() => {
    load();
    const off = subscribe(['orders', 'menu-status'], load);
    const id = isRealApi() ? setInterval(() => document.visibilityState === 'visible' && load(), REFRESH_MS) : null;
    return () => {
      off();
      if (id) clearInterval(id);
    };
  }, [load]);

  const tickets = (board?.tickets ?? []).filter((t) => String(t.orderId) === String(orderId));
  const head = tickets[0];
  const items = tickets.flatMap((t) => t.items.map((i) => ({ ...i, batch: t.batch })));
  const live = items.filter((i) => i.status !== 'CANCELLED');
  const cookingNow = live.some((i) => i.status === 'COOKING');
  const waiting = live.filter((i) => i.status === 'NEW').length;
  const ready = live.filter((i) => i.status === 'READY' || i.status === 'SERVED').length;
  const unfinished = live.filter((i) => i.status === 'NEW' || i.status === 'COOKING');

  const run = async (key, fn, okMessage) => {
    setBusy(key);
    try {
      await fn();
      if (okMessage) toast.show(okMessage);
    } catch (e) {
      toast.show(e.message, 'error');
    } finally {
      await load();
      setBusy('');
    }
  };

  const callWaiter = () =>
    run('call', async () => notify('SERVER', `${head.code} · ${where(head)}: bếp đã có món sẵn sàng, mời phục vụ ra nhận.`, { orderId: head.orderId }), 'Đã gọi nhân viên phục vụ ra nhận món');
  const finishAll = () =>
    run(
      'all',
      async () => {
        // Món chưa nấu: cho qua bước "Đang nấu" trước (không bỏ bước), rồi báo xong cả đơn.
        for (const i of live.filter((x) => x.status === 'NEW')) await changeItemStatus(head.orderId, i.id, 'COOKING', user);
        const batches = [...new Set(tickets.map((t) => t.batch))];
        for (const b of batches) await markTicketReady(head.orderId, b, user);
      },
      `${head.code} đã nấu xong hết · Đã thông báo nhân viên phục vụ`,
    );

  return (
    <div data-testid="kitchen-order-page">
      <Link to="/bep/don-vao-bep" className="link-arrow" data-testid="link-back">
        <Icon name="arrowLeft" size={14} /> Về danh sách đơn vào bếp
      </Link>
      <PageHeader
        eyebrow="Nhân viên bếp · Chi tiết đơn"
        title={head ? `${head.code} · ${where(head)}` : 'Chi tiết đơn'}
        description={head ? `Vào bếp ${formatTime(head.enteredAt)} · đã chờ ${minutesBetween(head.enteredAt, board.now)} phút · ${live.length} món` : undefined}
      />
      {!board && !error ? <LoadingState message="Đang tải đơn…" chart={false} /> : null}
      {error ? <Alert tone="error">{error}</Alert> : null}
      {board && !head ? (
        <EmptyState
          icon="pot"
          title="Đơn này không còn trong bếp"
          description="Đơn đã xong, đã hủy hoặc chưa được gửi xuống bếp. Quay lại danh sách để chọn đơn khác."
          actionLabel="Về danh sách đơn vào bếp"
          actionTo="/bep/don-vao-bep"
        />
      ) : null}
      {head ? (
        <>
          {head.alert ? (
            <Alert tone="warning" icon="alertTriangle" data-testid="cancel-alert">
              {head.alert}
            </Alert>
          ) : null}
          {head.note ? (
            <Alert tone={head.allergy ? 'warning' : 'info'} title={head.allergy ? 'Dị ứng / yêu cầu đặc biệt' : 'Ghi chú của khách'} data-testid="order-note">
              {head.note}
            </Alert>
          ) : null}
          <p className="subtle" data-testid="order-progress">
            {waiting} món chờ nấu · {cookingNow ? '1 món đang nấu · ' : ''}
            {ready} món đã xong. Chọn món cần nấu; nấu xong bấm "Xong" để báo phục vụ mang món đó ra.
          </p>
          <ul className="kitchen-items" data-testid="kitchen-items">
            {live.map((i) => (
              <li key={i.id} className={`kitchen-item kitchen-item--${i.status.toLowerCase()}`} data-testid="kitchen-item" data-item-id={i.id}>
                <span className="kitchen-item__qty">{i.qty}×</span>
                <span className="kitchen-item__name">
                  <strong>{i.name}</strong>
                  {i.note ? <span className="subtle">Ghi chú: {i.note}</span> : null}
                </span>
                <StatusBadge kind="item" status={i.status} data-testid="kitchen-item-status" />
                {i.status === 'NEW' ? (
                  <Button
                    icon="play"
                    onClick={() => run(`s${i.id}`, () => changeItemStatus(head.orderId, i.id, 'COOKING', user), `Bắt đầu làm ${i.name}`)}
                    loading={busy === `s${i.id}`}
                    disabled={Boolean(busy) || cookingNow}
                    title={cookingNow ? 'Xong món đang nấu trước khi nhận món này' : undefined}
                    data-testid="btn-kitchen-item-start"
                  >
                    Nấu món này
                  </Button>
                ) : null}
                {i.status === 'COOKING' ? (
                  <Button
                    icon="check"
                    onClick={() => run(`d${i.id}`, () => changeItemStatus(head.orderId, i.id, 'READY', user), `${i.name} đã xong · Đã báo phục vụ mang ra`)}
                    loading={busy === `d${i.id}`}
                    disabled={Boolean(busy)}
                    data-testid="btn-kitchen-item-done"
                  >
                    Xong món này
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
          <div className="kitchen-order-actions">
            <Button icon="checkDouble" onClick={finishAll} loading={busy === 'all'} disabled={Boolean(busy) || !unfinished.length} data-testid="btn-finish-all">
              Đã nấu xong hết
            </Button>
            <Button variant="secondary" icon="bell" onClick={callWaiter} loading={busy === 'call'} disabled={Boolean(busy) || !ready} data-testid="btn-call-waiter">
              Gọi phục vụ báo món sẵn sàng
            </Button>
          </div>
          {!ready ? <p className="subtle">Nút "Gọi phục vụ" dùng được khi đã có ít nhất một món nấu xong.</p> : null}
        </>
      ) : null}
    </div>
  );
}
