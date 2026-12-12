import { useState } from 'react';
import { Link } from 'react-router-dom';
import PageHeader from '../../components/PageHeader.jsx';
import Button from '../../components/Button.jsx';
import Modal from '../../components/Modal.jsx';
import Alert from '../../components/Alert.jsx';
import StatCard from '../../components/StatCard.jsx';
import StatusBadge from '../../components/StatusBadge.jsx';
import DataTable from '../../components/DataTable.jsx';
import Chips from '../../components/Chips.jsx';
import { SelectField, TextField } from '../../components/Field.jsx';
import { useToast } from '../../components/toastContext.js';
import useLive from '../../hooks/useLive.js';
import { useAuth } from '../../auth/authContext.js';
import { getDashboard, getReport, exportRevenue, defaultReportRange } from '../../api/reports.js';
import { getStaff, createStaff, updateStaff, setStaffLocked, getRestaurantConfig, updateRestaurantConfig, ROLE_LABEL } from '../../api/staff.js';
import { getAuditLog } from '../../api/audit.js';
import { ORDER_STATUS } from '../../utils/status.js';
import { formatMoney, formatDateTime } from '../../utils/format.js';
import { isRealApi } from '../../api/apiMode.js';
import BackendSettingsPanel from './BackendSettingsPanel.jsx';

/** Nhãn kỳ theo quy ước dd/MM/yyyy: ngày "28/10/2026", tuần "Tuần từ 26/10/2026", tháng "Tháng 10/2026". */
const dmy = (iso) => iso.split('-').reverse().join('/');
function periodLabel(p) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(p)) return dmy(p);
  if (/^\d{4}-\d{2}$/.test(p)) return `Tháng ${p.slice(5)}/${p.slice(0, 4)}`;
  return p.replace(/\d{4}-\d{2}-\d{2}/, (d) => dmy(d));
}

/** Dashboard và báo cáo (ADMIN-05): chỉ số hôm nay (TC-ADM-01); doanh thu theo ngày/tuần/tháng, món bán chạy, đơn theo trạng thái (TC-ADM-02). */
/** Xuất Excel doanh thu (backend thật). Lỗi của server hiện ngay dưới nút. */
function ExportButton({ user }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  return (
    <span className="editor-head-actions">
      <Button
        variant="secondary"
        icon="arrowDown"
        loading={busy}
        onClick={async () => {
          setBusy(true);
          setErr('');
          try {
            await exportRevenue(user);
          } catch (e) {
            setErr(e.message);
          } finally {
            setBusy(false);
          }
        }}
        data-testid="btn-export-revenue"
      >
        Xuất Excel
      </Button>
      {err ? <span className="field__error" role="alert" data-testid="export-error">{err}</span> : null}
    </span>
  );
}

