import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import Modal from '../../components/Modal.jsx';
import Button from '../../components/Button.jsx';
import Alert from '../../components/Alert.jsx';
import Icon from '../../components/Icon.jsx';
import StatusBadge from '../../components/StatusBadge.jsx';
import { SelectField, TextField, TextAreaField } from '../../components/Field.jsx';
import {
  actionsFor,
  changeTableStatus,
  transferTable,
  mergeTables,
  createTable,
  updateTable,
  deleteTable,
  regenerateTableQr,
  validateTableInput,
} from '../../api/tableOps.js';
import ConfirmDialog from '../../components/ConfirmDialog.jsx';
import { openTable } from '../../api/staffTables.js';
import useBookingAreas from '../../hooks/useBookingAreas.js';
import { formatMoney } from '../../utils/format.js';
import { tableNo } from '../../utils/tableCode.js';
import { isRealApi } from '../../api/apiMode.js';

const statusText = (t) => `${tableNo(t)} · ${t.area} · ${t.seats} chỗ`;

/** Hook nhỏ cho thao tác gửi: bận / lỗi. */
function useSubmit() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const run = async (fn) => {
    setBusy(true);
    setError(null);
    try {
      return await fn();
    } catch (e) {
      setError(e);
      return undefined;
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, setError, run };
}

function DialogError({ error, title = 'Chưa thực hiện được' }) {
  if (!error) return null;
  return (
    <Alert tone="error" title={title} data-testid="dialog-error">
      {error.message}
    </Alert>
  );
}

/**
 * Cập nhật trạng thái thủ công theo bảng chuyển (ADMIN-04).
 * Dọn xong (Đang dọn -> Trống) dùng bố cục ảnh "Xác nhận bàn B03 sẵn sàng".
 */
export function StatusDialog({ table, actor, onClose, onDone }) {
  const options = actionsFor(table.status, actor?.role);
  const [action, setAction] = useState(options[0]?.key ?? '');
  const { busy, error, run } = useSubmit();
  const chosen = options.find((o) => o.key === action);
  const submit = () =>
    run(async () => {
      const t = await changeTableStatus(table.id, { action }, actor);
      onDone(`Bàn ${tableNo(t)}: ${statusLabel(table.status)} → ${statusLabel(t.status)}`, t);
    });
  const single = options.length === 1 && action === 'CLEANED';

  return (
    <Modal
      title={single ? 'Xác nhận bàn đã sẵn sàng' : `Cập nhật trạng thái bàn ${tableNo(table)}`}
      description={`Bàn ${tableNo(table)} · ${table.area} · ${table.seats} chỗ ngồi`}
      onClose={onClose}
      testId="status-dialog"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Hủy
          </Button>
          <Button onClick={submit} loading={busy} disabled={!chosen} data-testid="btn-confirm-status">
            {single ? 'Xác nhận bàn đã sẵn sàng' : 'Cập nhật trạng thái'}
          </Button>
        </>
      }
    >
      {chosen ? (
        <div className="status-flow" data-testid="status-flow">
          <StatusBadge kind="table" status={table.status} />
          <Icon name="arrowRight" size={16} />
          <StatusBadge kind="table" status={chosen.to} />
        </div>
      ) : null}
      {options.length === 0 ? (
        <Alert tone="info">Bàn đang Chờ thanh toán: trạng thái tự chuyển Đang dọn khi thanh toán thành công (BR-08).</Alert>
      ) : single ? (
        <>
          <p>Vui lòng xác nhận bàn {tableNo(table)} đã được dọn sạch, sắp xếp đủ chỗ ngồi và sẵn sàng đón khách mới.</p>
          <ul className="check-list">
            <li>
              <Icon name="check" size={16} /> Mặt bàn và ghế đã được vệ sinh
            </li>
            <li>
              <Icon name="check" size={16} /> Dụng cụ ăn uống đã được chuẩn bị
            </li>
          </ul>
        </>
      ) : (
        <fieldset className="option-list">
          <legend className="visually-hidden">Chọn thao tác</legend>
          {options.map((o) => (
            <label key={o.key} className={`option-row ${action === o.key ? 'is-selected' : ''}`} data-testid="status-option" data-action={o.key}>
              <input type="radio" name="table-action" value={o.key} checked={action === o.key} onChange={() => setAction(o.key)} />
              <span>
                <strong>{o.label}</strong>
                <span className="option-row__hint">{o.hint}</span>
              </span>
              <StatusBadge kind="table" status={o.to} />
            </label>
          ))}
        </fieldset>
      )}
      <Alert tone="info" icon="info">
        Chỉ thay đổi trạng thái bàn {tableNo(table)}. Không chuyển bàn về Trống khi còn đơn chưa thanh toán.
      </Alert>
      <DialogError error={error} title="Chưa cập nhật được trạng thái" />
    </Modal>
  );
}

