import { useRef } from 'react';

/** Ô nhập mã OTP 6 số: tự chuyển ô, hỗ trợ dán cả mã, Backspace lùi ô. */
export default function OtpInput({ value, onChange, length = 6, error, label = 'Mã OTP', id = 'otp' }) {
  const refs = useRef([]);
  const digits = Array.from({ length }, (_, i) => value[i] ?? '');

  const setAt = (i, ch) => {
    const next = digits.slice();
    next[i] = ch;
    onChange(next.join('').slice(0, length));
  };

  const onInput = (i, e) => {
    const v = e.target.value.replace(/\D/g, '');
    if (!v) {
      setAt(i, '');
      return;
    }
    if (v.length > 1) {
      // Dán nhiều số vào một ô.
      const merged = (digits.slice(0, i).join('') + v).slice(0, length);
      onChange(merged);
      refs.current[Math.min(merged.length, length - 1)]?.focus();
      return;
    }
    setAt(i, v);
    if (i < length - 1) refs.current[i + 1]?.focus();
  };

  // Dán mã: lấy thẳng từ clipboard (không qua maxLength của ô), bỏ ký tự không phải số như "634-821".
  const onPaste = (i, e) => {
    const pasted = (e.clipboardData?.getData('text') ?? '').replace(/\D/g, '');
    if (!pasted) return;
    e.preventDefault();
    const merged = (digits.slice(0, i).join('') + pasted).slice(0, length);
    onChange(merged);
    refs.current[Math.min(merged.length, length - 1)]?.focus();
  };

  const onKeyDown = (i, e) => {
    if (e.key === 'Backspace' && !digits[i] && i > 0) {
      refs.current[i - 1]?.focus();
      setAt(i - 1, '');
    }
    if (e.key === 'ArrowLeft' && i > 0) refs.current[i - 1]?.focus();
    if (e.key === 'ArrowRight' && i < length - 1) refs.current[i + 1]?.focus();
  };

  return (
    <div className={`field ${error ? 'field--error' : ''}`}>
      <label className="field__label" htmlFor={`${id}-0`}>
        {label}
      </label>
      <div className="otp" role="group" aria-label={label} data-testid="input-otp">
        {digits.map((d, i) => (
          <input
            key={i}
            id={`${id}-${i}`}
            ref={(el) => {
              refs.current[i] = el;
            }}
            className="otp__cell"
            inputMode="numeric"
            autoComplete={i === 0 ? 'one-time-code' : 'off'}
            maxLength={length}
            value={d}
            onChange={(e) => onInput(i, e)}
            onPaste={(e) => onPaste(i, e)}
            onKeyDown={(e) => onKeyDown(i, e)}
            onFocus={(e) => e.target.select()}
            aria-label={`Số thứ ${i + 1}`}
            aria-invalid={error ? true : undefined}
          />
        ))}
      </div>
      {error ? (
        <p className="field__error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
