import { expect } from '@playwright/test';
import { seedUsers } from '../src/mock/users.js';

/**
 * Mô phỏng "thiết bị thứ hai" đã đăng nhập vai trò khác trong cùng trình duyệt (dữ liệu mô phỏng dùng chung).
 * Ghi phiên trực tiếp vì màn đăng nhập sẽ chuyển hướng khi tab khác đang có phiên; luồng đăng nhập qua
 * giao diện đã được kiểm thử riêng trong auth.spec.js. Trang đã mở trước đó vẫn giữ người dùng của mình.
 */
export async function signInDevice(page, username, target) {
  const { password, ...user } = seedUsers.find((u) => u.username === username);
  void password;
  await page.goto('/dang-nhap');
  await page.evaluate((u) => localStorage.setItem('nep.session', JSON.stringify({ token: `test-${u.id}`, user: u, lastActive: Date.now() })), user);
  await page.goto(target ?? ROLE_HOME[username]);
}

export const PASSWORD = 'Abc@12345';

export const ROLE_HOME = {
  khach01: '/khach',
  phucvu01: '/phuc-vu',
  daubep01: '/bep',
  quanly01: '/quan-ly',
};

/** Đăng nhập qua giao diện (không đi đường tắt). */
export async function loginUI(page, username, password = PASSWORD) {
  await page.goto('/dang-nhap');
  await page.getByTestId('input-username').fill(username);
  await page.getByTestId('input-password').fill(password);
  await page.getByTestId('btn-login').click();
}

export async function loginAs(page, username) {
  await loginUI(page, username);
  await expect(page).toHaveURL(ROLE_HOME[username]);
}

/** Đăng xuất qua thanh bên + hộp xác nhận. */
export async function logoutUI(page) {
  await page.getByTestId('sidebar-logout').click();
  await expect(page.getByTestId('confirm-dialog')).toContainText('Bạn muốn đăng xuất?');
  await page.getByTestId('btn-confirm').click();
  await expect(page).toHaveURL('/dang-nhap');
}

/** Đọc bản ghi OTP mô phỏng (thay cho hộp thư email khi chưa có backend). */
export async function readOtp(page) {
  return page.evaluate(() => JSON.parse(localStorage.getItem('nep.mock.otp')));
}

/** Điền 6 ô OTP. */
export async function fillOtp(page, code) {
  const cells = page.getByTestId('input-otp').locator('input');
  for (let i = 0; i < 6; i++) await cells.nth(i).fill(code[i]);
}

export async function menuItems(page) {
  return (await page.getByTestId('menu-item').allInnerTexts()).map((s) => s.trim());
}
