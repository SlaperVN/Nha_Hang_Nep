import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import PageHeader from '../../components/PageHeader.jsx';
import Button from '../../components/Button.jsx';
import StatCard from '../../components/StatCard.jsx';
import StatusBadge from '../../components/StatusBadge.jsx';
import Chips from '../../components/Chips.jsx';
import Icon from '../../components/Icon.jsx';
import { SearchInput } from '../../components/Field.jsx';
import { LoadingState, ErrorState } from '../../components/States.jsx';
import { useToast } from '../../components/toastContext.js';
import useLive from '../../hooks/useLive.js';
import { useAuth } from '../../auth/authContext.js';
import { getTableBoard, checkDeleteTable } from '../../api/tableOps.js';
import { AREAS } from '../../mock/tables.js';
import { TABLE_STATUS } from '../../utils/status.js';
import { isRealApi } from '../../api/apiMode.js';
import { formatDateTime, formatMoney } from '../../utils/format.js';
import { now } from '../../api/clock.js';
import TableDrawer from './TableDrawer.jsx';
import { StatusDialog, TransferDialog, MergeDialog, TableFormDialog, DeleteDialog, QrRegenDialog, OpenTableDialog } from './TableDialogs.jsx';
import { useReadOnlyStaff } from '../../auth/readOnly.js';
import { tableNo } from '../../utils/tableCode.js';

// MAINTENANCE chỉ có ở backend thật: dữ liệu mô phỏng không có bàn bảo trì nên không hiện trong chú giải/bộ lọc.
// Backend thật có đúng 5 trạng thái bàn (CON_TRONG, DA_DAT_TRUOC, DANG_PHUC_VU, CHO_DON_DEP, BAO_TRI): không có "Chờ thanh toán".
const statusKeys = () => Object.keys(TABLE_STATUS).filter((s) => (isRealApi() ? s !== 'WAITING_PAYMENT' : s !== 'MAINTENANCE'));
const REFRESH_MS = 15000;

/**
 * Khu vực theo dữ liệu: mô phỏng dùng AREAS cố định; backend thật dùng khu_vuc của DB ("Tầng 1", "Tầng 2", "Ngoài trời"...),
 * nên phải lấy từ chính danh sách bàn — không lấy AREAS mô phỏng (không khớp thì sơ đồ không hiện bàn nào).
 */
function areasOf(tables) {
  if (!isRealApi()) return AREAS;
  const seen = new Map();
  for (const t of tables) if (!seen.has(t.area)) seen.set(t.area, { id: t.area, floor: t.floor, floorNo: t.floorNo ?? null });
  return [...seen.values()].sort((a, b) => (a.floorNo ?? 999) - (b.floorNo ?? 999) || a.id.localeCompare(b.id, 'vi'));
}
const SEAT_OPTIONS = [2, 4, 6];
const EMPTY_FILTERS = { q: '', floor: 'all', status: 'all', area: 'all', seats: 'all' };
const pad2 = (n) => String(n).padStart(2, '0');

/** Dòng mô tả trên thẻ bàn theo trạng thái và đơn đang mở. */
function tableLine(t) {
  if (t.order) {
    const ready = t.order.readyPortions ? ` · ${t.order.readyPortions} phần đã sẵn sàng` : t.order.readyLines ? ` · ${t.order.readyLines} món đã xong` : '';
    return { main: `Đơn ${t.order.code} · ${formatMoney(t.order.total)}`, sub: t.status === 'WAITING_PAYMENT' ? 'Khách chờ thanh toán' : `${t.order.portions} phần${ready}` };
  }
  if (t.status === 'RESERVED') {
    const r = t.reservation;
    return { main: r ? `${r.code} · ${r.name} · ${r.at}` : 'Đã giữ bàn', sub: r ? `Đã xác nhận · ${r.guests} khách` : 'Chờ khách đến nhận bàn', tone: 'reserved' };
  }
  if (t.status === 'CLEANING') return { main: 'Cần vệ sinh trước khi đón khách' };
  if (t.status === 'SERVING' || t.status === 'WAITING_PAYMENT') return { main: 'Khách đã nhận bàn · chưa gọi món' };
  return { main: 'Sẵn sàng đón khách' };
}

