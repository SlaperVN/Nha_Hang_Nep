// Cấu hình nhà hàng (mô phỏng): tỷ lệ phí dịch vụ và VAT do Quản lý chỉnh (ADMIN-11, TC-ADM-15).
// Hóa đơn chính thức lưu tỷ lệ tại thời điểm thanh toán nên đổi tỷ lệ không làm đổi hóa đơn cũ.
import { mockStore } from './client.js';
import { BILLING_CONFIG } from '../mock/vouchers.js';

export const CONFIG_KEY = 'billing-config';
export const billingConfigNow = () => ({ ...BILLING_CONFIG, ...mockStore.get(CONFIG_KEY, {}) });
