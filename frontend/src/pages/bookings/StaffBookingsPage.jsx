import { useState } from 'react';
import PageHeader from '../../components/PageHeader.jsx';
import Button from '../../components/Button.jsx';
import Alert from '../../components/Alert.jsx';
import StatCard from '../../components/StatCard.jsx';
import StatusBadge from '../../components/StatusBadge.jsx';
import DataTable from '../../components/DataTable.jsx';
import Chips from '../../components/Chips.jsx';
import ConfirmDialog from '../../components/ConfirmDialog.jsx';
import Modal from '../../components/Modal.jsx';
import { SearchInput, SelectField, TextField } from '../../components/Field.jsx';
import { useToast } from '../../components/toastContext.js';
import useLive from '../../hooks/useLive.js';
import { useAuth } from '../../auth/authContext.js';
import { getBookings, checkInBooking, confirmBookingDeposit, cancelBooking, getAvailableTables, createBooking, getTableSlots, toAt, dateKey, bookingTableLabel } from '../../api/bookings.js';
import TableSlotMap from './TableSlotMap.jsx';
import useBookingTimes from '../../hooks/useBookingTimes.js';
import { BOOKING_PURPOSES } from '../../mock/bookings.js';
import useBookingAreas from '../../hooks/useBookingAreas.js';
import { formatDate, formatTime, formatMoney } from '../../utils/format.js';
import { useReadOnlyStaff } from '../../auth/readOnly.js';
import { orderTableNo } from '../../utils/tableCode.js';

const STATUS_TABS = [
  ['all', 'Tất cả'],
  ['BOOKED', 'Đã đặt'],
  ['CHECKED_IN', 'Đã nhận bàn'],
  ['EXPIRED', 'Quá hạn'],
  ['CANCELLED', 'Đã hủy'],
];

/**
 * Quản lý đặt bàn (ảnh "Quản lý đặt bàn mới") — Phục vụ /phuc-vu/dat-ban, Quản lý /quan-ly/dat-ban.
 * Lịch theo ngày, lọc trạng thái, tìm mã/tên/SĐT; nhận bàn khi khách đến; hủy (bắt buộc lý do); kiểm tra bàn trống (BOOK-03).
 */
