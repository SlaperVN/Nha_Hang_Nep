import { useEffect, useState } from 'react';
import PageHeader from '../../components/PageHeader.jsx';
import Button from '../../components/Button.jsx';
import Alert from '../../components/Alert.jsx';
import StatusBadge from '../../components/StatusBadge.jsx';
import ConfirmDialog from '../../components/ConfirmDialog.jsx';
import { SelectField, TextField, TextAreaField } from '../../components/Field.jsx';
import { useToast } from '../../components/toastContext.js';
import useLive from '../../hooks/useLive.js';
import { useAuth } from '../../auth/authContext.js';
import { createBooking, getMyBookings, cancelBooking, updateBooking, getAvailableTables, getTableSlots, toAt, dateKey, tomorrowKey, bookingTableLabel, checkInByQr } from '../../api/bookings.js';
import TableSlotMap from './TableSlotMap.jsx';
import DepositPanel from './DepositPanel.jsx';
import { qrTokenOf } from '../../utils/tableCode.js';
import useBookingTimes from '../../hooks/useBookingTimes.js';
import { BOOKING_PURPOSES, SET_MENUS } from '../../mock/bookings.js';
import useBookingAreas from '../../hooks/useBookingAreas.js';
import { formatDateTime } from '../../utils/format.js';


/**
 * Đặt bàn của khách (ảnh "Đặt bàn thông thường"): chọn mục đích, set menu, ngày, giờ, số khách, khu vực, bàn ưu tiên, ghi chú;
 * kiểm tra bàn trống rồi xác nhận (BOOK-01, BOOK-03). Danh sách "Đặt bàn của tôi": đổi lịch, hủy (BOOK-02).
 */
