import { test, expect } from './fixtures.js';
import { PASSWORD, ROLE_HOME, loginUI, loginAs, logoutUI, readOtp, fillOtp, menuItems } from './helpers.js';

const GENERIC_LOGIN_ERROR = 'Email, tên đăng nhập hoặc mật khẩu chưa đúng. Vui lòng kiểm tra và thử lại.';

test.describe('AUTH-01 Đăng ký tài khoản', () => {
  test('[AUTH-01] đăng ký hợp lệ: thành công, đăng nhập được với vai trò Khách hàng', async ({ page }) => {
    await page.goto('/dang-ky');
    await page.getByTestId('input-fullname').fill('Nguyễn Văn A');
    await page.getByTestId('input-phone').fill('0901234567');
    await page.getByTestId('input-email').fill('a01@test.com');
    await page.getByTestId('input-password').fill(PASSWORD);
    await page.getByTestId('input-confirm-password').fill(PASSWORD);
    await expect(page.getByTestId('error-message')).toHaveCount(0);
    await page.getByTestId('btn-register').click();
    await expect(page).toHaveURL('/dang-ky/thanh-cong');
    await expect(page.getByTestId('register-success')).toContainText('a01@test.com');
    await loginUI(page, 'a01@test.com');
    await expect(page).toHaveURL('/khach');
    await expect(page.getByTestId('account-menu')).toContainText('Khách hàng');
  });

  test('[AUTH-02] chỉ nhập họ tên: báo lỗi tại từng trường thiếu, không tạo tài khoản', async ({ page }) => {
    await page.goto('/dang-ky');
    await page.getByTestId('input-fullname').fill('A');
    await page.getByTestId('btn-register').click();
    await expect(page.getByTestId('error-message')).toContainText('Vui lòng kiểm tra thông tin');
    for (const msg of ['Vui lòng nhập số điện thoại.', 'Vui lòng nhập email.', 'Vui lòng tạo mật khẩu.', 'Vui lòng nhập lại mật khẩu.']) {
      await expect(page.getByText(msg)).toBeVisible();
    }
    await expect(page).toHaveURL('/dang-ky');
  });

  test('[AUTH-03] đăng ký trùng (email đã có tài khoản): báo lỗi, không tạo tài khoản mới', async ({ page }) => {
    await page.goto('/dang-ky');
    await page.getByTestId('input-fullname').fill('Người thử');
    await page.getByTestId('input-phone').fill('0901234568');
    await page.getByTestId('input-email').fill('linhan@example.com');
    await page.getByTestId('input-password').fill(PASSWORD);
    await page.getByTestId('input-confirm-password').fill(PASSWORD);
    await page.getByTestId('btn-register').click();
    await expect(page.getByText('Email này đã được dùng cho một tài khoản khác. Hãy đăng nhập hoặc dùng email khác.')).toBeVisible();
    await expect(page).toHaveURL('/dang-ky');
  });

  test('[AUTH-04] mật khẩu "123": báo không đủ mạnh, không tạo tài khoản', async ({ page }) => {
    await page.goto('/dang-ky');
    await page.getByTestId('input-fullname').fill('Nguyễn Văn B');
    await page.getByTestId('input-phone').fill('0901234569');
    await page.getByTestId('input-email').fill('b01@test.com');
    await page.getByTestId('input-password').fill('123');
    await page.getByTestId('input-confirm-password').fill('123');
    await page.getByTestId('btn-register').click();
    await expect(page.getByText('Mật khẩu chưa đủ 8 ký tự, thiếu chữ hoa và chữ thường.')).toBeVisible();
    await expect(page).toHaveURL('/dang-ky');
  });
});