export default function StaffBookingsPage({ eyebrow }) {
  const { user } = useAuth();
  const readOnly = useReadOnlyStaff();
  const toast = useToast();
  const [date, setDate] = useState(dateKey());
  const [status, setStatus] = useState('all');
  const [q, setQ] = useState('');
  const [cancel, setCancel] = useState(null);
  const [error, setError] = useState('');
  const [creating, setCreating] = useState(false);
  const all = useLive(() => getBookings({ date }, user), ['bookings', 'tables'], [date, user?.id]);
  // Ý kiến tester 6: sơ đồ bàn theo khung giờ cho nhân viên (lịch từng bàn kèm tên khách, SĐT, trạng thái).
  const slotTimes = useBookingTimes();
  const [slotTime, setSlotTime] = useState('19:00');
  const slots = useLive(() => getTableSlots({ at: toAt(date, slotTime) }, user), ['bookings', 'tables'], [date, slotTime, user?.id]);
  const list = (all.data ?? []).filter((b) => (status === 'all' || b.status === status) && (!q.trim() || `${b.code} ${b.customer.name} ${b.customer.phone}`.toLowerCase().includes(q.trim().toLowerCase())));
  const count = (s) => (all.data ?? []).filter((b) => b.status === s).length;

  const confirmDeposit = async (b) => {
    setError('');
    try {
      await confirmBookingDeposit(b.id, user);
      toast.show(`Đã nhận cọc ${b.code}`);
    } catch (e) {
      setError(e.message);
    }
  };

  const checkIn = async (b) => {
    setError('');
    try {
      await checkInBooking(b.id, user);
      toast.show(`Đã nhận bàn ${orderTableNo(b)} cho ${b.code}`);
    } catch (e) {
      setError(e.message);
    }
  };

  return (
    <div data-testid="staff-bookings">
      <PageHeader
        eyebrow={eyebrow}
        title="Quản lý đặt bàn"
        description={`${user?.fullName ?? ''}, lịch hẹn ngày ${formatDate(toAt(date, '12:00'))} · Chi nhánh Vườn Gạo.`}
        actions={
          readOnly ? null : (
            <Button icon="plus" size="lg" onClick={() => setCreating(true)} data-testid="btn-new-booking">
              Tạo đặt bàn
            </Button>
          )
        }
      />
      <div className="grid-stats pay-stats">
        <StatCard label="Đặt bàn trong ngày" value={String((all.data ?? []).length).padStart(2, '0')} icon="calendar" note={`${(all.data ?? []).reduce((s, b) => s + b.guests, 0)} khách`} />
        <StatCard label="Đã đặt (chờ khách)" value={String(count('BOOKED')).padStart(2, '0')} icon="clock" note="Giữ bàn đến 15 phút sau giờ hẹn" data-testid="stat-booked" />
        <StatCard label="Đã nhận bàn" value={String(count('CHECKED_IN')).padStart(2, '0')} icon="users" note="Khách đã đến" />
        <StatCard label="Quá hạn / Đã hủy" value={`${count('EXPIRED')} / ${count('CANCELLED')}`} icon="xCircle" note="Bàn đã được nhả" />
      </div>
      <div className="pay-toolbar">
        <Chips label="Trạng thái đặt bàn" value={status} onChange={setStatus} options={STATUS_TABS.map(([v, l]) => ({ value: v, label: l, count: v === 'all' ? (all.data ?? []).length : count(v) }))} />
        <div className="booking-filters">
          <input type="date" className="input__control booking-date" value={date} onChange={(e) => setDate(e.target.value)} aria-label="Ngày" data-testid="filter-booking-date" />
          <SearchInput placeholder="Tìm mã đặt bàn, tên hoặc số điện thoại…" value={q} onChange={(e) => setQ(e.target.value)} data-testid="filter-booking-search" />
        </div>
      </div>
      <section className="card slot-card" aria-label="Sơ đồ bàn theo khung giờ" data-testid="staff-slot-map">
        <div className="row-between">
          <h2 className="card-title">Sơ đồ bàn theo khung giờ</h2>
          <SelectField label="Khung giờ" value={slotTime} onChange={(e) => setSlotTime(e.target.value)} options={(slotTimes.includes(slotTime) ? slotTimes : [slotTime, ...slotTimes]).map((t) => ({ value: t, label: t }))} data-testid="select-slot-time" />
        </div>
        {slots.status === 'error' ? (
          <Alert tone="error" data-testid="slot-map-error">{slots.error?.message}</Alert>
        ) : slots.data ? (
          <TableSlotMap slots={slots.data} staff />
        ) : (
          <p className="subtle">Đang tải sơ đồ bàn…</p>
        )}
      </section>
      {error ? (
        <Alert tone="error" title="Chưa thực hiện được" data-testid="booking-action-error">
          {error}
        </Alert>
      ) : null}
      <DataTable
        caption="Lịch đặt bàn"
        rows={list}
        empty="Không có đặt bàn phù hợp."
        rowProps={(b) => ({ 'data-testid': 'booking-row', 'data-code': b.code, 'data-status': b.status })}
        columns={[
          { key: 'code', header: 'Mã đặt bàn', render: (b) => <strong>{b.code}</strong> },
          { key: 'cus', header: 'Khách hàng', render: (b) => (<>{b.customer.name}<span className="cell-sub">{b.customer.phone}</span></>) },
          { key: 'g', header: 'Số khách', render: (b) => `${b.guests} khách` },
          { key: 'd', header: 'Ngày', render: (b) => formatDate(b.at) },
          { key: 't', header: 'Giờ', render: (b) => formatTime(b.at) },
          { key: 'tb', header: 'Bàn', render: (b) => b.tableName || orderTableNo(b) },
          { key: 's', header: 'Trạng thái', render: (b) => (<><StatusBadge kind="booking" status={b.status} />{b.deposit ? <span className="cell-sub" data-testid="deposit-state" data-deposit={b.deposit.status}>{b.deposit.status === 'PAID' ? `Đã cọc ${formatMoney(b.deposit.amount)}` : `Chưa cọc ${formatMoney(b.deposit.amount)}`}</span> : null}{b.cancelReason ? <span className="cell-sub">{b.cancelReason}</span> : null}</>) },
          {
            key: 'act',
            header: 'Thao tác',
            render: (b) =>
              b.status === 'BOOKED' && !readOnly ? (
                <span className="editor-head-actions">
                  {b.deposit?.status === 'PENDING' ? (
                    <Button size="sm" variant="secondary" onClick={() => confirmDeposit(b)} data-testid="btn-confirm-deposit">
                      Đã nhận cọc
                    </Button>
                  ) : null}
                  <Button size="sm" onClick={() => checkIn(b)} disabled={b.deposit?.status === 'PENDING'} title={b.deposit?.status === 'PENDING' ? 'Khách chưa đặt cọc' : undefined} data-testid="btn-check-in">
                    Nhận bàn
                  </Button>
                  <Button size="sm" variant="danger-outline" onClick={() => setCancel(b)} data-testid="btn-staff-cancel">
                    Hủy
                  </Button>
                </span>
              ) : (
                <span className="cell-sub">—</span>
              ),
          },
        ]}
      />
      <FreeTables />
      {creating ? (
        <CreateBookingDialog
          user={user}
          defaultDate={date}
          onClose={() => setCreating(false)}
          onDone={(b) => {
            setCreating(false);
            setDate(dateKey(b.at));
            toast.show(`Đã tạo đặt bàn ${b.code} · ${bookingTableLabel(b)}`);
          }}
        />
      ) : null}
      <ConfirmDialog
        open={Boolean(cancel)}
        title={`Hủy đặt bàn ${cancel?.code ?? ''}?`}
        description="Bàn được nhả cho khách khác. Lý do được lưu lại."
        tone="danger"
        requireReason
        confirmLabel="Hủy đặt bàn"
        cancelLabel="Đóng"
        onCancel={() => setCancel(null)}
        onConfirm={async (reason) => {
          try {
            await cancelBooking(cancel.id, { reason }, user);
            toast.show(`Đã hủy ${cancel.code}`);
          } catch (e) {
            setError(e.message);
          }
          setCancel(null);
        }}
      />
    </div>
  );
}