/** Chuyển bàn: chọn bàn đích; chỉ bàn Trống được nhận (BR-19). */
export function TransferDialog({ table, tables, actor, onClose, onDone }) {
  const others = useMemo(
    () => tables.filter((t) => t.id !== table.id).sort((a, b) => (a.status === 'EMPTY' ? 0 : 1) - (b.status === 'EMPTY' ? 0 : 1) || a.id.localeCompare(b.id)),
    [tables, table.id],
  );
  const [to, setTo] = useState('');
  const { busy, error, setError, run } = useSubmit();
  const submit = () =>
    run(async () => {
      const res = await transferTable(table.id, to, actor);
      onDone(`Đã chuyển đơn ${res.order.code} từ bàn ${tableNo(table)} sang bàn ${tableNo(res.to)}`, res.to);
    });
  return (
    <Modal
      title={`Chuyển bàn ${tableNo(table)}`}
      description={`Đơn ${table.order?.code ?? ''} sẽ chuyển sang bàn mới; bàn ${tableNo(table)} chuyển Đang dọn.`}
      onClose={onClose}
      testId="transfer-dialog"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Hủy
          </Button>
          <Button icon="arrowRight" onClick={submit} loading={busy} data-testid="btn-confirm-transfer">
            Chuyển bàn
          </Button>
        </>
      }
    >
      <SelectField
        label="Chuyển đến bàn"
        value={to}
        onChange={(e) => {
          setTo(e.target.value);
          setError(null);
        }}
        error={error?.code === 'TARGET_REQUIRED' ? error.message : undefined}
        options={[{ value: '', label: 'Chọn bàn đích' }, ...others.map((t) => ({ value: t.id, label: `${statusText(t)} · ${statusLabel(t.status)}` }))]}
        data-testid="select-target-table"
      />
      <p className="field__hint">Chỉ chuyển sang bàn đang Trống. Bàn đang có khách, đã đặt trước hoặc đang dọn sẽ bị từ chối.</p>
      {error?.code !== 'TARGET_REQUIRED' ? <DialogError error={error} title="Không chuyển được bàn" /> : null}
    </Modal>
  );
}

/** Gộp bàn: món của bàn được chọn gộp vào đơn của bàn này (BR-19). */
export function MergeDialog({ table, tables, actor, onClose, onDone }) {
  const others = tables.filter((t) => t.id !== table.id);
  const [source, setSource] = useState('');
  const { busy, error, setError, run } = useSubmit();
  const src = others.find((t) => t.id === source);
  const submit = () =>
    run(async () => {
      const res = await mergeTables(table.id, source, actor);
      onDone(`Đã gộp bàn ${src ? tableNo(src) : source} vào bàn ${tableNo(table)} · Đơn ${res.order.code} · Tổng ${formatMoney(res.total)}`, null);
    });
  return (
    <Modal
      title={`Gộp bàn vào ${tableNo(table)}`}
      description={`Món của bàn được chọn sẽ gộp vào đơn ${table.order?.code ?? ''}; tổng tiền tính lại, bàn chỉ còn một đơn mở.`}
      onClose={onClose}
      testId="merge-dialog"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Hủy
          </Button>
          <Button icon="plus" onClick={submit} loading={busy} data-testid="btn-confirm-merge">
            Gộp bàn
          </Button>
        </>
      }
    >
      <SelectField
        label="Gộp bàn"
        value={source}
        onChange={(e) => {
          setSource(e.target.value);
          setError(null);
        }}
        error={error?.code === 'SOURCE_REQUIRED' ? error.message : undefined}
        options={[
          { value: '', label: 'Chọn bàn cần gộp' },
          ...others.map((t) => ({ value: t.id, label: `${statusText(t)} · ${t.order ? `Đơn ${t.order.code}` : statusLabel(t.status)}` })),
        ]}
        data-testid="select-source-table"
      />
      {src?.order && table.order ? (
        <dl className="merge-preview" data-testid="merge-preview">
          <div>
            <dt>Đơn {table.order.code} · Bàn {tableNo(table)}</dt>
            <dd>{formatMoney(table.order.total)}</dd>
          </div>
          <div>
            <dt>Đơn {src.order.code} · Bàn {src.id}</dt>
            <dd>{formatMoney(src.order.total)}</dd>
          </div>
          <div className="merge-preview__total">
            <dt>Tổng tiền món sau khi gộp</dt>
            <dd>{formatMoney(table.order.total + src.order.total)}</dd>
          </div>
        </dl>
      ) : null}
      <p className="field__hint">Chỉ gộp khi cả hai đơn chưa thanh toán. Bàn được gộp chuyển Đang dọn.</p>
      {error?.code !== 'SOURCE_REQUIRED' ? <DialogError error={error} title="Không gộp được bàn" /> : null}
    </Modal>
  );
}