test.describe('AUTH-02 Đăng nhập', () => {
  const EXPECTED_MENU = {
    khach01: ['Trang chủ', 'Thực đơn / Đặt món', 'Đặt bàn', 'Đơn hàng & Thanh toán'],
    phucvu01: ['Trang chủ', 'Sơ đồ bàn', 'Quản lý đặt bàn', 'Quản lý đơn món', 'Quản lý thanh toán', 'Tiến độ bếp'],
    daubep01: ['Trang chủ', 'Đơn vào bếp', 'Món đang làm', 'Lịch sử chế biến', 'Tình trạng món'],
    quanly01: ['Trang chủ', 'Đơn hàng', 'Quản lý bàn', 'Quản lý đặt bàn', 'Thực đơn', 'Nhân sự', 'Khách hàng', 'Báo cáo', 'Voucher & phí', 'Cấu hình'],
  };

  for (const username of Object.keys(ROLE_HOME)) {
    test(`[AUTH-05] @cross ${username} đăng nhập vào đúng giao diện và menu theo vai trò`, async ({ page }) => {
      await loginAs(page, username);
      expect(await menuItems(page)).toEqual(EXPECTED_MENU[username]);
      const session = await page.evaluate(() => JSON.parse(localStorage.getItem('nep.session')));
      expect(session.token).toBeTruthy();
    });
  }

  test('[AUTH-06] sai mật khẩu: thông báo lỗi, không cấp phiên, vẫn ở trang đăng nhập', async ({ page }) => {
    await loginUI(page, 'khach01', 'Sai@00000');
    await expect(page.getByTestId('error-message')).toContainText(GENERIC_LOGIN_ERROR);
    await expect(page).toHaveURL('/dang-nhap');
    expect(await page.evaluate(() => localStorage.getItem('nep.session'))).toBeNull();
  });

  test('[AUTH-07] tài khoản không tồn tại: thông báo giống hệt sai mật khẩu', async ({ page }) => {
    await loginUI(page, 'khach01', 'Sai@00000');
    const wrongPw = await page.getByTestId('error-message').innerText();
    await loginUI(page, 'khongco_x', 'Sai@00000');
    const noUser = await page.getByTestId('error-message').innerText();
    expect(noUser).toBe(wrongPw);
  });

  test('[AUTH-08] sai 5 lần liên tiếp thì khóa tạm; lần 6 mật khẩu đúng vẫn bị chặn', async ({ page }) => {
    await page.goto('/dang-nhap');
    await page.getByTestId('input-username').fill('daubep01');
    await page.getByTestId('input-password').fill('Sai@00000');
    for (let i = 1; i <= 4; i++) {
      await page.getByTestId('btn-login').click();
      await expect(page.getByTestId('error-message')).toContainText('Chưa thể đăng nhập');
      await expect(page.getByTestId('btn-login')).toBeEnabled();
    }
    await page.getByTestId('btn-login').click();
    await expect(page.getByTestId('error-message')).toContainText('Tài khoản tạm khóa 15 phút');
    await page.getByTestId('input-password').fill(PASSWORD);
    await page.getByTestId('btn-login').click();
    await expect(page.getByTestId('error-message')).toContainText('Tài khoản tạm khóa 15 phút');
    await expect(page).toHaveURL('/dang-nhap');
    expect(await page.evaluate(() => localStorage.getItem('nep.session'))).toBeNull();
  });

  test('[AUTH-09] tài khoản bị Quản lý khóa: từ chối, báo tài khoản bị khóa', async ({ page }) => {
    await loginUI(page, 'phucvu02');
    await expect(page.getByTestId('error-message')).toContainText('Tài khoản đã bị khóa');
    await expect(page).toHaveURL('/dang-nhap');
  });

  test('[AUTH-22] chuỗi tấn công: không đăng nhập được, không chạy script', async ({ page }) => {
    const dialogs = [];
    page.on('dialog', (d) => {
      dialogs.push(d.message());
      d.dismiss();
    });
    for (const s of ["' OR '1'='1", "admin'--", '<script>alert(1)</script>']) {
      await loginUI(page, s, s);
      await expect(page.getByTestId('error-message')).toContainText('Chưa thể đăng nhập');
      await expect(page).toHaveURL('/dang-nhap');
    }
    expect(dialogs).toEqual([]);
  });
});

test.describe('AUTH-03 Đăng xuất và phiên', () => {
  test('[AUTH-11] @cross đăng xuất về màn đăng nhập; Back hoặc mở lại URL đều phải đăng nhập lại', async ({ page }) => {
    await loginAs(page, 'khach01');
    // Đi qua một trang khác trong ứng dụng để lịch sử có trang đã đăng nhập (/khach) phía sau.
    await page.getByTestId('menu-item').filter({ hasText: 'Đặt bàn' }).click();
    await expect(page).toHaveURL('/khach/dat-ban');
    await logoutUI(page);
    expect(await page.evaluate(() => localStorage.getItem('nep.session'))).toBeNull();
    await page.goBack();
    await expect(page).toHaveURL('/dang-nhap?next=%2Fkhach');
    await expect(page.getByTestId('customer-home')).toHaveCount(0);
    await page.goto('/khach/don-hang');
    await expect(page).toHaveURL('/dang-nhap?next=%2Fkhach%2Fdon-hang');
    await expect(page.getByTestId('input-username')).toBeVisible();
  });

  test('[AUTH-23] để yên quá 30 phút: thao tác tiếp thì yêu cầu đăng nhập lại', async ({ page }) => {
    await loginAs(page, 'quanly01');
    await page.evaluate(() => {
      const s = JSON.parse(localStorage.getItem('nep.session'));
      localStorage.setItem('nep.session', JSON.stringify({ ...s, lastActive: Date.now() - 31 * 60 * 1000 }));
    });
    await page.reload();
    await expect(page).toHaveURL(/\/dang-nhap/);
    await expect(page.getByText('Phiên làm việc đã hết hạn sau 30 phút không hoạt động. Vui lòng đăng nhập lại.')).toBeVisible();
  });
});