export function ReportsPage() {
  const { user } = useAuth();
  const dash = useLive(() => getDashboard(user), ['orders', 'invoices', 'tables'], [user?.id]);
  const [range, setRange] = useState(() => defaultReportRange());
  const rep = useLive(() => getReport(range, user), ['invoices', 'orders'], [range.from, range.to, range.group, user?.id]);
  const d = dash.data;
  const r = rep.data;
  return (
    <div data-testid="reports-page">
      <PageHeader eyebrow="Quản lý · Báo cáo" title="Dashboard & báo cáo" description={isRealApi() ? 'Số liệu từ backend: doanh thu theo ngày / tuần / tháng, số đơn hoàn tất / hủy, món bán chạy, hiệu suất bếp. Đơn gộp bàn không tính vào số đơn hủy.' : 'Số liệu từ hóa đơn và đơn hàng mô phỏng. Đơn gộp bàn không tính vào số đơn hủy.'} actions={<>{isRealApi() ? <ExportButton user={user} /> : null}<Button variant="secondary" icon="history" to="/quan-ly/nhat-ky" data-testid="btn-audit-log">Nhật ký thao tác</Button></>} />
      {d?.source === 'backend' ? (
        // Backend thật (v_dashboard_van_hanh): số liệu vận hành tức thời — không có số đơn trong ngày hay tổng số bàn.
        <div className="grid-stats pay-stats" data-testid="dashboard">
          <StatCard label="Doanh thu hôm nay" value={formatMoney(d.revenue)} icon="wallet" note={`${d.invoices} hóa đơn`} data-testid="kpi-revenue" />
          <StatCard label="Đơn đang mở" value={String(d.openOrders).padStart(2, '0')} icon="receipt" note="Chưa thanh toán, chưa hủy" data-testid="kpi-orders" />
          <StatCard label="Bàn đang phục vụ" value={String(d.tablesServing)} icon="grid" note={`${d.tablesEmpty} bàn trống`} data-testid="kpi-tables" />
          <StatCard label="Phiếu bếp đang xử lý" value={String(d.kitchen.inProgress)} icon="pot" note={`${d.kitchen.late} phiếu quá giờ`} data-testid="kpi-kitchen" />
        </div>
      ) : d ? (
        <div className="grid-stats pay-stats" data-testid="dashboard">
          <StatCard label="Doanh thu hôm nay" value={formatMoney(d.revenue)} icon="wallet" note={`${d.invoices} hóa đơn`} data-testid="kpi-revenue" />
          <StatCard label="Đơn hôm nay" value={String(d.orders).padStart(2, '0')} icon="receipt" note={`${d.cancelled} đơn hủy (không tính ${d.merged} đơn gộp bàn)`} data-testid="kpi-orders" />
          <StatCard label="Bàn đang phục vụ" value={`${d.tablesServing} / ${d.tablesTotal}`} icon="grid" note="Gồm bàn chờ thanh toán" data-testid="kpi-tables" />
          <StatCard label="Nhịp độ bếp" value={`${d.kitchen.avgWait} phút`} icon="pot" note={`${d.kitchen.waiting} chờ · ${d.kitchen.cooking} đang nấu · ${d.kitchen.late} quá 15 phút`} data-testid="kpi-kitchen" />
        </div>
      ) : null}
      <section className="card free-check">
        <h2 className="card-title">Báo cáo theo khoảng thời gian</h2>
        <div className="free-check__form">
          <TextField label="Từ ngày" type="date" value={range.from} onChange={(e) => setRange((x) => ({ ...x, from: e.target.value }))} data-testid="report-from" />
          <TextField label="Đến ngày" type="date" value={range.to} onChange={(e) => setRange((x) => ({ ...x, to: e.target.value }))} data-testid="report-to" />
          <SelectField label="Gom theo" value={range.group} onChange={(e) => setRange((x) => ({ ...x, group: e.target.value }))} options={[{ value: 'day', label: 'Ngày' }, { value: 'week', label: 'Tuần' }, { value: 'month', label: 'Tháng' }]} data-testid="report-group" />
        </div>
        {rep.status === 'error' ? <Alert tone="error">{rep.error.message}</Alert> : null}
        {r?.empty ? (
          <p className="tables-empty" data-testid="report-empty">Không có dữ liệu trong khoảng thời gian này.</p>
        ) : r ? (
          <>
            <p data-testid="report-total">
              Doanh thu: <strong>{formatMoney(r.revenue)}</strong> · {r.invoices} hóa đơn{r.totalOrders != null ? ` · ${r.totalOrders} đơn` : ''}
            </p>
            <DataTable caption="Doanh thu" rows={r.series} rowKey="period" rowProps={() => ({ 'data-testid': 'report-row' })} columns={[{ key: 'p', header: 'Kỳ', render: (x) => periodLabel(x.period) }, { key: 'i', header: 'Hóa đơn', render: (x) => x.invoices }, { key: 'r', header: 'Doanh thu', render: (x) => formatMoney(x.revenue) }]} />
            <div className="pay-layout">
              <DataTable caption="Món bán chạy" rows={r.topDishes} rowKey="name" rowProps={() => ({ 'data-testid': 'top-dish' })} columns={[{ key: 'n', header: 'Món bán chạy', render: (x) => x.name }, { key: 'q', header: 'Số phần', render: (x) => x.qty }, { key: 'r', header: 'Tiền món', render: (x) => formatMoney(x.revenue) }]} />
              {r.kitchenPerformance ? (
                <DataTable caption="Hiệu suất bếp theo ngày" rows={r.kitchenPerformance.map((x) => ({ ...x, id: x.day }))} rowProps={() => ({ 'data-testid': 'kitchen-perf' })} columns={[{ key: 'd', header: 'Ngày', render: (x) => periodLabel(x.day) }, { key: 't', header: 'Số phiếu', render: (x) => x.tickets }, { key: 'h', header: 'Hoàn thành', render: (x) => x.done }, { key: 'm', header: 'TB phút/phiếu', render: (x) => (x.avgMinutes == null ? '—' : x.avgMinutes) }]} />
              ) : null}
              {Object.keys(r.byStatus ?? {}).length ? <DataTable caption="Đơn theo trạng thái" rows={Object.entries(r.byStatus).map(([k, v]) => ({ id: k, k, v }))} rowProps={(x) => ({ 'data-testid': 'status-count', 'data-status': x.k })} columns={[{ key: 's', header: 'Trạng thái đơn', render: (x) => ORDER_STATUS[x.k].label }, { key: 'v', header: 'Số đơn', render: (x) => x.v }]} /> : null}
            </div>
            {r.mergedExcluded ? <p className="field__hint">{`Không tính ${r.mergedExcluded} đơn gộp bàn vào số đơn hủy.`}</p> : null}
          </>
        ) : null}
      </section>
    </div>
  );
}

