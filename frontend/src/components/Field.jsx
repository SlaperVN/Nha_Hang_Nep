import { useId, useState } from 'react';
import Icon from './Icon.jsx';

/** Bọc nhãn + ô nhập + gợi ý + lỗi theo từng trường. */
export function Field({ label, hint, error, optional, htmlFor, children, className = '' }) {
  return (
    <div className={`field ${error ? 'field--error' : ''} ${className}`}>
      {label ? (
        <div className="field__label-row">
          <label className="field__label" htmlFor={htmlFor}>
            {label}
          </label>
          {optional ? <span className="field__optional">{optional}</span> : null}
        </div>
      ) : null}
      {children}
      {hint ? <p className="field__hint">{hint}</p> : null}
      {error ? (
        <p className="field__error" role="alert" id={`${htmlFor}-error`}>
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function TextField({ label, hint, error, optional, id, icon, className, inputClassName = '', ...inputProps }) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  return (
    <Field label={label} hint={hint} error={error} optional={optional} htmlFor={fieldId} className={className}>
      <div className={`input ${icon ? 'input--with-icon' : ''}`}>
        {icon ? <Icon name={icon} size={18} className="input__icon" /> : null}
        <input
          id={fieldId}
          className={`input__control ${inputClassName}`}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${fieldId}-error` : undefined}
          {...inputProps}
        />
      </div>
    </Field>
  );
}

export function PasswordField({ label, hint, error, id, className, ...inputProps }) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  const [visible, setVisible] = useState(false);
  return (
    <Field label={label} hint={hint} error={error} htmlFor={fieldId} className={className}>
      <div className="input input--with-action">
        <input
          id={fieldId}
          type={visible ? 'text' : 'password'}
          className="input__control"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${fieldId}-error` : undefined}
          {...inputProps}
        />
        <button
          type="button"
          className="input__action"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
        >
          <Icon name={visible ? 'eyeOff' : 'eye'} size={18} />
        </button>
      </div>
    </Field>
  );
}

export function SelectField({ label, hint, error, id, options = [], className, ...selectProps }) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  return (
    <Field label={label} hint={hint} error={error} htmlFor={fieldId} className={className}>
      <div className="input input--select">
        <select id={fieldId} className="input__control" aria-invalid={error ? true : undefined} {...selectProps}>
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <Icon name="chevronDown" size={16} className="input__chevron" />
      </div>
    </Field>
  );
}

export function TextAreaField({ label, hint, error, optional, id, maxLength, value = '', className, ...rest }) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  return (
    <Field label={label} hint={hint} error={error} optional={optional} htmlFor={fieldId} className={className}>
      <div className="input input--textarea">
        <textarea id={fieldId} className="input__control" maxLength={maxLength} value={value} {...rest} />
        {maxLength ? (
          <span className="input__counter">
            {value.length} / {maxLength}
          </span>
        ) : null}
      </div>
    </Field>
  );
}

/** Ô tìm kiếm có biểu tượng kính lúp. */
export function SearchInput({ placeholder, value, onChange, actionLabel, onAction, className = '', ...rest }) {
  return (
    <div className={`search ${className}`}>
      <Icon name="search" size={18} className="search__icon" />
      <input
        type="search"
        className="search__control"
        placeholder={placeholder}
        value={value}
        onChange={onChange}
        aria-label={placeholder}
        {...rest}
      />
      {actionLabel ? (
        <button type="button" className="search__action" onClick={onAction}>
          {actionLabel}
        </button>
      ) : null}
    </div>
  );
}
