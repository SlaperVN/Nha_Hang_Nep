import { useState } from 'react';
import PageHeader from '../../components/PageHeader.jsx';
import Button from '../../components/Button.jsx';
import Modal from '../../components/Modal.jsx';
import Alert from '../../components/Alert.jsx';
import StatusBadge from '../../components/StatusBadge.jsx';
import DataTable from '../../components/DataTable.jsx';
import ConfirmDialog from '../../components/ConfirmDialog.jsx';
import { SelectField, TextField } from '../../components/Field.jsx';
import { useToast } from '../../components/toastContext.js';
import useLive from '../../hooks/useLive.js';
import { useAuth } from '../../auth/authContext.js';
import { getAdminDishes, getAdminCategories, getAdminCombos, createDish, updateDish, setDishState, createCombo, updateCombo, updateCategory, createCategory, uploadDishImage } from '../../api/admin.js';
import { isRealApi } from '../../api/apiMode.js';
import { BOOKING_PURPOSES } from '../../mock/bookings.js';
import { formatMoney } from '../../utils/format.js';

const DISH_STATE = { AVAILABLE: { label: 'Đang bán', tone: 'success' }, SOLD_OUT: { label: 'Hết món', tone: 'warning' }, HIDDEN: { label: 'Ngừng bán', tone: 'outline' } };