/**
 * Sơ đồ bàn (ảnh "Quản lý bàn") — Quản lý (/quan-ly/ban, có tạo/sửa/xóa) và Phục vụ (/phuc-vu/so-do-ban, chỉ vận hành).
 * Theo tầng và khu vực, màu theo 5 trạng thái, lọc trạng thái / khu vực / sức chứa, tìm kiếm; cập nhật theo thời gian thực.
 */
export default function TablesPage({ manage = false, eyebrow, title, ordersBase, payBase }) {
  const { user } = useAuth();
  const readOnly = useReadOnlyStaff();
  const toast = useToast();
  const navigate = useNavigate();
  // /phuc-vu/don-mon -> /phuc-vu/dat-ban; /quan-ly/don-hang -> /quan-ly/dat-ban
  const bookingsPath = ordersBase ? `${ordersBase.split('/').slice(0, 2).join('/')}/dat-ban` : null;
  const board = useLive(() => getTableBoard(), ['tables', 'orders'], []);
  // Backend thật: trạng thái bàn đổi cả khi không có sự kiện socket (khách gọi món, đặt bàn...) -> làm mới mỗi 15 giây khi tab đang mở.
  // F7: bị 403 (vai trò không được xem, vd. THU_NGAN) thì không tự tải lại — chỉ thử lại khi người dùng bấm "Thử lại".
  // Kiểm trong từng nhịp bằng ref (lỗi gần nhất), vì mỗi lần tải lại trạng thái tạm thành "loading".
  const lastErrorRef = useRef(null);
  if (board.status === 'error') lastErrorRef.current = board.error ?? null;
  else if (board.status === 'success') lastErrorRef.current = null;
  useEffect(() => {
    if (!isRealApi()) return undefined;
    const t = setInterval(() => {
      if (lastErrorRef.current?.status === 403) return;
      if (typeof document === 'undefined' || document.visibilityState === 'visible') board.reload();
    }, REFRESH_MS);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [selectedId, setSelectedId] = useState(null);
  const [dialog, setDialog] = useState(null); // { kind, table, block }

  const tables = useMemo(() => board.data ?? [], [board.data]);
  const AREA_LIST = useMemo(() => areasOf(tables), [tables]);
  const FLOORS = useMemo(() => [...new Set(AREA_LIST.map((a) => a.floor))], [AREA_LIST]);
  const selected = tables.find((t) => t.id === selectedId) ?? null;
  const set = (k, v) => setFilters((f) => ({ ...f, [k]: v }));

  const visible = useMemo(() => {
    const q = filters.q.trim().toLowerCase();
    return tables.filter(
      (t) =>
        (!q || t.id.toLowerCase().includes(q) || t.name.toLowerCase().includes(q) || (t.order?.code ?? '').toLowerCase().includes(q)) &&
        (filters.floor === 'all' || t.floor === filters.floor) &&
        (filters.status === 'all' || t.status === filters.status) &&
        (filters.area === 'all' || t.area === filters.area) &&
        (filters.seats === 'all' || t.seats >= Number(filters.seats)),
    );
  }, [tables, filters]);

  const count = (s) => tables.filter((t) => t.status === s).length;
  const guests = tables.reduce((s, t) => s + (t.guests ?? 0), 0);
  const firstOf = (s, fmt) => {
    const list = tables.filter((t) => t.status === s);
    return list.length ? list.map(fmt).join(', ') : 'Không có bàn';
  };

  const chips = [
    filters.q.trim() && { key: 'q', label: `“${filters.q.trim()}”` },
    filters.floor !== 'all' && { key: 'floor', label: filters.floor },
    filters.status !== 'all' && { key: 'status', label: TABLE_STATUS[filters.status].label },
    filters.area !== 'all' && { key: 'area', label: filters.area },
    filters.seats !== 'all' && { key: 'seats', label: `Từ ${filters.seats} chỗ` },
  ].filter(Boolean);

  const closeDialog = useCallback(() => setDialog(null), []);
  const done = useCallback(
    (message, table) => {
      setDialog(null);
      toast.show(message);
      if (table === null) setSelectedId(null);
      else if (table?.id) setSelectedId(table.id);
    },
    [toast],
  );
  const openDelete = async (table) => {
    const res = await checkDeleteTable(table.id);
    setDialog({ kind: 'delete', table: { ...table, ...res.table }, block: res.block });
  };

  const floorSections = FLOORS.map((floor) => ({
    floor,
    areas: AREA_LIST.filter((a) => a.floor === floor)
      .map((a) => ({ ...a, tables: visible.filter((t) => t.area === a.id) }))
      .filter((a) => a.tables.length),
  })).filter((f) => f.areas.length);

  const nowLabel = formatDateTime(now());
  return (
    <div className="tables-page" data-testid="tables-page">
      <PageHeader
        eyebrow={eyebrow}
        title={title}
        description={isRealApi() ? `Sơ đồ bàn hôm nay · ${nowLabel}` : `Chi nhánh Vườn Gạo · Ca tối · ${nowLabel}`}
        actions={
          manage ? (
            <Button icon="plus" size="lg" onClick={() => setDialog({ kind: 'form' })} data-testid="btn-create-table">
              Tạo bàn mới
            </Button>
          ) : null
        }
      />

      {board.status === 'loading' && !board.data ? (
        <LoadingState message="Đang tải sơ đồ bàn…" cards={5} chart={false} />
      ) : board.status === 'error' ? (
        // Backend thật: hiện đúng lỗi của server (vd. 403 khi vai trò không phải Phục vụ/Quản lý), không chỉ câu "mất kết nối".
        board.error?.status && board.error.status !== 0 ? (
          <ErrorState
            bannerText={board.error.message}
            title={board.error.status === 403 ? 'Vai trò này không được xem sơ đồ bàn' : 'Chưa tải được sơ đồ bàn'}
            description={board.error.status === 403 ? 'Backend chỉ cho Phục vụ và Quản lý đọc GET /tables/map. Hãy đăng nhập đúng vai trò.' : board.error.message}
            onRetry={board.reload}
          />
        ) : (
          <ErrorState onRetry={board.reload} />
        )
      ) : (
        <>
          <div className="grid-stats tables-stats">
            <StatCard label="Tổng số bàn" value={pad2(tables.length)} icon="grid" note={tables.length ? `${AREA_LIST.map((a) => a.id).join(' & ')} · ${FLOORS.length} tầng` : 'Chưa có bàn'} data-testid="stat-total" />
            <StatCard label="Trống" value={pad2(count('EMPTY'))} icon="checkCircle" note={tables.length ? 'Sẵn sàng đón khách' : 'Chưa có bàn'} data-testid="stat-EMPTY" />
            <StatCard label="Đang phục vụ" value={pad2(count('SERVING'))} icon="users" note={tables.length ? `${guests} khách tại bàn` : 'Chưa có bàn'} data-testid="stat-SERVING" />
            <StatCard label="Chờ thanh toán" value={pad2(count('WAITING_PAYMENT'))} icon="wallet" note={tables.length ? firstOf('WAITING_PAYMENT', (t) => tableNo(t)) : 'Chưa có bàn'} data-testid="stat-WAITING_PAYMENT" />
            <StatCard label="Đã đặt trước" value={pad2(count('RESERVED'))} icon="calendar" note={tables.length ? firstOf('RESERVED', (t) => (t.reservation ? `${tableNo(t)} · ${t.reservation.at}` : tableNo(t))) : 'Chưa có bàn'} data-testid="stat-RESERVED" />
            <StatCard label="Đang dọn" value={pad2(count('CLEANING'))} icon="sparkle" note={tables.length ? firstOf('CLEANING', (t) => tableNo(t)) : 'Chưa có bàn'} data-testid="stat-CLEANING" />
          </div>

          {tables.length === 0 ? (
            <div className="card tables-empty" data-testid="tables-empty-first">
              <span className="tables-empty__icon">
                <Icon name="grid" size={28} />
              </span>
              <h2>Bắt đầu với bàn đầu tiên</h2>
              <p>Nhà hàng chưa có bàn nào. {manage ? 'Thêm số bàn, khu vực và sức chứa để chuẩn bị không gian đón khách.' : 'Quản lý cần tạo bàn trước khi phục vụ.'}</p>
              {manage ? (
                <Button icon="plus" onClick={() => setDialog({ kind: 'form' })} data-testid="btn-create-first-table">
                  Tạo bàn đầu tiên
                </Button>
              ) : null}
            </div>
          ) : (
            <>
              <div className="tables-filters" role="search">
                <div className="tables-filters__search">
                  <span className="field__label">Tìm kiếm</span>
                  <SearchInput placeholder="Tìm số bàn, tên bàn hoặc mã đơn…" value={filters.q} onChange={(e) => set('q', e.target.value)} data-testid="filter-search" />
                </div>
                <FilterSelect label="Trạng thái" value={filters.status} onChange={(v) => set('status', v)} testId="filter-status" options={[{ value: 'all', label: 'Tất cả trạng thái' }, ...statusKeys().map((s) => ({ value: s, label: TABLE_STATUS[s].label }))]} />
                <FilterSelect label="Khu vực" value={filters.area} onChange={(v) => set('area', v)} testId="filter-area" options={[{ value: 'all', label: 'Tất cả khu vực' }, ...AREA_LIST.map((a) => ({ value: a.id, label: a.id }))]} />
                <FilterSelect label="Sức chứa" value={filters.seats} onChange={(v) => set('seats', v)} testId="filter-seats" options={[{ value: 'all', label: 'Tất cả sức chứa' }, ...SEAT_OPTIONS.map((n) => ({ value: String(n), label: `Từ ${n} chỗ ngồi` }))]} />
                <Button variant="secondary" icon="refresh" onClick={() => setFilters(EMPTY_FILTERS)} data-testid="btn-reset-filters">
                  Đặt lại
                </Button>
              </div>

              <div className="tables-toolbar">
                <Chips
                  label="Tầng"
                  value={filters.floor}
                  onChange={(v) => set('floor', v)}
                  options={[{ value: 'all', label: 'Tất cả tầng' }, ...FLOORS.map((f) => ({ value: f, label: f, count: tables.filter((t) => t.floor === f).length }))]}
                />
                <ul className="table-legend" aria-label="Chú giải màu trạng thái" data-testid="table-legend">
                  {statusKeys().map((s) => (
                    <li key={s} data-status={s}>
                      <span className="table-legend__dot" style={{ '--tc': TABLE_STATUS[s].color }} aria-hidden="true" />
                      {TABLE_STATUS[s].label}
                    </li>
                  ))}
                </ul>
              </div>

              {chips.length ? (
                <div className="active-filters" data-testid="active-filters">
                  <span>Đang lọc:</span>
                  {chips.map((c) => (
                    <button key={c.key} type="button" className="filter-chip" onClick={() => set(c.key, c.key === 'q' ? '' : 'all')} aria-label={`Bỏ lọc ${c.label}`}>
                      {c.label} <Icon name="x" size={12} />
                    </button>
                  ))}
                </div>
              ) : null}

              {visible.length === 0 ? (
                <div className="card tables-empty" data-testid="tables-no-result">
                  <span className="tables-empty__icon">
                    <Icon name="search" size={26} />
                  </span>
                  <h2>Không tìm thấy bàn phù hợp</h2>
                  <p>
                    Không có bàn nào khớp{filters.q.trim() ? ` với “${filters.q.trim()}”` : ''} và các bộ lọc đã chọn. Thử số bàn khác hoặc xóa bộ lọc để xem tất cả bàn.
                  </p>
                  <Button icon="refresh" onClick={() => setFilters(EMPTY_FILTERS)} data-testid="btn-clear-filters">
                    Xóa bộ lọc
                  </Button>
                  <p className="field__hint">0 kết quả · Tổng số bàn của nhà hàng vẫn là {tables.length}</p>
                </div>
              ) : (
                floorSections.map((f) => (
                  <section key={f.floor} className="floor-section" data-testid="floor-section" data-floor={f.floor} aria-label={f.floor}>
                    {f.areas.map((a) => (
                      <div key={a.id} className="area-section" data-testid="area-section" data-area={a.id}>
                        <div className="area-section__head">
                          <h2>{a.id.replace('Khu', 'Khu vực')}</h2>
                          <span>
                            {a.floor} · {a.tables.length} bàn · {a.tables.reduce((s, t) => s + (t.guests ?? 0), 0)} khách
                          </span>
                        </div>
                        <ul className="table-grid">
                          {a.tables.map((t) => (
                            <li key={t.id}>
                              <TableCard table={t} onOpen={() => setSelectedId(t.id)} />
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </section>
                ))
              )}
            </>
          )}
        </>
      )}

      {selected ? (
        <TableDrawer
          readOnly={readOnly}
          table={selected}
          manage={manage}
          ordersBase={ordersBase}
          payBase={payBase}
          onClose={() => setSelectedId(null)}
          onAction={(kind) => (kind === 'delete' ? openDelete(selected) : setDialog({ kind, table: selected }))}
        />
      ) : null}

      {dialog?.kind === 'regen-qr' ? <QrRegenDialog table={dialog.table} actor={user} onClose={closeDialog} onDone={done} /> : null}
      {dialog?.kind === 'status' ? <StatusDialog table={dialog.table} actor={user} onClose={closeDialog} onDone={done} /> : null}
      {dialog?.kind === 'open' ? (
        <OpenTableDialog
          table={dialog.table}
          actor={user}
          ordersBase={ordersBase}
          bookingsPath={bookingsPath}
          onClose={closeDialog}
          onOpened={(r) => {
            const t = dialog.table;
            setDialog(null);
            toast.show(`Đã mở bàn ${tableNo(t)}. Chọn món rồi gửi bếp.`);
            // Thật: đơn rỗng vừa tạo -> màn cập nhật đơn (thêm món, Gửi bếp). Mô phỏng: form đặt món đã chọn sẵn bàn.
            if (ordersBase) navigate(r?.orderId ? `${ordersBase}/${r.orderId}` : `${ordersBase}/tao?ban=${encodeURIComponent(t.id)}`);
          }}
        />
      ) : null}
      {dialog?.kind === 'transfer' ? <TransferDialog table={dialog.table} tables={tables} actor={user} onClose={closeDialog} onDone={done} /> : null}
      {dialog?.kind === 'merge' ? <MergeDialog table={dialog.table} tables={tables} actor={user} onClose={closeDialog} onDone={done} /> : null}
      {dialog?.kind === 'form' || dialog?.kind === 'edit' ? (
        <TableFormDialog table={dialog.kind === 'edit' ? dialog.table : null} tables={tables} actor={user} onClose={closeDialog} onDone={done} />
      ) : null}
      {dialog?.kind === 'delete' ? (
        <DeleteDialog table={dialog.table} block={dialog.block} total={tables.length} actor={user} ordersBase={ordersBase} onClose={closeDialog} onDone={done} />
      ) : null}
    </div>
  );
}

function FilterSelect({ label, value, onChange, options, testId }) {
  return (
    <label className="tables-filters__select">
      <span className="field__label">{label}</span>
      <span className="input input--select">
        <select className="input__control" value={value} onChange={(e) => onChange(e.target.value)} data-testid={testId}>
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <Icon name="chevronDown" size={16} className="input__chevron" />
      </span>
    </label>
  );
}

function TableCard({ table: t, onOpen }) {
  const line = tableLine(t);
  return (
    <article className={`tbl-card tbl-card--${t.status.toLowerCase()}`} style={t.status === 'EMPTY' ? undefined : { '--tc': TABLE_STATUS[t.status].color }} data-testid="table-card" data-table-id={t.id} data-status={t.status}>
      <div className="tbl-card__head">
        <h3 className="tbl-card__id">{tableNo(t)}</h3>
        <StatusBadge kind="table" status={t.status} data-testid="table-status" />
      </div>
      <p className="tbl-card__meta">
        <Icon name="seat" size={15} /> {t.seats} chỗ ngồi{t.guests ? ` · ${t.guests} khách tại bàn` : ''}
      </p>
      <p className={`tbl-card__line ${line.tone === 'reserved' ? 'is-reserved' : ''}`} data-testid="table-line">
        {line.main}
        {line.sub ? <span>{line.sub}</span> : null}
      </p>
      <button type="button" className="tbl-card__open" onClick={onOpen} data-testid="btn-table-detail" aria-label={`Xem chi tiết bàn ${tableNo(t)}`}>
        Xem chi tiết <Icon name="arrowUpRight" size={15} />
      </button>
    </article>
  );
}