function statusLabel(s) {
  return { EMPTY: 'Trống', RESERVED: 'Đã đặt trước', SERVING: 'Đang phục vụ', WAITING_PAYMENT: 'Chờ thanh toán', CLEANING: 'Đang dọn' }[s] ?? s;
}

/** Tạo bàn mới / Chỉnh sửa bàn (ảnh "Tạo bàn mới", "Chỉnh sửa bàn A02", "Tạo bàn không hợp lệ"). */
export function TableFormDialog({ table, tables, actor, onClose, onDone }) {
  const editing = Boolean(table);
  // Khu vực: mô phỏng AREAS; backend thật GET /areas (khu_vuc của DB, có ma_khu_vuc).
  const areas = useBookingAreas(actor);
  const tableCode = table ? tableNo(table) : null;
  const [form, setForm] = useState({
    id: tableCode ?? '',
    area: table?.area ?? '',
    seats: table ? String(table.seats) : '',
    status: 'EMPTY',
    note: table?.note ?? '',
  });
  const [errors, setErrors] = useState({});
  const { busy, error, setError, run } = useSubmit();
  const set = (k) => (e) => {
    setForm((f) => ({ ...f, [k]: e.target.value }));
    if (errors[k]) setErrors((x) => ({ ...x, [k]: undefined }));
  };

  const submit = async () => {
    const local = validateTableInput(form, { tables, currentId: tableCode, guests: table?.guests ?? 0, areas });
    setErrors(local);
    if (Object.keys(local).length) {
      setError({ message: `${editing ? 'Chưa thể lưu thay đổi' : 'Chưa thể tạo bàn'} · Có ${Object.keys(local).length} lỗi cần sửa.` });
      return;
    }
    await run(async () => {
      try {
        const input = { ...form, areaId: areas.find((a) => a.id === form.area)?.areaId ?? null };
        const saved = editing ? await updateTable(table.id, input, actor) : await createTable(input, actor);
        const code = saved.code ?? saved.id;
        onDone(editing ? `Đã lưu thông tin bàn ${code}` : `Đã tạo bàn ${code}${saved.qr ? ` · Mã QR ${saved.qr}` : ''}`, saved);
      } catch (e) {
        if (e.details?.fields) setErrors(e.details.fields);
        throw e;
      }
    });
  };

  const errCount = Object.values(errors).filter(Boolean).length;
  return (
    <Modal
      title={editing ? `Chỉnh sửa bàn ${tableCode}` : 'Tạo bàn mới'}
      description={editing ? 'Cập nhật thông tin bàn, giữ nguyên các liên kết phục vụ.' : 'Thêm bàn vào không gian nhà hàng Vườn Gạo.'}
      onClose={onClose}
      testId="table-form"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Hủy
          </Button>
          <Button icon={editing ? undefined : 'plus'} onClick={submit} loading={busy} data-testid="btn-save-table">
            {editing ? 'Lưu thay đổi' : 'Tạo bàn'}
          </Button>
        </>
      }
    >
      {error ? (
        <Alert tone="error" title={error.message} data-testid="form-errors">
          {errCount ? 'Vui lòng kiểm tra các trường bên dưới.' : null}
        </Alert>
      ) : null}
      {editing ? <StatusBadge kind="table" status={table.status} /> : null}
      <TextField
        label="Số bàn *"
        // Backend thật lưu "Bàn " + số (dữ liệu mẫu: Bàn 01 … Bàn 12); dữ liệu mô phỏng dùng A01 … B06.
        placeholder={isRealApi() ? 'Ví dụ: 05' : 'Ví dụ: A07'}
        value={form.id}
        onChange={set('id')}
        hint={errors.id ? undefined : editing && table.status !== 'EMPTY' ? 'Chỉ đổi số bàn khi bàn đang Trống.' : isRealApi() ? 'Số bàn phải duy nhất. Nhập 05 sẽ lưu thành “Bàn 05”.' : 'Số bàn phải duy nhất trong nhà hàng.'}
        error={errors.id}
        maxLength={6}
        data-testid="input-table-id"
      />
      <div className="form-grid-2">
        <SelectField
          label="Khu vực *"
          value={form.area}
          onChange={set('area')}
          error={errors.area}
          options={[{ value: '', label: 'Chọn khu vực' }, ...areas.map((a) => ({ value: a.id, label: a.floor && a.floor !== a.id ? `${a.id} · ${a.floor}` : a.id }))]}
          data-testid="select-table-area"
        />
        <TextField
          label="Sức chứa (chỗ ngồi) *"
          placeholder="Ví dụ: 4"
          inputMode="numeric"
          value={form.seats}
          onChange={set('seats')}
          hint={errors.seats ? undefined : table?.guests ? `Tối thiểu ${table.guests} chỗ vì bàn đang có ${table.guests} khách.` : 'Số nguyên lớn hơn 0.'}
          error={errors.seats}
          data-testid="input-table-seats"
        />
      </div>
      {editing && table.order ? (
        <Alert tone="info">{`Thay đổi thông tin không làm mất đơn ${table.order.code} của bàn ${tableNo(table)}.`}</Alert>
      ) : null}
      {editing ? null : (
        <SelectField
          label="Trạng thái ban đầu"
          value={form.status}
          onChange={set('status')}
          hint="Bàn mới mặc định sẵn sàng đón khách."
          options={[
            { value: 'EMPTY', label: 'Trống' },
            { value: 'CLEANING', label: 'Đang dọn' },
          ]}
          data-testid="select-table-status"
        />
      )}
      <TextAreaField
        label="Ghi chú"
        optional="Không bắt buộc"
        placeholder="Thêm đặc điểm hoặc lưu ý về bàn…"
        rows={2}
        maxLength={200}
        value={form.note}
        onChange={set('note')}
        error={errors.note}
        data-testid="input-table-note"
      />
      <p className="field__hint">* Thông tin bắt buộc</p>
    </Modal>
  );
}