/** Nhân sự (ADMIN-07): tạo tài khoản (TC-ADM-17), sửa, khóa (TC-ADM-18), không khóa Quản lý cuối cùng (TC-ADM-19). */
export function StaffPage() {
  const { user } = useAuth();
  const toast = useToast();
  const list = useLive(() => getStaff(user), ['users-v2'], [user?.id]);
  const [form, setForm] = useState(null);
  const [error, setError] = useState('');
  const lock = async (u) => {
    setError('');
    try {
      await setStaffLocked(u.id, u.status !== 'LOCKED', user);
      toast.show(u.status === 'LOCKED' ? `Đã mở khóa ${u.username}` : `Đã khóa ${u.username}`);
    } catch (e) {
      setError(e.message);
    }
  };
  return (
    <div data-testid="staff-page">
      <PageHeader eyebrow="Quản lý · Nhân sự" title="Nhân sự" description="Tạo, sửa, khóa tài khoản nhân viên. Khóa tài khoản thì phiên đang dùng bị đăng xuất ngay." actions={<Button icon="plus" onClick={() => setForm({ fullName: '', username: '', email: '', phone: '', role: 'KITCHEN', password: '' })} data-testid="btn-new-staff">Tạo tài khoản</Button>} />
      {error ? <Alert tone="error" data-testid="staff-error">{error}</Alert> : null}
      <DataTable
        caption="Nhân viên"
        rows={list.data ?? []}
        rowProps={(u) => ({ 'data-testid': 'staff-row', 'data-username': u.username, 'data-status': u.status })}
        columns={[
          { key: 'n', header: 'Nhân viên', render: (u) => (<><strong>{u.fullName}</strong><span className="cell-sub">{u.username} · {u.email}</span></>) },
          { key: 'r', header: 'Vai trò', render: (u) => ROLE_LABEL[u.role] },
          { key: 'p', header: 'Điện thoại', render: (u) => u.phone },
          { key: 's', header: 'Trạng thái', render: (u) => <StatusBadge kind="account" status={u.status} /> },
          {
            key: 'a',
            header: 'Thao tác',
            render: (u) => (
              <span className="editor-head-actions">
                <Button size="sm" variant="secondary" onClick={() => setForm({ ...u, id: u.id })} data-testid="btn-edit-staff">
                  Sửa
                </Button>
                <Button size="sm" variant={u.status === 'LOCKED' ? 'secondary' : 'danger-outline'} onClick={() => lock(u)} data-testid="btn-lock-staff">
                  {u.status === 'LOCKED' ? 'Mở khóa' : 'Khóa'}
                </Button>
              </span>
            ),
          },
        ]}
      />
      {form ? <StaffForm init={form} user={user} onClose={() => setForm(null)} onDone={(m) => { setForm(null); toast.show(m); }} /> : null}
    </div>
  );
}

function StaffForm({ init, user, onClose, onDone }) {
  const [f, setF] = useState(init);
  const [errors, setErrors] = useState({});
  const [msg, setMsg] = useState('');
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const save = async () => {
    try {
      if (f.id) await updateStaff(f.id, f, user);
      else await createStaff(f, user);
      onDone(f.id ? `Đã lưu ${f.username}` : `Đã tạo tài khoản ${f.username}`);
    } catch (e) {
      setErrors(e.details?.fields ?? {});
      setMsg(e.message);
    }
  };
  return (
    <Modal title={f.id ? `Sửa ${init.fullName}` : 'Tạo tài khoản nhân viên'} onClose={onClose} testId="staff-form" footer={<><Button variant="secondary" onClick={onClose}>Hủy</Button><Button onClick={save} data-testid="btn-save-staff">Lưu</Button></>}>
      {msg ? <Alert tone="error">{msg}</Alert> : null}
      <div className="form-grid-2">
        <TextField label="Họ tên *" value={f.fullName} onChange={set('fullName')} error={errors.fullName} data-testid="input-staff-name" />
        <TextField label="Tên đăng nhập *" value={f.username} onChange={set('username')} disabled={Boolean(f.id)} error={errors.username} data-testid="input-staff-username" />
        <TextField label="Email *" value={f.email} onChange={set('email')} error={errors.email} data-testid="input-staff-email" />
        <TextField label="Điện thoại *" value={f.phone} onChange={set('phone')} error={errors.phone} data-testid="input-staff-phone" />
        <SelectField label="Vai trò *" value={f.role} onChange={set('role')} error={errors.role} options={['SERVER', 'KITCHEN', 'MANAGER'].map((r) => ({ value: r, label: ROLE_LABEL[r] }))} data-testid="select-staff-role" />
        {f.id ? null : <TextField label="Mật khẩu *" type="password" value={f.password} onChange={set('password')} error={errors.password} data-testid="input-staff-password" />}
      </div>
    </Modal>
  );
}

