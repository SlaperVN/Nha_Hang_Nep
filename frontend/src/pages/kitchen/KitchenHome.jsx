import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import PageHeader from '../../components/PageHeader.jsx';
import StatCard from '../../components/StatCard.jsx';
import StatusBadge from '../../components/StatusBadge.jsx';
import Alert from '../../components/Alert.jsx';
import Chips from '../../components/Chips.jsx';
import Button from '../../components/Button.jsx';
import Icon from '../../components/Icon.jsx';
import { LoadingState, EmptyState, ErrorState } from '../../components/States.jsx';
import useAsync from '../../hooks/useAsync.js';
import { useToast } from '../../components/toastContext.js';
import { getKitchenBoard } from '../../api/dashboard.js';
import { startTicket, markTicketReady, changeItemStatus, notify, getPrinter } from '../../api/kitchen.js';
import { subscribe } from '../../api/realtime.js';
import { isRealApi } from '../../api/apiMode.js';
import { displayNow } from '../../api/shiftInfo.js';
import { useAuth } from '../../auth/authContext.js';
import { formatTime, minutesBetween, pad2, shortName } from '../../utils/format.js';
import { playChime } from '../../utils/sound.js';
import PrintDialog from './PrintDialog.jsx';
import { Link } from 'react-router-dom';

const COLUMNS = [
  { status: 'NEW', title: 'Đơn mới', hint: 'Nhận phiếu để bắt đầu chế biến' },
  { status: 'PREPARING', title: 'Đang chế biến', hint: 'Đơn chờ lâu hiển thị trước' },
  { status: 'READY', title: 'Sẵn sàng ra món', hint: 'Đã thông báo đến nhân viên phục vụ' },
];

const KITCHEN_REFRESH_MS = 15000;

const portions = (t) => t.items.filter((i) => i.status !== 'CANCELLED').reduce((s, i) => s + i.qty, 0);
const where = (t) => (t.orderType === 'TAKEAWAY' ? (t.customer ? `Mang đi · ${t.customer}` : 'Mang đi') : t.tableName ?? `Bàn ${t.table}`);

/** Bảng bếp (ảnh "Trang chủ nhân viên bếp") — chạy theo kho đơn mô phỏng, tự cập nhật thời gian thực. */
/** only: chỉ hiện các cột trạng thái này (màn "Món đang làm" = ['PREPARING']); bỏ trống = cả 3 cột. */
export default function KitchenHome({ eyebrow = 'Nhân viên bếp · Trang chủ', title, only }) {
  const { user } = useAuth();
  const { status, data, error, reload } = useAsync(getKitchenBoard, { isEmpty: (d) => d.tickets.length === 0 });
  // Backend thật trả lỗi có nghĩa (403 không đủ quyền, 401 hết phiên…): hiện đúng thông điệp; chỉ mất mạng mới dùng câu chung.
  const realError = error && error.status && error.code !== 'NETWORK_ERROR' ? error.message : null;
  // Đang trống (chưa có bảng phiếu): vẫn nghe phiếu mới (socket kitchen:newTicket -> 'orders') và, ở chế độ thật, làm mới định kỳ.
  useEffect(() => {
    if (status !== 'empty') return undefined;
    // Kiểm tra lặng (không hiện "đang tải"): có phiếu thì mới dựng lại bảng.
    const check = () =>
      getKitchenBoard()
        .then((d) => d.tickets.length && reload())
        .catch(() => {});
    const off = subscribe(['orders'], check);
    // Bịt kẽ hở: phiếu mới (hoặc sự kiện) đến giữa lần tải "trống" và lúc bắt đầu nghe sẽ bị lỡ -> kiểm lại một lần ngay khi nghe.
    check();
    const id = isRealApi() ? setInterval(() => (typeof document === 'undefined' || document.visibilityState === 'visible') && check(), KITCHEN_REFRESH_MS) : null;
    return () => {
      off();
      if (id) clearInterval(id);
    };
  }, [status, reload]);

  return (
    <div data-testid="kitchen-home">
      <PageHeader
        eyebrow={eyebrow}
        title={title ?? `Chào ${shortName(user.fullName)}, chúc một ca tốt lành.`}
        description={`${isRealApi() ? 'Gian bếp hôm nay' : 'Gian bếp ca tối'} · Ưu tiên đơn vào trước và các yêu cầu ăn uống đặc biệt.`}
        actions={
          <span className="badge badge--neutral kitchen-open">
            <span className="badge__dot" /> Bếp đang mở · {formatTime(data?.now ?? displayNow())}
          </span>
        }
      />
      {status === 'loading' ? <LoadingState message="Đang tải danh sách đơn vào bếp…" chart={false} /> : null}
      {status === 'error' ? (
        <ErrorState
          bannerText={realError ?? 'Kết nối tạm thời gián đoạn. Chưa thể tải danh sách đơn mới.'}
          title="Chưa tải được đơn vào bếp"
          description="Kiểm tra kết nối và thử lại. Các đơn đã nhận trước đó vẫn được giữ nguyên; không cần tạo lại đơn."
          note="Liên hệ quản lý nếu lỗi tiếp tục."
          onRetry={reload}
        />
      ) : null}
      {status === 'empty' ? (
        <EmptyState
          eyebrow="Nhân viên bếp"
          icon="pot"
          title="Đã xử lý hết đơn trong bếp"
          description="Không có phiếu đang chờ. Đơn mới sẽ xuất hiện tại khu vực Đơn vào bếp."
          actionLabel="Làm mới danh sách"
          actionIcon="refresh"
          onAction={reload}
        />
      ) : null}
      {status === 'success' ? <KitchenBoard initial={data} actor={user} only={only} /> : null}
    </div>
  );
}

