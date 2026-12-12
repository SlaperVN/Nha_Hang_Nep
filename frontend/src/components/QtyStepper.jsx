import { useEffect, useState } from 'react';
import Icon from './Icon.jsx';
import { MIN_QTY, MAX_QTY, validateQty } from '../api/cart.js';

/**
 * Ô số lượng có nút − / +. Gõ trực tiếp được; khi rời ô hoặc bấm Enter mới áp dụng.
 * Giá trị không hợp lệ (0, âm, số lẻ, trên 99) bị từ chối, hiện lỗi và giữ số cũ (TC-ORD-07, ORD-08).
 * onChange(qty) có thể trả Promise; lỗi từ API (nếu có) cũng được hiện ở đây.
 */
export default function QtyStepper({ value, onChange, label = 'Số lượng', disabled = false, size = 'md', id }) {
  const [text, setText] = useState(String(value));
  const [error, setError] = useState('');

  useEffect(() => setText(String(value)), [value]);

  const commit = async (raw) => {
    const err = validateQty(raw === '' ? NaN : raw);
    if (err) {
      setError(err);
      setText(String(value));
      return;
    }
    setError('');
    if (Number(raw) === value) {
      setText(String(value));
      return;
    }
    try {
      await onChange(Number(raw));
    } catch (e) {
      setError(e.message);
      setText(String(value));
    }
  };

  return (
    <div className={`qty qty--${size}`}>
      <div className={`qty__box ${error ? 'qty__box--error' : ''}`} role="group" aria-label={label}>
        <button
          type="button"
          className="qty__btn"
          onClick={() => commit(value - 1)}
          disabled={disabled || value <= MIN_QTY}
          aria-label={`Giảm ${label.toLowerCase()}`}
          data-testid="qty-dec"
        >
          <Icon name="minus" size={14} />
        </button>
        <input
          id={id}
          className="qty__input"
          inputMode="numeric"
          value={text}
          disabled={disabled}
          aria-label={label}
          aria-invalid={error ? true : undefined}
          onChange={(e) => {
            setText(e.target.value);
            if (error) setError('');
          }}
          onBlur={() => text !== String(value) && commit(text.trim())}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              commit(text.trim());
            }
          }}
          data-testid="qty-input"
        />
        <button
          type="button"
          className="qty__btn"
          onClick={() => commit(value + 1)}
          disabled={disabled || value >= MAX_QTY}
          aria-label={`Tăng ${label.toLowerCase()}`}
          data-testid="qty-inc"
        >
          <Icon name="plus" size={14} />
        </button>
      </div>
      {error ? (
        <p className="qty__error" role="alert" data-testid="qty-error">
          {error}
        </p>
      ) : null}
    </div>
  );
}
