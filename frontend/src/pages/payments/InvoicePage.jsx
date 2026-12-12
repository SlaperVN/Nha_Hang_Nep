import { useRef, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import PageHeader from '../../components/PageHeader.jsx';
import Button from '../../components/Button.jsx';
import Alert from '../../components/Alert.jsx';
import Icon from '../../components/Icon.jsx';
import StatusBadge from '../../components/StatusBadge.jsx';
import { LoadingState, ErrorState } from '../../components/States.jsx';
import useLive from '../../hooks/useLive.js';
import { useAuth } from '../../auth/authContext.js';
import { getInvoice, markInvoicePrinted } from '../../api/payments.js';
import { formatMoney, formatDateTime } from '../../utils/format.js';
import { printElement } from '../../utils/print.js';
import { METHOD_LABEL } from './paymentLabels.js';
import Receipt80 from './Receipt80.jsx';

/**
 * Hóa đơn chính thức: xem lại và in khổ 80mm (CSS in chỉ in phần hóa đơn).
 * Sau khi thu tiền hiện thông báo "Đã ghi nhận thu tiền" (ảnh "Chi tiết và xác nhận thu tiền", khung bên phải).
 */
export default function InvoicePage({ base, eyebrow, tablesPath }) {
  const { user } = useAuth();
  const { no } = useParams();
  const { state } = useLocation();
  const res = useLive(() => getInvoice(no, user), ['invoices'], [no]);
  const receiptRef = useRef(null);
  const [printError, setPrintError] = useState('');

  // Hóa đơn vừa lập (truyền từ màn thanh toán) hiện ngay; dữ liệu tải lại thay thế khi về.
  const passed = state?.invoice?.no === no ? state.invoice : null;
  if (res.status === 'loading' && !res.data && !passed) return <LoadingState message="Đang tải hóa đơn…" cards={1} chart={false} />;
  if (res.status === 'error' && !passed) {
    if (res.error?.status === 404) return <Alert tone="error" title="Không tìm thấy hóa đơn" data-testid="error-message">Số hóa đơn không tồn tại.</Alert>;
    return <ErrorState onRetry={res.reload} />;
  }
  const inv = res.data ?? passed;
  return (
    <div data-testid="invoice-page" data-invoice-no={inv.no}>
      <Link to={`${base}?tab=hoa-don`} className="link-arrow">
        <Icon name="arrowLeft" size={14} /> Về lịch sử hóa đơn
      </Link>
      <PageHeader eyebrow={eyebrow} title={`Hóa đơn ${inv.no}`} description={`${inv.orderCode} · ${inv.place} · ${formatDateTime(inv.paidAt)}`} />

      <div className="invoice-layout">
        <section className="card invoice-done" data-testid="invoice-summary">
          <span className="invoice-done__icon">
            <Icon name="checkCircle" size={26} />
          </span>
          <h2>{state?.justPaid ? 'Đã ghi nhận thu tiền' : 'Hóa đơn đã thanh toán'}</h2>
          <StatusBadge label="Đã thanh toán" tone="primary" data-testid="invoice-status" />
          <p className="invoice-done__meta">
            {inv.no} · {inv.orderCode} · {inv.place}
          </p>
          <p className="invoice-done__total" data-testid="invoice-total">
            {formatMoney(inv.total)}
          </p>
          <p className="cell-sub">
            {METHOD_LABEL[inv.method]} · {inv.cashier.name} · {formatDateTime(inv.paidAt)}
          </p>
          {inv.orderType === 'DINE_IN' ? <p className="cell-sub">Bàn chuyển Đang dọn; nhân viên xác nhận dọn xong để bàn về Trống (BR-08).</p> : null}
          {inv.earlyApproval ? (
            <Alert tone="warning" data-testid="invoice-early">
              {`Quản lý ${inv.earlyApproval.by} duyệt thanh toán sớm khi còn ${inv.earlyApproval.unservedPortions} phần chưa phục vụ · Lý do: ${inv.earlyApproval.reason}`}
            </Alert>
          ) : null}
          {printError ? <Alert tone="warning" data-testid="print-error">{printError}</Alert> : null}
          <div className="invoice-done__actions">
            <Button
              icon="printer"
              onClick={() => {
                printElement(receiptRef.current);
                setPrintError('');
                markInvoicePrinted(inv).catch((e) => setPrintError(`Đã in nhưng chưa ghi nhận được số lần in: ${e.message}`));
              }}
              data-testid="btn-print-invoice"
            >
              In hóa đơn
            </Button>
            <Button variant="secondary" to={base} data-testid="btn-back-payments">
              Về danh sách
            </Button>
            {inv.orderType === 'DINE_IN' && tablesPath ? (
              <Button variant="secondary" to={tablesPath}>
                Xem sơ đồ bàn
              </Button>
            ) : null}
          </div>
        </section>

        <div className="receipt-wrap">
          <Receipt80 inv={inv} ref={receiptRef} />
        </div>
      </div>
    </div>
  );
}
