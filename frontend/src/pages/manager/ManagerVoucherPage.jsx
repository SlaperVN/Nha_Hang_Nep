import { useState } from 'react';
import PageHeader from '../../components/PageHeader.jsx';
import Button from '../../components/Button.jsx';
import Modal from '../../components/Modal.jsx';
import Alert from '../../components/Alert.jsx';
import StatusBadge from '../../components/StatusBadge.jsx';
import DataTable from '../../components/DataTable.jsx';
import { SelectField, TextField } from '../../components/Field.jsx';
import { useToast } from '../../components/toastContext.js';
import useLive from '../../hooks/useLive.js';
import { useAuth } from '../../auth/authContext.js';
import { getVouchers } from '../../api/payments.js';
import { getBillingConfig, updateBillingConfig, createVoucher, updateVoucher, setVoucherDisabled } from '../../api/admin.js';
import { formatMoney, formatDate } from '../../utils/format.js';
import { VOUCHER_STATE, voucherOffer, voucherUsage } from '../payments/paymentLabels.js';

const toDateInput = (iso) => new Date(Date.parse(iso) + 7 * 3600000).toISOString().slice(0, 10);

/** Voucher & phí (ADMIN-11): cấu hình phí dịch vụ, VAT (TC-ADM-15); tạo/sửa/vô hiệu voucher, mã trùng bị từ chối (TC-ADM-14). */
export default function ManagerVoucherPage() {
  const { user } = useAuth();
  const toast = useToast();
  const cfg = useLive(() => getBillingConfig(), ['billing-config'], []);
  const vouchers = useLive(() => getVouchers(), ['vouchers'], []);
  const [rates, setRates] = useState(null);
  const [rateErr, setRateErr] = useState({});
  const [form, setForm] = useState(null);
  const shown = rates ?? (cfg.data ? { service: String(Math.round(cfg.data.serviceRate * 1000) / 10), vat: String(Math.round(cfg.data.vatRate * 1000) / 10) } : { service: '', vat: '' });

  const saveRates = async () => {
    setRateErr({});
    try {
      await updateBillingConfig({ servicePercent: shown.service, vatPercent: shown.vat }, user);
      setRates(null);
      toast.show(`Đã lưu: phí dịch vụ ${shown.service}%, VAT ${shown.vat}% — áp dụng cho hóa đơn mới`);
    } catch (e) {
      setRateErr(e.details?.fields ?? { service: e.message });
    }
  };

  return (
    <div data-testid="manager-vouchers">
      <PageHeader
        eyebrow="Quản lý · Voucher & phí"
        title="Voucher & phí"
        description="Tỷ lệ mới chỉ áp dụng cho hóa đơn lập sau khi lưu; hóa đơn đã lập giữ nguyên."
        actions={<Button icon="plus" onClick={() => setForm({ isNew: true, code: '', name: '', type: 'PERCENT', value: '', maxDiscount: '', minOrder: '0', start: '2026-10-28', end: '2026-12-31', usageLimit: '100' })} data-testid="btn-new-voucher">Tạo voucher</Button>}
      />
      <section className="card free-check">
        <h2 className="card-title">Phí dịch vụ và VAT</h2>
        <div className="free-check__form">
          <TextField label="Phí dịch vụ (%)" value={shown.service} onChange={(e) => setRates({ ...shown, service: e.target.value })} error={rateErr.service} data-testid="input-service-rate" />
          <TextField label="VAT (%)" value={shown.vat} onChange={(e) => setRates({ ...shown, vat: e.target.value })} error={rateErr.vat} data-testid="input-vat-rate" />
          <Button onClick={saveRates} data-testid="btn-save-rates">
            Lưu tỷ lệ
          </Button>
        </div>
      </section>
      <h2 className="card-title section-gap">Mã khuyến mãi</h2>
      <DataTable
        caption="Voucher"
        rows={vouchers.data ?? []}
        rowKey="code"
        rowProps={(v) => ({ 'data-testid': 'admin-voucher-row', 'data-code': v.code, 'data-state': v.state })}
        columns={[
          { key: 'c', header: 'Mã', render: (v) => (<><strong>{v.code}</strong><span className="cell-sub">{v.name}</span></>) },
          { key: 'o', header: 'Ưu đãi', render: (v) => voucherOffer(v) },
          { key: 'm', header: 'Đơn tối thiểu', render: (v) => (v.minOrder ? formatMoney(v.minOrder) : '—') },
          { key: 't', header: 'Hiệu lực', render: (v) => `${formatDate(v.startAt)} – ${formatDate(v.endAt)}` },
          { key: 'l', header: 'Đã dùng', render: (v) => <span data-testid="voucher-usage">{voucherUsage(v)}</span> },
          { key: 's', header: 'Trạng thái', render: (v) => <StatusBadge label={VOUCHER_STATE[v.state].label} tone={VOUCHER_STATE[v.state].tone} /> },
          {
            key: 'a',
            header: 'Thao tác',
            render: (v) => (
              <span className="editor-head-actions">
                <Button size="sm" variant="secondary" onClick={() => setForm({ ...v, isNew: false, value: String(v.value), maxDiscount: v.maxDiscount ?? '', minOrder: String(v.minOrder), start: toDateInput(v.startAt), end: toDateInput(v.endAt), usageLimit: String(v.usageLimit) })} data-testid="btn-edit-voucher">
                  Sửa
                </Button>
                <Button size="sm" variant={v.disabled ? 'secondary' : 'danger-outline'} onClick={() => setVoucherDisabled(v.code, !v.disabled, user).then(() => toast.show(v.disabled ? `Đã bật lại ${v.code}` : `Đã vô hiệu ${v.code}`))} data-testid="btn-toggle-voucher">
                  {v.disabled ? 'Bật lại' : 'Vô hiệu'}
                </Button>
              </span>
            ),
          },
        ]}
      />
      {form ? <VoucherForm init={form} user={user} onClose={() => setForm(null)} onDone={(m) => { setForm(null); toast.show(m); }} /> : null}
    </div>
  );
}