export default function BookingPage() {
  const times = useBookingTimes();
  const { user } = useAuth();
  const areas = useBookingAreas(user);
  const toast = useToast();
  const [form, setForm] = useState({
    purpose: 'Ăn thường',
    setMenu: '',
    // F13: mặc định NGÀY MAI theo đồng hồ (thật: giờ máy; mô phỏng: mốc 28/10/2026 -> 29/10).
    date: tomorrowKey(),
    time: '19:00',
    guests: '2',
    area: '',
    tableId: '',
    name: user?.fullName ?? '',
    phone: user?.phone ?? '',
    note: '',
  });
  // F13: đã đăng nhập thì điền sẵn họ tên, SĐT (cả khi hồ sơ tải xong sau lần vẽ đầu); không ghi đè chữ khách đã nhập.
  useEffect(() => {
    if (!user) return;
    setForm((f) => ({ ...f, name: f.name || user.fullName || '', phone: f.phone || user.phone || '' }));
  }, [user]);
  const [free, setFree] = useState(null);
  const [slots, setSlots] = useState(null);
  const [slotError, setSlotError] = useState('');
  const [error, setError] = useState(null);
  const [done, setDone] = useState(null);
  const [busy, setBusy] = useState(false);
  const mine = useLive(() => getMyBookings(user), ['bookings'], [user?.id]);
  const set = (k) => (e) => {
    setForm((f) => ({ ...f, [k]: e.target.value, ...(k !== 'note' && k !== 'name' && k !== 'phone' ? { tableId: '' } : {}) }));
    if (!['note', 'name', 'phone', 'tableId'].includes(k)) {
      setFree(null);
      setSlots(null);
    }
    setError(null);
  };

  const check = async () => {
    setError(null);
    try {
      setFree(await getAvailableTables({ at: toAt(form.date, form.time), guests: form.guests, area: form.area }));
    } catch (e) {
      setFree(null);
      setSlots(null);
      setError(e);
      return;
    }
    // Ý kiến tester 6: sơ đồ bàn theo khung giờ (bàn đã đặt mờ đi, xem lịch đặt trong ngày để chọn giờ khác).
    setSlotError('');
    try {
      setSlots(await getTableSlots({ at: toAt(form.date, form.time), guests: form.guests }, user));
    } catch (e) {
      setSlots(null);
      setSlotError(e.message);
    }
  };
  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const b = await createBooking(form, user);
      setDone(b);
      setFree(null);
      toast.show(`Đã đặt bàn ${b.code}`);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div data-testid="booking-page">
      <PageHeader eyebrow="Nếp đang đợi bạn" title="Hẹn một bữa ngon tại Nếp" description="Chọn thời gian, số khách và bàn ưu tiên. Nếp giữ bàn đến 15 phút sau giờ hẹn." />
      {done ? (
        <Alert tone="success" title={`Đặt bàn thành công · ${done.code}`} data-testid="booking-success">
          {`${formatDateTime(done.at)} · ${done.guests} khách · ${bookingTableLabel(done)}. Bạn có thể tự đổi hoặc hủy trước giờ hẹn ít nhất 2 giờ.`}
        </Alert>
      ) : null}
      <div className="pay-layout">
        <section className="card pay-bill">
          <h2 className="card-title">01. Chọn thời gian &amp; bàn của bạn</h2>
          <div className="form-grid-2">
            <SelectField label="Mục đích" value={form.purpose} onChange={set('purpose')} options={BOOKING_PURPOSES.map((p) => ({ value: p, label: p }))} data-testid="select-purpose" />
            <SelectField label="Set menu" value={form.setMenu} onChange={set('setMenu')} options={SET_MENUS.map((m) => ({ value: m.id, label: m.label }))} data-testid="select-set-menu" />
            <TextField label="Ngày dùng bữa *" type="date" min={dateKey()} value={form.date} onChange={set('date')} data-testid="input-booking-date" />
            <SelectField label="Giờ đến *" value={form.time} onChange={set('time')} options={times.map((t) => ({ value: t, label: t }))} data-testid="select-booking-time" />
            <TextField label="Số khách *" type="number" min={1} value={form.guests} onChange={set('guests')} data-testid="input-guests" />
            {areas.length ? (
              <SelectField label="Khu vực" value={form.area} onChange={set('area')} options={[{ value: '', label: 'Không yêu cầu' }, ...areas.map((a) => ({ value: a.id, label: a.floor && a.floor !== a.id ? `${a.id} · ${a.floor}` : a.id }))]} data-testid="select-booking-area" />
            ) : null}
          </div>
          <Button variant="secondary" icon="search" onClick={check} data-testid="btn-check-tables">
            Kiểm tra bàn trống
          </Button>
          {free ? (
            free.length ? (
              <fieldset className="option-list" data-testid="free-tables">
                <legend className="field__label">{`Bàn ưu tiên · ${free.length} bàn còn trống`}</legend>
                <label className={`option-row ${form.tableId === '' ? 'is-selected' : ''}`}>
                  <input type="radio" name="table" checked={form.tableId === ''} onChange={() => setForm((f) => ({ ...f, tableId: '' }))} />
                  <span>
                    <strong>Để Nếp chọn bàn phù hợp</strong>
                  </span>
                </label>
                {free.map((t) => (
                  <label key={t.id} className={`option-row ${form.tableId === t.id ? 'is-selected' : ''}`} data-testid="free-table" data-table-id={t.id}>
                    <input type="radio" name="table" checked={form.tableId === t.id} onChange={() => setForm((f) => ({ ...f, tableId: t.id }))} />
                    <span>
                      <strong>{t.name || `Bàn ${t.id}`}</strong>
                      <span className="option-row__hint">
                        {[t.area, t.floor !== t.area ? t.floor : '', `${t.seats} chỗ`, t.note].filter(Boolean).join(' · ')}
                      </span>
                    </span>
                  </label>
                ))}
              </fieldset>
            ) : (
              <Alert tone="warning" data-testid="no-free-tables">Không còn bàn phù hợp trong khung giờ này. Thử giờ hoặc khu vực khác.</Alert>
            )
          ) : null}
          {slots ? <TableSlotMap slots={slots} selectedId={form.tableId} onSelect={(id) => setForm((f) => ({ ...f, tableId: id }))} /> : null}
          {slotError ? <p className="subtle" data-testid="slot-map-error">Chưa tải được sơ đồ bàn: {slotError}</p> : null}
          {free ? <p className="subtle">Đặt bàn không bắt buộc gọi món trước; bạn gọi món khi đến nhà hàng.</p> : null}
        </section>
        <aside className="card pay-side">
          <h2 className="card-title">02. Để Nếp đón bạn chu đáo hơn</h2>
          <TextField label="Họ và tên *" value={form.name} onChange={set('name')} data-testid="input-booking-name" />
          <TextField label="Số điện thoại *" value={form.phone} onChange={set('phone')} data-testid="input-booking-phone" />
          <TextAreaField label="Yêu cầu đặc biệt" optional="Không bắt buộc" rows={3} maxLength={200} value={form.note} onChange={set('note')} data-testid="input-booking-note" />
          {error ? (
            <Alert tone="error" title="Chưa đặt được bàn" data-testid="booking-error">
              {error.message}
            </Alert>
          ) : null}
          <Button block onClick={submit} loading={busy} data-testid="btn-confirm-booking">
            Xác nhận đặt bàn
          </Button>
        </aside>
      </div>

      <section className="booking-mine">
        <h2 className="card-title">Đặt bàn của tôi</h2>
        {(mine.data ?? []).length === 0 ? <p className="subtle">Bạn chưa có đặt bàn nào.</p> : null}
        <ul className="booking-list">
          {(mine.data ?? []).map((b) => (
            <MyBooking key={b.id} b={b} user={user} onToast={toast.show} />
          ))}
        </ul>
      </section>
    </div>
  );
}

