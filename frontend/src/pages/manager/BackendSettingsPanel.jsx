import { useEffect, useState } from 'react';
import PageHeader from '../../components/PageHeader.jsx';
import Button from '../../components/Button.jsx';
import Alert from '../../components/Alert.jsx';
import DataTable from '../../components/DataTable.jsx';
import { SelectField, TextField } from '../../components/Field.jsx';
import { LoadingState } from '../../components/States.jsx';
import { useToast } from '../../components/toastContext.js';
import useLive from '../../hooks/useLive.js';
import { getSettings, updateSetting, updateOpeningHours } from '../../api/real/manager.js';
import { loadPublicSettings, openingHoursNow, refreshPublicSettings } from '../../api/real/settings.js';
import { labelOf } from './settingLabels.js';

/** Giờ mở / đóng cửa của nhà hàng (đặt bàn và đặt món mang đi dùng giờ này). */
function OpeningHoursCard() {
  const toast = useToast();
  const [hours, setHours] = useState(null);
  const [saved, setSaved] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    loadPublicSettings().then(() => {
      const h = openingHoursNow();
      setHours(h);
      setSaved(h);
    });
  }, []);
  if (!hours) return null;
  const dirty = hours.open !== saved.open || hours.close !== saved.close;
  const save = async () => {
    setBusy(true);
    setError('');
    try {
      await updateOpeningHours({ open: hours.open, close: hours.close });
      await refreshPublicSettings();
      setSaved(hours);
      toast.show(`Đã lưu giờ mở cửa ${hours.open} – ${hours.close}`);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="card" data-testid="opening-hours-card" style={{ marginBottom: 16 }}>
      <h2 className="card-title">Giờ mở cửa nhà hàng</h2>
      <p className="subtle">Khách chỉ đặt bàn và chọn giờ lấy món mang đi trong khoảng giờ này.</p>
      <div className="form-grid-2">
        <TextField label="Giờ mở cửa" type="time" value={hours.open} onChange={(e) => setHours((h) => ({ ...h, open: e.target.value }))} data-testid="input-open-time" />
        <TextField label="Giờ đóng cửa" type="time" value={hours.close} onChange={(e) => setHours((h) => ({ ...h, close: e.target.value }))} data-testid="input-close-time" />
      </div>
      {error ? <Alert tone="error" data-testid="hours-error">{error}</Alert> : null}
      <Button disabled={!dirty} loading={busy} onClick={save} data-testid="btn-save-hours">
        Lưu giờ mở cửa
      </Button>
    </section>
  );
}

/**
 * Chế độ backend thật: cấu hình nhà hàng. Mỗi thông số hiện bằng TÊN và MÔ TẢ dễ hiểu (không hiện tên biến kỹ thuật).
 */
export default function BackendSettingsPanel() {
  const toast = useToast();
  const list = useLive(() => getSettings(), ['billing-config', 'restaurant-config'], []);
  const [draft, setDraft] = useState({});
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  const save = async (key, name) => {
    setBusy(key);
    setError('');
    try {
      await updateSetting(key, draft[key]);
      setDraft((d) => {
        const rest = { ...d };
        delete rest[key];
        return rest;
      });
      toast.show(`Đã lưu "${name}"`);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy('');
    }
  };

  return (
    <div data-testid="backend-settings">
      <PageHeader eyebrow="Quản lý · Cấu hình" title="Cấu hình nhà hàng" description="Chỉnh các thông số vận hành. Sửa giá trị rồi bấm Lưu ở dòng đó." />
      <OpeningHoursCard />
      {error ? <Alert tone="error">{error}</Alert> : null}
      {list.status === 'loading' ? <LoadingState /> : null}
      {list.status === 'error' ? <Alert tone="error">{list.error.message}</Alert> : null}
      {list.data ? (
        <DataTable
          caption="Thông số nhà hàng"
          rows={list.data.map((r) => ({ ...r, id: r.key }))}
          rowProps={() => ({ 'data-testid': 'setting-row' })}
          columns={[
            {
              key: 'k',
              header: 'Thông số',
              render: (r) => {
                const l = labelOf(r.key, r.description);
                return (
                  <>
                    <strong data-testid="setting-name">{l.name}</strong>
                    {l.unknown ? <span className="cell-sub"><code>{r.key}</code></span> : null}
                  </>
                );
              },
            },
            { key: 'd', header: 'Ý nghĩa', render: (r) => labelOf(r.key, r.description).desc || r.description || '—' },
            {
              key: 'v',
              header: 'Giá trị',
              render: (r) => {
                const l = labelOf(r.key, r.description);
                const val = draft[r.key] ?? r.value;
                const set = (v) => setDraft((d) => ({ ...d, [r.key]: v }));
                if (l.kind === 'toggle') {
                  return (
                    <SelectField label={l.name} value={String(val)} onChange={(e) => set(e.target.value)} options={[{ value: '1', label: 'Có' }, { value: '0', label: 'Không' }]} data-testid="setting-value" />
                  );
                }
                return (
                  <span className="editor-head-actions">
                    <TextField label={l.name} value={val} onChange={(e) => set(e.target.value)} data-testid="setting-value" />
                    {l.unit ? <span className="subtle" data-testid="setting-unit">{l.unit}</span> : null}
                  </span>
                );
              },
            },
            {
              key: 'a',
              header: '',
              render: (r) => (
                <Button size="sm" disabled={draft[r.key] === undefined} loading={busy === r.key} onClick={() => save(r.key, labelOf(r.key, r.description).name)} data-testid="btn-save-setting">
                  Lưu
                </Button>
              ),
            },
          ]}
        />
      ) : null}
    </div>
  );
}
