import { useId } from 'react';
import { NOTE_MAX } from '../api/cart.js';

/**
 * Ô ghi chú giới hạn 200 ký tự. Không cắt ngầm: nếu dán/nhập quá 200 ký tự,
 * bộ đếm chuyển đỏ và hiện thông báo; nơi dùng phải chặn lưu (TC-ORD-13).
 */
export default function NoteField({ label, value, onChange, placeholder, optional = 'Không bắt buộc', rows = 3, testId, max = NOTE_MAX }) {
  const id = useId();
  const over = value.length > max;
  return (
    <div className={`field ${over ? 'field--error' : ''}`}>
      <div className="field__label-row">
        <label className="field__label" htmlFor={id}>
          {label}
        </label>
        {optional ? <span className="field__optional">{optional}</span> : null}
      </div>
      <div className="input input--textarea">
        <textarea
          id={id}
          className="input__control"
          rows={rows}
          value={value}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={over || undefined}
          data-testid={testId}
        />
        <span className={`input__counter ${over ? 'input__counter--over' : ''}`} data-testid={testId ? `${testId}-counter` : undefined}>
          {value.length} / {max}
        </span>
      </div>
      {over ? (
        <p className="field__error" role="alert" data-testid="note-error">
          Ghi chú tối đa {max} ký tự. Vui lòng rút gọn thêm {value.length - max} ký tự.
        </p>
      ) : null}
    </div>
  );
}