/** Xóa bàn: bàn còn đơn mở / đang giữ thì chỉ báo lý do (ảnh "Không thể xóa bàn A02"); ngược lại xác nhận (ảnh "Xác nhận xóa bàn B05"). */
/** Đổi mã QR (backend thật: POST /tables/:id/qr). Mã cũ hết hiệu lực ngay, phải in lại mã mới. */
export function QrRegenDialog({ table, actor, onClose, onDone }) {
  const [error, setError] = useState('');
  const name = table.name || `Bàn ${tableNo(table)}`;
  return (
    <>
      {error ? <Alert tone="error" data-testid="qr-regen-error">{error}</Alert> : null}
      <ConfirmDialog
        open
        title={`Đổi mã QR của ${name}?`}
        description="Mã QR cũ hết hiệu lực ngay: khách quét mã cũ sẽ không gọi món được. Nhớ in và dán mã mới lên bàn."
        tone="danger"
        confirmLabel="Đổi mã QR"
        onConfirm={async () => {
          try {
            const saved = await regenerateTableQr(table.id, actor);
            onDone(`Đã đổi mã QR ${name}`, saved);
          } catch (e) {
            setError(e.message);
          }
        }}
        onCancel={onClose}
      />
    </>
  );
}

export function DeleteDialog({ table, block, total, actor, ordersBase, onClose, onDone }) {
  const { busy, error, run } = useSubmit();
  const blocked = Boolean(block);
  const submit = () =>
    run(async () => {
      await deleteTable(table.id, actor);
      onDone(`Đã xóa bàn ${tableNo(table)}`, null);
    });
  return (
    <Modal
      title={blocked ? `Không thể xóa bàn ${tableNo(table)}` : `Xóa bàn ${tableNo(table)}?`}
      description={blocked ? 'Bàn đang phục vụ khách hoặc còn liên kết cần xử lý.' : 'Vui lòng kiểm tra đúng bàn trước khi xác nhận.'}
      onClose={onClose}
      testId="delete-dialog"
      footer={
        blocked ? (
          <>
            <Button variant="secondary" onClick={onClose}>
              Đóng
            </Button>
            {block.order ? (
              <Button icon="arrowUpRight" to={`${ordersBase}/${block.order.id}`} data-testid="btn-view-related-order">
                Xem đơn liên quan
              </Button>
            ) : null}
          </>
        ) : (
          <>
            <Button variant="secondary" onClick={onClose}>
              Hủy
            </Button>
            <Button variant="danger" icon="trash" onClick={submit} loading={busy} data-testid="btn-confirm-delete">
              Xóa bàn
            </Button>
          </>
        )
      }
    >
      <div className="table-summary">
        <div>
          <p className="table-summary__name">Bàn {tableNo(table)}</p>
          <p className="table-summary__meta">
            {table.area} · {table.seats} chỗ ngồi{table.guests ? ` · ${table.guests} khách` : ''}
          </p>
        </div>
        <StatusBadge kind="table" status={table.status} />
      </div>
      {blocked ? (
        <>
          <Alert tone="error" title="Cần hoàn tất phục vụ trước khi xóa" data-testid="delete-block">
            {block.message}
          </Alert>
          <Alert tone="warning" title="Quy tắc bảo vệ dữ liệu">
            Bàn có đơn chưa thanh toán hoặc đặt bàn sắp tới không thể xóa. Hệ thống không tự hủy đơn món hay đặt bàn.
          </Alert>
        </>
      ) : (
        <>
          <Alert tone="error" title="Thao tác không thể hoàn tác">
            {`Bàn ${tableNo(table)} sẽ bị xóa khỏi sơ đồ. Bạn sẽ cần tạo lại bàn nếu muốn sử dụng sau này.`}
          </Alert>
          <p className="check-line">
            <Icon name="checkCircle" size={16} /> Bàn không có đơn đang xử lý và không liên kết với đặt bàn sắp tới.
          </p>
          <p className="field__hint">Chưa có thay đổi nào được áp dụng. Danh sách hiện có {total} bàn.</p>
        </>
      )}
      <DialogError error={error} title="Không xóa được bàn" />
    </Modal>
  );
}

