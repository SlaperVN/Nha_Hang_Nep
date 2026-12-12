import { useEffect, useId, useRef, useState } from 'react';
import Icon from './Icon.jsx';
import Button from './Button.jsx';

/**
 * Hộp thoại xác nhận (theo ảnh "Xác nhận đăng xuất").
 * requireReason: bắt buộc nhập lý do (dùng cho hủy món / hủy đơn ở đợt sau).
 * onConfirm(reason) có thể trả về Promise; nút xác nhận hiển thị trạng thái đang xử lý.
 */
export default function ConfirmDialog({
  open,
  title,
  description,
  icon = 'info',
  tone = 'primary',
  confirmLabel = 'Xác nhận',
  confirmIcon,
  cancelLabel = 'Hủy',
  requireReason = false,
  reasonLabel = 'Lý do',
  reasonPlaceholder = 'Nhập lý do…',
  onConfirm,
  onCancel,
}) {
  const titleId = useId();
  const descId = useId();
  const dialogRef = useRef(null);
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return undefined;
    setReason('');
    setReasonError('');
    setBusy(false);
    const previous = document.activeElement;
    const onKey = (e) => {
      if (e.key === 'Escape') onCancel?.();
      if (e.key === 'Tab' && dialogRef.current) {
        const focusables = dialogRef.current.querySelectorAll(
          'button:not([disabled]), textarea, input, [href], [tabindex]:not([tabindex="-1"])',
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    const t = setTimeout(() => dialogRef.current?.querySelector('[data-autofocus]')?.focus(), 0);
    return () => {
      clearTimeout(t);
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
      previous?.focus?.();
    };
  }, [open, onCancel]);

  if (!open) return null;

  const handleConfirm = async () => {
    if (requireReason && !reason.trim()) {
      setReasonError('Vui lòng nhập lý do trước khi xác nhận.');
      return;
    }
    setBusy(true);
    try {
      await onConfirm?.(reason.trim());
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="dialog-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onCancel?.()}>
      <div
        className="dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descId : undefined}
        ref={dialogRef}
        data-testid="confirm-dialog"
      >
        <div className="dialog__head">
          <span className={`dialog__icon dialog__icon--${tone}`}>
            <Icon name={icon} size={22} />
          </span>
          <button type="button" className="dialog__close" onClick={onCancel} aria-label="Đóng">
            <Icon name="x" size={18} />
          </button>
        </div>
        <h2 className="dialog__title" id={titleId}>
          {title}
        </h2>
        {description ? (
          <p className="dialog__desc" id={descId}>
            {description}
          </p>
        ) : null}
        {requireReason ? (
          <div className={`field ${reasonError ? 'field--error' : ''}`}>
            <label className="field__label" htmlFor={`${titleId}-reason`}>
              {reasonLabel} <span className="field__required">*</span>
            </label>
            <div className="input input--textarea">
              <textarea
                id={`${titleId}-reason`}
                className="input__control"
                rows={3}
                maxLength={200}
                placeholder={reasonPlaceholder}
                value={reason}
                onChange={(e) => {
                  setReason(e.target.value);
                  if (reasonError) setReasonError('');
                }}
                data-testid="input-cancel-reason"
              />
            </div>
            {reasonError ? (
              <p className="field__error" role="alert">
                {reasonError}
              </p>
            ) : null}
          </div>
        ) : null}
        <div className="dialog__actions">
          <Button variant="secondary" onClick={onCancel} disabled={busy} data-autofocus>
            {cancelLabel}
          </Button>
          <Button
            variant={tone === 'danger' ? 'danger' : 'primary'}
            icon={confirmIcon}
            onClick={handleConfirm}
            loading={busy}
            data-testid="btn-confirm"
          >
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}