/** Quản lý thực đơn (ADMIN-06): thêm/sửa món, đổi giá, Hết món, ngừng bán (xóa mềm); combo / set menu (TC-ADM-13). */
export default function ManagerMenuPage() {
  const { user } = useAuth();
  const toast = useToast();
  const dishes = useLive(() => getAdminDishes(), ['menu-dishes', 'menu-status'], []);
  // Mô phỏng: dữ liệu mẫu; backend thật: GET /menu/admin/items, /menu/admin/combos, /menu/admin/categories — cùng DB với thực đơn khách.
  const combos = useLive(() => getAdminCombos(), ['menu-combos', 'menu-dishes', 'menu-status'], []);
  const cats = useLive(() => getAdminCategories(), ['menu-dishes', 'menu-categories'], []);
  const [catEdit, setCatEdit] = useState(null); // { id, name }
  const categories = cats.data ?? [];
  const catName = (d) => categories.find((c) => c.id === d.categoryId)?.name ?? d.categoryName ?? d.categoryId;
  const [form, setForm] = useState(null); // { id?, name, price, categoryId, description }
  const [comboForm, setComboForm] = useState(null);
  const [hide, setHide] = useState(null);
  const [error, setError] = useState('');

  const act = async (fn, msg) => {
    setError('');
    try {
      await fn();
      toast.show(msg);
    } catch (e) {
      setError(e.message);
    }
  };

  return (
    <div data-testid="manager-menu">
      <PageHeader
        eyebrow="Quản lý · Thực đơn"
        title="Thực đơn"
        description="Thêm, sửa giá, đánh dấu hết món hoặc ngừng bán. Đơn cũ luôn giữ giá tại thời điểm đặt."
        actions={
          <span className="editor-head-actions">
            <Button variant="secondary" icon="plus" onClick={() => setComboForm({ name: '', purpose: 'Sinh nhật', price: '', servings: '4', description: '', items: [{ dishId: '', qty: 1 }, { dishId: '', qty: 1 }] })} data-testid="btn-new-combo">
              Tạo combo
            </Button>
            <Button icon="plus" onClick={() => setForm({ name: '', price: '', categoryId: '', description: '', stock: '' })} data-testid="btn-new-dish">
              Thêm món
            </Button>
          </span>
        }
      />
      {error ? <Alert tone="error" data-testid="menu-error">{error}</Alert> : null}
      {dishes.status === 'error' ? <Alert tone="error" title="Chưa tải được thực đơn" data-testid="menu-load-error">{dishes.error.message}</Alert> : null}
      {combos.status === 'error' ? <Alert tone="error" title="Chưa tải được combo">{combos.error.message}</Alert> : null}
      <DataTable
        caption="Món ăn"
        rows={dishes.data ?? []}
        rowProps={(d) => ({ 'data-testid': 'admin-dish-row', 'data-dish-id': d.id, 'data-status': d.status })}
        columns={[
          { key: 'name', header: 'Món', render: (d) => (<><strong>{d.name}</strong><span className="cell-sub">{catName(d)}</span></>) },
          { key: 'price', header: 'Giá', render: (d) => <span data-testid="admin-dish-price">{formatMoney(d.price)}</span> },
          {
            key: 's',
            header: 'Trạng thái',
            render: (d) => (
              <>
                <StatusBadge label={DISH_STATE[d.status].label} tone={DISH_STATE[d.status].tone} />
                {d.stock != null ? <span className="cell-sub" data-testid="dish-stock">Còn {d.stock} phần</span> : null}
              </>
            ),
          },
          {
            key: 'a',
            header: 'Thao tác',
            render: (d) => (
              <span className="editor-head-actions">
                <Button size="sm" variant="secondary" onClick={() => setForm({ id: d.id, name: d.name, price: String(d.price), categoryId: d.categoryId, description: d.shortDescription ?? '', stock: d.stock == null ? '' : String(d.stock) })} data-testid="btn-edit-dish">
                  Sửa
                </Button>
                {d.status === 'AVAILABLE' ? (
                  <Button size="sm" variant="secondary" onClick={() => act(() => setDishState(d.id, 'SOLD_OUT', user), `${d.name}: Hết món`)} data-testid="btn-dish-sold-out">
                    Hết món
                  </Button>
                ) : (
                  <Button size="sm" variant="secondary" onClick={() => act(() => setDishState(d.id, 'AVAILABLE', user), `${d.name}: Đang bán`)} data-testid="btn-dish-available">
                    Mở bán
                  </Button>
                )}
                {d.status !== 'HIDDEN' ? (
                  <Button size="sm" variant="danger-outline" onClick={() => setHide(d)} data-testid="btn-hide-dish">
                    Ngừng bán
                  </Button>
                ) : null}
              </span>
            ),
          },
        ]}
      />

      <h2 className="card-title section-gap">Combo / set menu</h2>
      <DataTable
        caption="Combo"
        rows={combos.data ?? []}
        rowProps={(c) => ({ 'data-testid': 'admin-combo-row', 'data-combo-id': c.id })}
        columns={[
          { key: 'n', header: 'Combo', render: (c) => (<><strong>{c.combo.name}</strong><span className="cell-sub">{[c.combo.purpose, c.combo.servings ? `${c.combo.servings} người` : ''].filter(Boolean).join(' · ') || 'Combo'}</span></>) },
          { key: 'p', header: 'Món', render: (c) => c.combo.parts.map((p) => `${p.qty} ${p.name}`).join(', ') },
          { key: 'g', header: 'Giá trọn gói', render: (c) => formatMoney(c.price) },
          { key: 's', header: 'Trạng thái', render: (c) => (c.combo.disabled ? <StatusBadge label="Ngừng bán" tone="outline" /> : c.status === 'SOLD_OUT' ? (<><StatusBadge label="Tạm hết" tone="warning" /><span className="cell-sub">{c.soldOutReason}</span></>) : <StatusBadge label="Đang bán" tone="success" />) },
          {
            key: 'a',
            header: 'Thao tác',
            render: (c) => (
              <span className="editor-head-actions">
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    setComboForm({
                      id: c.id,
                      name: c.combo.name,
                      purpose: c.combo.purpose || 'Ăn thường',
                      servings: String(c.combo.servings || 1),
                      price: String(c.price),
                      description: c.combo.description ?? c.shortDescription ?? '',
                      items: c.combo.parts.map((p) => ({ dishId: p.dishId, qty: p.qty })),
                    })
                  }
                  data-testid="btn-edit-combo"
                >
                  Sửa
                </Button>
                <Button size="sm" variant="secondary" onClick={() => act(() => updateCombo(c.id, { disabled: !c.combo.disabled }, user), c.combo.disabled ? 'Đã mở bán combo' : 'Đã ngừng bán combo')} data-testid="btn-toggle-combo">
                  {c.combo.disabled ? 'Mở bán' : 'Ngừng bán'}
                </Button>
              </span>
            ),
          },
        ]}
      />

      {isRealApi() ? (
        <>
          <div className="row-between section-gap">
            <h2 className="card-title">Danh mục</h2>
            <Button variant="secondary" size="sm" icon="plus" onClick={() => setCatEdit({ id: null, name: '' })} data-testid="btn-new-category">
              Thêm danh mục
            </Button>
          </div>
          <DataTable
            caption="Danh mục"
            rows={categories}
            rowProps={(c) => ({ 'data-testid': 'admin-category-row', 'data-category-id': c.id })}
            columns={[
              { key: 'n', header: 'Danh mục', render: (c) => <strong>{c.name}</strong> },
              { key: 'c', header: 'Số món', render: (c) => c.count ?? '—' },
              { key: 's', header: 'Trạng thái', render: (c) => (c.hidden ? <StatusBadge label="Đang ẩn" tone="outline" /> : <StatusBadge label="Hiển thị" tone="success" />) },
              {
                key: 'a',
                header: 'Thao tác',
                render: (c) => (
                  <span className="editor-head-actions">
                    <Button size="sm" variant="ghost" onClick={() => setCatEdit({ id: c.id, name: c.name })} data-testid="btn-rename-category">
                      Đổi tên
                    </Button>
                    <Button size="sm" variant="secondary" onClick={() => act(() => updateCategory(c.id, { hidden: !c.hidden }, user), c.hidden ? `Đã hiện danh mục ${c.name}` : `Đã ẩn danh mục ${c.name}`)} data-testid="btn-toggle-category">
                      {c.hidden ? 'Hiện' : 'Ẩn'}
                    </Button>
                  </span>
                ),
              },
            ]}
          />
        </>
      ) : null}
      {catEdit ? (
        <Modal
          title={catEdit.id ? 'Đổi tên danh mục' : 'Thêm danh mục'}
          onClose={() => setCatEdit(null)}
          testId="category-form"
          footer={
            <>
              <Button variant="secondary" onClick={() => setCatEdit(null)}>Hủy</Button>
              <Button
                onClick={async () => {
                  await act(
                    () => (catEdit.id ? updateCategory(catEdit.id, { name: catEdit.name }, user) : createCategory({ name: catEdit.name }, user)),
                    catEdit.id ? `Đã đổi tên danh mục thành ${catEdit.name.trim()}` : `Đã thêm danh mục ${catEdit.name.trim()}`,
                  );
                  setCatEdit(null);
                }}
                data-testid="btn-save-category"
              >
                Lưu
              </Button>
            </>
          }
        >
          <TextField label="Tên danh mục *" value={catEdit.name} onChange={(e) => setCatEdit((x) => ({ ...x, name: e.target.value }))} data-testid="input-category-name" />
        </Modal>
      ) : null}
      {form ? <DishForm init={form} categories={categories} user={user} onClose={() => setForm(null)} onDone={(m) => { setForm(null); toast.show(m); }} /> : null}
      {comboForm ? <ComboForm init={comboForm} dishes={(dishes.data ?? []).filter((d) => d.status !== 'HIDDEN')} user={user} onClose={() => setComboForm(null)} onDone={(m) => { setComboForm(null); toast.show(m); }} /> : null}
      <ConfirmDialog
        open={Boolean(hide)}
        title={`Ngừng bán ${hide?.name ?? ''}?`}
        description="Món biến mất khỏi thực đơn (xóa mềm). Đơn cũ có món này vẫn xem được đầy đủ."
        tone="danger"
        confirmLabel="Ngừng bán"
        onCancel={() => setHide(null)}
        onConfirm={async () => {
          await act(() => setDishState(hide.id, 'HIDDEN', user), `Đã ngừng bán ${hide.name}`);
          setHide(null);
        }}
      />
    </div>
  );
}