function MyBooking({ b, user, onToast }) {
  const times = useBookingTimes();
  const [edit, setEdit] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [date, setDate] = useState(dateKey(b.at));
  const [time, setTime] = useState(formatDateTime(b.at).slice(11));
  const [guests, setGuests] = useState(String(b.guests));
  const [error, setError] = useState('');
  // Nhận bàn bằng QR trên bàn (khách tự làm khi đến nơi, không cần nhân viên).
  const [qrOpen, setQrOpen] = useState(false);
  const [qr, setQr] = useState('');
  const [qrBusy, setQrBusy] = useState(false);
  const checkIn = async () => {
    setError('');
    setQrBusy(true);
    try {
      const r = await checkInByQr(qrTokenOf(qr), user);
      onToast(r.alreadyCheckedIn ? `Bạn đã nhận ${bookingTableLabel(r)} trước đó` : `Đã nhận ${bookingTableLabel(r)} cho ${r.code}`);
      setQrOpen(false);
    } catch (e) {
      setError(e.message);
    } finally {
      setQrBusy(false);
    }
  };
  const save = async () => {
    setError('');
    try {
      const u = await updateBooking(b.id, { date, time, guests }, user);
      onToast(`Đã đổi lịch ${u.code} sang ${formatDateTime(u.at)}`);
      setEdit(false);
    } catch (e) {
      setError(e.message);
    }
  };
  return (
    <li className="card booking-item" data-testid="my-booking" data-code={b.code}>
      <div className="booking-item__head">
        <strong>{b.code}</strong>
        <StatusBadge kind="booking" status={b.status} data-testid="booking-status" />
      </div>
      <p>
        {formatDateTime(b.at)} · {b.guests} khách · {bookingTableLabel(b)} · {b.purpose}
      </p>
      <DepositPanel booking={b} />
      {b.status === 'BOOKED' ? (
        <div className="drawer__actions">
          <Button size="sm" variant="secondary" onClick={() => setEdit((v) => !v)} data-testid="btn-edit-booking">
            Đổi lịch
          </Button>
          <Button size="sm" variant="danger-outline" onClick={() => { setError(''); setConfirm(true); }} data-testid="btn-cancel-booking">
            Hủy đặt bàn
          </Button>
          <Button size="sm" variant="ghost" icon="seat" disabled={b.deposit?.status === 'PENDING'} title={b.deposit?.status === 'PENDING' ? 'Cần đặt cọc trước' : undefined} onClick={() => { setError(''); setQrOpen((v) => !v); }} data-testid="btn-checkin-qr">
            Nhận bàn bằng QR
          </Button>
        </div>
      ) : null}
      {qrOpen ? (
        <div className="form-grid-2 booking-edit" data-testid="checkin-qr-form">
          <TextField label="Mã QR trên bàn" placeholder="Ví dụ QR-BAN-04 hoặc dán đường dẫn quét được" value={qr} onChange={(e) => setQr(e.target.value)} hint="Chỉ nhận được trong khoảng 30 phút trước giờ hẹn." data-testid="input-checkin-qr" />
          <Button onClick={checkIn} loading={qrBusy} disabled={!qr.trim()} data-testid="btn-confirm-checkin-qr">
            Nhận bàn
          </Button>
        </div>
      ) : null}
      {edit ? (
        <div className="form-grid-2 booking-edit">
          <TextField label="Ngày" type="date" value={date} onChange={(e) => setDate(e.target.value)} data-testid="edit-booking-date" />
          <SelectField label="Giờ" value={time} onChange={(e) => setTime(e.target.value)} options={times.map((t) => ({ value: t, label: t }))} data-testid="edit-booking-time" />
          <TextField label="Số khách" type="number" value={guests} onChange={(e) => setGuests(e.target.value)} data-testid="edit-booking-guests" />
          <Button onClick={save} data-testid="btn-save-booking">
            Lưu lịch mới
          </Button>
        </div>
      ) : null}
      {error ? (
        <p className="field__error" role="alert" data-testid="my-booking-error">
          {error}
        </p>
      ) : null}
      <ConfirmDialog
        open={confirm}
        title={`Hủy đặt bàn ${b.code}?`}
        description={`${formatDateTime(b.at)} · ${b.guests} khách · ${bookingTableLabel(b)}. Bàn sẽ được nhả cho khách khác.`}
        tone="danger"
        confirmLabel="Hủy đặt bàn"
        cancelLabel="Giữ lại"
        onCancel={() => setConfirm(false)}
        onConfirm={async () => {
          try {
            await cancelBooking(b.id, {}, user);
            onToast(`Đã hủy đặt bàn ${b.code}`);
          } catch (e) {
            setError(e.message);
          }
          setConfirm(false);
        }}
      />
    </li>
  );
}