function VoucherForm({ init, user, onClose, onDone }) {
  const [f, setF] = useState(init);
  const [errors, setErrors] = useState({});
  const [msg, setMsg] = useState('');
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const save = async () => {
    const payload = { ...f, startAt: `${f.start}T00:00:00+07:00`, endAt: `${f.end}T23:59:00+07:00` };
    try {
      if (f.isNew) await createVoucher(payload, user);
      else await updateVoucher(f.code, payload, user);
      onDone(f.isNew ? `Đã tạo voucher ${f.code.toUpperCase()}` : `Đã lưu voucher ${f.code}`);
    } catch (e) {
      setErrors(e.details?.fields ?? {});
      setMsg(e.message);
    }
  };
  return (
    <Modal title={f.isNew ? 'Tạo voucher' : `Sửa voucher ${f.code}`} onClose={onClose} testId="voucher-form" footer={<><Button variant="secondary" onClick={onClose}>Hủy</Button><Button onClick={save} data-testid="btn-save-voucher">Lưu</Button></>}>
      {msg ? <Alert tone="error" data-testid="voucher-form-error">{msg}</Alert> : null}
      <div className="form-grid-2">
        <TextField label="Mã *" value={f.code} onChange={set('code')} disabled={!f.isNew} error={errors.code} data-testid="input-voucher-code" />
        <TextField label="Tên ưu đãi *" value={f.name} onChange={set('name')} error={errors.name} data-testid="input-voucher-name" />
        <SelectField label="Loại giảm" value={f.type} onChange={set('type')} options={[{ value: 'PERCENT', label: 'Giảm theo %' }, { value: 'FIXED', label: 'Giảm số tiền' }]} data-testid="select-voucher-type" />
        <TextField label="Giá trị *" value={f.value} onChange={set('value')} error={errors.value} data-testid="input-voucher-value" />
        <TextField label="Giảm tối đa (đ)" value={f.maxDiscount} onChange={set('maxDiscount')} error={errors.maxDiscount} />
        <TextField label="Đơn tối thiểu (đ)" value={f.minOrder} onChange={set('minOrder')} error={errors.minOrder} />
        <TextField label="Từ ngày" type="date" value={f.start} onChange={set('start')} error={errors.time} />
        <TextField label="Đến ngày" type="date" value={f.end} onChange={set('end')} />
        <TextField label="Số lượt *" value={f.usageLimit} onChange={set('usageLimit')} error={errors.usageLimit} data-testid="input-voucher-limit" />
      </div>
    </Modal>
  );
}