function DishForm({ init, categories, user, onClose, onDone }) {
  const [f, setF] = useState(init);
  const [errors, setErrors] = useState({});
  const [msg, setMsg] = useState('');
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const [file, setFile] = useState(null);
  const save = async () => {
    try {
      if (f.id) await updateDish(f.id, f, user);
      else await createDish(f, user);
      if (f.id && file) await uploadDishImage(f.id, file, user);
      onDone(f.id ? `Đã lưu ${f.name}` : `Đã thêm ${f.name}`);
    } catch (e) {
      setErrors(e.details?.fields ?? {});
      setMsg(e.message);
    }
  };
  return (
    <Modal title={f.id ? `Sửa món ${init.name}` : 'Thêm món'} onClose={onClose} testId="dish-form" footer={<><Button variant="secondary" onClick={onClose}>Hủy</Button><Button onClick={save} data-testid="btn-save-dish">Lưu</Button></>}>
      {msg ? <Alert tone="error" data-testid="dish-form-error">{msg}</Alert> : null}
      <TextField label="Tên món *" value={f.name} onChange={set('name')} error={errors.name} data-testid="input-dish-name" />
      <div className="form-grid-2">
        <TextField label="Giá (đ) *" inputMode="numeric" value={f.price} onChange={set('price')} error={errors.price} hint={f.id ? 'Đơn đã đặt giữ giá cũ.' : undefined} data-testid="input-dish-price" />
        <SelectField label="Danh mục *" value={f.categoryId} onChange={set('categoryId')} error={errors.categoryId} options={[{ value: '', label: 'Chọn danh mục' }, ...categories.map((c) => ({ value: c.id, label: c.name }))]} data-testid="select-dish-category" />
      </div>
      <TextField label="Mô tả ngắn" value={f.description} onChange={set('description')} />
      <TextField label="Số phần còn lại" inputMode="numeric" value={f.stock ?? ''} onChange={set('stock')} error={errors.stock} hint={errors.stock ? undefined : 'Để trống = không giới hạn. 0 = hết món.'} data-testid="input-dish-stock" />
      {f.id && isRealApi() ? (
        <label className="field" data-testid="dish-image-field">
          <span className="field__label">Ảnh món (JPG, PNG, WebP; tối đa 2MB)</span>
          <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setFile(e.target.files?.[0] ?? null)} data-testid="input-dish-image" />
        </label>
      ) : null}
    </Modal>
  );
}

