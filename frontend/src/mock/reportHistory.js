// Hóa đơn lịch sử tháng 10/2026 (trước ngày mô phỏng 28/10) để báo cáo có dữ liệu đối chiếu (TC-ADM-02).
// Sinh cố định (không ngẫu nhiên) để test so khớp được: mỗi ngày 01–27/10 có 2 hóa đơn.
import { computeBill } from '../utils/billing.js';

const MENU = [
  ['Gỏi cuốn tôm vườn', 128000],
  ['Cá chẽm nướng lá chuối', 268000],
  ['Cơm niêu sườn nướng', 198000],
  ['Phở bò tái lăn', 98000],
  ['Đậu hũ sốt nấm hương', 118000],
  ['Chè sen nhãn lồng', 68000],
];
const RATES = { serviceRate: 0.05, vatRate: 0.08 };

function make(day, n) {
  const a = MENU[(day + n) % MENU.length];
  const b = MENU[(day * 2 + n + 1) % MENU.length];
  const items = [
    { name: a[0], price: a[1], qty: 1 + ((day + n) % 3), status: 'SERVED' },
    { name: b[0], price: b[1], qty: 1, status: 'SERVED' },
  ];
  const bill = computeBill(items, RATES);
  const dd = String(day).padStart(2, '0');
  return {
    no: `HD202610${dd}-${String(n + 1).padStart(4, '0')}`,
    orderId: `o-hist-${dd}-${n}`,
    orderCode: `#H${dd}${n}`,
    orderType: n === 0 ? 'DINE_IN' : 'TAKEAWAY',
    place: n === 0 ? 'Bàn A01' : 'Mang đi',
    items: items.map(({ name, qty, price }) => ({ name, qty, price })),
    ...bill,
    voucher: null,
    method: n === 0 ? 'CASH' : 'QR',
    cashGiven: n === 0 ? bill.total : null,
    change: n === 0 ? 0 : null,
    paidAt: `2026-10-${dd}T${n === 0 ? '12:30' : '19:15'}:00+07:00`,
    cashier: { id: 'u-phucvu01', name: 'Trần Minh Khang' },
    earlyApproval: null,
    history: true,
  };
}

export const historyInvoices = Array.from({ length: 27 }, (_, i) => [make(i + 1, 0), make(i + 1, 1)]).flat();
