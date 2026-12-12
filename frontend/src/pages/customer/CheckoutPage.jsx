import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Button from '../../components/Button.jsx';
import Icon from '../../components/Icon.jsx';
import Alert from '../../components/Alert.jsx';
import ClosedNotice from '../../components/ClosedNotice.jsx';
import NoteField from '../../components/NoteField.jsx';
import { TextField, SelectField } from '../../components/Field.jsx';
import { EmptyState, Skeleton } from '../../components/States.jsx';
import useCart from '../../hooks/useCart.js';
import { useAuth } from '../../auth/authContext.js';
import { placeTakeawayOrder, placeTableOrder, newIdempotencyKey } from '../../api/orders.js';
import { pickupSlots, pickupWindows, todayAtVN, pickupProblem, prepMinutes } from '../../api/clock.js';
import { getTableByQr } from '../../api/tables.js';
import { isRealApi } from '../../api/apiMode.js';
import { loadPublicSettings } from '../../api/real/settings.js';
import Chips from '../../components/Chips.jsx';
import { tableCodeOf, qrTokenOf } from '../../utils/tableCode.js';
import { validateNote } from '../../api/cart.js';
import { formatMoney, formatTime, formatDateTime } from '../../utils/format.js';
import CheckoutSteps from './CheckoutSteps.jsx';

/**
 * Thông tin nhận món — đặt mang đi (màn mới, theo phong cách "Giỏ hàng").
 * Khóa chống trùng: một khóa cho mỗi lần mở màn; bấm "Xác nhận đặt món" nhiều lần chỉ tạo một đơn (TC-ORD-12).
 */
