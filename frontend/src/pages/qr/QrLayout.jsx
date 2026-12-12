import { useState } from 'react';
import { NavLink, Outlet, useParams } from 'react-router-dom';
import Alert from '../../components/Alert.jsx';
import Logo from '../../components/Logo.jsx';
import Icon from '../../components/Icon.jsx';
import Button from '../../components/Button.jsx';
import { Skeleton } from '../../components/States.jsx';
import useLive from '../../hooks/useLive.js';
import { getTableByQr, claimTable } from '../../api/tables.js';
import { getTableOrder } from '../../api/orders.js';
import WaiterFirstOrderNotice from './WaiterFirstOrderNotice.jsx';
import { isWaiterFirstOrderError } from './waiterFirstOrder.js';

/**
 * Khung trang gọi món tại bàn qua QR (bổ sung ngoài thiết kế, ưu tiên điện thoại 360–430px).
 * Không cần đăng nhập (BR-17). QR sai: báo lỗi (TC-MENU-02). Bàn chưa mở: hướng dẫn gọi nhân viên (TC-MENU-07).
 * Bàn Trống: khách tự "Nhận bàn" (POST /public/table-session/claim); bàn được giữ N phút nếu chưa gọi món.
 * Bàn đã có người / đặt trước / đang dọn / bảo trì: không cho đặt món, báo rõ lý do và gợi ý gọi nhân viên.
 */
const CLOSED_REASON = {
  RESERVED: 'Bàn đã được đặt trước.',
  CLEANING: 'Bàn đang dọn.',
  MAINTENANCE: 'Bàn đang tạm ngưng phục vụ.',
  WAITING_PAYMENT: 'Bàn đang chờ thanh toán.',
};
export default function QrLayout() {
  const { code } = useParams();
  const table = useLive(() => getTableByQr(code), ['tables'], [code]);
  const order = useLive(() => (table.data ? getTableOrder(table.data.id) : Promise.resolve(null)), ['orders'], [table.data?.id]);
  const base = `/qr/${code}`;
  const [claim, setClaim] = useState({ busy: false, info: null, error: null });
  const onClaim = async () => {
    setClaim({ busy: true, info: null, error: null });
    try {
      const info = await claimTable(table.data.id);
      setClaim({ busy: false, info, error: null });
      table.reload();
    } catch (e) {
      setClaim({ busy: false, info: null, error: e });
    }
  };
  const hasOrder = Boolean(order.data && order.data.items?.some((i) => i.status !== 'CANCELLED'));

  return (
    <div className="qr" data-testid="qr-page">
      <header className="qr-header">
        <Logo to={base} size="sm" />
        {table.status === 'success' ? (
          <span className="qr-header__table" data-testid="qr-table-name">
            <Icon name="seat" size={14} /> {table.data.name} · {table.data.area}
          </span>
        ) : null}
      </header>

      <main className="qr-main">
        {table.status === 'loading' ? (
          <div aria-busy="true" className="qr-loading">
            <Skeleton height={28} width="70%" />
            <Skeleton height={80} style={{ marginTop: 16 }} />
            <Skeleton height={80} style={{ marginTop: 12 }} />
          </div>
        ) : null}

        {table.status === 'error' ? (
          <div className="qr-message" data-testid="qr-invalid" role="alert">
            <Icon name="alertCircle" size={36} className="qr-message__icon qr-message__icon--danger" />
            <h1>Mã QR không hợp lệ</h1>
            <p>Mã “{code}” không tồn tại hoặc đã hết hiệu lực. Vui lòng quét lại mã dán trên bàn, hoặc gọi nhân viên để được hỗ trợ.</p>
            <p className="subtle">Hotline: 028 0000 2026</p>
          </div>
        ) : null}

        {table.status === 'success' && table.data.status !== 'SERVING' ? (
          <div className="qr-message" data-testid="qr-table-closed" data-table-status={table.data.status} role="alert">
            <Icon name="bellRing" size={36} className="qr-message__icon" />
            <h1>{table.data.name} chưa được mở</h1>
            {table.data.status === 'EMPTY' && !claim.error ? (
              <>
                <p>Bàn đang trống. Bấm “Nhận bàn” để tự mở bàn và gọi món, hoặc gọi nhân viên nếu cần hỗ trợ.</p>
                <Button icon="seat" onClick={onClaim} loading={claim.busy} data-testid="btn-claim-table">
                  Nhận bàn
                </Button>
              </>
            ) : isWaiterFirstOrderError(claim.error) ? null : (
              <>
                {CLOSED_REASON[table.data.status] ? <p data-testid="qr-closed-reason">{CLOSED_REASON[table.data.status]}</p> : null}
                <p>Vui lòng gọi nhân viên để mở bàn trước khi gọi món. Thực đơn sẽ hiện ngay khi bàn sẵn sàng.</p>
              </>
            )}
            {isWaiterFirstOrderError(claim.error) ? (
              <WaiterFirstOrderNotice tableId={table.data.id} />
            ) : claim.error ? (
              <Alert tone="error" title="Chưa nhận được bàn" data-testid="qr-claim-error">
                {claim.error.message} Không thể gọi món lúc này; vui lòng gọi nhân viên để được hỗ trợ.
              </Alert>
            ) : null}
            <Button variant="secondary" icon="refresh" onClick={() => { setClaim({ busy: false, info: null, error: null }); table.reload(); }}>
              Kiểm tra lại
            </Button>
          </div>
        ) : null}

        {table.status === 'success' && table.data.status === 'SERVING' ? (
          <>
            <nav className="qr-tabs" aria-label="Trang của bàn">
              <NavLink to={base} end className={({ isActive }) => `qr-tabs__item ${isActive ? 'is-active' : ''}`} data-testid="qr-tab-menu">
                Thực đơn
              </NavLink>
              <NavLink to={`${base}/don`} className={({ isActive }) => `qr-tabs__item ${isActive ? 'is-active' : ''}`} data-testid="qr-tab-order">
                Đơn của bàn{order.data ? ` (${order.data.items.filter((i) => i.status !== 'CANCELLED').reduce((s, i) => s + i.qty, 0)})` : ''}
              </NavLink>
            </nav>
            {isWaiterFirstOrderError(order.error) ? <WaiterFirstOrderNotice tableId={table.data.id} /> : null}
            {claim.info && !hasOrder ? (
              <Alert tone="success" title="Bạn đã nhận bàn" className="qr-alert" data-testid="qr-claimed">
                {claim.info.holdMinutes ? `Bàn được giữ ${claim.info.holdMinutes} phút nếu chưa gọi món.` : 'Hãy chọn món và gửi xuống bếp.'}
              </Alert>
            ) : null}
            <Outlet context={{ code, table: table.data, order: order.data, orderError: order.error, base }} />
          </>
        ) : null}
      </main>
    </div>
  );
}