function KitchenBoard({ initial, actor, only }) {
  const columns = only ? COLUMNS.filter((c) => only.includes(c.status)) : COLUMNS;
  const toast = useToast();
  const [board, setBoard] = useState(initial);
  const [filter, setFilter] = useState('all');
  const [busyId, setBusyId] = useState(null);
  const [printing, setPrinting] = useState(null);
  const [printer, setPrinter] = useState(getPrinter());
  const [incoming, setIncoming] = useState({ count: 0, last: null });
  const known = useRef(new Set(initial.tickets.map((t) => t.id)));

  // Thời gian thực: tải lại khi kho đơn / thực đơn / máy in đổi; phiếu mới -> thông báo + âm báo (TC-KIT-01).
  const refresh = useCallback(async () => {
    const next = await getKitchenBoard();
    const fresh = next.tickets.filter((t) => !known.current.has(t.id) && t.status === 'NEW');
    next.tickets.forEach((t) => known.current.add(t.id));
    if (fresh.length) {
      playChime();
      setIncoming((s) => ({ count: s.count + fresh.length, last: fresh[0] }));
    }
    setBoard(next);
    setPrinter(getPrinter());
  }, []);

  useEffect(() => subscribe(['orders', 'menu-status', 'printer'], refresh), [refresh]);
  // Backend thật: đầu bếp khác đổi món (DANG_NAU) không có sự kiện socket -> làm mới mỗi 15 giây khi tab đang mở.
  useEffect(() => {
    if (!isRealApi()) return undefined;
    const id = setInterval(() => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') refresh().catch(() => {});
    }, KITCHEN_REFRESH_MS);
    return () => clearInterval(id);
  }, [refresh]);

  const { tickets, now: nowAt, waitLimitMinutes: limit } = board;
  const waitOf = (t) => minutesBetween(t.enteredAt, t.readyAt && t.status === 'READY' ? t.readyAt : nowAt);
  const isLate = (t) => t.status !== 'READY' && waitOf(t) > limit;

  const filtered = tickets.filter((t) => filter === 'all' || t.orderType === filter);
  const byStatus = (s) => filtered.filter((t) => t.status === s).sort((a, b) => waitOf(b) - waitOf(a));
  const pending = tickets.filter((t) => t.status !== 'READY');
  const longest = useMemo(
    () => pending.reduce((max, t) => (!max || waitOf(t) > waitOf(max) ? t : max), null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tickets],
  );

  const run = async (t, fn, okMessage) => {
    setBusyId(t.id);
    try {
      await fn();
      if (okMessage) toast.show(okMessage);
    } catch (e) {
      toast.show(e.message, 'error');
      await refresh();
    } finally {
      setBusyId(null);
    }
  };

  const count = (type) => tickets.filter((t) => type === 'all' || t.orderType === type).length;
  const ofStatus = (s) => tickets.filter((t) => t.status === s);

  return (
    <div className="dash">
      {incoming.last ? (
        <div className="alert alert--success alert--flat new-ticket" role="status" data-testid="new-ticket-alert" data-count={incoming.count}>
          <Icon name="bellRing" size={18} className="alert__icon" />
          <div className="alert__body">
            <strong>Phiếu mới: {incoming.last.code}</strong> · {where(incoming.last)} · {portions(incoming.last)} phần
            {incoming.count > 1 ? <span className="subtle"> · {incoming.count} phiếu mới trong ca</span> : null}
          </div>
          <button type="button" className="link-arrow" onClick={() => setIncoming((s) => ({ ...s, last: null }))}>
            Đã xem
          </button>
        </div>
      ) : null}

      <div className="grid-stats">
        <StatCard label="Đơn mới" icon="clipboard" value={pad2(ofStatus('NEW').length)} note={`${ofStatus('NEW').reduce((s, t) => s + portions(t), 0)} phần chờ bắt đầu`} />
        <StatCard label="Đang chế biến" icon="pot" value={pad2(ofStatus('PREPARING').length)} note={`${ofStatus('PREPARING').reduce((s, t) => s + portions(t), 0)} phần đang làm`} />
        <StatCard label="Sẵn sàng" icon="checkDouble" value={pad2(ofStatus('READY').length)} note={`${ofStatus('READY').reduce((s, t) => s + portions(t), 0)} phần chờ phục vụ nhận`} />
        <StatCard
          label="Chờ lâu nhất"
          icon="clock"
          value={longest ? `${waitOf(longest)} phút` : '—'}
          note={longest ? `Đơn ${longest.code} · ${where(longest)}` : 'Không có đơn chờ'}
          tone={longest && isLate(longest) ? 'alert' : undefined}
        />
      </div>

      {longest && isLate(longest) ? (
        <Alert tone="warning" icon="alertTriangle" action={<a className="link-arrow" href={`#ticket-${longest.id}`}>Xem phiếu <Icon name="arrowRight" size={14} /></a>}>
          Ưu tiên {longest.code} · {where(longest)} chờ {waitOf(longest)} phút (quá {limit} phút).
          {longest.note ? ` Ghi chú: ${longest.note.replace(/\.$/, '').toLowerCase()}.` : ''}
        </Alert>
      ) : null}

      <div className="row-between wrap">
        <Chips
          value={filter}
          onChange={setFilter}
          label="Lọc theo loại đơn"
          options={[
            { value: 'all', label: 'Tất cả', count: count('all') },
            { value: 'DINE_IN', label: 'Tại bàn', count: count('DINE_IN') },
            { value: 'TAKEAWAY', label: 'Mang đi', count: count('TAKEAWAY') },
          ]}
        />
        <div className="row wrap">
          <span className={`badge ${printer.status === 'READY' ? 'badge--neutral' : 'badge--danger'}`} data-testid="printer-status">
            <Icon name="printer" size={12} /> Máy in: {printer.status === 'READY' ? 'Sẵn sàng' : `Lỗi${printer.reason ? ` · ${printer.reason}` : ''}`}
          </span>
          <span className="subtle">Cập nhật {formatTime(nowAt)}</span>
          <Button variant="secondary" icon="refresh" onClick={refresh}>
            Làm mới
          </Button>
        </div>
      </div>

      <div className="kanban">
        {columns.map((col) => {
          const list = byStatus(col.status);
          return (
            <section key={col.status} className={`kanban__col kanban__col--${col.status}`} aria-label={col.title}>
              <header className="kanban__head">
                <h2>{col.title}</h2>
                <span className="kanban__count">{pad2(list.length)}</span>
              </header>
              <p className="kanban__hint">{col.hint}</p>
              <div className="kanban__list">
                {list.map((t) => (
                  <Ticket
                    key={t.id}
                    ticket={t}
                    wait={waitOf(t)}
                    late={isLate(t)}
                    limit={limit}
                    busy={busyId === t.id}
                    onStart={() => run(t, () => startTicket(t.orderId, t.batch, actor), `Đã bắt đầu chế biến ${t.code}`)}
                    onItemStart={(item) => run(t, () => changeItemStatus(t.orderId, item.id, 'COOKING', actor), `Bắt đầu làm ${item.name}`)}
                    onItemDone={(item) => run(t, () => changeItemStatus(t.orderId, item.id, 'READY', actor), `${item.name} đã xong, đã báo phục vụ mang ra`)}
                    onReady={() => run(t, () => markTicketReady(t.orderId, t.batch, actor), `${t.code} đã sẵn sàng · Đã thông báo nhân viên phục vụ`)}
                    onRemind={() =>
                      run(t, async () => notify('SERVER', `Nhắc: ${t.code} · ${where(t)} đang chờ nhận món tại quầy bếp.`, { orderId: t.orderId }), `Đã nhắc nhân viên phục vụ nhận ${t.code}`)
                    }
                    onPrint={() => setPrinting(t)}
                  />
                ))}
                {list.length === 0 ? <p className="kanban__empty">Không có phiếu.</p> : null}
                {col.status === 'READY' ? (
                  <div className="card card--muted kanban__quote">
                    <Icon name="serving" size={26} className="empty-state__icon" />
                    <p className="kanban__quote-title">Món ngon, đúng lúc.</p>
                    <p className="muted">Kiểm tra đủ số phần và ghi chú trước khi giao. Phiếu sẽ rời danh sách khi phục vụ xác nhận nhận món.</p>
                  </div>
                ) : null}
              </div>
            </section>
          );
        })}
      </div>

      {printing ? (
        <PrintDialog
          ticket={printing}
          actor={actor}
          onClose={() => setPrinting(null)}
          onPrinted={(t) => {
            setPrinting(null);
            toast.show(`Đã in phiếu bếp ${t.code}`);
          }}
        />
      ) : null}
    </div>
  );
}