function ComboForm({ init, dishes, user, onClose, onDone }) {
  const [f, setF] = useState(init);
  const [msg, setMsg] = useState('');
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const setItem = (i, k, v) => setF((x) => ({ ...x, items: x.items.map((it, j) => (j === i ? { ...it, [k]: v } : it)) }));
  const editing = Boolean(f.id);
  const save = async () => {
    try {
      if (editing) {
        const { id, ...patch } = f;
        await updateCombo(id, patch, user);
      } else await createCombo(f, user);
      onDone(editing ? `Đã lưu combo ${f.name}` : `Đã tạo combo ${f.name}`);
    } catch (e) {
      setMsg(`${e.message} ${Object.values(e.details?.fields ?? {}).join(' ')}`);
    }
  };
  return (
    <Modal title={editing ? `Sửa combo ${init.name}` : 'Tạo combo / set menu'} onClose={onClose} testId="combo-form" footer={<><Button variant="secondary" onClick={onClose}>Hủy</Button><Button onClick={save} data-testid="btn-save-combo">{editing ? 'Lưu combo' : 'Tạo combo'}</Button></>}>
      {msg ? <Alert tone="error">{msg}</Alert> : null}
      <TextField label="Tên combo *" value={f.name} onChange={set('name')} data-testid="input-combo-name" />
      <div className="form-grid-2">
        <SelectField label="Mục đích" value={f.purpose} onChange={set('purpose')} options={BOOKING_PURPOSES.map((p) => ({ value: p, label: p }))} />
        <TextField label="Số người phù hợp" value={f.servings} onChange={set('servings')} />
        <TextField label="Giá trọn gói (đ) *" value={f.price} onChange={set('price')} data-testid="input-combo-price" />
      </div>
      {f.items.map((it, i) => (
        <div key={i} className="form-grid-2">
          <SelectField label={`Món ${i + 1}`} value={it.dishId} onChange={(e) => setItem(i, 'dishId', e.target.value)} options={[{ value: '', label: 'Chọn món' }, ...dishes.map((d) => ({ value: d.id, label: d.name }))]} data-testid="select-combo-dish" />
          <TextField label="Số lượng" value={String(it.qty)} onChange={(e) => setItem(i, 'qty', e.target.value)} />
        </div>
      ))}
      <Button variant="secondary" size="sm" icon="plus" onClick={() => setF((x) => ({ ...x, items: [...x.items, { dishId: '', qty: 1 }] }))}>
        Thêm món vào combo
      </Button>
    </Modal>
  );
}
