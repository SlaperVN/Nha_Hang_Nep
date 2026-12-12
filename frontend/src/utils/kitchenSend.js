// Thông báo gửi bếp (F11, F12). Backend v6.1: POST /orders/:id/confirm gọi được nhiều lần, trả so_phieu (0 = không có món mới cần gửi).

/** Số phiếu bếp vừa tạo; null nếu không rõ (mô phỏng, hoặc backend không trả). */
export function ticketCount(r) {
  if (r?.ticketNo == null || r.ticketNo === '') return null;
  const n = Number(r.ticketNo);
  return Number.isFinite(n) ? n : null;
}

/** Toast sau khi bấm "Gửi bếp": chỉ báo "bếp đã nhận phiếu" khi thật sự có phiếu mới. */
export function sentToKitchenNotice(code, r) {
  const n = ticketCount(r);
  if (n === 0) return { tone: 'info', text: `Đơn ${code}: không có món mới cần gửi bếp.` };
  return { tone: 'success', text: n ? `Đã gửi bếp đơn ${code} · bếp đã nhận ${n} phiếu` : `Đã gửi bếp đơn ${code}` };
}

/** "đợt 3" khi biết số đợt; không biết (backend thật) thì không ghi số — tránh "đợt null". */
export const batchText = (batch) => (Number(batch) > 0 ? `đợt ${Number(batch)}` : 'món');
