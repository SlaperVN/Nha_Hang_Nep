import { test, expect } from './fixtures.js';

// Bước 2B: luồng chính ở chế độ backend thật. Backend được GIẢ LẬP bằng page.route — test KHÔNG gọi backend,
// database hay socket thật (mọi /socket.io bị chặn). Bật chế độ bằng lựa chọn trong trình duyệt (nep.apiMode=real).
const MENU = [
  { ma_mon_an: 4, ten_mon_an: 'Bún chả Hà Nội', mo_ta: 'Bún chả', don_gia: 68000, trang_thai_phuc_vu: 'CON_BAN', con_ban: true, ma_danh_muc: 2, ten_danh_muc: 'Món chính', thu_tu_hien_thi: 1 },
  { ma_mon_an: 1, ten_mon_an: 'Salad rau củ', mo_ta: 'Salad', don_gia: 40000, trang_thai_phuc_vu: 'CON_BAN', con_ban: true, ma_danh_muc: 1, ten_danh_muc: 'Khai vị', thu_tu_hien_thi: 2 },
];
// Đơn theo backend v3 (v_don_hang_tong_quan + items[]); tiền là số, VAT cộng thêm: 136.000 + phí 5% 6.800 + VAT 8% 11.424 = 154.224.
const ORDER = {
  ma_don_hang: 12,
  ma_don: 'DH-0012',
  loai_don: 'TAI_BAN',
  ma_ban: 5,
  ten_ban: 'Bàn 05',
  trang_thai_don: 'MOI_TAO',
  tien_tam_tinh: 136000,
  tien_giam_gia: 0,
  tien_phi_dich_vu: 6800,
  tien_vat: 11424,
  tong_tien: 154224,
  so_dong_mon: 1,
  so_mon_xong: 0,
  ma_giam_gia_ap_dung: null,
  ngay_tao: '2026-10-28T12:20:00Z',
  items: [{ ma_chi_tiet_don_hang: 101, ma_mon_an: 4, ten_mon_an: 'Bún chả Hà Nội', so_luong: 2, don_gia: 68000, thanh_tien: 136000, ghi_chu: null, trang_thai_bep: 'CHO_NAU' }],
};
// Đơn mang đi của khách (v_don_hang_tong_quan + items); VAT cộng thêm: 68.000 + 3.400 + 5.712 = 77.112.
const MY_ORDER = {
  ma_don_hang: 32, ma_don: 'DH-0032', loai_don: 'MANG_DI', trang_thai_don: 'MOI_TAO', ngay_tao: '2026-11-15T03:01:00Z', ma_tai_khoan: 21,
  ten_nguoi_nhan: 'Khách Thật', so_dien_thoai_nhan: '0901234567', ghi_chu: 'Giờ lấy: 15/11/2026 10:30',
  tien_tam_tinh: 68000, tien_giam_gia: 0, tien_phi_dich_vu: 3400, tien_vat: 5712, tong_tien: 77112, so_dong_mon: 1, so_mon_xong: 0, ma_giam_gia_ap_dung: null,
  items: [{ ma_chi_tiet_don_hang: 501, ma_mon_an: 4, ten_mon_an: 'Bún chả Hà Nội', so_luong: 1, don_gia: 68000, thanh_tien: 68000, ghi_chu: null, trang_thai_bep: 'CHO_NAU' }],
};
const USERS = {
  khach: { id: 21, ten_dang_nhap: 'khach', ho_ten: 'Khách Thật', role: 'KHACH' },
  quanly: { id: 1, ten_dang_nhap: 'quanly', ho_ten: 'Quản lý Thật', role: 'QUAN_LY' },
  bep: { id: 3, ten_dang_nhap: 'bep', ho_ten: 'Đầu bếp Thật', role: 'DAU_BEP' },
  thungan: { id: 7, ten_dang_nhap: 'thungan', ho_ten: 'Thu ngân Thật', role: 'THU_NGAN' },
  // final10 (backend v6.2): đăng nhập trả email, so_dien_thoai; tài khoản Phục vụ để kiểm BR-12.
  khach2: { id: 22, ten_dang_nhap: 'khach2', ho_ten: 'Khách Có SĐT', role: 'KHACH', email: 'khach2@example.com', so_dien_thoai: '0907654321' },
  phucvu: { id: 4, ten_dang_nhap: 'phucvu', ho_ten: 'Phục vụ Thật', role: 'PHUC_VU' },
};

