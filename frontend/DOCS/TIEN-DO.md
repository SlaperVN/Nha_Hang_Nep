# Tiến độ dự án Nếp (Nhóm 3)

Cập nhật: 14/11/2026 18:15. **FE HOÀN TẤT + BƯỚC 2A XONG** (thực đơn khách đọc được từ backend nhóm khi bật công tắc; mặc định vẫn mô phỏng). Cổng 3 lần `2a-final` xanh 570/570 — cũng là cổng nộp bài. Phủ 137/139 TC; còn AUTH-20 (một phần) và NFR-01 (chưa phủ) — cần backend. **Đã đóng gói nộp bài** ở `D:\nha-hang\nop-bai\` (xem mục "Nộp bài").
Log các lần chạy chế độ FE nhanh: `tools\tmp\nhat-ky\fe\`; cổng 3 lần: `tools\tmp\nhat-ky\<tag>\`.

Cách tiếp tục khi bị dừng: đọc mục của đợt đang làm, làm tiếp từ bước đầu tiên chưa đánh dấu [x].
Lệnh kiểm thử: trong `D:\nha-hang\web` chạy `node scripts/with-tmp.mjs npm run test:all`.
Chạy 3 lần từ đầu: `powershell -File D:\nha-hang\tools\tmp\run3.ps1 -tag <phần>` → log ở `D:\nha-hang\tools\tmp\nhat-ky\<phần>\`.
Chỉ giao diện React + dữ liệu mô phỏng (src/mock, src/api); KHÔNG backend.

Hiện có: Vitest 328 test, Playwright 242 test (Chrome + Edge @cross). Lint sạch, build OK (14/11 17:42).
Mã TC của từng đợt: xem mục "Phân chia 139 TC theo đợt".

## Kết quả cổng 3 lần

| Đợt / phần | Lần | Bắt đầu | Build | Vitest | Playwright | Tổng / passed / failed / skipped / flaky | Thời gian | Thoát |
|---|---|---|---|---|---|---|---|---|
| Đợt 1 | 1 | 13/11 17:11:26 | 1,03s | 115 | 78 | 193 / 193 / 0 / 0 / 0 | 88,6s | 0 |
| Đợt 1 | 2 | 13/11 17:12:55 | 1,03s | 115 | 78 | 193 / 193 / 0 / 0 / 0 | 74,4s | 0 |
| Đợt 1 | 3 | 13/11 17:14:09 | 1,03s | 115 | 78 | 193 / 193 / 0 / 0 / 0 | 74,3s | 0 |
| 2A-1 | 1 | 13/11 18:47:31 | 1,02s | 161 | 118 | 279 / 279 / 0 / 0 / 0 | 116,3s | 0 |
| 2A-1 | 2 | 13/11 18:49:27 | 1,13s | 161 | 118 | 279 / 279 / 0 / 0 / 0 | 115,2s | 0 |
| 2A-1 | 3 | 13/11 18:51:23 | 1,15s | 161 | 118 | 279 / 279 / 0 / 0 / 0 | 118,8s | 0 |
| 2A-2 | 1 | 13/11 19:00:42 | 1,64s | 181 | 137 | 318 / 318 / 0 / 0 / 0 | 170,3s | 0 |
| 2A-2 | 2 | 13/11 19:03:32 | 1,58s | 181 | 137 | 318 / 318 / 0 / 0 / 0 | 165,0s | 0 |
| 2A-2 | 3 | 13/11 19:06:17 | 1,67s | 181 | 137 | 318 / 318 / 0 / 0 / 0 | 158,6s | 0 |
| 2B | 1 | 13/11 19:43:23 | 1,69s | 202 | 163 | 365 / 365 / 0 / 0 / 0 | 232,0s | 0 |
| 2B | 2 | 13/11 19:47:15 | 2,24s | 202 | 163 | 365 / 365 / 0 / 0 / 0 | 215,5s | 0 |
| 2B | 3 | 13/11 19:50:50 | 1,65s | 202 | 163 | 365 / 365 / 0 / 0 / 0 | 221,9s | 0 |
| 3A | 1 | 13/11 20:38:39 | 1,64s | 228 | 187 | 415 / 415 / 0 / 0 / 0 | 276,7s | 0 |
| 3A | 2 | 13/11 20:43:16 | 1,70s | 228 | 187 | 415 / 415 / 0 / 0 / 0 | 242,8s | 0 |
| 3A | 3 | 13/11 20:47:19 | 1,57s | 228 | 187 | 415 / 415 / 0 / 0 / 0 | 259,9s | 0 |
| 3B | 1 | 13/11 21:28:07 | 1,70s | 273 | 207 | 480 / 480 / 0 / 0 / 0 | 289,5s | 0 |
| 3B | 2 | 13/11 21:32:56 | 1,69s | 273 | 207 | 480 / 480 / 0 / 0 / 0 | 290,4s | 0 |
| 3B | 3 | 13/11 21:37:47 | 1,72s | 273 | 207 | 480 / 480 / 0 / 0 / 0 | 281,3s | 0 |
| FE cuối | 1 | 14/11 13:11:36 | 1,69s | 318 | 238 | 556 / 556 / 0 / 0 / 0 | 329,3s | 0 |
| FE cuối | 2 | 14/11 13:17:06 | 1,81s | 318 | 238 | 556 / 556 / 0 / 0 / 0 | 318,8s | 0 |
| FE cuối | 3 | 14/11 13:22:25 | 1,95s | 318 | 238 | 556 / 556 / 0 / 0 / 0 | 328,6s | 0 |
| 2A cuối (nộp bài) | 1 | 14/11 17:42:19 | 1,73s | 328 | 242 | 570 / 570 / 0 / 0 / 0 | 328,3s | 0 |
| 2A cuối (nộp bài) | 2 | 14/11 17:47:48 | 1,84s | 328 | 242 | 570 / 570 / 0 / 0 / 0 | 331,4s | 0 |
| 2A cuối (nộp bài) | 3 | 14/11 17:53:19 | 1,83s | 328 | 242 | 570 / 570 / 0 / 0 / 0 | 343,2s | 0 |
| 2B | 1 | 14/11 18:41:33 | 1,86s | 361 | 248 | 609 / 609 / 0 / 0 / 0 | 375,0s | 0 |
| 2B | 2 | 14/11 18:47:48 | 2,94s | 361 | 248 | 609 / 609 / 0 / 0 / 0 | 391,6s | 0 |
| 2B | 3 | 14/11 18:54:20 | 2,02s | 361 | 248 | 609 / 609 / 0 / 0 / 0 | 340,0s | 0 |

Log (trong `D:\nha-hang\tools\tmp\nhat-ky\`): Đợt 1 ở thư mục gốc (lần đạt cổng đầu 16:27–16:30, trước khi chuyển sang ổ D, lưu ở `web\DOCS\nhat-ky-test\`); 2A-1 ở `phan1\`, 2A-2 ở `phan2\`, 2B ở `phan3\`, 3A ở `phan3a\`, 3B ở `phan3b\`.

## Đợt 1 — Khung giao diện, đăng nhập và phân quyền — XONG
Khung giao diện 4 vai trò, đăng nhập/đăng ký/OTP/quên mật khẩu, trang chủ từng vai trò. KIT-12, KIT-13 ở mức giao diện (Đợt 2 làm tiếp với dữ liệu thật).

## Đợt 2 — XONG

### Phần 1 (2A-1) — Thực đơn khách, chi tiết món, giỏ hàng, mang đi, đơn của tôi
- Màn: `src/pages/customer/` (MenuPage, DishDetailPage, CartPage, CartSummary, CheckoutPage, CheckoutSteps, OrdersPage, OrderDetailPage)
- API/mock: `src/api/menu.js`, `cart.js`, `orders.js`, `clock.js`; `src/mock/menu.js`, `orders.js`; thành phần `QtyStepper`, `NoteField`, hook `useCart`
- Test: `e2e/customer.spec.js`, `src/api/orders.test.js`, `src/pages/customer/customer.test.jsx`, ảnh 24–33 trong `e2e/screens.spec.js`

### Phần 2 (2A-2) — QR tại bàn trên điện thoại
- Màn: `src/pages/qr/` (QrLayout, QrMenuPage, QrCartPage, QrOrderPage), `styles/qr.css`, route `/qr/:code`
- Nền tảng: `src/api/realtime.js` (BroadcastChannel + sự kiện storage, mô phỏng trong trình duyệt), hook `useLive`; `src/api/tables.js`, `src/mock/tables.js`; giỏ tách theo khóa (`cartStore`, `qrCartKey`); `orders.js`: `placeTableOrder`, `deriveOrderStatus`, `kitchenTicketsFromOrders`
- Test: `e2e/qr.spec.js` (360px, 2–3 trang cùng lúc), `src/api/table-orders.test.js`, ảnh 40–44 trong `e2e/screens.spec.js`

### Phần 3 (2B) — Bếp và phục vụ
- Dữ liệu + API: `seedOpenOrders` trong `src/mock/orders.js` (#039 A02, #041 A03, #043 A04, #044 B01, #047 B04, #048 B06, #M12 mang đi, #037 B05 đã thanh toán); bàn A04, B01 mở; thêm `daubep02`; `src/api/kitchen.js` (startTicket, changeItemStatus, markTicketReady, confirmServed, reportOutOfStock/restockDish, máy in mô phỏng printTicket/setPrinterStatus, updateItemQty, cancelItem, addItemsToOrder, thông báo notify/getNotifications); bảng bếp chỉ đọc kho đơn
- Màn bếp: `KitchenHome` (thời gian thực, thông báo + âm báo `utils/sound.js`, Xong từng món, dị ứng, cảnh báo hủy, máy in), `PrintDialog` (80mm, lỗi in, In lại), `/bep/don-vao-bep`, `/bep/tinh-trang-mon` (`StockPage`)
- Màn phục vụ: `/phuc-vu/tien-do-bep` (KitchenProgressPage), `/phuc-vu/don-mon` (StaffOrdersPage), `/phuc-vu/don-mon/tao` (OrderFormPage), `/phuc-vu/don-mon/:id` (OrderEditorPage); quản lý dùng chung `/quan-ly/don-hang[/tao|/:id]`; CSS `styles/staff.css`
- Test: `src/api/kitchen.test.js` (21 test Vitest), `e2e/kitchen.spec.js` (22 test Playwright, 2–3 trang cùng lúc, Chrome + Edge cho @cross), ảnh 50–57 (1440 + 390) trong `DOCS/anh-chup`
- Sửa gốc: hai tab cùng nhận một phiếu → `startTicket` khóa theo phiếu bằng Web Locks (chạy lặp 45/45 xanh)
- Điểm khác thiết kế và màn bổ sung: mục 8 trong `DOCS/khac-biet-so-voi-figma.md`

## Đợt 3A — Sơ đồ bàn, trạng thái bàn, chuyển/gộp bàn, quản lý bàn — XONG, đạt cổng
Mục tiêu TC phủ đủ: TBL-01…13; hoàn tất NFR-05 cho các màn bàn ở 360px.

- [x] 1. Đọc ảnh thiết kế, đặc tả (BR-08, BR-18, BR-19, bảng chuyển trạng thái bàn 3.4.3), TC TBL-01…13
- [x] 2. Dữ liệu + API bàn: `src/mock/tables.js` (Khu A Tầng 1, Khu B Tầng 2; A02 Chờ thanh toán; số khách, ghi chú, giữ bàn A06), `src/api/tables.js` (kho lưu cả danh sách), `src/api/tableOps.js` (getTableBoard, changeTableStatus theo bảng chuyển, settleOrderNow BR-08, transferTable, mergeTables, createTable/updateTable/deleteTable + validateTableInput, checkDeleteTable); `orders.js`: nhân viên tạo đơn cho bàn Trống/Đã đặt trước thì bàn chuyển Đang phục vụ (đơn bị gộp: xem bước 4); xóa `kitchenTickets` khỏi `src/mock/dashboards.js`. Vitest `src/api/tables.test.js` 19 test xanh.
- [x] 3. Màn sơ đồ bàn `src/pages/tables/TablesPage.jsx` (Quản lý `/quan-ly/ban`, Phục vụ `/phuc-vu/so-do-ban`): thống kê 6 thẻ, lọc tầng/trạng thái/khu vực/sức chứa, tìm kiếm, chú giải màu, trống/không kết quả; ngăn chi tiết `TableDrawer.jsx`; `components/Modal.jsx`; `styles/tables.css`
- [x] 4. Hộp thoại `TableDialogs.jsx`: cập nhật trạng thái (bảng chuyển, "Xác nhận bàn đã sẵn sàng"), chuyển bàn, gộp bàn (xem trước tổng). Đơn bị gộp dùng trạng thái quy ước Đã hủy + lý do "Gộp vào đơn …" (không thêm trạng thái thứ 7). Màn tạo đơn của phục vụ nhận cả bàn Trống/Đã đặt trước.
- [x] 5. Quản lý bàn: tạo (sinh mã QR riêng), sửa (không đổi đơn mở), xóa (chặn khi có đơn mở/đang giữ), báo lỗi dữ liệu; Phục vụ không thấy nút và bị chuyển về `/phuc-vu`
- [x] 6. Test: `src/api/tables.test.js` (19), `src/pages/tables/tables.test.jsx` (7), `e2e/tables.spec.js` (15 + 3 @cross trên Edge; chạy lặp 3 lần 54/54 xanh), ảnh 60–71 (1440 + 390). Lint sạch, build OK, Vitest 228 xanh.
- [x] 7. Chạy test:all 3 lần (`run3.ps1 -tag phan3a`) — 3/3 xanh
- [x] 8. Cập nhật khac-biet-so-voi-figma.md (mục 9), báo cáo

## Đợt 3B — Thanh toán, hóa đơn, voucher, tiền mặt — XONG, đạt cổng
Mục tiêu TC phủ đủ: PAY-01…13, 17, 18, 20, 21, 22, 23; phần còn thiếu của NFR-11. Kèm: ảnh QR bàn (Quản lý), "Khách rời đi" → Đang dọn ghi vào khac-biet.

- [x] 0. Việc nhỏ: kiểm tra 5 file mới trên ổ C (không do test — xem báo cáo); dọn TIEN-DO.md; ghi chú đơn gộp cho báo cáo 4B
- [x] 1. Cài `qrcode-generator@2.0.4` (597 KB) vào `web`, ghi `tools\DANH-SACH-CAI-DAT.md`
- [x] 2. Dữ liệu + API: `src/mock/vouchers.js` (9 voucher mẫu, phí DV 5%, VAT 8%), `src/utils/billing.js` (công thức BR-13, làm tròn một chỗ `roundVnd`), `src/api/payments.js` (getBill, applyVoucher/removeVoucher, payOrder có khóa Web Locks + payNow, BR-15 Quản lý duyệt thanh toán sớm, createQrPayment/resolveQrPayment, hóa đơn số HDyyyyMMdd-nnnn, getInvoices, getVouchers, getPaymentBoard); bỏ `settleOrderNow` tạm của 3A. Vitest: `src/utils/billing.test.js` (15), `src/api/payments.test.js` (25) xanh
- [x] 3. Màn `src/pages/payments/`: PaymentsPage (`/…/thanh-toan`, thẻ Chờ thanh toán / Hóa đơn / Mã khuyến mãi), PaymentPage (`/…/thanh-toan/:orderId`: hóa đơn tạm tính, voucher, tiền mặt, QR mô phỏng, cảnh báo BR-15, hộp xác nhận đã thu tiền), InvoicePage (`/…/thanh-toan/hoa-don/:no`, in 80mm); nút Thanh toán ở ngăn chi tiết bàn và màn cập nhật đơn; Quản lý vào qua nút "Thanh toán & hóa đơn" ở Đơn hàng; ảnh QR bàn + In mã QR (`components/QrCode.jsx`, tải riêng qua `LazyQrCode.jsx`); `styles/payments.css` (CSS in). Sửa kèm: lớp CSS thẻ bàn 3A trùng `table-card` của DataTable → đổi `tbl-card`; tách trang bàn/thanh toán tải theo route (`routes/lazyPage.jsx`) vì bundle chính vượt 500 kB từ 3A
- [x] 4. Test: `src/utils/billing.test.js` (15), `src/api/payments.test.js` (25), `src/pages/payments/payments.test.jsx` (5), `e2e/payments.spec.js` (13 + 3 @cross Edge; lặp 5 lần 80/80 xanh). Sửa gốc: lịch sử hóa đơn sắp xếp sai (so chuỗi "+07:00" với "Z") → so theo thời điểm; helper test `serveAll` chờ nút giảm thay vì chờ thông báo. Ảnh 72–82 (1440 + 390). Vitest 273 xanh, lint sạch, build OK (472 kB)
- [x] 5. Chạy test:all 3 lần (`run3.ps1 -tag phan3b`) — 3/3 xanh
- [x] 6. khac-biet-so-voi-figma.md mục 10 (kèm quyết định "Khách rời đi" → Đang dọn), báo cáo

**Kết quả 3B:** cổng 3 lần xanh (13/11 21:28–21:42), mỗi lần 480/480 (Vitest 273 + Playwright 207), 0 failed / 0 skipped / 0 flaky, mã thoát 0. Phủ TC sau 3B: **96 đủ / 6 một phần / 37 chưa phủ** (trên 139).

**Quyết định của chủ dự án sau 3B (13/11/2026):**
1. Giữ phí dịch vụ 5% và VAT 8% (BR-13). Lệch với Figma ("Giá món đã gồm VAT · Không có phí bổ sung") đã ghi ở `khac-biet-so-voi-figma.md` mục 10. Quản lý cấu hình tỷ lệ ở đợt 4A.
2. Không làm luồng Phục vụ gửi yêu cầu duyệt thanh toán sớm. Giữ cách hiện tại: Quản lý tự duyệt (tích ô + lý do) trên màn thanh toán (BR-15).
3. Giữ mã QR thanh toán hết hạn sau 5 phút (`QR_TTL_MINUTES` trong `src/api/payments.js`).

## Đợt 3C — Khách tự thanh toán QR đơn của mình — XONG (chế độ FE nhanh)
- Đã có: API `payments.js` thêm `requirePayer` (nhân viên mọi đơn; khách chỉ đơn có `ownerId` của mình, khác chủ → 404), khách chỉ trả QR (tiền mặt → 400 METHOD_NOT_ALLOWED), đơn mang đi được trả trước, đơn tại bàn còn món chưa phục vụ → 409 (khách không duyệt sớm), hóa đơn lưu `ownerId`, `getInvoice(no, actor)` khách chỉ xem hóa đơn của mình, `getMyPayState`. Màn: `/khach/don-hang/:id/thanh-toan` (CustomerPayPage: voucher, QR, giả lập thành công/thất bại/hết hạn), `/khach/don-hang/:id/hoa-don` (CustomerInvoicePage: "Thanh toán thành công", in 80mm); nút "Thanh toán QR"/"Xem hóa đơn" ở chi tiết đơn; tách `pages/payments/Receipt80.jsx` dùng chung.
- Test: `src/api/customer-pay.test.js` (6), `e2e/customer-pay.spec.js` (3 + 1 @cross Edge). Lần chạy 1: Vitest 278/279 đỏ 1 — test 3B mong khách nhận 403 với đơn không phải của mình; quy tắc mới (3C) là 404 → cập nhật test theo yêu cầu mới (khách vẫn bị từ chối). Lần chạy 2: Vitest 279/279 xanh, Playwright 208 passed / 3 failed — test `customer-pay` chuyển sang trang đặt món trước khi giỏ lưu xong (chạy đua) → sửa helper test chờ thông báo "Đã thêm" (vòng sửa 2). Kiểm tra lại vòng 2 gộp vào lần chạy của 3D: **xanh**.

## Đợt 3D — Đặt bàn — XONG (chế độ FE nhanh)
- Đã có: `src/mock/bookings.js` (DB020–DB027), `src/api/bookings.js`:
  - createBooking có khóa Web Locks theo ngày + kiểm tra lại (BR-10).
  - Khung giữ bàn 2 giờ; giờ nhận đặt 11:00–13:30 và 17:30–21:00; tối đa sức chứa một bàn (6), vượt thì gợi ý ghép bàn; hết bàn thì gợi ý giờ khác.
  - Khách tự hủy/đổi trước ≥2 giờ, nhân viên/quản lý luôn được (hủy phải có lý do trên màn).
  - Quá 15 phút không đến → Quá hạn, nhả bàn (BR-18). Nhận bàn → bàn Đang phục vụ. Đặt bàn trong 60 phút tới → bàn Đã đặt trước.
- Màn: khách `/khach/dat-ban` (BookingPage: mục đích, set menu, ngày, giờ, số khách, khu vực, kiểm tra bàn trống, chọn bàn ưu tiên; "Đặt bàn của tôi": đổi lịch, hủy); nhân viên/quản lý `/phuc-vu/dat-ban`, `/quan-ly/dat-ban` (StaffBookingsPage: lịch theo ngày, lọc trạng thái, tìm, nhận bàn, hủy có lý do, kiểm tra bàn trống).
- Trạng thái đặt bàn giữ theo đặc tả 3.4.4 (Đã đặt / Đã nhận bàn / Đã hủy / Quá hạn). Ảnh Figma có "Chờ xác nhận / Đã xác nhận / Đã đến" → "xác nhận" của nhân viên = "Nhận bàn".
- Test: `src/api/bookings.test.js` (14), `e2e/bookings.spec.js` (6 + 1 @cross).
- **Lần chạy test:all (1 lần):** Vitest 293/293, Playwright 218/218, 0 skipped, mã thoát 0 — **xanh** (log `tools\tmp\nhat-ky\fe\3d.log`).

## Đợt 4A — Thực đơn, combo, voucher, phí — XONG (chế độ FE nhanh)
- **Lần chạy test:all 1:** Vitest 304/304; Playwright 221 passed / 2 failed (MENU-03 trên Chrome và Edge), mã thoát 1. Nguyên nhân: combo mẫu "Mâm cơm sum vầy" chứa "Canh chua cá lóc" (món đã ngừng bán) → tên món ẩn lộ trên thực đơn khách qua thẻ combo. Sửa gốc (vòng 1): combo có món ngừng bán thì ẩn khỏi thực đơn (chỉ món tạm hết mới hiện "Hết món" kèm lý do); combo mẫu thay canh chua bằng đậu hũ. Lần chạy kiểm tra gộp với 4B/4C: **xanh** (xem dưới).
- Đã có: `src/api/config.js` (tỷ lệ phí/VAT trong kho, hóa đơn cũ giữ tỷ lệ đã lưu), `src/api/admin.js` (cấu hình phí; tạo/sửa/vô hiệu voucher, mã trùng 400; thêm/sửa món, đổi giá, Hết món, ngừng bán = xóa mềm; tạo/sửa/ngừng bán combo; mọi thao tác ghi nhật ký), `src/api/audit.js` (nhật ký thao tác — dùng cho 4C), `src/api/menu.js` (danh sách món lưu trong kho `menu-dishes`, combo `menu-combos` xem như "món" giá trọn gói; combo có món hết → SOLD_OUT kèm lý do).
- Màn: `/quan-ly/thuc-don` (ManagerMenuPage: món + combo), `/quan-ly/voucher` (ManagerVoucherPage: tỷ lệ phí/VAT + voucher); thực đơn khách có mục "Combo & set menu" (ComboSection).
- ORD-10: giá chốt tại thời điểm đặt (đã có từ 2A) — nay có test đổi giá: đơn cũ 98.000đ, đơn mới 110.000đ.
- Test: `src/api/admin.test.js` (11), `e2e/admin.spec.js` (5).

## Đợt 4B — Dashboard, báo cáo, nhân sự, cấu hình — XONG (chế độ FE nhanh)
- Đã có: `src/api/reports.js` (dashboard hôm nay: doanh thu, số đơn, đơn hủy **không tính đơn gộp bàn**, bàn đang phục vụ, nhịp độ bếp; báo cáo theo khoảng ngày gom ngày/tuần/tháng, món bán chạy, đơn theo trạng thái, "Không có dữ liệu"; chỉ Quản lý, Phục vụ 403), `src/mock/reportHistory.js` (54 hóa đơn lịch sử 01–27/10), `src/api/staff.js` (tạo/sửa/khóa tài khoản nhân viên; không khóa/hạ vai trò Quản lý cuối cùng; cấu hình nhà hàng: tên, chi nhánh, địa chỉ, giờ mở/đóng — đóng phải sau mở, thời gian chuẩn bị, ngưỡng cảnh báo chờ), `auth.js` thêm `checkSessionNow` (tài khoản khóa → 401). `AuthProvider`: khóa tài khoản thì phiên đang mở của tài khoản đó bị đăng xuất ngay ở mọi tab; sửa kèm: đăng xuất ở tab khác chỉ làm thoát tab cùng người dùng.
- Màn: `/quan-ly/bao-cao` (ReportsPage), `/quan-ly/nhan-su` (StaffPage), `/quan-ly/cau-hinh` (ConfigPage) trong `src/pages/manager/ManagerAdminPages.jsx`.
- Test: `src/api/manager.test.js` (phần ADM-01/02/03/16/17/18/19 + đơn gộp), `e2e/manager.spec.js`.

## Đợt 4C — Thao tác quản lý còn thiếu — XONG (chế độ FE nhanh)
- Đã có: `kitchen.js`: hủy món đang nấu/sẵn sàng (chỉ Quản lý) ghi **hao hụt** (`item.waste`), mọi lần hủy ghi nhật ký; `cancelOrder` hủy toàn bộ đơn (chỉ Quản lý, bắt buộc lý do; không hủy đơn đã trả / có món đã phục vụ) → mọi món Đã hủy, bàn Đang dọn, phiếu bếp giữ 30 phút với cảnh báo "đã hủy toàn bộ đơn · Lý do … — dừng chế biến", ẩn nút "Đánh dấu sẵn sàng"; `getAllOrders` (lọc trạng thái, tìm mã đơn/số bàn). `src/api/audit.js` nhật ký thao tác (hủy, giảm giá, sửa giá, thanh toán, thực đơn, voucher, nhân sự, cấu hình).
- Màn: `/quan-ly/don-hang` có thẻ lọc trạng thái + ô tìm (MGMT-01); nút "Hủy toàn bộ đơn" ở màn cập nhật đơn (Quản lý); `/quan-ly/nhat-ky` (AuditLogPage, mở từ Báo cáo).
- Mã MGMT-10, MGMT-11 đã gắn vào test (`src/api/manager.test.js`), kèm tổng tiền tính lại và hao hụt.
- Test: `src/api/manager.test.js` (MGMT-01/03/10/11/12), `e2e/manager.spec.js` (MGMT-01/03/12, ADM-20).

**Lần chạy test:all chung (kiểm tra vòng sửa 1 của 4A + 4B + 4C), 14/11:** Vitest 317/317 (20 file), Playwright 230/230, tổng 547 passed / 0 failed / 0 skipped, build 1,74s, không cảnh báo kích thước bundle, mã thoát 0 — **xanh** (log `tools/tmp/nhat-ky/fe/4abc.log`). Trước lần chạy này đã sửa 2 lỗi gốc phát hiện khi viết test 4B: (1) khóa tài khoản làm đăng xuất cả tab của tài khoản khác; (2) đăng xuất ở tab khác làm thoát mọi người dùng — nay chỉ thoát tab cùng người dùng.

**Phủ TC sau 3C–4C: 137 đủ / 1 một phần (AUTH-20: thiếu HTTP 401/403 thật, cần backend) / 1 chưa phủ (NFR-01: k6 50 người dùng, cần backend).**

## HOÀN TẤT FE (14/11) — XONG, đạt cổng 3 lần
- [x] 0. Nút "Tạo đặt bàn" ở `/phuc-vu/dat-ban`, `/quan-ly/dat-ban` (hộp thoại CreateBookingDialog trong `StaffBookingsPage.jsx`: tên, SĐT, ngày, giờ, số người, mục đích, ghi chú, "Xem bàn trống" + chọn bàn); dùng lại `createBooking`. Test: `bookings.test.js` [BOOK-01][BOOK-05] (đặt hộ, bàn đã có người đặt → 409 TABLE_TAKEN, vượt sức chứa), `e2e/bookings.spec.js` [BOOK-01] đặt hộ, [BOOK-03][BOOK-04] lỗi trong hộp thoại.
- [x] 2 (làm trước để cổng 3 lần kiểm luôn). Khối chụp ảnh 83–95 (1440 + 390) trong `e2e/screens.spec.js`; sửa kèm: báo cáo hiện kỳ theo dd/MM/yyyy ("01/10/2026", "Tuần từ 28/09/2026", "Tháng 10/2026").
- [x] 1. Cổng 3 lần `run3.ps1 -tag fe-final` — 3/3 xanh (bảng "Kết quả cổng 3 lần")
- [x] 3. `web/README.md` (cài, chạy, tài khoản thử, QR-BAN-05, đường dẫn theo vai trò)
- [x] 4. `web/DOCS/API-HOP-DONG.md` (157/157 hàm export của `src/api`, endpoint đề xuất, vai trò, vào/ra, mã lỗi, mã chức năng; thực thể; quy tắc phải giữ ở server; thời gian thực; việc FE đang làm thay backend)
- [x] 5. Cập nhật TIEN-DO, khac-biet (mục 14), DANH-SACH-CAI-DAT (không cài thêm). Ảnh 83–95 (26 ảnh).

### (Kế hoạch 3C ban đầu — giữ để tham khảo)

### Luật phải giữ (nhắc lại)
- **Chỉ giao diện React + dữ liệu mô phỏng** (`src/mock`, `src/api`, localStorage, BroadcastChannel). KHÔNG backend, KHÔNG fetch/axios, không WebSocket thật, không cổng mạng riêng.
- **Luật ổ D:** chỉ cài và ghi vào `D:\nha-hang` (web và tools). Không cài `-g`, không đổi cấu hình npm, biến môi trường, registry, PATH, không quyền quản trị. Mọi lệnh npm/node chạy qua `node scripts/with-tmp.mjs …`. Việc gì phải ghi ngoài ổ D, hoặc gói trên 100 MB: hỏi trước, nêu rõ cái gì, ở đâu, bao nhiêu MB. Cập nhật `tools\DANH-SACH-CAI-DAT.md` nếu cài gì. Dự kiến 3C **không cần cài gì** (đã có `qrcode-generator`).
- **Luật 3 lần xanh:** viết Vitest + Testing Library + Playwright cho mọi thứ làm xong, tên test ghi mã `[PAY-xx]`. Chạy `powershell -File D:\nha-hang\tools\tmp\run3.ps1 -tag phan3c` (test:all 3 lần liên tiếp từ đầu), cả 3 xanh, không skip, không flaky. Đỏ thì sửa nguyên nhân gốc, không xóa hay nới test, rồi chạy lại đủ 3 lần. Sau 2 vòng sửa vẫn đỏ: DỪNG và báo. Ghi tiến độ vào file này sau mỗi bước nhỏ và trước mỗi lần chạy 3 lần; nếu bị dừng giữa chừng không để lại code làm hỏng build.
- **Quy ước:** tiền "226.800đ", ngày giờ dd/MM/yyyy HH:mm GMT+7, trạng thái theo quy ước (6 trạng thái order, 5 trạng thái món, 5 trạng thái bàn — không thêm trạng thái mới), "Mang đi" (không làm Giao hàng).
- **Ảnh:** chụp mỗi màn mới ở 1440px và 390px vào `web\DOCS\anh-chup`, số tiếp theo từ **83**. Ghi điểm khác Figma vào `khac-biet-so-voi-figma.md` **mục 11**.
- **Báo cáo cuối (ngắn, tiếng Việt), rồi DỪNG:** bảng số thật 3 lần (bắt đầu, build, Vitest, Playwright, tổng / passed / failed / skipped / flaky, thời gian, mã thoát); phủ TC trên 139 (đủ / một phần / chưa phủ, kèm danh sách mã vừa phủ); gói cài thêm; có gì mới trên ổ C; có gì giống backend không; điểm khác Figma; câu hỏi cần quyết định.

### Mục tiêu TC
PAY-14, PAY-15, PAY-16, PAY-19 (hiện "một phần": phía nhân viên đã xong) và NFR-07 (luồng khách thanh toán trên Chrome và Edge) → phủ đủ. Sau 3C dự kiến: 101 đủ / 1 một phần (AUTH-20) / 37 chưa phủ.

### Phạm vi và quy tắc
- Khách hàng đã đăng nhập tự thanh toán **đơn của chính mình** (`order.ownerId === user.id`) bằng **QR mô phỏng** (ma trận phân quyền: "Chỉ thanh toán QR đơn của mình"). Khách **không** có tiền mặt (tiền mặt trả tại quầy qua nhân viên), **không** duyệt thanh toán sớm. Voucher: mặc định khách tự áp được (xem Câu hỏi mở).
- Đơn của người khác hoặc không tồn tại: 404 "Không tìm thấy đơn hàng" (giống TC-MGMT-04, `getOrder` trong `src/api/orders.js`). Nhân viên và Đầu bếp không dùng màn của khách; khách không vào được `/phuc-vu/thanh-toan`, `/quan-ly/thanh-toan` (đã có test ở 3B).
- BR-15 vẫn áp dụng: đơn còn món chưa phục vụ (tại bàn) hoặc chưa sẵn sàng/chưa nhận (mang đi) thì khách thấy nút "Thanh toán" bị khóa kèm lý do; khách không có quyền duyệt sớm. Đơn mang đi: theo đặc tả ORDER (dòng 425) "Thanh toán bằng QR trước hoặc tiền mặt khi nhận hàng" → **cho phép khách trả QR trước** cho đơn mang đi kể cả khi món chưa xong (ngoại lệ có trong đặc tả). Ghi rõ trong code và khac-biet.
- Đơn đã thanh toán: không thanh toán lại (BR-07), chỉ xem hóa đơn.

### Việc theo từng mã
| Mã | Cần làm | Màn / file |
|---|---|---|
| PAY-14 | Khách bấm "Thanh toán QR" trên đơn của mình → hiện mã QR gắn đúng số tiền (tổng theo BR-13) và mã đơn, trạng thái "Đang chờ giao dịch", hết hạn sau 5 phút | Màn mới `src/pages/customer/CustomerPayPage.jsx` (route `/khach/don-hang/:id/thanh-toan`), dùng `LazyQrCode`; nút vào từ `OrderDetailPage.jsx` và dòng đơn trong `OrdersPage.jsx` |
| PAY-15 | Giả lập "Đã chuyển khoản thành công" → đơn Đã thanh toán, có hóa đơn, bàn Đang dọn (đơn tại bàn), trang khách hiện "Thanh toán thành công" | Bám ảnh `Nếp — Thanh toán thành công.png` (đọc khi bắt đầu 3C); API `resolveQrPayment` |
| PAY-16 | Giả lập thất bại / hết hạn → báo lỗi, đơn giữ nguyên chưa thanh toán, cho tạo mã mới; trạng thái chờ có "Làm mới trạng thái" | Bám ảnh `Nếp — Thanh toán thất bại.png`, `Nếp — Đang chờ thanh toán.png` (bản cho đơn món, không phải đặt cọc) |
| PAY-19 | Khách xem và in hóa đơn của mình khổ 80mm: đúng món, số lượng, tiền món, giảm giá, phí dịch vụ, VAT, tổng, định dạng VND. Test có đơn đã áp voucher (do nhân viên áp trước) để kiểm dòng giảm giá | Màn mới `src/pages/customer/CustomerInvoicePage.jsx` (route `/khach/don-hang/:id/hoa-don`); tách phần bản in 80mm trong `src/pages/payments/InvoicePage.jsx` thành thành phần dùng chung `src/pages/payments/Receipt80.jsx` |
| NFR-07 | Luồng khách đặt món (mang đi, hoặc QR tại bàn) rồi tự thanh toán QR chạy giống nhau trên Chrome và Edge | `e2e/customer-pay.spec.js`, gắn thẻ `@cross` cho luồng chính |

### Dùng lại từ 3B (không viết lại)
- **Tính hóa đơn:** `computeBill`, `roundVnd`, `voucherProblem` trong `src/utils/billing.js`; thành phần `src/pages/payments/BillLines.jsx`.
- **QR mô phỏng:** `createQrPayment`, `resolveQrPayment`, `QR_TTL_MINUTES` trong `src/api/payments.js`; `src/components/LazyQrCode.jsx` (+ `QrCode.jsx`).
- **Khóa Web Locks:** `payOrder` (khóa `nep-pay-<orderId>`) — khách và nhân viên cùng trả một đơn thì chỉ một bên thành công.
- **Hóa đơn:** `invoicesNow`, `getInvoice`, số HDyyyyMMdd-nnnn; CSS in `printElement` (`src/utils/print.js`) + `styles/payments.css`.
- **Định dạng:** `formatMoney`, `formatDateTime` (`src/utils/format.js`).

### Sửa API cần làm (src/api/payments.js)
1. Hiện `requireStaff` chặn mọi vai trò khác SERVER/MANAGER. Thêm nhánh cho khách: `getMyBill(orderId, user)`, `createMyQrPayment(orderId, user)`, `resolveMyQrPayment(ref, outcome, user)`, `getMyInvoice(orderId, user)` — kiểm `user.role === 'CUSTOMER'` và `order.ownerId === user.id`, sai thì 404 (không lộ đơn người khác). Bên trong gọi lại lõi `payNow` / `payOrder` với `method: 'QR'` và người thực hiện là khách (hóa đơn ghi "Khách tự thanh toán QR").
2. `findOrder` hiện chỉ đọc `readPlaced()`; đơn lịch sử của khách mẫu nằm trong `seedOrders` (`src/mock/orders.js`). Chọn một trong hai: đọc thêm `seedOrders` (chỉ xem, phần lớn đã Đã thanh toán/Hoàn tất) hoặc chỉ cho thanh toán đơn trong `readPlaced()` — khuyến nghị: chỉ đơn trong `readPlaced()` được thanh toán, đơn lịch sử chỉ xem.
3. Ngoại lệ BR-15 cho đơn mang đi trả QR trước (xem Phạm vi).
4. Test mới: `src/api/customer-pay.test.js` ([PAY-14] [PAY-15] [PAY-16] [PAY-19], khách khác → 404, đơn đã trả → 409, khách và nhân viên cùng trả → 1 thành công).

### Thứ tự bước (đánh dấu [x] khi xong)
- [đã thay bằng chế độ FE nhanh] 1. Đọc ảnh `Thanh toán thành công`, `Thanh toán thất bại`, `Đang chờ thanh toán`, `Đơn hàng & Thanh toán · Đơn hàng`; đọc dòng TC PAY-14/15/16/19, NFR-07
- [đã thay bằng chế độ FE nhanh] 2. API khách trong `payments.js` + Vitest `src/api/customer-pay.test.js`
- [đã thay bằng chế độ FE nhanh] 3. Tách `Receipt80.jsx`; màn `CustomerPayPage.jsx`, `CustomerInvoicePage.jsx`; nút ở `OrdersPage.jsx`, `OrderDetailPage.jsx`; route trong `src/App.jsx` (nhóm `ROLE_PAGES.CUSTOMER`, nên tải theo route bằng `lazyPage`)
- [đã thay bằng chế độ FE nhanh] 4. Test Testing Library (`src/pages/customer/customer-pay.test.jsx`) + Playwright `e2e/customer-pay.spec.js` (gồm 2 trang cùng lúc: khách trả QR, sơ đồ bàn/màn thanh toán nhân viên cập nhật ≤3 giây; khách và nhân viên cùng trả); ảnh từ 83 (1440 + 390)
- [đã thay bằng chế độ FE nhanh] 5. Chạy test:all 3 lần (`run3.ps1 -tag phan3c`)
- [đã thay bằng chế độ FE nhanh] 6. `khac-biet-so-voi-figma.md` mục 11, cập nhật bảng phủ TC, báo cáo

### Câu hỏi mở (nêu trong báo cáo 3C nếu chưa được trả lời; mặc định ghi bên cạnh)
- Khách có được tự áp voucher khi thanh toán QR không? Mặc định: **có**, dùng chung `applyVoucher` với kiểm quyền chủ đơn (đặc tả ADMIN-03 cho "áp mã giảm giá nếu có" trong luồng thanh toán).
- Khách vãng lai quét QR tại bàn (không đăng nhập, BR-17) có tự thanh toán đơn của bàn không? Mặc định: **chưa làm ở 3C** (chỉ khách đăng nhập, đơn có `ownerId`); ghi vào câu hỏi báo cáo.

## Ghi chú nghiệp vụ cần nhớ cho đợt sau
- **Đơn bị gộp bàn (3A):** đơn nguồn lưu trạng thái quy ước "Đã hủy" kèm `cancelReason` "Gộp vào đơn …" và trường `mergedInto`. Ở báo cáo (đợt 4B) **KHÔNG** tính các đơn có `mergedInto` vào số đơn bị hủy (món của chúng đã nằm trong đơn đích và được tính tiền ở đó).

## Việc dọn dẹp để làm cùng đợt sau
Làm kèm khi đợt sau có thay đổi mã khác (không chạy lại 3 lần chỉ vì các việc này):
- [x] Xóa mảng tĩnh `kitchenTickets` trong `src/mock/dashboards.js` (làm ở 3A).
- [x] Khi làm 4C: gắn mã MGMT-10, MGMT-11 vào các test hủy món đã có trong `src/api/kitchen.test.js` và bổ sung phần còn thiếu (tính lại tổng tiền, ghi nhận hao hụt).

## Phân chia 139 TC theo đợt

Đã phủ đủ: 137. Còn lại 2 (1 một phần: AUTH-20; 1 chưa phủ: NFR-01) — cả hai cần backend.

| Đợt | Nội dung | Mã TC | Số mã |
|---|---|---|---|
| 1 | Đăng nhập, phân quyền, khung | AUTH-01…09, 11…18, 21…23; KIT-12, KIT-13 | 22 (xong) |
| 2A-1 | Thực đơn, giỏ, mang đi, đơn của tôi | MENU-03, 04, 05, 06; ORD-02, 03, 04, 06, 07, 08, 09, 11, 12, 13; MGMT-04 | 15 (xong) |
| 2A-2 | QR, theo dõi món, gọi thêm | MENU-01, 02, 07; ORD-01, 15, 16; NFR-05 | 7 (xong) |
| 2B | Bếp và phục vụ | KIT-01…11, 14, 15; MGMT-05, 08, 13, 14; ORD-05, 14 (KIT-14 đủ ở mức API mô phỏng + giao diện; HTTP 403 thật cần backend) | 19 (xong) |
| 3A | Sơ đồ bàn, chuyển và gộp bàn, quản lý bàn | TBL-01…13 (NFR-05 phủ thêm cho các màn bàn ở 360px) | 13 (xong) |
| 3B | Thanh toán: hóa đơn, voucher, tiền mặt, giải phóng bàn | PAY-01…13, 17, 18, 20, 21, 22, 23; NFR-11 | 20 (xong) |
| 3C | QR thanh toán mô phỏng, in hóa đơn | PAY-14, 15, 16, 19; NFR-07 | 5 (xong) |
| 3D | Đặt bàn | BOOK-01…12 | 12 (xong) |
| 4A | Quản lý thực đơn, combo, voucher, phí | ADM-04, 05, 10, 11, 12, 13, 14, 15; MENU-08, 09; ORD-10 (giữ giá cũ khi đổi giá) | 11 (xong) |
| 4B | Nhân viên, cấu hình, dashboard, báo cáo | ADM-01, 02, 03, 16, 17, 18, 19, 20 | 8 (xong) |
| 4C | Hủy món, hủy đơn, lọc đơn | MGMT-01, 03, 10, 11, 12 | 5 (xong) |
| Ngoài phạm vi (cần backend) | Không làm được khi chỉ có giao diện + dữ liệu mô phỏng | AUTH-20 (một phần: đã chặn trên giao diện, thiếu HTTP 401/403 thật); NFR-01 (k6, 50 người dùng đồng thời) | 2 |

Kiểm tổng: 22 + 15 + 7 + 19 + 13 + 20 + 5 + 12 + 11 + 8 + 5 = 137 đã xong; 2 còn lại (ngoài phạm vi, cần backend); 137 + 2 = 139.

## Nhật ký
- 13/11 16:27 Đợt 1 đạt cổng; 17:15 đạt cổng lại sau khi chuyển sang ổ D.
- 13/11 17:41 bắt đầu 2A-1; 18:51 Phần 1 đạt cổng; 19:08 Phần 2 đạt cổng; 19:54 Phần 3 đạt cổng → Đợt 2 xong.
- 13/11 20:10 cập nhật tiến độ, chia đợt 3A–4C (đã được xác nhận cả cách xếp TBL-10…13, ORD-10, AUTH-20/NFR-01).
- 13/11 20:15 bắt đầu 3A; 20:51 3A đạt cổng.
- 13/11 21:00 bắt đầu 3B; 21:42 3B đạt cổng.
- 13/11 chốt 3 quyết định sau 3B (phí 5% / VAT 8%, Quản lý tự duyệt thanh toán sớm, QR hết hạn 5 phút); ghi kế hoạch 3C. Điểm dừng: chưa bắt đầu 3C.
- 14/11 chế độ FE nhanh: 3C xanh (sau 2 vòng sửa test), 3D xanh, 4A đỏ 2 (MENU-03, sửa gốc), lần chạy chung 4A+4B+4C xanh 547/547.

## BƯỚC 1 BACKEND — Cài và kiểm tra backend của nhóm (14/11) — XONG
Chỉ kiểm tra, đối chiếu; KHÔNG sửa mã backend, KHÔNG sửa FE. DB trên Render dùng chung: chỉ gọi GET, không đăng nhập, không chạy test tự động vào backend.
- [x] 1. Giải nén `Restaurant_ordering_kitchen_management-main.zip` vào `D:\nha-hang\backend-nhom` (chỉ `backend/`, `docs/`, README gốc; bỏ `frontend/`): 67 file backend + 6 file docs, khớp zip; không có file SQL.
- [x] 1b. Tạo `backend-nhom\backend\.env` theo mẫu chủ dự án đưa (DATABASE_URL để trống — chủ dự án tự dán), `.npmrc` (cache D:), `npm ci` (376 gói, `node_modules` 96 MB).
- [x] 5. `web/DOCS/DOI-CHIEU-BACKEND.md`: đối chiếu 96 hàm FE (12 khớp / 28 một phần / 40 thiếu / 16 không cần), 40 endpoint backend, 16 lỗi/rủi ro (xác nhận 6 nghi vấn + 10 lỗi mới), kế hoạch nối từng cụm.
- [x] Chủ dự án dán DATABASE_URL; đặt `FRONTEND_URL=http://localhost:5173` (UTF-8 không BOM); kiểm tên biến: đủ (không in giá trị).
- [x] 2. Backend chạy được: health 200, ready 200 (PostgreSQL 18.6, DB UTC), menu 200 — 12 món, 4 danh mục, đều CON_BAN.
- [x] 3. GET công khai: /menu/:id 200/404, /public/qr/:token 404 với mã sai; các GET khác 401 (cần đăng nhập — không đăng nhập). Bảng xác nhận: v_thuc_don_hien_hanh, mon_an, danh_muc_mon_an, ma_qr_ban, ban_an. Xác nhận lỗi c-8 (/api/v1/<không tồn tại> trả 401).
- [x] 4. DOI-CHIEU-BACKEND.md thêm mục e (kết quả chạy thật: cột thực đơn, don_gia dạng chuỗi, DB UTC, dữ liệu khác FE).
- [x] 6. Đã dừng backend (cổng 5000 trống); xóa nhật ký chạy tạm. Chờ chủ dự án quyết định bước nối FE.