function Ticket({ ticket: t, wait, late, limit, busy, onStart, onItemStart, onItemDone, onReady, onRemind, onPrint }) {
  const itemCount = t.items.filter((i) => i.status !== 'CANCELLED').length;
  // Từ 2 món khác nhau trở lên: bếp nhận và làm TỪNG món, xong món này mới làm món kế tiếp (mỗi món xong báo phục vụ mang ra).
  const perItem = itemCount >= 2 && !t.cancelledWhole;
  const cookingNow = t.items.some((x) => x.status === 'COOKING');
  return (
    <article
      id={`ticket-${t.id}`}
      className={`ticket ${late ? 'ticket--late' : ''} ${t.alert ? 'ticket--alert' : ''}`}
      data-testid="kitchen-ticket"
      data-order-code={t.code}
      data-status={t.status}
    >
      <header className="ticket__head">
        <strong className="ticket__code" data-testid="order-code">
          {t.code}
        </strong>
        <strong>{where(t)}</strong>
      </header>
      <div className="ticket__meta">
        <span>
          Vào bếp {formatTime(t.enteredAt)}
          {t.orderType === 'TAKEAWAY' && t.pickupAt ? ` · Lấy lúc ${formatTime(t.pickupAt)}` : ''}
        </span>
        <span className={late ? 'ticket__late' : ''}>
          {t.status === 'READY' ? `Ra món ${formatTime(t.readyAt)}` : `${wait} phút`}
          {late ? ` · quá ${limit} phút` : ''}
        </span>
      </div>
      {t.cook ? (
        <p className="ticket__cook" data-testid="ticket-cook">
          <Icon name="user" size={12} /> Nhận bởi {t.cook.name} · {formatTime(t.startedAt)}
        </p>
      ) : null}
      {t.alert ? (
        <div className="ticket__cancel" role="alert" data-testid="cancel-alert">
          <Icon name="alertTriangle" size={14} /> {t.alert}
        </div>
      ) : null}
      <ul className="ticket__items">
        {t.items.map((i) => (
          <li key={i.id} className={i.status === 'CANCELLED' ? 'is-cancelled' : ''} data-testid="ticket-item" data-item-id={i.id}>
            <span className="ticket__qty">{i.qty}×</span>
            <span className="ticket__name">{i.name}</span>
            {t.status === 'PREPARING' || perItem || i.status === 'CANCELLED' ? (
              <StatusBadge kind="item" status={i.status} dot={false} className="ticket__item-status" data-testid="ticket-item-status" />
            ) : null}
            {perItem && i.status === 'NEW' ? (
              <button
                type="button"
                className="ticket__done"
                onClick={() => onItemStart(i)}
                disabled={busy || cookingNow}
                title={cookingNow ? 'Xong món đang làm trước khi nhận món này' : undefined}
                data-testid="btn-item-start"
                aria-label={`Làm món ${i.name}`}
              >
                <Icon name="play" size={12} /> Làm món này
              </button>
            ) : null}
            {i.status === 'COOKING' ? (
              <button type="button" className="ticket__done" onClick={() => onItemDone(i)} disabled={busy} data-testid="btn-item-done" aria-label={`${i.name} xong`}>
                <Icon name="check" size={12} /> Xong
              </button>
            ) : null}
          </li>
        ))}
      </ul>
      {t.note ? (
        <p className={`ticket__note ${t.allergy ? 'ticket__note--warning' : ''}`} data-testid={t.allergy ? 'allergy-note' : 'ticket-note'}>
          <Icon name={t.allergy ? 'alertTriangle' : 'message'} size={14} /> {t.allergy ? <strong>Dị ứng · </strong> : null}
          {t.note}
        </p>
      ) : null}
      <div className="ticket__foot">
        <span>
          {portions(t)} phần · {itemCount} món
        </span>
        <StatusBadge kind="order" status={t.cancelledWhole ? 'CANCELLED' : t.status} data-testid="order-status" />
      </div>
      <Link to={`/bep/don-vao-bep/${t.orderId}`} className="link-arrow ticket__open" data-testid="btn-open-ticket">
        Mở đơn · xem từng món <Icon name="arrowRight" size={14} />
      </Link>
      <div className="ticket__actions">
        {t.status === 'NEW' && perItem ? (
          <p className="subtle" data-testid="per-item-hint">Phiếu có {itemCount} món: bấm "Làm món này" ở từng món, làm xong món này mới làm món tiếp theo.</p>
        ) : null}
        {t.status === 'NEW' && !perItem ? (
          <Button icon="play" onClick={onStart} loading={busy} data-testid="btn-start-ticket">
            Bắt đầu chế biến
          </Button>
        ) : null}
        {t.status === 'PREPARING' && !t.cancelledWhole && !perItem ? (
          <Button icon="check" onClick={onReady} loading={busy} data-testid="btn-ticket-ready">
            Đánh dấu sẵn sàng
          </Button>
        ) : null}
        {t.status === 'READY' ? (
          <Button variant="secondary" icon="bell" onClick={onRemind} data-testid="btn-remind">
            Báo lại phục vụ
          </Button>
        ) : null}
        <Button variant="secondary" icon="printer" onClick={onPrint} aria-label={`In phiếu bếp ${t.code}`} title="In phiếu bếp" data-testid="btn-print-ticket" />
      </div>
    </article>
  );
}
