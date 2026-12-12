import { useState } from 'react';
import Button from '../../components/Button.jsx';
import Alert from '../../components/Alert.jsx';
import { TextField } from '../../components/Field.jsx';
import { validateCard, maskCard, formatCardInput, formatExpiryInput } from '../../utils/card.js';
import { formatMoney } from '../../utils/format.js';

const EMPTY = { number: '', holder: '', expiry: '', cvv: '' };

/**
 * Form thẻ TƯỢNG TRƯNG (demo): kiểm tra định dạng ở trình duyệt rồi gọi onPay({ last4 }).
 * Số thẻ và CVV chỉ nằm trong state của form, bị xóa ngay khi bấm thanh toán; không lưu, không gửi đi (kể cả backend).
 */
export function CardPaymentForm({ amount, busy = false, onPay, submitLabel = 'Thanh toán' }) {
  const [card, setCard] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const set = (k, fmt = (v) => v) => (e) => {
    setCard((c) => ({ ...c, [k]: fmt(e.target.value) }));
    if (errors[k]) setErrors((er) => ({ ...er, [k]: undefined }));
  };
  const submit = (e) => {
    e.preventDefault();
    const { fields, last4 } = validateCard(card);
    setErrors(fields);
    if (Object.keys(fields).length) return;
    const masked = maskCard(card.number);
    setCard(EMPTY); // xóa ngay số thẻ và CVV khỏi bộ nhớ của form
    onPay({ last4, masked, holder: card.holder.trim() });
  };
  return (
    <form className="card-pay" onSubmit={submit} noValidate data-testid="card-pay-form">
      <Alert tone="info">Thanh toán thẻ <strong>tượng trưng</strong> để demo: chỉ kiểm tra định dạng, không trừ tiền, không lưu hay gửi số thẻ, CVV.</Alert>
      <TextField label="Số thẻ" inputMode="numeric" autoComplete="off" placeholder="1234 5678 9012 3456" value={card.number} onChange={set('number', formatCardInput)} error={errors.number} data-testid="input-card-number" />
      <TextField label="Tên chủ thẻ" autoComplete="off" placeholder="NGUYEN VAN A" value={card.holder} onChange={set('holder', (v) => v.toUpperCase())} error={errors.holder} data-testid="input-card-holder" />
      <div className="form-grid">
        <TextField label="Ngày hết hạn" inputMode="numeric" autoComplete="off" placeholder="MM/YY" value={card.expiry} onChange={set('expiry', formatExpiryInput)} error={errors.expiry} data-testid="input-card-expiry" />
        <TextField label="CVV" type="password" inputMode="numeric" autoComplete="off" maxLength={4} placeholder="•••" value={card.cvv} onChange={set('cvv', (v) => v.replace(/\D/g, '').slice(0, 4))} error={errors.cvv} data-testid="input-card-cvv" />
      </div>
      <Button type="submit" block size="lg" icon="wallet" loading={busy} data-testid="btn-card-pay">
        {submitLabel} {amount != null ? formatMoney(amount) : ''}
      </Button>
    </form>
  );
}

// Khách tại bàn: thanh toán thẻ tượng trưng đã thay bằng "Chuyển khoản bằng mã QR" (TableQrPayment.jsx, ý kiến tester 3).
