import { useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import PageHeader from '../../components/PageHeader.jsx';
import Button from '../../components/Button.jsx';
import Alert from '../../components/Alert.jsx';
import Icon from '../../components/Icon.jsx';
import { SelectField, TextField } from '../../components/Field.jsx';
import useLive from '../../hooks/useLive.js';
import { useAuth } from '../../auth/authContext.js';
import { getTables } from '../../api/tables.js';
import { getOpenOrders } from '../../api/kitchen.js';
import { newIdempotencyKey } from '../../api/orders.js';
import { orderForTable, takeawayForCustomer } from '../../api/staffTables.js';
import { pickupSlots, pickupProblem, prepMinutes } from '../../api/clock.js';
import { isVietnamPhone } from '../../utils/validation.js';
import { formatDateTime } from '../../utils/format.js';
import { isRealApi } from '../../api/apiMode.js';
import { formatMoney } from '../../utils/format.js';
import { DishPicker, DraftLines } from './StaffShared.jsx';
import { addLine } from './draftLines.js';
import { tableNo } from '../../utils/tableCode.js';
import { ticketCount, batchText } from '../../utils/kitchenSend.js';

/**
 * Tạo đơn cho khách tại chỗ (ảnh "Biểu mẫu tạo và cập nhật đơn").
 * Bắt buộc chọn bàn (TC-ORD-05). Bàn đã có đơn mở: món được thêm vào đơn đó thành đợt mới (BR-19).
 */
export default function OrderFormPage({ base, eyebrow }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const tables = useLive(() => getTables(), ['tables'], []);
  const open = useLive(() => getOpenOrders(), ['orders'], []);
  // Đặt món hộ khách từ sơ đồ bàn ("Mở bàn" / "Đặt món hộ khách"): bàn chọn sẵn qua ?ban=<id>.
  const [params] = useSearchParams();
  const [tableId, setTableId] = useState(params.get('ban') ?? '');
  const [lines, setLines] = useState([]);
  const [guests, setGuests] = useState('2');
  // Loại đơn: tại bàn hoặc mang đi (khách gọi điện / đến quầy nhờ phục vụ đặt).
  const [mode, setMode] = useState('DINE_IN');
  const [cust, setCust] = useState({ name: '', phone: '' });
  const [pickupAt, setPickupAt] = useState('');
  const takeaway = mode === 'TAKEAWAY';
  const slots = useMemo(() => pickupSlots(), [mode]); // eslint-disable-line react-hooks/exhaustive-deps
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const keyRef = useRef(newIdempotencyKey());

  // Bàn nhận đơn: Đang phục vụ (gọi thêm), Trống hoặc Đã đặt trước (tạo đơn = nhận bàn, bàn chuyển Đang phục vụ — TC-TBL-02).
  // Backend thật từ chối mở bàn "Đã đặt trước" (TABLE_RESERVED: phải nhận bàn ở màn Đặt bàn, sau khi khách đặt cọc) nên không liệt kê.
  const serving = (tables.data ?? []).filter((t) => ['SERVING', 'EMPTY', ...(isRealApi() ? [] : ['RESERVED'])].includes(t.status));
  const statusName = { SERVING: 'Đang phục vụ', EMPTY: 'Trống', RESERVED: 'Đã đặt trước' };
  const openOrder = useMemo(() => (open.data ?? []).find((o) => o.type === 'DINE_IN' && o.table === tableId), [open.data, tableId]);
  const chosen = serving.find((t) => t.id === tableId);
  const needsGuests = chosen?.status === 'EMPTY' && !openOrder;
  const subtotal = lines.reduce((s, l) => s + l.price * l.qty, 0);

  const inFlight = useRef(false);
  const submit = async () => {
    // Chặn bấm đúp khi đang gửi (khóa chống trùng vẫn bảo đảm backend chỉ tạo một đơn).
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    try {
      if (takeaway) {
        const fields = {};
        if (!cust.name.trim()) fields.name = 'Nhập tên người nhận.';
        if (!isVietnamPhone(cust.phone)) fields.phone = 'Nhập số điện thoại gồm 10 chữ số, bắt đầu bằng 0.';
        if (!pickupAt) fields.pickupAt = 'Chọn giờ khách đến lấy.';
        else if (pickupProblem(pickupAt)) fields.pickupAt = pickupProblem(pickupAt);
        if (Object.keys(fields).length) throw Object.assign(new Error(Object.values(fields)[0]), { code: 'VALIDATION_ERROR', fields });
        const r = await takeawayForCustomer({ customer: cust, pickupAt, items: lines }, user, { idempotencyKey: keyRef.current });
        navigate(`${base}/${r.order.id}`, { state: { message: `Đã tạo đơn mang đi ${r.order.code} cho ${cust.name.trim()}, lấy lúc ${formatDateTime(pickupAt)}.` } });
        return;
      }
      // Thật (v6): mở bàn hoặc dùng đơn đang mở -> POST /orders/:id/items -> POST /orders/:id/confirm (gửi bếp). Mô phỏng: tạo đơn và gửi bếp.
      const res = await orderForTable({ tableId, guests: needsGuests ? Math.max(1, Number.parseInt(guests, 10) || 1) : undefined, items: lines }, user, { idempotencyKey: keyRef.current });
      navigate(`${base}/${res.order.id}`, { state: { message: res.appended ? `Đã gọi thêm ${batchText(res.batch)} vào đơn ${res.order.code}${ticketCount(res) === 0 ? ' (không có món mới cần gửi bếp)' : ' · bếp đã nhận phiếu'}.` : `Đã tạo đơn ${res.order.code} và gửi xuống bếp.` } });
    } catch (e) {
      if (e.code === 'IDEMPOTENCY_KEY_MISMATCH') keyRef.current = newIdempotencyKey();
      setError(e);
      setBusy(false);
      inFlight.current = false;
    }
  };

  return (
    <div data-testid="order-form">
      <Link to={base} className="link-arrow">
        <Icon name="arrowLeft" size={14} /> Về danh sách đơn
      </Link>
      <PageHeader eyebrow={eyebrow} title="Đặt món hộ khách" description="Chọn bàn, thêm món rồi gửi xuống bếp. Bàn Trống được mở cho khách (Đang phục vụ); bàn đã có đơn thì món được gọi thêm vào đơn đó." />
      {error ? (
        <Alert tone="error" title="Chưa gửi được đơn" data-testid="error-message" className="checkout-alert">
          {error.message}
        </Alert>
      ) : null}
      <div className="cart-layout cart-layout--staff">
        <section className="card checkout-form">
          <SelectField
            label="Loại đơn"
            value={mode}
            onChange={(e) => {
              setMode(e.target.value);
              setError(null);
            }}
            options={[{ value: 'DINE_IN', label: 'Tại bàn' }, { value: 'TAKEAWAY', label: 'Mang đi' }]}
            data-testid="select-order-mode"
          />
          {takeaway ? (
            <>
              <TextField label="Tên người nhận" value={cust.name} onChange={(e) => setCust((c) => ({ ...c, name: e.target.value }))} data-testid="input-cust-name" />
              <TextField label="Số điện thoại" inputMode="tel" value={cust.phone} onChange={(e) => setCust((c) => ({ ...c, phone: e.target.value }))} data-testid="input-cust-phone" />
              <SelectField
                label="Giờ khách đến lấy"
                value={pickupAt}
                onChange={(e) => setPickupAt(e.target.value)}
                hint={`Bếp cần ít nhất ${prepMinutes()} phút chuẩn bị.`}
                options={[{ value: '', label: 'Chọn giờ lấy' }, ...slots.map((t) => ({ value: t, label: formatDateTime(t) }))]}
                data-testid="select-pickup"
              />
            </>
          ) : (
          <SelectField
            label="Bàn"
            value={tableId}
            onChange={(e) => {
              setTableId(e.target.value);
              setError(null);
            }}
            error={error?.code === 'TABLE_REQUIRED' ? 'Vui lòng chọn bàn trước khi gửi đơn.' : undefined}
            options={[{ value: '', label: 'Chọn bàn' }, ...serving.map((t) => ({ value: t.id, label: `${t.name} · ${t.area} · ${t.seats} chỗ · ${statusName[t.status]}` }))]}
            data-testid="select-table"
          />
          )}
          {!takeaway && needsGuests ? (
            <TextField label="Số khách" type="number" min="1" value={guests} onChange={(e) => setGuests(e.target.value)} hint="Phục vụ mở bàn và gọi món lần đầu cho khách, sau đó khách có thể quét QR trên bàn để gọi thêm." data-testid="input-guests" />
          ) : null}
          {!takeaway && openOrder ? (
            <Alert tone="info" data-testid="open-order-info">
              {`Bàn ${tableNo(serving.find((t) => t.id === tableId) ?? { id: tableId })} đang có đơn ${openOrder.code}: món sẽ được thêm vào đơn này thành đợt gọi mới.`}
            </Alert>
          ) : null}
          <h2 className="card-title">Thực đơn</h2>
          <DishPicker onAdd={(d) => setLines((ls) => addLine(ls, d))} />
        </section>
        <aside className="card cart-side">
          <h2 className="card-title">Món đã chọn</h2>
          <DraftLines lines={lines} setLines={setLines} />
          <div className="row-between">
            <span className="muted">Tạm tính</span>
            <strong data-testid="draft-subtotal">{formatMoney(subtotal)}</strong>
          </div>
          <Button size="lg" block iconRight="arrowRight" onClick={submit} loading={busy} disabled={!lines.length} data-testid="btn-place-order">
            {!takeaway && openOrder ? 'Gọi thêm vào đơn' : 'Gửi xuống bếp'}
          </Button>
        </aside>
      </div>
    </div>
  );
}
