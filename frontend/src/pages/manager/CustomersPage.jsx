import { useState } from 'react';
import PageHeader from '../../components/PageHeader.jsx';
import Button from '../../components/Button.jsx';
import Alert from '../../components/Alert.jsx';
import DataTable from '../../components/DataTable.jsx';
import StatusBadge from '../../components/StatusBadge.jsx';
import ConfirmDialog from '../../components/ConfirmDialog.jsx';
import { SearchInput, SelectField } from '../../components/Field.jsx';
import { EmptyState } from '../../components/States.jsx';
import { useToast } from '../../components/toastContext.js';
import useLive from '../../hooks/useLive.js';
import { useAuth } from '../../auth/authContext.js';
import { getCustomers, setCustomerLocked } from '../../api/customers.js';
import { USERS_STORE_KEY } from '../../api/auth.js';

/**
 * Quản lý · Khách hàng: danh sách, tìm kiếm, khóa / mở khóa tài khoản khách (khóa thì phiên đang dùng bị đăng xuất ngay).
 * Chế độ thật: backend v4 GET /customers (q, trang_thai, page, limit), POST /customers/:id/lock|unlock. Backend cũ không có route
 * thì hiện "Chờ backend có API khách hàng".
 */
const STATUS_FILTER = [
  { value: 'all', label: 'Mọi trạng thái' },
  { value: 'ACTIVE', label: 'Đang hoạt động' },
  { value: 'LOCKED', label: 'Đã khóa' },
  { value: 'INACTIVE', label: 'Ngừng hoạt động' },
];

export default function CustomersPage() {
  const { user } = useAuth();
  const toast = useToast();
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('all');
  const [page, setPage] = useState(1);
  const list = useLive(() => getCustomers({ q, status, page }, user), [USERS_STORE_KEY], [q, status, page, user?.id]);
  const [confirm, setConfirm] = useState(null);
  const [error, setError] = useState('');
  const data = list.data;

  const toggle = async (c) => {
    setError('');
    try {
      await setCustomerLocked(c.id, c.status !== 'LOCKED', user);
      toast.show(c.status === 'LOCKED' ? `Đã mở khóa ${c.username}` : `Đã khóa ${c.username}`);
    } catch (e) {
      setError(e.message);
    } finally {
      setConfirm(null);
    }
  };

  return (
    <div data-testid="customers-page">
      <PageHeader eyebrow="Quản lý · Khách hàng" title="Khách hàng" description="Tài khoản khách đã đăng ký. Khóa tài khoản thì khách bị đăng xuất ngay và không đăng nhập được cho tới khi mở khóa." />
      <div className="tables-filters" role="search">
        <div className="tables-filters__search">
          <span className="field__label">Tìm kiếm</span>
          <SearchInput
            placeholder="Tên, tên đăng nhập, email hoặc số điện thoại"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
            data-testid="customer-search"
          />
        </div>
        <SelectField
          label="Trạng thái"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
          options={STATUS_FILTER}
          data-testid="customer-status-filter"
        />
      </div>
      {error ? <Alert tone="error" data-testid="customer-error">{error}</Alert> : null}
      {list.status === 'error' && list.error?.code === 'CUSTOMERS_NOT_ON_BACKEND' ? (
        <div data-testid="customers-waiting-backend">
          <EmptyState icon="users" title="Chờ backend có API khách hàng" description={list.error.message} />
        </div>
      ) : list.status === 'error' ? (
        <Alert tone="error" title="Chưa tải được danh sách khách hàng" data-testid="customer-error">
          {list.error.message}
        </Alert>
      ) : null}
      {data ? (
        <>
          <DataTable
            caption="Khách hàng"
            rows={data.items}
            empty={q ? `Không có khách hàng khớp "${q}".` : 'Chưa có khách hàng nào.'}
            rowProps={(c) => ({ 'data-testid': 'customer-row', 'data-username': c.username, 'data-status': c.status })}
            columns={[
              { key: 'n', header: 'Khách hàng', render: (c) => (<><strong>{c.fullName}</strong><span className="cell-sub">{c.username}</span></>) },
              { key: 'e', header: 'Email', render: (c) => c.email || '—' },
              { key: 'p', header: 'Điện thoại', render: (c) => c.phone || '—' },
              { key: 'o', header: 'Số đơn', render: (c) => c.orderCount },
              { key: 's', header: 'Trạng thái', render: (c) => <StatusBadge kind="account" status={c.status} /> },
              {
                key: 'a',
                header: 'Thao tác',
                render: (c) => (
                  <Button size="sm" variant={c.status === 'LOCKED' ? 'secondary' : 'danger-outline'} onClick={() => setConfirm(c)} data-testid="btn-lock-customer">
                    {c.status === 'LOCKED' ? 'Mở khóa' : 'Khóa'}
                  </Button>
                ),
              },
            ]}
          />
          <div className="row-between" data-testid="customer-pager">
            <span className="subtle">
              {data.total} khách hàng · trang {data.page}/{data.pages}
            </span>
            <span className="editor-head-actions">
              <Button size="sm" variant="secondary" disabled={data.page <= 1} onClick={() => setPage((p) => p - 1)} data-testid="btn-prev-page">
                Trang trước
              </Button>
              <Button size="sm" variant="secondary" disabled={data.page >= data.pages} onClick={() => setPage((p) => p + 1)} data-testid="btn-next-page">
                Trang sau
              </Button>
            </span>
          </div>
        </>
      ) : null}
      {confirm ? (
        <ConfirmDialog
          open
          title={confirm.status === 'LOCKED' ? `Mở khóa tài khoản ${confirm.username}?` : `Khóa tài khoản ${confirm.username}?`}
          description={confirm.status === 'LOCKED' ? 'Khách đăng nhập lại được ngay.' : 'Khách bị đăng xuất ngay và không đăng nhập được cho tới khi mở khóa.'}
          confirmLabel={confirm.status === 'LOCKED' ? 'Mở khóa' : 'Khóa tài khoản'}
          tone={confirm.status === 'LOCKED' ? 'primary' : 'danger'}
          onConfirm={() => toggle(confirm)}
          onCancel={() => setConfirm(null)}
        />
      ) : null}
    </div>
  );
}