/** Kiểm tra bàn trống theo ngày giờ, số khách, khu vực (BOOK-03, TC-BOOK-11). */
function FreeTables() {
  const times = useBookingTimes();
  const { user } = useAuth();
  const areas = useBookingAreas(user);
  const [f, setF] = useState({ date: dateKey(), time: '20:00', guests: '4', area: '' });
  const [res, setRes] = useState(null);
  const [error, setError] = useState('');
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const run = async () => {
    setError('');
    try {
      setRes(await getAvailableTables({ at: toAt(f.date, f.time), guests: f.guests, area: f.area }));
    } catch (e) {
      setRes(null);
      setError(e.message);
    }
  };
  return (
    <section className="card free-check" data-testid="free-check">
      <h2 className="card-title">Kiểm tra bàn trống</h2>
      <div className="free-check__form">
        <TextField label="Ngày" type="date" value={f.date} onChange={set('date')} data-testid="check-date" />
        <SelectField label="Giờ" value={f.time} onChange={set('time')} options={times.map((t) => ({ value: t, label: t }))} data-testid="check-time" />
        <TextField label="Số khách" type="number" min={1} value={f.guests} onChange={set('guests')} data-testid="check-guests" />
        <SelectField label="Khu vực" value={f.area} onChange={set('area')} options={[{ value: '', label: 'Tất cả' }, ...areas.map((a) => ({ value: a.id, label: a.id }))]} data-testid="check-area" />
        <Button icon="search" onClick={run} data-testid="btn-run-check">
          Kiểm tra
        </Button>
      </div>
      {error ? <p className="field__error" role="alert">{error}</p> : null}
      {res ? (
        <p data-testid="free-result">{res.length ? `Còn ${res.length} bàn: ${res.map((t) => `${t.id} (${t.seats} chỗ)`).join(', ')}` : 'Không còn bàn phù hợp.'}</p>
      ) : null}
    </section>
  );
}

