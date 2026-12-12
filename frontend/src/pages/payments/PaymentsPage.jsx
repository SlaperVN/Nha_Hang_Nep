import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import PageHeader from '../../components/PageHeader.jsx';
import Button from '../../components/Button.jsx';
import StatCard from '../../components/StatCard.jsx';
import StatusBadge from '../../components/StatusBadge.jsx';
import OverdueBadge from '../../components/OverdueBadge.jsx';
import DataTable from '../../components/DataTable.jsx';
import Chips from '../../components/Chips.jsx';
import Alert from '../../components/Alert.jsx';
import { SearchInput } from '../../components/Field.jsx';
import { LoadingState, ErrorState } from '../../components/States.jsx';
import useLive from '../../hooks/useLive.js';
import { useAuth } from '../../auth/authContext.js';
import { getPaymentBoard, getVouchers } from '../../api/payments.js';
import { formatMoney, formatDateTime, formatDate } from '../../utils/format.js';
import { now } from '../../api/clock.js';
import { isRealApi } from '../../api/apiMode.js';
import { METHOD_LABEL, VOUCHER_STATE, voucherOffer } from './paymentLabels.js';

/**
 * Quản lý thanh toán (ảnh "Quản lý thanh toán mới") — Phục vụ /phuc-vu/thanh-toan, Quản lý /quan-ly/thanh-toan.
 * Ba thẻ: đơn chờ thanh toán, lịch sử hóa đơn, mã khuyến mãi còn hiệu lực (SERVE-04, TC-PAY-22).
 */
export default function PaymentsPage({ base, eyebrow }) {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') ?? 'cho';
  const [q, setQ] = useState('');
  const board = useLive(() => getPaymentBoard(user), ['orders', 'invoices', 'tables', 'payment-drafts'], [user?.id]);

  const open = useMemo(() => board.data?.open ?? [], [board.data]);
  const invoices = useMemo(() => board.data?.invoices ?? [], [board.data]);
  const k = q.trim().toLowerCase();
  const openRows = open.filter((o) => !k || o.code.toLowerCase().includes(k) || o.place.toLowerCase().includes(k));
  const invoiceRows = invoices.filter((i) => !k || i.no.toLowerCase().includes(k) || i.orderCode.toLowerCase().includes(k) || i.place.toLowerCase().includes(k));
  const sum = (list) => list.reduce((s, x) => s + x.total, 0);

  return (
    <div data-testid="payments-page">
      <PageHeader
        eyebrow={eyebrow}
        title="Quản lý thanh toán"
        description={`${user?.fullName ?? ''}, kiểm tra hóa đơn và ghi nhận tiền đã thu · ${isRealApi() ? 'Hôm nay' : 'Ca tối'} ${formatDate(now())}.`}
      />
      {board.status === 'loading' && !board.data ? (
        <LoadingState message="Đang tải thanh toán…" cards={4} chart={false} />
      ) : board.status === 'error' ? (
        <ErrorState onRetry={board.reload} />
      ) : (
        <>
          <div className="grid-stats pay-stats">
            <StatCard label={`Chưa thu · ${open.length} đơn`} value={formatMoney(sum(open))} icon="wallet" note={`${open.filter((o) => o.tableStatus === 'WAITING_PAYMENT').length} bàn đang chờ thanh toán`} data-testid="stat-unpaid" />
            <StatCard label={`Đã thu · ${invoices.length} giao dịch`} value={formatMoney(sum(invoices))} icon="checkCircle" note={isRealApi() ? "Ghi nhận hôm nay" : "Ghi nhận trong ca tối"} data-testid="stat-paid" />
            <StatCard label="Tiền mặt đã thu" value={formatMoney(sum(invoices.filter((i) => i.method === 'CASH')))} icon="receipt" note={`${invoices.filter((i) => i.method === 'CASH').length} hóa đơn`} />
            <StatCard label="QR đã thu (mô phỏng)" value={formatMoney(sum(invoices.filter((i) => i.method === 'QR')))} icon="grid" note={`${invoices.filter((i) => i.method === 'QR').length} hóa đơn`} />
          </div>

          <div className="pay-toolbar">
            <Chips
              label="Danh mục thanh toán"
              value={tab}
              onChange={(v) => setParams(v === 'cho' ? {} : { tab: v })}
              options={[
                { value: 'cho', label: 'Chờ thanh toán', count: open.length },
                { value: 'hoa-don', label: 'Hóa đơn', count: invoices.length },
                { value: 'voucher', label: 'Mã khuyến mãi' },
              ]}
            />
            {tab !== 'voucher' ? (
              <SearchInput placeholder="Tìm mã đơn, số hóa đơn hoặc bàn…" value={q} onChange={(e) => setQ(e.target.value)} className="pay-search" data-testid="pay-search" />
            ) : null}
          </div>

          {tab === 'cho' ? (
            <DataTable
              caption="Đơn chờ thanh toán"
              empty="Không có đơn nào chờ thanh toán."
              rows={openRows}
              rowProps={(o) => ({ 'data-testid': 'pay-row', 'data-order-code': o.code })}
              columns={[
                { key: 'code', header: 'Đơn / Bàn', render: (o) => (<><strong>{o.code}</strong><span className="cell-sub">{o.place}</span></>) },
                { key: 'total', header: 'Tổng cần thu', render: (o) => <strong data-testid="pay-total">{formatMoney(o.total)}</strong> },
                { key: 'status', header: 'Trạng thái món', render: (o) => (<><StatusBadge kind="order" status={o.status} /><OverdueBadge order={o} />{o.unservedPortions ? <span className="cell-sub">Còn {o.unservedPortions} phần chưa phục vụ</span> : null}</>) },
                { key: 'table', header: 'Bàn', render: (o) => (o.tableStatus ? <StatusBadge kind="table" status={o.tableStatus} /> : <span className="cell-sub">Mang đi</span>) },
                { key: 'pay', header: 'Thao tác', render: (o) => (<Button size="sm" to={`${base}/${o.id}`} data-testid="btn-pay-order">Thanh toán</Button>) },
              ]}
            />
          ) : null}

          {tab === 'hoa-don' ? (
            <DataTable
              caption="Lịch sử hóa đơn"
              empty="Chưa có hóa đơn."
              rows={invoiceRows}
              rowKey="no"
              rowProps={(i) => ({ 'data-testid': 'invoice-row', 'data-invoice-no': i.no })}
              columns={[
                { key: 'no', header: 'Số hóa đơn', render: (i) => <strong>{i.no}</strong> },
                { key: 'order', header: 'Đơn / Bàn', render: (i) => (<>{i.orderCode}<span className="cell-sub">{i.place}</span></>) },
                { key: 'paidAt', header: 'Thời gian', render: (i) => <span data-testid="invoice-time">{formatDateTime(i.paidAt)}</span> },
                { key: 'method', header: 'Phương thức', render: (i) => METHOD_LABEL[i.method] },
                { key: 'total', header: 'Tổng', render: (i) => <strong>{formatMoney(i.total)}</strong> },
                { key: 'cashier', header: 'Người thu tiền', render: (i) => i.cashier.name },
                { key: 'view', header: 'Thao tác', render: (i) => (<Link className="link-arrow" to={`${base}/hoa-don/${i.no}`} data-testid="btn-view-invoice">Xem hóa đơn</Link>) },
              ]}
            />
          ) : null}

          {tab === 'voucher' ? <VoucherList /> : null}

          <Alert tone="info" className="pay-note">
            Chỉ xác nhận sau khi đã kiểm đếm tiền mặt hoặc đối chiếu giao dịch QR.{isRealApi() ? '' : ' Đây là dữ liệu minh họa, không phát sinh thu tiền thật.'}
          </Alert>
        </>
      )}
    </div>
  );
}