export default function CheckoutPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const cart = useCart();
  const real = isRealApi();
  // Backend thật: giờ lấy theo giờ thật và giờ mở cửa (tải /settings/public một lần rồi tính lại danh sách giờ).
  const [settingsTick, setSettingsTick] = useState(0);
  useEffect(() => {
    if (real) loadPublicSettings().then(() => setSettingsTick((n) => n + 1));
  }, [real]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const slots = useMemo(() => pickupSlots(), [settingsTick]);
  const windows = pickupWindows();
  const [form, setForm] = useState({ name: user.fullName, phone: user.phone ?? '', pickupAt: slots[1] ?? slots[0] ?? '', note: '' });
  // Ăn tại bàn: gọi món theo mã bàn (luồng QR/table token). Backend v3 không cho khách đăng nhập tạo đơn TAI_BAN
  // bằng tài khoản (USE_TABLE_QR) nên phải đi đường mã QR của bàn — cả mô phỏng lẫn thật.
  const [mode, setMode] = useState('TAKEAWAY');
  const [tableCode, setTableCode] = useState('');
  // Giờ nhập tay (chế độ thật): "HH:mm" hôm nay theo giờ VN; hợp lệ thì thay giờ chọn trong danh sách.
  const [customTime, setCustomTime] = useState('');
  const onCustomTime = (e) => {
    const v = e.target.value;
    setCustomTime(v);
    if (!v) {
      setErrors((er) => ({ ...er, pickupAt: undefined }));
      return;
    }
    const at = todayAtVN(v);
    const problem = pickupProblem(at);
    setErrors((er) => ({ ...er, pickupAt: problem ?? undefined }));
    if (!problem) setForm((f) => ({ ...f, pickupAt: at }));
  };
  useEffect(() => {
    if (!form.pickupAt && slots.length) setForm((f) => ({ ...f, pickupAt: slots[1] ?? slots[0] }));
  }, [slots, form.pickupAt]);
  const [errors, setErrors] = useState({});
  const [failure, setFailure] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  // Khóa chống trùng riêng cho Mang đi và Ăn tại bàn: cùng khóa mà khác nội dung thì backend trả 409.
  const keyRef = useRef(newIdempotencyKey());
  const dineKeyRef = useRef(newIdempotencyKey());
  const inFlight = useRef(false);

  const { lines, count, subtotal } = cart;
  const empty = lines !== null && lines.length === 0;
  const noteError = validateNote(form.note);

  const set = (key) => (e) => {
    const v = typeof e === 'string' ? e : e.target.value;
    setForm((f) => ({ ...f, [key]: v }));
    if (errors[key]) setErrors((er) => ({ ...er, [key]: undefined }));
  };

  const place = async () => {
    // Chặn bấm lặp trong lúc yêu cầu đang chạy; nếu yêu cầu lặp vẫn tới máy chủ, khóa chống trùng bảo đảm chỉ một đơn.
    if (inFlight.current) return;
    inFlight.current = true;
    setSubmitting(true);
    setFailure(null);
    try {
      if (mode === 'DINE_IN') {
        // Thật: mã QR của backend phân biệt hoa/thường (giữ nguyên). Mô phỏng: mã bàn dạng QR-BAN-05 (chữ hoa).
        const code = isRealApi() ? qrTokenOf(tableCode) : tableCodeOf(tableCode);
        if (!code) {
          setErrors({ tableCode: 'Nhập mã bàn in trên bàn (ví dụ QR-BAN-05).' });
          throw Object.assign(new Error('Vui lòng nhập mã bàn.'), { code: 'VALIDATION_ERROR' });
        }
        // Luồng QR sẵn có: lấy table token theo mã bàn rồi gọi món bằng token đó.
        const table = await getTableByQr(code);
        await placeTableOrder({ tableId: table.id, items: lines, note: form.note, source: 'QR' }, { idempotencyKey: dineKeyRef.current });
        await cart.clear();
        navigate(`/qr/${encodeURIComponent(code)}/don`, { replace: true, state: { sentBatch: 1 } });
        return;
      }
      const { order } = await placeTakeawayOrder(
        { customer: { name: form.name, phone: form.phone }, pickupAt: form.pickupAt, note: form.note, items: lines },
        { idempotencyKey: keyRef.current, userId: user.id },
      );
      await cart.clear();
      navigate(`/khach/don-hang/${order.id}`, { replace: true, state: { justPlaced: true } });
    } catch (e) {
      if (e.code === 'IDEMPOTENCY_KEY_MISMATCH') {
        keyRef.current = newIdempotencyKey();
        dineKeyRef.current = newIdempotencyKey();
      }
      if (e.details?.fields) setErrors(e.details.fields);
      setFailure({ code: e.code, message: e.message, dishes: e.details?.dishes ?? [] });
      inFlight.current = false;
      setSubmitting(false);
    }
  };

  return (
    <div data-testid="checkout-page">
      <nav className="breadcrumb" aria-label="Đường dẫn">
        <Link to="/khach/thuc-don">Thực đơn</Link>
        <Icon name="chevronRight" size={12} />
        <Link to="/khach/gio-hang">Giỏ hàng</Link>
        <Icon name="chevronRight" size={12} />
        <span aria-current="page">Thông tin nhận món</span>
      </nav>
      <CheckoutSteps current={1} />
      <div className="row-between cart-head">
        <div>
          <p className="eyebrow">{mode === 'DINE_IN' ? 'Ăn tại bàn · Gọi món theo mã bàn' : 'Mang đi · Tự đến lấy tại Nếp'}</p>
          <h1 className="page-header__title">Thông tin nhận món</h1>
          <p className="page-header__desc">Cho Nếp biết ai đến lấy và lúc nào, bếp sẽ canh để món còn nóng khi bạn tới.</p>
        </div>
        <Link to="/khach/gio-hang" className="link-arrow">
          <Icon name="arrowLeft" size={14} /> Quay lại giỏ hàng
        </Link>
      </div>

      <ClosedNotice doing="đặt món" />
      {failure ? (
        <Alert
          tone="error"
          title={failure.code === 'DISH_SOLD_OUT' || failure.code === 'DISH_UNAVAILABLE' ? 'Có món vừa hết' : failure.code === 'OUT_OF_STOCK' ? 'Món không đủ số phần' : failure.code === 'EMPTY_CART' ? 'Giỏ hàng đang trống' : 'Chưa thể đặt món'}
          data-testid="error-message"
          className="checkout-alert"
          action={
            ['DISH_SOLD_OUT', 'DISH_UNAVAILABLE', 'OUT_OF_STOCK'].includes(failure.code) ? (
              <Button variant="ghost" to="/khach/gio-hang" iconRight="arrowRight">
                Sửa giỏ hàng
              </Button>
            ) : null
          }
        >
          {failure.code === 'VALIDATION_ERROR' ? 'Vui lòng kiểm tra các mục được đánh dấu bên dưới.' : failure.message}
        </Alert>
      ) : null}

      {lines === null ? (
        <Skeleton height={300} />
      ) : (
        <div className="cart-layout">
          <section className="card checkout-form" aria-label="Thông tin người nhận">
            {(
              <Chips
                label="Hình thức"
                value={mode}
                onChange={(v) => {
                  setMode(v);
                  setErrors({});
                  setFailure(null);
                }}
                options={[
                  { value: 'TAKEAWAY', label: 'Mang đi' },
                  { value: 'DINE_IN', label: 'Ăn tại bàn' },
                ]}
              />
            )}
            {mode === 'DINE_IN' ? (
              <div data-testid="dine-in-form">
                <h2 className="card-title">Bàn của bạn</h2>
                <TextField
                  label="Mã bàn"
                  placeholder="Ví dụ QR-BAN-05"
                  value={tableCode}
                  onChange={(e) => {
                    setTableCode(e.target.value);
                    if (errors.tableCode) setErrors((er) => ({ ...er, tableCode: undefined }));
                  }}
                  error={errors.tableCode}
                  hint="Nhập mã in dưới tem QR trên bàn, hoặc dán đường dẫn có được khi quét QR. Quét QR bằng camera điện thoại cũng mở thẳng trang gọi món của bàn. Bàn cần đang được phục vụ (nhân viên đã mở bàn)."
                  data-testid="input-table-code"
                />
              </div>
            ) : null}
            {mode === 'TAKEAWAY' ? (<>
            <h2 className="card-title">Người đến lấy món</h2>
            <div className="form-grid">
              <TextField label="Tên người nhận" value={form.name} onChange={set('name')} error={errors.name} autoComplete="name" data-testid="input-customer-name" />
              <TextField
                label="Số điện thoại"
                value={form.phone}
                onChange={set('phone')}
                error={errors.phone}
                inputMode="tel"
                autoComplete="tel"
                placeholder="Nhập số điện thoại liên hệ"
                data-testid="input-customer-phone"
              />
              <SelectField
                className="form-grid__full"
                label="Giờ lấy món (hôm nay)"
                value={form.pickupAt}
                onChange={(e) => {
                  setCustomTime('');
                  set('pickupAt')(e);
                }}
                error={errors.pickupAt}
                hint={real ? `Bếp cần ít nhất ${prepMinutes()} phút chuẩn bị. Nhận đơn mang đi trong giờ mở cửa: ${windows.map((w) => `${w.from}–${w.to}`).join(', ')}.` : 'Bếp cần ít nhất 15 phút chuẩn bị. Nhận đơn mang đi đến 21:30.'}
                options={[
                  { value: '', label: 'Chọn giờ lấy' },
                  ...slots.map((s) => ({ value: s, label: formatTime(s) })),
                  // Giờ nhập tay không trùng mốc 15 phút: thêm vào danh sách để ô chọn hiện đúng giờ đang dùng.
                  ...(form.pickupAt && !slots.includes(form.pickupAt) ? [{ value: form.pickupAt, label: formatTime(form.pickupAt) }] : []),
                ]}
                data-testid="input-pickup"
              />
              {real ? (
                <TextField
                  label="Hoặc nhập giờ khác"
                  type="time"
                  value={customTime}
                  onChange={onCustomTime}
                  hint={form.pickupAt ? `Đến lấy lúc ${formatDateTime(form.pickupAt)}` : 'Nhập giờ dạng HH:mm'}
                  data-testid="input-pickup-time"
                />
              ) : null}
            </div>
            </>) : null}
            <NoteField label="Lời nhắn cho Nếp" value={form.note} onChange={set('note')} placeholder="Bạn cần thêm dụng cụ ăn uống hoặc có lưu ý đặc biệt?" testId="input-order-note" />
            {errors.note && !noteError ? (
              <p className="field__error" role="alert">
                {errors.note}
              </p>
            ) : null}
          </section>

          <aside className="card cart-side" aria-label="Đơn của bạn">
            <h2 className="card-title">Đơn của bạn</h2>
            {empty ? (
              <EmptyState compact icon="cart" title="Giỏ hàng đang trống" description="Hãy chọn ít nhất một món trước khi đặt." actionLabel="Chọn món" actionTo="/khach/thuc-don" />
            ) : (
              <ul className="checkout-lines">
                {lines.map((l) => (
                  <li key={l.dishId} className="row-between" data-testid="checkout-line">
                    <span>
                      {l.name} <span className="muted">× {l.qty}</span>
                      {l.note ? <span className="subtle checkout-lines__note">{l.note}</span> : null}
                    </span>
                    <strong>{formatMoney(l.price * l.qty)}</strong>
                  </li>
                ))}
              </ul>
            )}
            <hr className="auth-divider" />
            <div className="row-between">
              <span className="muted">Tạm tính ({count} phần)</span>
              <strong data-testid="checkout-subtotal">{formatMoney(subtotal)}</strong>
            </div>
            <p className="subtle">Giảm giá, phí dịch vụ và VAT được tách dòng trên hóa đơn khi thanh toán tại quầy.</p>
            <Button
              size="lg"
              block
              iconRight="arrowRight"
              onClick={place}
              loading={submitting}
              disabled={empty || Boolean(noteError)}
              data-testid="btn-place-order"
            >
              Xác nhận đặt món
            </Button>
            {empty ? (
              <p className="field__error" role="alert" data-testid="empty-cart-message">
                Giỏ hàng đang trống. Vui lòng chọn món trước khi đặt.
              </p>
            ) : null}
          </aside>
        </div>
      )}
    </div>
  );
}