## BƯỚC 2A — Công tắc backend thật, nối thực đơn (14/11) — XONG, đạt cổng
**Ngoại lệ có chủ đích cho luật "không fetch":** chỉ thư mục `src/api/real/` được gọi mạng (GET thực đơn công khai của backend nhóm). Mọi phần khác của `src/api` vẫn không có fetch.
- [x] 1. Công tắc `src/api/apiMode.js`: `VITE_USE_REAL_API` (mặc định false = mô phỏng) + lựa chọn lưu trong trình duyệt `nep.apiMode` (nút "Dùng dữ liệu mô phỏng" khi backend lỗi). `web/.env.example` (không chứa bí mật), `.gitignore` thêm `.env`.
- [x] 2. `src/api/real/http.js` (GET, bóc `{success,data|error}`, lỗi mạng → BACKEND_UNREACHABLE, hết giờ 8 giây), `menuAdapter.js` (don_gia chuỗi → số, CON_BAN/HET_MON/HET_HANG/AN → AVAILABLE/SOLD_OUT/HIDDEN, danh mục ghép từ món, ảnh mặc định/gắn gốc backend), `menu.js` (GET /api/v1/menu, /menu/:id; bộ đệm để giỏ mô phỏng nhận diện món thật).
- [x] 3. `src/api/menu.js`: `getMenuDishes/getMenuCategories/getMenuDish` rẽ nhánh theo công tắc; lọc/tìm/sắp xếp dùng chung `filterDishes`. Chỉ `/khach/thuc-don` và chi tiết món dùng các hàm này; bếp, phục vụ, QR, trang chủ vẫn mô phỏng. Vite proxy `/api`, `/uploads` → `VITE_API_PROXY_TARGET` (mặc định http://localhost:5000).
- [x] 4. Test: `src/api/real/menu.test.js` (10, fetch giả), `e2e/real-menu.spec.js` (3 + 1 @cross Edge, backend giả lập bằng `page.route`). Không test nào gọi backend thật.
- [x] 5. Cổng 3 lần. **Lần 1 (`buoc2a`) chưa đạt:** run 1 đỏ 1 test (Edge, PAY-11/PAY-20: trang hóa đơn chưa hiện sau 5 giây), run 2, 3 xanh. Nguyên nhân: sau khi thu tiền, trang hóa đơn phải tải thêm phần mã (lazy) và gọi lại API (trễ mô phỏng) — dưới tải 4 luồng Chrome+Edge có lúc quá 5 giây. Sửa gốc ở ứng dụng (vòng 1): màn thanh toán tải trước phần mã trang hóa đơn; hóa đơn vừa lập truyền sang qua `state` để hiện ngay (cả phía khách). Sửa kèm: lint `vite.config.js` (`process`). Chạy lại đủ 3 lần `buoc2a-r2`: **3/3 xanh**, mỗi lần Vitest 328 + Playwright 242 = 570/570, 0 skipped, 0 flaky, mã thoát 0.
- [x] 6. (14/11 chiều, sau khi phiên trước dừng giữa chừng) Kiểm tra hiện trạng: không còn tiến trình nền, cổng 5000/5173 trống, lint + build OK, test:all 1 lần xanh 570/570, không lộ bí mật. Kiểm tra thực tế với backend thật (chỉ GET /api/v1/menu): **12 món hiện đúng** ở 1440/390 (ảnh 96). Sửa 2 lệch phát hiện khi kiểm tra: ảnh `/images/mon/...` backend không phục vụ → ảnh mặc định; ẩn combo mô phỏng ở chế độ thật. Ghi DOI-CHIEU-BACKEND.md mục f. Đã dừng backend và web.
- [x] 7. README (cách bật), DANH-SACH-CAI-DAT
- [x] 8. Cổng 3 lần `2a-final` (vì có sửa mã ở mục 6): **3/3 xanh**, mỗi lần Vitest 328 + Playwright 242 = 570/570, 0 failed, 0 skipped, 0 flaky, mã thoát 0 (bảng "Kết quả cổng 3 lần"). Log: `tools\tmp\nhat-ky\2a-final\`. Không sửa mã sau cổng này → dùng luôn làm cổng nộp bài.

## Nộp bài (14/11) — XONG
- Đóng gói: `powershell -ExecutionPolicy Bypass -File D:\nha-hang\tools\tmp\dong-goi.ps1` (chạy lại được; ghi đè 2 file zip).
- `D:\nha-hang\nop-bai\web-nhom03.zip` (~28 MB, 359 file): src, e2e, scripts, public, DOCS (kèm ảnh chụp), README.md, package.json, package-lock.json, .env.example, .npmrc, cấu hình vite/eslint/playwright. KHÔNG có node_modules, dist, test-results, tools\tmp, .env.
- `D:\nha-hang\nop-bai\backend-doi-chieu.zip` (2 file): DOI-CHIEU-BACKEND.md, API-HOP-DONG.md.
- Đã giải nén thử cả hai và quét: không có .env (chỉ .env.example), không node_modules, không chuỗi kết nối, không giá trị DATABASE_URL/mật khẩu/khóa bí mật.
- Người nhận: giải nén, `npm ci`, `npm run dev` (xem README).

## Vá lỗi backend trên bản sao cục bộ (14/11) — XONG
- Phạm vi: chỉ `backend-nhom\backend` (src, `.gitignore`, `public/uploads/.gitkeep`). Không sửa `web\src`, không sửa `.env`, zip gốc giữ nguyên.
- Đã áp bản vá 1, 2, 3, 4, 5, 7; bản vá 6 chỉ thêm zod (chưa so với `tong_tien`, lý do trong báo cáo).
- Kiểm tra: node --check 10 file OK; health 200, ready 200, menu 200 (12 món), /api/v1/khong-co 404, GET /orders không token 401, POST /orders không token 401 (lệnh ghi duy nhất, chặn trước DB), endpoint mới không token 401. Đã dừng backend, cổng 5000 trống.
- Xuất: `nop-bai\backend-bao-loi.md`, `nop-bai\backend-ban-va.patch` (đã quét: không có bí mật).
- Không đổi mã web → không cần chạy lại test FE.

## BƯỚC 2B — Nối FE với backend thật, lát cắt dọc (14/11) — XONG (mã + test giả lập); CHƯA kiểm chứng với tài khoản thật
Công tắc: `VITE_USE_REAL_API` (mặc định false = mô phỏng). Mạng thật chỉ trong `src/api/real/`. Không đăng nhập, không ghi vào database dùng chung.
- [x] 0. Gói `socket.io-client@4.8.4` (node_modules +~3 MB). Lớp nền: `real/session.js` (token trong sessionStorage), `real/http.js` (Bearer, làm mới token 1 lần có hàng đợi, lỗi -> ApiError thân thiện, `notOnBackend`), `real/adapters.js` (trạng thái/vai trò/tiền/đơn/phiếu/bàn/báo cáo).
- [x] 1–7 (mã): `real/auth.js, orders.js, kitchen.js, tables.js, payments.js, manager.js`; 73 hàm FE trong `src/api/*.js` có nhánh `if (isRealApi())` (đánh dấu `/* 2B */`), hàm backend thiếu báo "chưa có trên backend".
- [x] 8 (mã): `real/socket.js` + `realtime.js` nạp động khi bật chế độ thật; proxy `/socket.io` (ws) trong vite.config.js.
- [x] 9. Giao diện: ẩn menu Đặt bàn, tài khoản mẫu, link Đăng ký/Quên mật khẩu ở chế độ thật; nút "Gửi bếp" (đơn MOI_TAO); bảng "Cấu hình hệ thống" (BackendSettingsPanel); báo cáo có bảng hiệu suất bếp; dòng tiền thiếu hiện "—"; AuthProvider nghe phiên hết hạn; màn bếp (getKitchenBoard) theo công tắc.
- [x] 10. Test: `src/api/real/real.test.js` (33, fetch giả + socket giả), `e2e/real-backend.spec.js` (5 + 1 @cross, page.route, chặn /socket.io). `e2e/real-menu.spec.js` sửa: đăng nhập khách (mô phỏng) trước rồi mới bật chế độ thật. Lint sạch, build OK (socket.io tách chunk 13 KB gzip).
- [x] 11. Cổng 3 lần `buoc2b`: **3/3 xanh**, mỗi lần Vitest 361 + Playwright 248 = 609/609, 0 failed/skipped/flaky, mã thoát 0 (số test cũ 570 không giảm). Log `tools\tmp\nhat-ky\buoc2b\`. Tự kiểm tra GET với backend thật (không đăng nhập): health 200, ready 200, menu qua proxy Vite 200 (12 món); backend log không có POST; đã dừng, cổng 5000/5173 trống. Sau cổng chỉ sửa `scripts/kiem-tra-thuc-don-that.mjs` (chặn lệnh khác GET, đăng nhập mô phỏng trước) — script không thuộc bộ test.
- [x] 12. DOI-CHIEU mục h, README, DANH-SACH-CAI-DAT mục 8.
- [ ] 13. Khi có tài khoản thử: đăng nhập từng vai trò, đối chiếu tên cột view trong `real/adapters.js`, giá trị `phuong_thuc`/voucher; chỉ thao tác ghi trên dữ liệu thử được nhóm cho phép.

## Sửa 8 lỗi BE báo khi bấm thử chế độ thật (15/11) — XONG phần web
Chỉ sửa web; backend và SQL không đổi. Đề xuất cho BE: `backend-nhom/BAN-GIAO.md` mục 7 (ĐX-1…6).
- [x] 1. Đăng ký khách: OTP 2 bước (`/auth/register/otp`, `/auth/register`; `otp_demo` hiện ở hộp thư mô phỏng khi chạy dev). Hiện lại link Đăng ký/Quên mật khẩu ở chế độ thật. Quên mật khẩu: `/auth/forgot-password/otp`, `/auth/reset-password`. Lỗi thật thay cho câu "Kết nối tạm thời gián đoạn"; câu đó chỉ dùng khi mất mạng.
- [x] 2. "Ăn tại bàn" ở màn Đặt món (chế độ thật): nhập mã bàn -> `GET /public/qr/:ma` -> gọi món bằng table token (backend chặn KHACH tạo TAI_BAN: USE_TABLE_QR).
- [x] 3, 5. Lịch sử đơn: `GET /orders/mine`, chi tiết `GET /orders/:id`; tổng lấy từ `tong_tien` backend (`orderTotal`).
- [x] 4. Giờ lấy: chế độ thật dùng giờ thật (trước luôn là mốc mô phỏng 28/10 19:30 nên chỉ còn buổi tối), khung theo giờ mở cửa (mặc định chi_nhanh 10:00–22:00, nhận đến 21:30; đọc GIO_MO_CUA/GIO_DONG_CUA nếu /settings/public có).
- [x] 6. Khách đặt mang đi: `POST /orders` MANG_DI bằng token khách (giờ lấy ghi vào ghi_chu — ĐX-1).
- [x] 7. Vai trò: 4 vai trò; THU_NGAN coi như Phục vụ, bỏ chữ "Thu ngân" khỏi giao diện (cột "Người thu tiền").
- [x] 8. Thanh toán thẻ tượng trưng (`utils/card.js`, `pages/payments/CardPayment.jsx`; không lưu/gửi số thẻ, CVV): tại bàn -> `pay-qr` + Quản lý "Xác nhận giao dịch của khách"; mang đi -> nhân viên "Ghi nhận thanh toán thẻ" (`phuong_thuc: THE`).
- Kiểm tra: `npm test` 389/389 (26 file), lint sạch, Playwright toàn bộ 250/250 (thêm 2 e2e khách chế độ thật). Chưa chạy cổng 3 lần.

## Sửa thêm 6 lỗi BE báo (15/11) — XONG phần web
Chỉ sửa web; backend và SQL không đổi. Đề xuất cho BE: `backend-nhom/BAN-GIAO.md` ĐX-7…10.
- [x] 1. Đặt món báo lỗi dù đơn đã tạo. Nguyên nhân gốc:
  - (a) `GET /public/table-session/order` của v3 trả `{ order, items }` nhưng adapter đọc như một đơn, nên trang đơn của bàn hiện `#`, 0đ, sai trạng thái ngay sau khi gửi món;
  - (b) mọi request bị hủy sau 8 giây, POST cũng vậy (backend vẫn tạo đơn).

  Đã sửa: đọc `data.order`; lệnh ghi chờ 30 giây; POST có `Idempotency-Key` tự gửi lại đúng khóa đó một lần khi lỗi mạng; báo rõ `IDEMPOTENCY_KEY_MISMATCH`; khóa riêng cho Mang đi và Ăn tại bàn; chặn bấm đúp ở Phục vụ tạo đơn.
- [x] 2. Chuông thông báo (chế độ thật): `GET /notifications`, số chưa đọc, `POST /:id/read`, `/read-all`. Socket (`kitchen:newTicket`, `item:ready`, `item:served`, `payment:completed`, `table:freed`) làm chuông tải lại; kiểm lại mỗi 30 giây. Danh sách thông báo của Phục vụ dùng cùng nguồn.
- [x] 3. Hết món: đã chặn sẵn (HET_MON → SOLD_OUT). Sẵn chỗ hiện "Còn N phần" khi backend có `so_luong_ton` (ĐX-8). Giỏ hàng không cho vượt số còn.
- [x] 4. Giờ lấy: ô nhập giờ tự do (HH:mm, giờ VN UTC+7), báo lý do cụ thể (đã qua, chưa đủ 15 phút, ngoài giờ nhận đơn). Cấu hình tạm 08:00–22:00. Hiển thị và ghi chú dạng dd/MM/yyyy HH:mm. Đặt bàn ở chế độ thật vẫn chưa nối API.
- [x] 5. "Ăn tại bàn" hiện ở cả mô phỏng lẫn thật (trước đây ẩn ở mô phỏng, và zip v3 gửi BE có trước tính năng này). Nhận mã hoặc đường dẫn quét QR.
- [x] 6. Trang Quản lý · Khách hàng (`/quan-ly/khach-hang`): danh sách, tìm kiếm, phân trang, khóa/mở khóa có xác nhận (mô phỏng). Chế độ thật báo "chưa có trên backend" (ĐX-7).
- Kiểm tra: `npm test` 406/406 (28 file), lint sạch, Playwright toàn bộ 250/250. Chưa chạy cổng 3 lần, chưa đóng gói lại zip.

## Sửa 3 lỗi BE báo: bếp, tiến độ bếp, thông báo (15/11) — XONG phần web
Chỉ sửa web; backend và SQL không đổi. Đề xuất cho BE: `backend-nhom/BAN-GIAO.md` ĐX-A, ĐX-B, ĐX-C.
- [x] 1. "Món đang làm" và "Lịch sử chế biến" trước đây **không có route**, nên rơi vào trang tạm "đang chuẩn bị" (cả mô phỏng lẫn thật). Đã thêm:
  - `/bep/mon-dang-lam`: `KitchenHome` với `only={['PREPARING']}`, dữ liệu từ `GET /kitchen/tickets`;
  - `/bep/lich-su`: `KitchenHistoryPage`. Mô phỏng: đợt đã nấu xong. Thật: `GET /kitchen/history` (ĐX-A); backend chưa có thì báo "Chờ backend".
- [x] 2. "Tiến độ bếp": PHUC_VU nhận 403 từ `GET /kitchen/tickets` và trang không có nhánh lỗi nên trống. Nay báo rõ "Vai trò Phục vụ chưa được phép…" (ĐX-B). Màn bếp hiện đúng thông điệp lỗi của backend.
- [x] 3. Thông báo: chuông vốn đã gọi `GET /notifications` và nghe socket. Đã thêm toast và mục "tức thời" theo vai trò cho `kitchen:newTicket` (Bếp), `item:ready`, `item:served`, `payment:completed`, `table:freed` (Phục vụ, Quản lý); nghe sẵn `order:created` (ĐX-C). Backend không ghi `thong_bao` cho đơn mới.
- Kiểm tra: `npm test` 414/414 (29 file), lint sạch, Playwright 250/250. Chưa đóng gói lại zip.

## Sửa 3 lỗi BE báo: trạng thái bàn, thực đơn quản lý, khách hàng (15/11) — XONG phần web
Chỉ sửa web; backend và SQL không đổi. Đề xuất: `backend-nhom/BAN-GIAO.md` ĐX-D, ĐX-E.
- [x] 1. Trạng thái bàn. Nguyên nhân: ở chế độ thật `changeTableStatus` luôn báo "chưa có trên backend" (không dọn xong / bảo trì được); không tự làm mới định kỳ; chú giải có "Chờ thanh toán" (backend không có). Đã sửa:
  - thao tác theo luật backend (`REAL_TABLE_ACTIONS` → `PATCH /tables/:id/status`);
  - làm mới mỗi 15 giây khi tab đang mở, nghe sẵn `table:changed` (ĐX-E);
  - chú giải chế độ thật đúng 5 trạng thái của backend.
- [x] 2. Thực đơn màn Quản lý. Nguyên nhân: đọc và ghi hoàn toàn trên mock (`getAdminDishes`, `setDishState` không có nhánh thật; combo và danh mục từ mock). Đã nối `GET /menu/admin/items|categories|combos`, `POST`/`PATCH /menu/items`, `PATCH /menu/items/:id/status`, `POST`/`PATCH /menu/combos` (`real/menuAdmin.js`).
- [x] 3. Khách hàng: chế độ thật báo "Chờ backend có API khách hàng" (ĐX-D); mô phỏng giữ nguyên.
- Kiểm tra: `npm test` 421/421 (30 file), lint sạch, Playwright 250/250. Chưa đóng gói lại zip.

## Đóng gói ban-giao-nhom03-final2.zip (15/11) — XONG
- Kiểm tra: lint sạch, `npm test` 421/421, build OK.
- `backend-nhom/BAN-GIAO.md`: cập nhật "Đã nối", thêm bảng "Chờ backend" (ĐX-1…10, ĐX-A…E), bước bấm thử 8 (bàn) và 9 (thực đơn quản lý).
- Gói 505 file; `unzip -t` không lỗi; danh sách ở `nop-bai/ban-giao-nhom03-final2-danh-sach.txt`.

## Sửa 2 lỗi BE báo với backend v4 (21/11) — XONG phần web
- [x] Sơ đồ bàn không hiện bàn: `TablesPage` nhóm thẻ theo khu vực MÔ PHỎNG (`AREAS` "Khu A/Khu B"); DB thật có "Tầng 1/Tầng 2/Ngoài trời" nên không thẻ nào khớp. Chế độ thật lấy khu vực/tầng từ dữ liệu; lỗi 403 hiện đúng thông điệp.
- [x] Bếp tiếp nhận không cập nhật: backend v3 không đổi `chi_tiet_phieu_bep` (v4 đã sửa). Web: "Tiếp nhận" gửi DANG_NAU song song cho từng món, tải lại một lần, báo lỗi thật; màn bếp trống vẫn nghe phiếu mới; làm mới 15 giây ở chế độ thật.
- Kiểm tra: `npm test` 440/440, lint sạch, build OK. Chưa chạy với DB thật (máy không có PostgreSQL).
- Còn dở từ lượt trước: mục "Backend v4" trong BAN-GIAO.md và gói ban-giao-nhom03-final3.zip.

## Đối chiếu API đầy đủ và nối nốt phía web (21/11) — XONG phần web
- `web/DOCS/doi-chieu-api.md`: đặc tả (42 mã chức năng, ma trận phân quyền) ↔ 101 route backend ↔ hàm web. 43 ĐỦ · 0 WEB CHƯA NỐI · 11 BACKEND THIẾU · 6 KHÔNG BẮT BUỘC.
- Nối thêm: đặt bàn (7 hàm), CRUD bàn + đổi QR, hóa đơn (danh sách, xem lại, ghi nhận in), nhân viên (sửa, khóa), voucher (sửa), phí/VAT, hồ sơ, sửa combo + thành phần, danh mục (thêm/sửa/ẩn), ảnh món, báo cáo tuần/tháng + số đơn + xuất Excel, trang chủ 3 vai trò, set menu trang chủ.
- Sửa lỗi adapter cũ: voucher giảm tiền trả `AMOUNT` (form cần `FIXED`).
- Đề xuất backend mới ĐX-F … ĐX-N ở `backend-nhom/BAN-GIAO.md`.