test.describe('AUTH-04 Đổi mật khẩu', () => {
  test('[AUTH-12] đổi thành công: mật khẩu cũ bị từ chối, mật khẩu mới đăng nhập được', async ({ page }) => {
    await loginAs(page, 'khach01');
    await page.goto('/khach/doi-mat-khau');
    await page.getByTestId('input-old-password').fill(PASSWORD);
    await page.getByTestId('input-new-password').fill('Xyz@98765');
    await page.getByTestId('input-confirm-password').fill('Xyz@98765');
    await page.getByTestId('btn-change-password').click();
    await expect(page.getByTestId('change-password-success')).toContainText('Đã đổi mật khẩu');
    await logoutUI(page);
    await loginUI(page, 'khach01', PASSWORD);
    await expect(page.getByTestId('error-message')).toContainText('Chưa thể đăng nhập');
    await loginUI(page, 'khach01', 'Xyz@98765');
    await expect(page).toHaveURL('/khach');
  });

  test('[AUTH-13] mật khẩu cũ sai: báo lỗi, không đổi', async ({ page }) => {
    await loginAs(page, 'phucvu01');
    await page.goto('/phuc-vu/doi-mat-khau');
    await page.getByTestId('input-old-password').fill('Sai@00000');
    await page.getByTestId('input-new-password').fill('Xyz@98765');
    await page.getByTestId('input-confirm-password').fill('Xyz@98765');
    await page.getByTestId('btn-change-password').click();
    await expect(page.getByText('Mật khẩu hiện tại không đúng.')).toBeVisible();
    await expect(page.getByTestId('change-password-success')).toHaveCount(0);
    await logoutUI(page);
    await loginAs(page, 'phucvu01');
  });

  test('[AUTH-14] mật khẩu mới trùng cũ, hoặc xác nhận không khớp: báo lỗi cụ thể', async ({ page }) => {
    await loginAs(page, 'quanly01');
    await page.goto('/quan-ly/doi-mat-khau');
    await page.getByTestId('input-old-password').fill(PASSWORD);
    await page.getByTestId('input-new-password').fill(PASSWORD);
    await page.getByTestId('input-confirm-password').fill(PASSWORD);
    await page.getByTestId('btn-change-password').click();
    await expect(page.getByText('Mật khẩu mới phải khác mật khẩu hiện tại.')).toBeVisible();
    await page.getByTestId('input-new-password').fill('Xyz@98765');
    await page.getByTestId('input-confirm-password').fill('Xyz@98766');
    await page.getByTestId('btn-change-password').click();
    await expect(page.getByText('Mật khẩu xác nhận chưa khớp. Vui lòng nhập lại.')).toBeVisible();
    await expect(page.getByTestId('change-password-success')).toHaveCount(0);
  });
});

