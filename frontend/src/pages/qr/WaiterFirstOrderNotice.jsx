import { useState } from 'react';
import Alert from '../../components/Alert.jsx';
import Button from '../../components/Button.jsx';
import { isRealApi } from '../../api/apiMode.js';
import { request } from '../../api/real/http.js';
import { getTableSession } from '../../api/real/session.js';
import { WAITER_FIRST_ORDER_MESSAGE } from './waiterFirstOrder.js';

/**
 * Hộp thông báo khi bàn chưa có đơn và hệ thống áp dụng luật phục vụ gọi món lần đầu (409 WAITER_FIRST_ORDER).
 * Dùng POST /public/table-session/call-staff ở chế độ backend thật nếu có table token; ngược lại hiện chữ hướng dẫn.
 */
export default function WaiterFirstOrderNotice({ tableId, onCallStaff, className = 'qr-alert' }) {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');

  const handleCall = async () => {
    setBusy(true);
    setNotice('');
    try {
      if (onCallStaff) {
        await onCallStaff(tableId);
        setNotice('Đã gửi yêu cầu gọi nhân viên phục vụ. Nhân viên sẽ đến bàn hỗ trợ bạn ngay.');
        return;
      }
      if (isRealApi() && tableId) {
        const session = getTableSession(String(tableId));
        if (session?.tableToken) {
          await request('POST', '/public/table-session/call-staff', {
            auth: 'table',
            tableToken: session.tableToken,
            body: {},
          });
          setNotice('Đã gửi yêu cầu gọi nhân viên phục vụ. Nhân viên sẽ đến bàn hỗ trợ bạn ngay.');
          return;
        }
      }
      setNotice('Vui lòng vẫy hoặc gọi nhân viên phục vụ gần nhất để được dẫn vào bàn và gọi món lần đầu.');
    } catch {
      setNotice('Chưa gửi được tín hiệu tự động. Vui lòng gọi trực tiếp nhân viên phục vụ gần nhất để được hỗ trợ.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Alert tone="warning" title="Vui lòng gọi nhân viên phục vụ" className={className} data-testid="waiter-first-order-notice">
      <p>{WAITER_FIRST_ORDER_MESSAGE}</p>
      <div style={{ marginTop: 10 }}>
        <Button size="sm" variant="secondary" icon="bellRing" onClick={handleCall} loading={busy} disabled={Boolean(notice)} data-testid="btn-call-waiter">
          Gọi nhân viên
        </Button>
      </div>
      {notice ? (
        <p className="subtle" style={{ marginTop: 8 }} data-testid="waiter-called-guidance">
          {notice}
        </p>
      ) : null}
    </Alert>
  );
}
