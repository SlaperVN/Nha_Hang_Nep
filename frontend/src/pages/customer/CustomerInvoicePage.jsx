import { useRef } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import Button from '../../components/Button.jsx';
import Icon from '../../components/Icon.jsx';
import StatusBadge from '../../components/StatusBadge.jsx';
import { EmptyState, LoadingState } from '../../components/States.jsx';
import useLive from '../../hooks/useLive.js';
import { useAuth } from '../../auth/authContext.js';
import { getMyPayState, getInvoice } from '../../api/payments.js';
import { formatMoney, formatDateTime } from '../../utils/format.js';
import { printElement } from '../../utils/print.js';
import Receipt80 from '../payments/Receipt80.jsx';
import { METHOD_LABEL } from '../payments/paymentLabels.js';

/** Hóa đơn của khách: "Thanh toán thành công", xem lại và in khổ 80mm (TC-PAY-15, TC-PAY-19). Chỉ đơn của chính khách. */
export default function CustomerInvoicePage() {
  const { id } = useParams();
  const { user } = useAuth();
  const { state } = useLocation();
  const ref = useRef(null);
  const res = useLive(
    async () => {
      const st = await getMyPayState(id, user);
      if (!st.invoiceNo) throw Object.assign(new Error('Chưa có hóa đơn'), { status: 404 });
      return getInvoice(st.invoiceNo, user);
    },
    ['invoices', 'orders'],
    [id, user?.id],
  );

  const passed = state?.invoice?.orderId === id ? state.invoice : null;
  if (res.status === 'loading' && !res.data && !passed) return <LoadingState message="Đang tải hóa đơn…" cards={1} chart={false} />;
  if (res.status === 'error' && !passed) {
    return (
      <div data-testid="order-not-found">
        <EmptyState icon="receipt" title="Không tìm thấy hóa đơn" description="Đơn chưa thanh toán hoặc không thuộc tài khoản của bạn." actionLabel="Về danh sách đơn hàng" actionIcon="arrowLeft" actionTo="/khach/don-hang" />
      </div>
    );
  }
  const inv = res.data ?? passed;
  return (
    <div data-testid="customer-invoice" data-invoice-no={inv.no}>
      <nav className="breadcrumb" aria-label="Đường dẫn">
        <Link to="/khach">Trang chủ</Link>
        <Icon name="chevronRight" size={12} />
        <Link to="/khach/don-hang">Đơn hàng &amp; Thanh toán</Link>
        <Icon name="chevronRight" size={12} />
        <span aria-current="page">Hóa đơn {inv.no}</span>
      </nav>
      <div className="invoice-layout">
        <section className="card invoice-done" data-testid="invoice-summary">
          <span className="invoice-done__icon">
            <Icon name="checkCircle" size={26} />
          </span>
          <h1 className="page-header__title">{state?.justPaid ? 'Thanh toán thành công' : 'Hóa đơn đã thanh toán'}</h1>
          <StatusBadge label="Đã thanh toán" tone="primary" />
          <p className="invoice-done__meta">
            {inv.no} · {inv.orderCode} · {inv.place}
          </p>
          <p className="invoice-done__total" data-testid="invoice-total">
            {formatMoney(inv.total)}
          </p>
          <p className="cell-sub">
            {METHOD_LABEL[inv.method]} · {formatDateTime(inv.paidAt)}
          </p>
          <div className="invoice-done__actions">
            <Button icon="printer" onClick={() => printElement(ref.current)} data-testid="btn-print-invoice">
              In hóa đơn
            </Button>
            <Button variant="secondary" to={`/khach/don-hang/${id}`}>
              Xem đơn hàng
            </Button>
          </div>
        </section>
        <div className="receipt-wrap">
          <Receipt80 inv={inv} ref={ref} />
        </div>
      </div>
    </div>
  );
}
