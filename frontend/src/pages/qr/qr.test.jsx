import { afterEach, describe, expect, it, vi } from 'vitest';
import { Outlet, Route } from 'react-router-dom';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import QrLayout from './QrLayout.jsx';
import QrMenuPage from './QrMenuPage.jsx';
import QrCartPage from './QrCartPage.jsx';
import QrOrderPage from './QrOrderPage.jsx';
import WaiterFirstOrderNotice from './WaiterFirstOrderNotice.jsx';
import { WAITER_FIRST_ORDER_MESSAGE } from './waiterFirstOrder.js';
import { ApiError } from '../../api/client.js';
import * as tablesApi from '../../api/tables.js';
import * as ordersApi from '../../api/orders.js';
import { cartStore, qrCartKey } from '../../api/cart.js';
import * as apiMode from '../../api/apiMode.js';
import * as httpApi from '../../api/real/http.js';
import { setTableSession } from '../../api/real/session.js';
import { renderWithRouter } from '../../test/utils.jsx';

afterEach(() => {
  vi.restoreAllMocks();
});

const EMPTY_TABLE = { id: 'A01', name: 'Bàn A01', area: 'Khu A', status: 'EMPTY', qr: 'QR-BAN-01' };
const SERVING_TABLE = { id: 'A05', name: 'Bàn A05', area: 'Khu A', status: 'SERVING', qr: 'QR-BAN-05' };
const FIRST_ORDER_ERR = () => new ApiError(409, 'WAITER_FIRST_ORDER', 'Phục vụ cần gọi món lần đầu cho bàn.');

function QrOutletStub({ context }) {
  return <Outlet context={context} />;
}

describe('Luật phục vụ gọi món lần đầu (409 WAITER_FIRST_ORDER)', () => {
  it('QrLayout: bấm Nhận bàn gặp WAITER_FIRST_ORDER hiện hộp hướng dẫn gọi nhân viên và nút Gọi nhân viên', async () => {
    const user = userEvent.setup();
    vi.spyOn(tablesApi, 'getTableByQr').mockResolvedValue(EMPTY_TABLE);
    vi.spyOn(tablesApi, 'claimTable').mockRejectedValue(FIRST_ORDER_ERR());

    renderWithRouter(
      <Route path="/qr/:code" element={<QrLayout />}>
        <Route index element={<div data-testid="qr-child" />} />
      </Route>,
      { path: '/qr/QR-BAN-01' },
    );

    const claimBtn = await screen.findByTestId('btn-claim-table');
    await user.click(claimBtn);

    const notice = await screen.findByTestId('waiter-first-order-notice');
    expect(notice).toHaveTextContent(WAITER_FIRST_ORDER_MESSAGE);
    const callBtn = screen.getByTestId('btn-call-waiter');
    expect(callBtn).toHaveTextContent('Gọi nhân viên');

    await user.click(callBtn);
    expect(await screen.findByTestId('waiter-called-guidance')).toBeInTheDocument();
  });

  it('QrCartPage: bấm Gửi món gặp WAITER_FIRST_ORDER hiện hộp hướng dẫn và nút Gọi nhân viên', async () => {
    const user = userEvent.setup();
    await cartStore(qrCartKey('QR-BAN-05')).addToCart({
      id: 'm-goi-cuon',
      name: 'Gỏi cuốn tôm vườn',
      price: 128000,
      status: 'AVAILABLE',
    });
    vi.spyOn(ordersApi, 'placeTableOrder').mockRejectedValue(FIRST_ORDER_ERR());

    renderWithRouter(
      <Route element={<QrOutletStub context={{ code: 'QR-BAN-05', table: SERVING_TABLE, order: null, orderError: null, base: '/qr/QR-BAN-05' }} />}>
        <Route path="/qr/:code/gio-hang" element={<QrCartPage />} />
      </Route>,
      { path: '/qr/QR-BAN-05/gio-hang' },
    );

    const sendBtn = await screen.findByTestId('btn-place-order');
    await user.click(sendBtn);

    const notice = await screen.findByTestId('waiter-first-order-notice');
    expect(notice).toHaveTextContent(WAITER_FIRST_ORDER_MESSAGE);
    expect(screen.getByTestId('btn-call-waiter')).toBeInTheDocument();
    expect(screen.getByTestId('cart-line')).toBeInTheDocument();
  });

  it('QrMenuPage và QrOrderPage: khi orderError là WAITER_FIRST_ORDER đều hiện hộp thông báo gọi nhân viên', async () => {
    const ctx = { code: 'QR-BAN-05', table: SERVING_TABLE, order: null, orderError: FIRST_ORDER_ERR(), base: '/qr/QR-BAN-05' };

    const m = renderWithRouter(
      <Route element={<QrOutletStub context={ctx} />}>
        <Route path="/qr/:code" element={<QrMenuPage />} />
      </Route>,
      { path: '/qr/QR-BAN-05' },
    );
    expect(await screen.findByTestId('waiter-first-order-notice')).toHaveTextContent(WAITER_FIRST_ORDER_MESSAGE);
    expect(screen.getByTestId('btn-call-waiter')).toBeInTheDocument();
    m.unmount();

    renderWithRouter(
      <Route element={<QrOutletStub context={ctx} />}>
        <Route path="/qr/:code/don" element={<QrOrderPage />} />
      </Route>,
      { path: '/qr/QR-BAN-05/don' },
    );
    expect(await screen.findByTestId('waiter-first-order-notice')).toHaveTextContent(WAITER_FIRST_ORDER_MESSAGE);
    expect(screen.getByTestId('btn-call-waiter')).toBeInTheDocument();
  });

  it('WaiterFirstOrderNotice (chế độ backend thật có table token): bấm Gọi nhân viên gọi POST /public/table-session/call-staff', async () => {
    const user = userEvent.setup();
    vi.spyOn(apiMode, 'isRealApi').mockReturnValue(true);
    setTableSession('5', { tableToken: 'tbl-tok-5', code: 'tok5' });
    const reqSpy = vi.spyOn(httpApi, 'request').mockResolvedValue({ ok: true });

    renderWithRouter(<Route path="/" element={<WaiterFirstOrderNotice tableId="5" />} />);
    await user.click(screen.getByTestId('btn-call-waiter'));

    expect(reqSpy).toHaveBeenCalledWith('POST', '/public/table-session/call-staff', {
      auth: 'table',
      tableToken: 'tbl-tok-5',
      body: {},
    });
    expect(await screen.findByTestId('waiter-called-guidance')).toHaveTextContent('Đã gửi yêu cầu gọi nhân viên phục vụ');
  });
});
