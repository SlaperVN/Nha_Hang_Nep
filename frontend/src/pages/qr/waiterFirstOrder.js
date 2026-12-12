export const WAITER_FIRST_ORDER_MESSAGE =
  'Vui lòng gọi nhân viên phục vụ: phục vụ sẽ dẫn bạn vào bàn và gọi món lần đầu. Sau đó bạn có thể gọi thêm món bằng mã QR.';

export function isWaiterFirstOrderError(error) {
  return error?.code === 'WAITER_FIRST_ORDER';
}