test.describe('AUTH-05 Quên mật khẩu', () => {
  test('[AUTH-15] email đã đăng ký: báo đã tiếp nhận, tạo OTP 6 số hiệu lực 10 phút', async ({ page }) => {
    await page.goto('/quen-mat-khau');
    const t0 = Date.now();
    await page.getByTestId('input-email').fill('linhan@example.com');
    await page.getByTestId('btn-request-otp').click();
    await expect(page.getByTestId('forgot-result')).toContainText('mã OTP (hiệu lực 10 phút, dùng một lần)');
    const otp = await readOtp(page);
    expect(otp.otp).toMatch(/^\d{6}$/);
    expect(otp.used).toBe(false);
    const ttlMinutes = (otp.expiresAt - t0) / 60000;
    expect(ttlMinutes).toBeGreaterThan(9.9);
    expect(ttlMinutes).toBeLessThan(10.1);
    await expect(page.getByTestId('btn-enter-otp')).toBeVisible();
  });

  test('[AUTH-16] email chưa đăng ký: vẫn hiện thông báo chung y hệt, không tạo OTP', async ({ page }) => {
    await page.goto('/quen-mat-khau');
    await page.getByTestId('input-email').fill('khongco@test.com');
    await page.getByTestId('btn-request-otp').click();
    const unknown = await page.getByTestId('forgot-result').innerText();
    expect(await readOtp(page)).toBeNull();
    await page.getByTestId('input-email').fill('linhan@example.com');
    await page.getByTestId('btn-request-otp').click();
    await expect(page.getByTestId('btn-request-otp')).toBeEnabled();
    expect(await page.getByTestId('forgot-result').innerText()).toBe(unknown);
  });

  test('[AUTH-17] OTP đúng: đặt lại thành công, mật khẩu mới đăng nhập được, OTP dùng lại bị từ chối', async ({ page }) => {
    await page.goto('/quen-mat-khau');
    await page.getByTestId('input-email').fill('linhan@example.com');
    await page.getByTestId('btn-request-otp').click();
    await page.getByTestId('btn-enter-otp').click();
    await expect(page).toHaveURL('/quen-mat-khau/dat-lai?email=linhan%40example.com');
    const { otp } = await readOtp(page);
    await fillOtp(page, otp);
    await page.getByLabel('Mật khẩu mới', { exact: true }).fill('Xyz@98765');
    await page.getByLabel('Xác nhận mật khẩu mới').fill('Xyz@98765');
    await page.getByTestId('btn-reset-password').click();
    await expect(page).toHaveURL('/dang-nhap');
    await expect(page.getByText('Mật khẩu đã được đặt lại. Vui lòng đăng nhập bằng mật khẩu mới.')).toBeVisible();
    await loginUI(page, 'linhan@example.com', 'Xyz@98765');
    await expect(page).toHaveURL('/khach');

    // Dùng lại đúng mã OTP đó.
    await page.goto('/quen-mat-khau/dat-lai?email=linhan%40example.com');
    await fillOtp(page, otp);
    await page.getByLabel('Mật khẩu mới', { exact: true }).fill('Def@45678');
    await page.getByLabel('Xác nhận mật khẩu mới').fill('Def@45678');
    await page.getByTestId('btn-reset-password').click();
    await expect(page.getByTestId('error-message')).toContainText('Mã OTP đã được sử dụng');
  });

  test('[AUTH-18] OTP sai bị từ chối và cho gửi lại; OTP đúng nhưng quá 10 phút bị từ chối vì hết hạn', async ({ page }) => {
    await page.goto('/quen-mat-khau');
    await page.getByTestId('input-email').fill('linhan@example.com');
    await page.getByTestId('btn-request-otp').click();
    await page.getByTestId('btn-enter-otp').click();
    await fillOtp(page, '000000');
    await page.getByLabel('Mật khẩu mới', { exact: true }).fill('Xyz@98765');
    await page.getByLabel('Xác nhận mật khẩu mới').fill('Xyz@98765');
    await page.getByTestId('btn-reset-password').click();
    await expect(page.getByText('Mã OTP không đúng. Kiểm tra lại hoặc gửi lại mã.')).toBeVisible();
    await expect(page.getByTestId('btn-resend-otp')).toBeEnabled();

    // Đẩy hạn OTP về quá khứ (mô phỏng đã qua 10 phút).
    const rec = await readOtp(page);
    await page.evaluate((r) => localStorage.setItem('nep.mock.otp', JSON.stringify({ ...r, expiresAt: Date.now() - 1000 })), rec);
    await fillOtp(page, rec.otp);
    await page.getByTestId('btn-reset-password').click();
    await expect(page.getByTestId('error-message')).toContainText('Mã OTP đã hết hạn');
    await expect(page).toHaveURL(/\/quen-mat-khau\/dat-lai/);
  });
});

test.describe('Phân quyền giao diện', () => {
  test('[AUTH-21] @cross nhân viên phục vụ mở URL Quản lý: bị chặn, về trang phục vụ, không thấy dữ liệu quản trị', async ({ page }) => {
    await loginAs(page, 'phucvu01');
    for (const url of ['/quan-ly', '/quan-ly/nhan-su']) {
      await page.goto(url);
      await expect(page).toHaveURL('/phuc-vu');
      await expect(page.getByTestId('access-denied')).toContainText('Không có quyền truy cập');
      await expect(page.getByTestId('manager-home')).toHaveCount(0);
      await expect(page.getByText('Doanh thu đã thu')).toHaveCount(0);
    }
  });

  test('[AUTH-20] (giao diện) khách mở trang Dashboard bị chặn; chưa đăng nhập thì phải đăng nhập', async ({ page }) => {
    await page.goto('/quan-ly');
    await expect(page).toHaveURL('/dang-nhap?next=%2Fquan-ly');
    await loginUI(page, 'khach01');
    await expect(page).toHaveURL('/khach');
    await page.goto('/quan-ly');
    await expect(page).toHaveURL('/khach');
    await expect(page.getByTestId('access-denied')).toBeVisible();
  });

  test('[KIT-14] (giao diện) khách không vào được khu bếp', async ({ page }) => {
    await loginAs(page, 'khach01');
    await page.goto('/bep');
    await expect(page).toHaveURL('/khach');
    await expect(page.getByTestId('kitchen-ticket')).toHaveCount(0);
  });
});