/** Tra cứu mã khuyến mãi: mặc định chỉ hiện mã còn hạn, còn lượt, kèm điều kiện (TC-PAY-22). Nhân viên chỉ xem. */
function VoucherList() {
  const [onlyValid, setOnlyValid] = useState(true);
  const res = useLive(() => getVouchers({ onlyValid }), ['vouchers'], [onlyValid]);
  return (
    <section data-testid="voucher-list">
      <label className="check-line voucher-toggle">
        <input type="checkbox" checked={onlyValid} onChange={(e) => setOnlyValid(e.target.checked)} data-testid="toggle-valid-vouchers" />
        Chỉ hiện mã còn hiệu lực
      </label>
      <DataTable
        caption="Mã khuyến mãi"
        rows={res.data ?? []}
        rowKey="code"
        empty="Không có mã khuyến mãi."
        rowProps={(v) => ({ 'data-testid': 'voucher-row', 'data-code': v.code, 'data-state': v.state })}
        columns={[
          { key: 'code', header: 'Mã', render: (v) => (<><strong>{v.code}</strong><span className="cell-sub">{v.name}</span></>) },
          { key: 'offer', header: 'Ưu đãi', render: (v) => voucherOffer(v) },
          { key: 'cond', header: 'Điều kiện', render: (v) => (v.minOrder ? `Đơn từ ${formatMoney(v.minOrder)}` : 'Mọi đơn') },
          { key: 'time', header: 'Hiệu lực', render: (v) => `${formatDate(v.startAt)} – ${formatDate(v.endAt)}` },
          { key: 'left', header: 'Lượt còn', render: (v) => `${v.remaining} / ${v.usageLimit}` },
          { key: 'state', header: 'Trạng thái', render: (v) => <StatusBadge label={VOUCHER_STATE[v.state].label} tone={VOUCHER_STATE[v.state].tone} /> },
        ]}
      />
    </section>
  );
}
