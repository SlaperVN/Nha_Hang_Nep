import pg from 'pg';
import { pool } from '../database/pool.js';
import { eventBus, EVENTS } from './event-bus.js';
import { logger } from '../config/logger.js';

// Lắng nghe kênh NOTIFY 'nep_events' do trigger trong DB phát (đơn mới, bàn đổi trạng thái).
// NOTIFY chỉ được giao sau khi giao dịch COMMIT, nên không có sự kiện "ma" của giao dịch bị hủy.
const MAP = {
  order_created: EVENTS.ORDER_CREATED,
  table_changed: EVENTS.TABLE_CHANGED,
};

let client = null;
let stopped = false;
let timer = null;

async function connect() {
  if (stopped) return;
  const c = new pg.Client(pool.options);
  c.on('notification', (msg) => {
    try {
      const data = JSON.parse(msg.payload);
      const ev = MAP[data.type];
      if (ev) eventBus.emit(ev, data);
    } catch (err) {
      logger.warn({ err }, 'Bỏ qua NOTIFY không hợp lệ');
    }
  });
  const retry = () => {
    if (stopped || timer) return;
    try { c.removeAllListeners(); c.end().catch(() => {}); } catch { /* ignore */ }
    client = null;
    timer = setTimeout(() => { timer = null; connect(); }, 3000);
  };
  c.on('error', (err) => { logger.warn({ err: err.message }, 'pg-listener lỗi, sẽ kết nối lại'); retry(); });
  c.on('end', retry);
  try {
    await c.connect();
    await c.query('LISTEN nep_events');
    client = c;
    logger.info('pg-listener: đang nghe kênh nep_events');
  } catch (err) {
    logger.warn({ err: err.message }, 'pg-listener không kết nối được, thử lại sau 3 giây');
    retry();
  }
}

export function startPgListener() { stopped = false; return connect(); }
export async function stopPgListener() {
  stopped = true;
  if (timer) { clearTimeout(timer); timer = null; }
  if (client) { try { await client.end(); } catch { /* ignore */ } client = null; }
}