const ok = (data, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify({ success: true, data }) });
const fail = (status, code, message) => ({ status, contentType: 'application/json', body: JSON.stringify({ success: false, error: { code, message } }) });

async function fakeBackend(page) {
  const calls = [];
  let sent = false; // sau khi gửi bếp + phục vụ xong: đơn hoàn tất, món đã phục vụ
  const order = () => (sent ? { ...ORDER, trang_thai_don: 'HOAN_TAT', items: ORDER.items.map((i) => ({ ...i, trang_thai_bep: 'DA_PHUC_VU' })) } : ORDER);
  await page.route('**/socket.io/**', (r) => r.abort());
  await page.route('**/api/v1/**', async (r) => {
    const req = r.request();
    const url = new URL(req.url());
    const path = url.pathname.replace('/api/v1', '');
    const method = req.method();
    const body = req.postData() ? JSON.parse(req.postData()) : null;
    calls.push({ method, path, body, auth: req.headers().authorization ?? null, idem: req.headers()['idempotency-key'] ?? null });
    const key = `${method} ${path}`;
    if (key === 'POST /auth/login') {
      const u = USERS[body.identifier];
      return r.fulfill(u && body.mat_khau === 'dung' ? ok({ accessToken: `acc-${u.role}`, refreshToken: 'ref', user: u, stations: [] }) : fail(401, 'INVALID_CREDENTIALS', 'Sai tên đăng nhập hoặc mật khẩu'));
    }
    if (key === 'POST /auth/logout') return r.fulfill(ok({ ok: true }));
    if (key === 'GET /menu') return r.fulfill(ok(MENU));
    if (key === 'GET /public/qr/abc123') return r.fulfill(ok({ table_token: 'tbl-5', ma_ban: 5, ten_ban: 'Bàn 05', existing_order_id: null }));
    // Backend v5: khách tự nhận bàn bằng table token.
    if (key === 'POST /public/table-session/claim') return r.fulfill(ok({ ma_ban: 5, ten_ban: 'Bàn 05', thoi_gian_nhan_cho: '2026-11-21T12:00:00Z', da_nhan: true, giu_cho_phut: 15 }));
    // Khách đăng nhập đặt mang đi (token khách); khách tại bàn gọi món bằng table token.
    if (key === 'POST /orders' && body.loai_don === 'MANG_DI') return r.fulfill(ok({ ...MY_ORDER, items: [] }, 201));
    if (key === 'POST /orders' && body.loai_don === 'TAI_BAN' && req.headers().authorization !== 'Bearer tbl-5') return r.fulfill(fail(403, 'USE_TABLE_QR', 'Khách đặt tại bàn bằng cách quét mã QR trên bàn'));
    if (key === 'POST /orders') return r.fulfill(ok(ORDER, 201));
    if (key === 'GET /orders/mine') return r.fulfill(ok([{ ...MY_ORDER, items: undefined }]));
    if (key === 'GET /orders/32') return r.fulfill(ok(MY_ORDER));
    if (key === 'GET /public/qr/QR-BAN-05') return r.fulfill(ok({ table_token: 'tbl-5', ma_ban: 5, ten_ban: 'Bàn 05', existing_order_id: null }));
    // Dạng thật v3 (table.service.js getTableSessionOrder): { order, items }; chưa có đơn: { order: null, items: [] }.
    if (key === 'GET /public/table-session/order') return r.fulfill(ok({ order: ORDER, items: [] }));
    if (key === 'GET /orders') return r.fulfill(ok([ORDER]));
    if (key === 'GET /orders/12') return r.fulfill(ok(order()));
    // v6: gọi thêm món vào đơn đang mở; v6.1: sau đó gửi bếp (POST /orders/12/confirm, gọi được nhiều lần).
    if (key === 'POST /orders/12/items') return r.fulfill(ok(ORDER, 201));
    if (key === 'POST /orders/12/confirm') {
      sent = true;
      return r.fulfill(ok({ so_phieu: 3, ma_don_hang: 12 }));
    }
    // v_man_hinh_bep: một dòng một phiếu, món trong danh_sach_mon; không có ma_ban.
    if (key === 'GET /kitchen/tickets') return r.fulfill(ok([{ ma_phieu_bep: 3, ma_don_hang: 12, ma_don: 'DH-0012', ma_tram: 1, ten_tram: 'Bếp nóng', trang_thai_phieu_bep: 'CHO_TIEP_NHAN', muc_uu_tien: 0, lan_gui: 1, thoi_gian_tao: '2026-10-28T12:25:00Z', ten_ban: 'Bàn 05', loai_don: 'TAI_BAN', so_phut_cho: 3, muc_canh_bao: 'BINH_THUONG', danh_sach_mon: [{ ma_chi_tiet_don_hang: 101, ten_mon: 'Bún chả Hà Nội', so_luong: 2, ghi_chu: null, trang_thai: 'CHO_NAU' }] }]));
    if (method === 'PATCH' && path === '/kitchen/items/101/status') return r.fulfill(ok({}));
    if (key === 'GET /settings') return r.fulfill(ok([{ ma_cau_hinh: 1, khoa_cau_hinh: 'PHI_PHUC_VU', gia_tri: '5', mo_ta: 'Phí phục vụ (%)' }]));
    if (key === 'POST /orders/12/payments') return r.fulfill(ok({ payment: { ma_thanh_toan: 9, tien_thua: 45776 }, invoice: { so_hoa_don: 'HD-0001', tong_tien_hoa_don: 154224 }, ma_ban: 5, ma_don_hang: 12 }, 201));
    return r.fulfill(fail(404, 'ROUTE_NOT_FOUND', `Không có route ${method} ${path}`));
  });
  return calls;
}