/** Cấu hình nhà hàng, chi nhánh, giờ mở cửa, thời gian bếp (ADMIN-08, TC-ADM-16). */
export function ConfigPage() {
  // Backend thật: cấu hình dạng khóa–giá trị (GET/PATCH /settings), không biết trước tên khóa -> bảng chung.
  return isRealApi() ? <BackendSettingsPanel /> : <MockConfigPage />;
}

function MockConfigPage() {
  const { user } = useAuth();
  const toast = useToast();
  const cfg = useLive(() => getRestaurantConfig(), ['restaurant-config'], []);
  const [f, setF] = useState(null);
  const [errors, setErrors] = useState({});
  const v = f ?? cfg.data ?? null;
  const set = (k) => (e) => setF({ ...v, [k]: e.target.value });
  const save = async () => {
    setErrors({});
    try {
      await updateRestaurantConfig(v, user);
      setF(null);
      toast.show('Đã lưu cấu hình nhà hàng');
    } catch (e) {
      setErrors(e.details?.fields ?? {});
    }
  };
  if (!v) return null;
  return (
    <div data-testid="config-page">
      <PageHeader eyebrow="Quản lý · Cấu hình" title="Cấu hình nhà hàng" description="Tên, chi nhánh, giờ mở cửa và thời gian bếp. Phí dịch vụ, VAT ở mục Voucher & phí." />
      <section className="card free-check">
        <div className="form-grid-2">
          <TextField label="Tên nhà hàng *" value={v.name} onChange={set('name')} error={errors.name} data-testid="input-rest-name" />
          <TextField label="Chi nhánh" value={v.branch} onChange={set('branch')} />
          <TextField label="Địa chỉ *" value={v.address} onChange={set('address')} error={errors.address} data-testid="input-rest-address" />
          <TextField label="Giờ mở cửa (HH:mm)" value={v.open} onChange={set('open')} error={errors.time} data-testid="input-open" />
          <TextField label="Giờ đóng cửa (HH:mm)" value={v.close} onChange={set('close')} data-testid="input-close" />
          <TextField label="Thời gian chuẩn bị món (phút)" value={String(v.prepMinutes)} onChange={set('prepMinutes')} error={errors.prepMinutes} data-testid="input-prep" />
          <TextField label="Cảnh báo chờ bếp sau (phút)" value={String(v.waitAlertMinutes)} onChange={set('waitAlertMinutes')} error={errors.waitAlertMinutes} />
        </div>
        <Button onClick={save} data-testid="btn-save-config">
          Lưu cấu hình
        </Button>
      </section>
      <p className="field__hint">
        <Link to="/quan-ly/voucher">Phí dịch vụ và VAT →</Link>
      </p>
    </div>
  );
}

const LOG_TYPES = [
  ['all', 'Tất cả'],
  ['CANCEL', 'Hủy món/đơn'],
  ['DISCOUNT', 'Giảm giá'],
  ['MENU', 'Thực đơn, giá'],
  ['PAYMENT', 'Thanh toán'],
  ['STAFF', 'Nhân sự'],
  ['CONFIG', 'Cấu hình'],
];

/** Nhật ký thao tác nhạy cảm: người thực hiện, thời điểm, nội dung (BR-09, TC-ADM-20). */
export function AuditLogPage() {
  const { user } = useAuth();
  const [type, setType] = useState('all');
  const log = useLive(() => getAuditLog({ type }, user), ['audit-log'], [type, user?.id]);
  return (
    <div data-testid="audit-page">
      <PageHeader eyebrow="Quản lý · Nhật ký" title="Nhật ký thao tác" description="Hủy món/đơn, áp giảm giá, sửa giá, thanh toán, nhân sự, cấu hình — ai làm, lúc nào." />
      <Chips label="Loại thao tác" value={type} onChange={setType} options={LOG_TYPES.map(([v, l]) => ({ value: v, label: l }))} />
      <DataTable
        caption="Nhật ký"
        rows={log.data ?? []}
        empty="Chưa có thao tác nào."
        rowProps={(e) => ({ 'data-testid': 'audit-row', 'data-type': e.type })}
        columns={[
          { key: 't', header: 'Thời điểm', render: (e) => formatDateTime(e.at) },
          { key: 'b', header: 'Người thực hiện', render: (e) => (<>{e.by}<span className="cell-sub">{e.role}</span></>) },
          { key: 'x', header: 'Nội dung', render: (e) => e.text },
        ]}
      />
    </div>
  );
}