/**
 * Phục vụ mở bàn trống (ý kiến tester 7): hỏi số khách -> POST /tables/:id/open (thật) -> sang bước chọn món, gửi bếp.
 * Lỗi: TABLE_HAS_OPEN_ORDER (mở đơn hiện có), TABLE_RESERVED (gợi ý check-in đặt bàn), TABLE_UNAVAILABLE / TABLE_CLEANING.
 */
export function OpenTableDialog({ table, actor, ordersBase, bookingsPath, onClose, onOpened }) {
  const [guests, setGuests] = useState('2');
  const { busy, error, run } = useSubmit();
  const submit = () =>
    run(async () => {
      const r = await openTable(table.id, { guests: Number(guests) || undefined }, actor);
      onOpened(r);
    });
  return (
    <Modal
      title={`Mở bàn ${tableNo(table)}`}
      description={`${table.area} · ${table.seats} chỗ ngồi. Sau khi mở bàn, chọn món và gửi bếp cho khách.`}
      onClose={onClose}
      testId="open-table-dialog"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Hủy
          </Button>
          <Button onClick={submit} loading={busy} data-testid="btn-confirm-open-table">
            Mở bàn và chọn món
          </Button>
        </>
      }
    >
      <TextField label="Số khách" type="number" min={1} max={table.seats || undefined} value={guests} onChange={(e) => setGuests(e.target.value)} data-testid="input-open-guests" />
      {error ? (
        <Alert tone="error" title="Chưa mở được bàn" data-testid="open-table-error">
          {error.message}
          {error.code === 'TABLE_HAS_OPEN_ORDER' && error.details?.orderId && ordersBase ? (
            <>
              {' '}
              <Link className="link-arrow" to={`${ordersBase}/${error.details.orderId}`} data-testid="link-open-existing-order">
                Mở đơn hiện có
              </Link>
            </>
          ) : null}
          {error.code === 'TABLE_RESERVED' && bookingsPath ? (
            <>
              {' '}
              <Link className="link-arrow" to={bookingsPath} data-testid="link-check-in-booking">
                Nhận bàn cho khách đã đặt
              </Link>
            </>
          ) : null}
        </Alert>
      ) : null}
    </Modal>
  );
}