async function openReal(page) {
  await page.addInitScript(() => localStorage.setItem('nep.apiMode', 'real'));
  return fakeBackend(page);
}

async function loginReal(page, identifier) {
  await page.goto('/dang-nhap');
  await page.getByTestId('input-username').fill(identifier);
  await page.getByTestId('input-password').fill('dung');
  await page.getByTestId('btn-login').click();
}

test.describe('Chế độ backend thật (giả lập)', () => {
  test('[AUTH-02] @cross đăng nhập Quản lý qua POST /auth/login; ẩn tài khoản mẫu, có menu đặt bàn, có đăng ký/quên mật khẩu; cấu hình đọc từ backend', async ({ page }) => {
    const calls = await openReal(page);
    await page.goto('/dang-nhap');
    await expect(page.getByTestId('demo-accounts')).toHaveCount(0);
    // Backend v3 có đăng ký OTP và quên mật khẩu: hai đường dẫn hiện ở chế độ thật.
    await expect(page.getByRole('link', { name: 'Quên mật khẩu' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Đăng ký tài khoản' })).toBeVisible();
    await expect(page.getByTestId('real-login-note')).toBeVisible();
    await loginReal(page, 'quanly');
    await expect(page).toHaveURL('/quan-ly');
    expect(calls.find((c) => c.path === '/auth/login').body).toEqual({ identifier: 'quanly', mat_khau: 'dung' });
    // Yêu cầu đổi (final8, ý kiến tester 6): đặt bàn đã có API (v4+) và cần sơ đồ bàn theo khung giờ -> menu hiện ở chế độ thật.
    await expect(page.getByTestId('menu-item').filter({ hasText: 'Quản lý đặt bàn' })).toHaveCount(1);
    await page.goto('/quan-ly/cau-hinh');
    await expect(page.getByTestId('setting-row')).toHaveCount(1);
    await expect(page.getByTestId('setting-row')).toContainText('PHI_PHUC_VU');
    expect(calls.filter((c) => c.path === '/settings').every((c) => c.auth === 'Bearer acc-QUAN_LY')).toBe(true);
  });

  test('[AUTH-07] sai mật khẩu: thông báo của backend, không vào được hệ thống', async ({ page }) => {
    await openReal(page);
    await page.goto('/dang-nhap');
    await page.getByTestId('input-username').fill('quanly');
    await page.getByTestId('input-password').fill('sai');
    await page.getByTestId('btn-login').click();
    await expect(page.getByText('Email, tên đăng nhập hoặc mật khẩu chưa đúng')).toBeVisible();
    await expect(page).toHaveURL(/\/dang-nhap/);
  });

  test('[QR-01] khách quét QR: thực đơn từ backend, gọi món bằng table token + Idempotency-Key, xem đơn của bàn', async ({ page }) => {
    const calls = await openReal(page);
    await page.goto('/qr/abc123');
    // Yêu cầu đổi (backend v5): bàn chưa có đơn -> khách bấm "Nhận bàn" (POST /public/table-session/claim) rồi mới gọi món.
    await page.getByTestId('btn-claim-table').click();
    await expect(page.getByTestId('qr-menu')).toBeVisible();
    expect(calls.find((c) => c.path === '/public/table-session/claim').auth).toBe('Bearer tbl-5');
    // Fixture GET /public/table-session/order đã có món, nên không hiện "giữ chỗ" (đã gọi món thì không cần giữ chỗ).
    // Thông báo giữ chỗ được kiểm ở unit test (src/api/real/round7.test.jsx) với bàn chưa có đơn.
    await expect(page.getByTestId('qr-claimed')).toHaveCount(0);
    await page.locator('[data-testid="dish-card"]').filter({ hasText: 'Bún chả Hà Nội' }).getByTestId('btn-add-to-cart').click();
    await page.getByTestId('qr-cart-bar').click();
    await expect(page).toHaveURL('/qr/abc123/gio-hang');
    await page.getByTestId('btn-place-order').click();
    await expect(page).toHaveURL('/qr/abc123/don');
    const post = calls.find((c) => c.method === 'POST' && c.path === '/orders');
    expect(post.auth).toBe('Bearer tbl-5');
    expect(post.idem).toBeTruthy();
    expect(post.body).toEqual({ loai_don: 'TAI_BAN', items: [{ ma_mon_an: 4, so_luong: 1, ghi_chu: null }] });
    await expect(page.getByText('Bún chả Hà Nội').first()).toBeVisible();
  });

  test('[KIT-03] bếp: phiếu từ GET /kitchen/tickets; nhận phiếu gửi PATCH DANG_NAU', async ({ page }) => {
    const calls = await openReal(page);
    await loginReal(page, 'bep');
    await expect(page).toHaveURL('/bep');
    await page.goto('/bep/don-vao-bep');
    const ticket = page.getByTestId('kitchen-ticket').filter({ hasText: 'DH-0012' });
    await expect(ticket).toBeVisible();
    await expect(ticket.getByTestId('ticket-item')).toContainText('Bún chả Hà Nội');
    await ticket.getByTestId('btn-start-ticket').click();
    await expect.poll(() => calls.filter((c) => c.method === 'PATCH').map((c) => `${c.path} ${c.body?.status}`)).toEqual(['/kitchen/items/101/status DANG_NAU']);
    expect(calls.find((c) => c.method === 'PATCH').auth).toBe('Bearer acc-DAU_BEP');
  });

  test('[PAY-11] tài khoản THU_NGAN có trong DB được coi là Phục vụ: chỉ xem đơn (không có Gửi bếp), thu tiền mặt đúng tổng backend trả sau khi Phục vụ gửi bếp', async ({ page }) => {
    const calls = await openReal(page);
    await loginReal(page, 'thungan');
    await expect(page).toHaveURL('/phuc-vu');
    await page.goto('/phuc-vu/don-mon/12');
    await expect(page.getByTestId('order-code')).toHaveText('DH-0012');
    // Yêu cầu đổi (F3): "Tổng tiền món (chưa gồm phí dịch vụ và VAT)" = tien_tam_tinh; tổng cộng (tong_tien) ở dòng riêng.
    await expect(page.getByTestId('order-items-total')).toHaveText('136.000đ');
    await expect(page.getByTestId('order-service-fee')).toHaveText('6.800đ');
    await expect(page.getByTestId('order-vat')).toHaveText('11.424đ');
    await expect(page.getByTestId('order-grand-total')).toHaveText('154.224đ');
    // Yêu cầu đổi (final6, A4): thu ngân chỉ đọc -> không có nút Gửi bếp, không gọi /orders/12/confirm.
    await expect(page.getByTestId('btn-send-kitchen')).toHaveCount(0);
    expect(calls.some((c) => c.method === 'POST' && c.path === '/orders/12/confirm')).toBe(false);
    // Nhân viên Phục vụ (máy khác) gửi bếp và phục vụ xong: đổi trạng thái backend giả trực tiếp, không qua giao diện thu ngân.
    await page.evaluate(() => fetch('/api/v1/orders/12/confirm', { method: 'POST' }));
    await page.goto('/phuc-vu/thanh-toan/12');
    // Dòng tiền lấy nguyên từ backend (VAT cộng thêm), FE không tự tính lại.
    await expect(page.getByTestId('bill-subtotal')).toHaveText('136.000đ');
    await expect(page.getByTestId('bill-service')).toHaveText('6.800đ');
    await expect(page.getByTestId('bill-vat')).toHaveText('11.424đ');
    await expect(page.getByTestId('bill-total')).toHaveText('154.224đ');
    await page.getByTestId('input-cash').fill('200000');
    await expect(page.getByTestId('cash-change')).toHaveText('45.776đ');
    await page.getByTestId('btn-confirm-cash').click();
    await page.getByTestId('check-counted').check();
    await page.getByTestId('btn-confirm-pay').click();
    await expect(page.getByTestId('invoice-page')).toBeVisible();
    expect(calls.find((c) => c.path === '/orders/12/payments').body).toEqual({ phuong_thuc: 'TIEN_MAT', so_tien: 154224, tien_khach_dua: 200000 });
  });

  test('[ORD-03] khách KHACH đặt mang đi bằng POST /orders (giờ lấy ngoài khung tối), xem lịch sử GET /orders/mine', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-11-15T03:00:00Z')); // 10:00 giờ VN
    const calls = await openReal(page);
    await loginReal(page, 'khach');
    await expect(page).toHaveURL('/khach');
    await page.goto('/khach/thuc-don');
    await page.locator('[data-testid="dish-card"][data-dish-id="4"]').getByTestId('btn-add-to-cart').click();
    await expect(page.getByText('Đã thêm Bún chả Hà Nội vào giỏ')).toBeVisible();
    await page.goto('/khach/dat-mon');
    await expect(page.getByTestId('checkout-line')).toHaveCount(1);
    // Giờ lấy theo giờ thật + giờ mở cửa: có cả giờ buổi sáng (trước đây chỉ còn buổi tối do mốc mô phỏng 19:30).
    const options = await page.getByTestId('input-pickup').locator('option').allTextContents();
    expect(options).toContain('10:30');
    expect(options).toContain('14:30');
    await page.getByTestId('input-customer-phone').fill('0901234567');
    await page.getByTestId('input-pickup').selectOption({ label: '10:30' });
    await page.getByTestId('btn-place-order').click();
    await expect(page).toHaveURL('/khach/don-hang/32');
    const post = calls.find((c) => c.method === 'POST' && c.path === '/orders');
    expect(post.auth).toBe('Bearer acc-KHACH');
    expect(post.body).toMatchObject({ loai_don: 'MANG_DI', ten_nguoi_nhan: 'Khách Thật', so_dien_thoai_nhan: '0901234567', ghi_chu: 'Giờ lấy: 15/11/2026 10:30', items: [{ ma_mon_an: 4, so_luong: 1 }] });
    await expect(page.getByTestId('order-success')).toContainText('Nhân viên sẽ xác nhận');
    await page.goto('/khach/don-hang');
    await expect(page.getByTestId('order-card')).toHaveCount(1);
    await expect(page.getByTestId('order-card')).toContainText('DH-0032');
    await expect(page.getByTestId('order-card')).toContainText('1 món');
  });

  test('[ORD-05] khách chọn "Ăn tại bàn", nhập mã QR-BAN-05 (giữ nguyên chữ hoa/thường của mã): gọi món bằng table token rồi sang trang đơn của bàn', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-11-15T03:00:00Z'));
    const calls = await openReal(page);
    await loginReal(page, 'khach');
    await page.goto('/khach/thuc-don');
    await page.locator('[data-testid="dish-card"][data-dish-id="4"]').getByTestId('btn-add-to-cart').click();
    await expect(page.getByText('Đã thêm Bún chả Hà Nội vào giỏ')).toBeVisible();
    await page.goto('/khach/dat-mon');
    await expect(page.getByTestId('checkout-line')).toHaveCount(1);
    await page.getByRole('button', { name: 'Ăn tại bàn' }).click();
    await page.getByTestId('input-table-code').fill('QR-BAN-05');
    await page.getByTestId('btn-place-order').click();
    await expect(page).toHaveURL('/qr/QR-BAN-05/don');
    const post = calls.find((c) => c.method === 'POST' && c.path === '/orders');
    expect(post.auth).toBe('Bearer tbl-5');
    expect(post.body).toMatchObject({ loai_don: 'TAI_BAN', items: [{ ma_mon_an: 4, so_luong: 1 }] });
  });

  test('[ORD-11] F12 (backend v6.1): "Gửi thêm xuống bếp" = POST /orders/:id/items rồi POST /orders/:id/confirm; chỉ báo "bếp đã nhận phiếu" sau khi gửi bếp thành công', async ({ page }) => {
    const calls = await openReal(page);
    await loginReal(page, 'quanly');
    await expect(page).toHaveURL('/quan-ly');
    await page.goto('/quan-ly/don-hang/12');
    await expect(page.getByTestId('order-code')).toHaveText('DH-0012');
    await expect(page.getByTestId('btn-send-kitchen')).toBeVisible();
    await page.locator('[data-testid="picker-dish"][data-dish-id="4"]').getByTestId('btn-pick').click();
    await page.getByTestId('btn-add-items').click();
    await expect(page.locator('.toasts')).toContainText('Đã gọi thêm món · bếp đã nhận phiếu');
    const posts = calls.filter((c) => c.method === 'POST' && c.path.startsWith('/orders/12')).map((c) => c.path);
    expect(posts).toEqual(['/orders/12/items', '/orders/12/confirm']);
    await expect(page.locator('.toasts')).not.toContainText('null');
  });

  test('[BOOK-15] F14 (v6.2): đăng nhập trả so_dien_thoai -> màn đặt bàn điền sẵn họ tên, SĐT; tải lại trang vẫn còn', async ({ page }) => {
    await openReal(page);
    await loginReal(page, 'khach2');
    await expect(page).toHaveURL('/khach');
    await page.goto('/khach/dat-ban');
    await expect(page.getByTestId('input-booking-phone')).toHaveValue('0907654321');
    await expect(page.getByTestId('input-booking-name')).toHaveValue('Khách Có SĐT');
    await page.reload();
    await expect(page.getByTestId('input-booking-phone')).toHaveValue('0907654321');
  });

  test('[ORD-12] BR-12 (v6.2): Phục vụ không thấy "Hủy món" của món đã vào bếp, không có "Hủy toàn bộ đơn", có chú thích; da_gui_bep = true thì không có "Gửi bếp"', async ({ page }) => {
    await openReal(page);
    // Đơn đã gửi bếp: món 101 còn chờ bếp, thêm món 104 đang nấu (đã vào bếp).
    const cooking = { ...ORDER.items[0], ma_chi_tiet_don_hang: 104, ten_mon_an: 'Salad rau củ', trang_thai_bep: 'DANG_NAU' };
    const sentOrder = { ...ORDER, trang_thai_don: 'DANG_CHUAN_BI', items: [...ORDER.items, cooking].map((i) => ({ ...i, da_gui_bep: true })) };
    await page.route('**/api/v1/orders/12', (r) => (r.request().method() === 'GET' ? r.fulfill(ok(sentOrder)) : r.fallback()));
    await loginReal(page, 'phucvu');
    await expect(page).toHaveURL('/phuc-vu');
    await page.goto('/phuc-vu/don-mon/12');
    await expect(page.getByTestId('order-code')).toHaveText('DH-0012');
    await expect(page.getByTestId('br12-note')).toContainText('Chỉ Quản lý được hủy món đã vào bếp');
    await expect(page.getByTestId('btn-cancel-item')).toHaveCount(1); // chỉ món 101 (còn chờ bếp); món 104 đang nấu không có nút
    await expect(page.getByTestId('btn-cancel-order')).toHaveCount(0);
    await expect(page.getByTestId('btn-send-kitchen')).toHaveCount(0);
  });

  test('[TBL-20] mở bàn khi bàn đã có đơn: 409 TABLE_HAS_OPEN_ORDER -> thông báo rõ, liên kết mở đơn hiện có (details.ma_don_hang)', async ({ page }) => {
    await openReal(page);
    const row = { ma_ban: 8, ten_ban: 'Bàn 08', suc_chua: 4, trang_thai_ban: 'CON_TRONG', vi_tri: null, ma_khu_vuc: 1, ten_khu_vuc: 'Tầng 1', tang: 1, ma_don_dang_mo: null, tien_don_hien_tai: null, so_khach_hien_tai: null, thoi_gian_bat_dau_ngoi: null, so_phut_da_ngoi: null, ma_phuc_vu_phu_trach: null, ten_phuc_vu: null, ma_xac_thuc_qr: 'qr-ban-08' };
    await page.route('**/api/v1/tables/map', (r) => r.fulfill(ok([row])));
    await page.route('**/api/v1/tables', (r) => r.fulfill(ok([])));
    await page.route('**/api/v1/areas', (r) => r.fulfill(ok([])));
    await page.route('**/api/v1/tables/8/open', (r) => r.fulfill({ status: 409, contentType: 'application/json', body: JSON.stringify({ success: false, error: { code: 'TABLE_HAS_OPEN_ORDER', message: 'Bàn đã có đơn đang mở', details: { ma_don_hang: 12 } } }) }));
    await loginReal(page, 'phucvu');
    await page.goto('/phuc-vu/so-do-ban');
    await page.locator('[data-testid="table-card"][data-table-id="8"]').getByTestId('btn-table-detail').click();
    await expect(page.getByTestId('table-qr-card')).toContainText('qr-ban-08');
    await page.getByTestId('btn-open-table').click();
    await page.getByTestId('btn-confirm-open-table').click();
    await expect(page.getByTestId('open-table-error')).toContainText('Bàn đã có đơn đang mở.');
    await page.getByTestId('link-open-existing-order').click();
    await expect(page).toHaveURL('/phuc-vu/don-mon/12');
    await expect(page.getByTestId('order-code')).toHaveText('DH-0012');
  });
});