/**
 * Nhân viên/Quản lý đặt bàn hộ khách (gọi điện, đến quầy). Dùng lại createBooking: chặn trùng khung giờ, vượt sức chứa,
 * ngoài giờ nhận đặt, thời gian đã qua; bàn chọn trước phải còn trống trong khung giờ.
 */
function CreateBookingDialog({ user, defaultDate, onClose, onDone }) {
  const times = useBookingTimes();
  const [f, setF] = useState({ name: '', phone: '', date: defaultDate, time: '20:00', guests: '2', purpose: 'Ăn thường', note: '', tableId: '' });
  const [free, setFree] = useState([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => {
    const v = e.target.value;
    setF((x) => ({ ...x, [k]: v, ...(['date', 'time', 'guests'].includes(k) ? { tableId: '' } : {}) }));
    setError('');
  };
  const loadFree = async () => {
    setError('');
    try {
      setFree(await getAvailableTables({ at: toAt(f.date, f.time), guests: f.guests }));
    } catch (e) {
      setFree([]);
      setError(e.message);
    }
  };
  const save = async () => {
    setBusy(true);
    setError('');
    try {
      onDone(await createBooking(f, user));
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      title="Tạo đặt bàn"
      description="Đặt hộ khách gọi điện hoặc đến quầy. Hệ thống kiểm tra bàn trống, sức chứa và giờ nhận đặt."
      onClose={onClose}
      testId="create-booking-dialog"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Hủy
          </Button>
          <Button onClick={save} loading={busy} data-testid="btn-save-booking-staff">
            Tạo đặt bàn
          </Button>
        </>
      }
    >
      {error ? (
        <Alert tone="error" title="Chưa tạo được đặt bàn" data-testid="create-booking-error">
          {error}
        </Alert>
      ) : null}
      <div className="form-grid-2">
        <TextField label="Tên khách *" value={f.name} onChange={set('name')} data-testid="nb-name" />
        <TextField label="Số điện thoại *" value={f.phone} onChange={set('phone')} placeholder="Ví dụ 0901234567" inputMode="tel" data-testid="nb-phone" />
        <TextField label="Ngày *" type="date" value={f.date} onChange={set('date')} data-testid="nb-date" />
        <SelectField label="Giờ *" value={f.time} onChange={set('time')} options={times.map((t) => ({ value: t, label: t }))} data-testid="nb-time" />
        <TextField label="Số người *" type="number" min={1} value={f.guests} onChange={set('guests')} data-testid="nb-guests" />
        <SelectField label="Mục đích" value={f.purpose} onChange={set('purpose')} options={BOOKING_PURPOSES.map((p) => ({ value: p, label: p }))} />
        <SelectField
          label="Bàn"
          value={f.tableId}
          onChange={set('tableId')}
          onFocus={loadFree}
          options={[{ value: '', label: 'Để hệ thống chọn bàn phù hợp' }, ...free.map((t) => ({ value: t.id, label: `${t.name || `Bàn ${t.id}`} · ${t.area} · ${t.seats} chỗ` }))]}
          data-testid="nb-table"
        />
        <Button variant="secondary" icon="search" onClick={loadFree} data-testid="nb-load-free">
          Xem bàn trống
        </Button>
      </div>
      <TextField label="Ghi chú" value={f.note} onChange={set('note')} maxLength={200} data-testid="nb-note" />
    </Modal>
  );
}
