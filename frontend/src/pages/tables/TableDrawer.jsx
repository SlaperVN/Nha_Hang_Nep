import { useEffect, useId, useRef } from 'react';
import { Link } from 'react-router-dom';
import Button from '../../components/Button.jsx';
import Icon from '../../components/Icon.jsx';
import StatusBadge from '../../components/StatusBadge.jsx';
import { ORDER_STATUS } from '../../utils/status.js';
import { formatMoney, formatDateTime } from '../../utils/format.js';
import { now } from '../../api/clock.js';
import QrCode from '../../components/LazyQrCode.jsx';
import { printElement } from '../../utils/print.js';
import { isRealApi } from '../../api/apiMode.js';
import { tableNo } from '../../utils/tableCode.js';

/**
 * Ngăn chi tiết bàn (ảnh "Chi tiết bàn A02"): thông tin bàn, mã QR, đặt bàn liên quan, đơn món đang mở;
 * thao tác: cập nhật trạng thái, chuyển bàn, gộp bàn; Quản lý thêm "Chỉnh sửa thông tin", "Xóa bàn".
 */
export default function TableDrawer({ table: t, manage, readOnly = false, ordersBase, payBase, onClose, onAction }) {
  const qrRef = useRef(null);
  const qrUrl = `${typeof window !== 'undefined' ? window.location.origin : ''}/qr/${t.qr}`;
  const titleId = useId();
  const ref = useRef(null);
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && !document.querySelector('.dialog-backdrop .modal') && onClose();
    document.addEventListener('keydown', onKey);
    ref.current?.focus();
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const canMove = Boolean(t.order) && ['SERVING', 'WAITING_PAYMENT'].includes(t.status);
  return (
    <div className="drawer-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <aside className="drawer" role="dialog" aria-modal="true" aria-labelledby={titleId} data-testid="table-drawer" data-table-id={t.id} tabIndex={-1} ref={ref}>
        <header className="drawer__head">
          <div>
            <p className="eyebrow">{manage ? 'Quản lý bàn / Chi tiết' : 'Sơ đồ bàn / Chi tiết'}</p>
            <h2 className="drawer__title" id={titleId}>
              {t.name}
            </h2>
          </div>
          <button type="button" className="dialog__close" onClick={onClose} aria-label="Đóng">
            <Icon name="x" size={20} />
          </button>
        </header>

        <div className="drawer__body">
          <div className="drawer__status">
            <StatusBadge kind="table" status={t.status} data-testid="drawer-status" />
            <span>{formatDateTime(now())}</span>
          </div>
          <dl className="drawer__facts">
            <div>
              <dt>Khu vực</dt>
              <dd>
                {t.area} · {t.floor}
              </dd>
            </div>
            <div>
              <dt>Sức chứa</dt>
              <dd>{t.seats} chỗ ngồi</dd>
            </div>
            <div>
              <dt>Khách đang ngồi</dt>
              <dd>{t.guests ? `${t.guests} khách` : '—'}</dd>
            </div>
            {t.order ? (
              <div>
                <dt>Bắt đầu phục vụ</dt>
                <dd>{formatDateTime(t.order.createdAt)}</dd>
              </div>
            ) : null}
            <div>
              <dt>Mã QR gọi món</dt>
              <dd data-testid="table-qr">
                <Link to={`/qr/${t.qr}`} target="_blank" rel="noreferrer" className="link-arrow">
                  {t.qr} <Icon name="arrowUpRight" size={13} />
                </Link>
              </dd>
            </div>
          </dl>
          {t.note ? (
            <div className="drawer__note">
              <p className="eyebrow">Ghi chú bàn</p>
              <p>{t.note}</p>
            </div>
          ) : null}

          <div className="drawer__actions">
            {manage ? (
              <Button variant="secondary" icon="settings" onClick={() => onAction('edit')} data-testid="btn-edit-table">
                Chỉnh sửa thông tin
              </Button>
            ) : null}
            {!readOnly ? (
              <Button icon="refresh" onClick={() => onAction('status')} data-testid="btn-update-status">
                Cập nhật trạng thái
              </Button>
            ) : (
              <p className="subtle" data-testid="read-only-note">Thu ngân chỉ xem sơ đồ bàn, không đổi trạng thái hay chuyển, gộp bàn.</p>
            )}
            {/* Ý kiến tester 7, 8: mở bàn trống, đặt món hộ khách. */}
            {!readOnly && t.status === 'EMPTY' ? (
              <Button icon="users" onClick={() => onAction('open')} data-testid="btn-open-table">
                Mở bàn
              </Button>
            ) : null}
            {!readOnly && ordersBase && t.status === 'SERVING' ? (
              <Button variant="secondary" icon="utensils" to={`${ordersBase}/tao?ban=${encodeURIComponent(t.id)}`} data-testid="btn-order-for-guest">
                Đặt món hộ khách
              </Button>
            ) : null}
            {canMove && !readOnly ? (
              <>
                <Button variant="secondary" icon="arrowRight" onClick={() => onAction('transfer')} data-testid="btn-transfer">
                  Chuyển bàn
                </Button>
                <Button variant="secondary" icon="plus" onClick={() => onAction('merge')} data-testid="btn-merge">
                  Gộp bàn
                </Button>
              </>
            ) : null}
          </div>

          {t.reservation ? (
            <section className="drawer-card" data-testid="drawer-reservation">
              <div className="drawer-card__head">
                <h3>Đặt bàn liên quan</h3>
                <Icon name="calendar" size={18} />
              </div>
              <p>
                <strong>
                  {t.reservation.code} · {t.reservation.name}
                </strong>
              </p>
              <p className="cell-sub">
                {t.reservation.guests} khách · {t.reservation.at} · Đã xác nhận
              </p>
            </section>
          ) : null}

          {t.order ? (
            <section className="drawer-card" data-testid="drawer-order">
              <div className="drawer-card__head">
                <h3>Đơn món {t.order.code}</h3>
                <Icon name="receipt" size={18} />
              </div>
              <div className="drawer-card__row">
                <StatusBadge kind="order" status={t.order.status} label={ORDER_STATUS[t.order.status]?.label} />
                <strong className="drawer-card__money">{formatMoney(t.order.total)}</strong>
              </div>
              <p className="cell-sub">
                Chưa thanh toán · {t.order.portions != null ? `${t.order.portions} phần` : `${t.order.lines ?? 0} món`}{t.order.readyPortions ? ` · ${t.order.readyPortions} phần đã sẵn sàng` : ''}
              </p>
              <div className="drawer__actions">
                {payBase ? (
                  <Button size="sm" icon="wallet" to={`${payBase}/${t.order.id}`} data-testid="btn-pay-table">
                    Thanh toán
                  </Button>
                ) : null}
                <Button variant="secondary" size="sm" icon="arrowUpRight" to={`${ordersBase}/${t.order.id}`} data-testid="btn-view-order">
                  Xem đơn món
                </Button>
              </div>
            </section>
          ) : null}

          {/* Ý kiến tester 8: phục vụ cũng thấy mã QR bàn (backend v6 trả ma_xac_thuc_qr); thu ngân thì không. */}
          {manage || !readOnly ? (
            <section className="drawer-card" data-testid="table-qr-card">
              <div className="drawer-card__head">
                <h3>Mã QR gọi món</h3>
                <Icon name="grid" size={18} />
              </div>
              <div className="table-qr-card">
                <div className="table-qr-print" ref={qrRef}>
                  <QrCode value={qrUrl} size={132} label={`Mã QR gọi món bàn ${tableNo(t)}`} data-testid="table-qr-image" />
                  <p className="table-qr-print__label">
                    Bàn {tableNo(t)} · Quét để gọi món
                  </p>
                </div>
                <div className="table-qr-card__info">
                  <span className="table-qr-card__title">{t.qr ?? 'Chưa có mã QR hiệu lực'}</span>
                  <span className="cell-sub">Khách quét mã để xem thực đơn và gọi món tại bàn {tableNo(t)}.</span>
                  <Button variant="secondary" size="sm" icon="printer" onClick={() => printElement(qrRef.current)} disabled={!t.qr} data-testid="btn-print-table-qr">
                    In mã QR
                  </Button>
                  {/* Chỉ Quản lý được sinh lại QR (POST /tables/:id/qr). */}
                  {manage && isRealApi() ? (
                    <Button variant="ghost" size="sm" icon="refresh" onClick={() => onAction('regen-qr')} data-testid="btn-regen-table-qr">
                      Đổi mã QR
                    </Button>
                  ) : null}
                </div>
              </div>
            </section>
          ) : null}

          <p className="field__hint">Chỉ chuyển bàn về Trống sau khi hoàn tất phục vụ, thanh toán và dọn bàn. Không xóa hoặc hủy đơn chưa thanh toán.</p>
        </div>

        <footer className="drawer__foot">
          {manage ? (
            <Button variant="danger-outline" icon="trash" onClick={() => onAction('delete')} data-testid="btn-delete-table">
              Xóa bàn
            </Button>
          ) : (
            <span />
          )}
          <Button variant="secondary" onClick={onClose} data-testid="btn-close-drawer">
            Đóng
          </Button>
        </footer>
      </aside>
    </div>
  );
}
