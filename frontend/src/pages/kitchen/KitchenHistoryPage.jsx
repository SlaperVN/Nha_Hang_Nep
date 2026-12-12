import { useState } from 'react';
import PageHeader from '../../components/PageHeader.jsx';
import { TextField } from '../../components/Field.jsx';
import Alert from '../../components/Alert.jsx';
import DataTable from '../../components/DataTable.jsx';
import { LoadingState, EmptyState } from '../../components/States.jsx';
import useLive from '../../hooks/useLive.js';
import { getKitchenHistory } from '../../api/kitchen.js';
import { formatDateTime } from '../../utils/format.js';

/**
 * Lịch sử chế biến của bếp: các phiếu đã nấu xong, mới nhất trước.
 * Backend thật: GET /kitchen/history?from&to&limit (backend v4, ĐX-A). Backend cũ (v3) không có route -> hiện "Chờ backend" có giải thích.
 */
export default function KitchenHistoryPage() {
  // Lọc theo ngày (YYYY-MM-DD, giờ Việt Nam). Để trống = 50 phiếu mới nhất.
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const badRange = Boolean(from && to && from > to);
  const res = useLive(() => (badRange ? Promise.resolve([]) : getKitchenHistory({ from: from || undefined, to: to || undefined, limit: 50 })), ['orders'], [from, to, badRange]);
  const waitingBackend = res.status === 'error' && res.error?.code === 'HISTORY_NOT_ON_BACKEND';
  return (
    <div data-testid="kitchen-history">
      <PageHeader eyebrow="Nhân viên bếp · Lịch sử chế biến" title="Lịch sử chế biến" description="Các phiếu đã nấu xong gần đây: món, trạm, người làm và thời gian hoàn thành." />
      <div className="tables-filters" role="search">
        <TextField label="Từ ngày" type="date" value={from} onChange={(e) => setFrom(e.target.value)} data-testid="history-from" />
        <TextField label="Đến ngày" type="date" value={to} onChange={(e) => setTo(e.target.value)} error={badRange ? '"Đến ngày" phải sau "Từ ngày".' : undefined} data-testid="history-to" />
      </div>
      {res.status === 'loading' && !res.data ? <LoadingState message="Đang tải lịch sử chế biến…" chart={false} /> : null}
      {waitingBackend ? (
        <div data-testid="history-waiting-backend">
        <EmptyState
          icon="history"
          title="Chờ backend: chưa có API lịch sử"
          description={`${res.error.message} Phiếu đang làm vẫn xem được ở "Đơn vào bếp" và "Món đang làm".`}
        />
        </div>
      ) : null}
      {res.status === 'error' && !waitingBackend ? (
        <Alert tone="error" title="Chưa tải được lịch sử chế biến" data-testid="error-message">
          {res.error.message}
        </Alert>
      ) : null}
      {res.data && res.data.length === 0 ? <EmptyState icon="history" title="Chưa có phiếu nào nấu xong" description="Phiếu nấu xong sẽ hiện tại đây." /> : null}
      {res.data && res.data.length ? (
        <DataTable
          caption="Lịch sử chế biến"
          rows={res.data}
          rowProps={(h) => ({ 'data-testid': 'history-row', 'data-order-code': h.code })}
          columns={[
            { key: 'c', header: 'Phiếu', render: (h) => (<><strong>{h.code}</strong><span className="cell-sub">{h.orderType === 'TAKEAWAY' ? 'Mang đi' : h.tableName ?? '—'}{h.station ? ` · ${h.station}` : ''}</span></>) },
            { key: 'i', header: 'Món', render: (h) => h.items.filter((i) => i.status !== 'CANCELLED').map((i) => `${i.name} ×${i.qty}`).join(', ') },
            { key: 'k', header: 'Người làm', render: (h) => h.cook ?? '—' },
            { key: 'd', header: 'Xong lúc', render: (h) => formatDateTime(h.doneAt) },
            { key: 'm', header: 'Thời gian', render: (h) => (h.minutes == null ? '—' : `${h.minutes} phút`) },
          ]}
        />
      ) : null}
    </div>
  );
}
