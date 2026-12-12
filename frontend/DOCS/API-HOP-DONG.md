# Hợp đồng API — chuẩn bị nối backend

Tài liệu này mô tả **mọi hàm công khai trong `web/src/api/*.js`** (lớp API mô phỏng đang chạy trong trình duyệt) và đề xuất endpoint REST tương ứng để backend làm theo. Giao diện chỉ gọi qua `src/api`, nên khi có backend chỉ cần thay phần thân hàm bằng lời gọi HTTP, giữ nguyên tên hàm, dữ liệu vào/ra và mã lỗi.

Quy ước:
- **Vai trò:** P = công khai (không cần đăng nhập), C = Khách hàng, S = Nhân viên phục vụ, K = Đầu bếp, M = Quản lý. "Chủ" = chỉ với dữ liệu của chính mình.
- **Lỗi:** mọi lỗi nghiệp vụ trả `{ status, code, message, details? }` (lớp `ApiError` trong `client.js`). Giao diện hiện `message` nguyên văn, nên backend nên trả đúng câu tiếng Việt như cột "Mã lỗi". Thiếu quyền: 403 `FORBIDDEN`; chưa đăng nhập hoặc phiên hết hạn: 401.
- **Tiền:** số nguyên đồng (VND). **Thời gian:** chuỗi ISO 8601; giao diện hiển thị dd/MM/yyyy HH:mm theo GMT+7.
- **Đường dẫn:** tiền tố `/api`.
- **Mã chức năng:** theo đặc tả ver1.1 (AUTH, MENU, BOOK, ORDER, KITCHEN, SERVE, ADMIN) và các quy tắc BR.

Độ phủ: **157/157 hàm xuất ra (`export`) trong `src/api/*.js`** đều có trong tài liệu (đã kiểm bằng script so tên hàm). Trong đó 117 hàm có dòng riêng ở mục 1–16 (endpoint đề xuất hoặc ghi chú "chỉ mô phỏng"); các hàm nội bộ/hỗ trợ còn lại liệt kê ở mục 17, kèm các hàm công thức ở `src/utils/billing.js`.

---

## 1. Xác thực — `auth.js` (AUTH-01…05)

| Hàm | REST đề xuất | Vai trò | Vào | Ra | Mã lỗi | Mã CN |
|---|---|---|---|---|---|---|
| `login` | POST /api/auth/login | P | `{ identifier, password }` (email hoặc tên đăng nhập) | `{ token, user }` | 401 INVALID_CREDENTIALS "Email, tên đăng nhập hoặc mật khẩu chưa đúng."; 423 ACCOUNT_TEMP_LOCKED "Tài khoản tạm khóa do đăng nhập sai nhiều lần." (5 lần, 15 phút, `details.lockedUntil`); 403 ACCOUNT_DISABLED "Tài khoản đã bị khóa. Vui lòng liên hệ quản lý." | AUTH-02 |
| `logout` | POST /api/auth/logout | C S K M | — | `{ ok }` | — | AUTH-03 |
| `register` | POST /api/auth/register | P | `{ fullName, phone, email, password, confirmPassword }` | `{ user }` (vai trò Khách) | 400 VALIDATION_ERROR "Dữ liệu chưa hợp lệ." (`details.fields`); 409 EMAIL_TAKEN "Email đã được sử dụng." | AUTH-01 |
| `requestPasswordReset` | POST /api/auth/forgot-password | P | `{ email }` | 200 luôn (không lộ email có tồn tại hay không) | — | AUTH-04 |
| `resetPasswordWithOtp` | POST /api/auth/reset-password | P | `{ email, otp, newPassword }` | `{ ok }` | 400 OTP_INVALID / OTP_EXPIRED (10 phút) / OTP_USED / WEAK_PASSWORD | AUTH-04 |
| `changePassword` | POST /api/me/change-password | C S K M (chủ) | `{ oldPassword, newPassword }` | `{ ok }` | 400 OLD_PASSWORD_WRONG, SAME_AS_OLD, WEAK_PASSWORD; 401 UNAUTHORIZED | AUTH-05 |
| `updateProfile` | PUT /api/me | C S K M (chủ) | `{ fullName, phone, email }` | `{ user }` | 400 VALIDATION_ERROR; 409 EMAIL_TAKEN | AUTH-05 |
| `checkSessionNow` | GET /api/auth/session (hoặc kiểm ở mọi request) | C S K M | token | `true` | 401 SESSION_REVOKED "Tài khoản đã bị khóa. Phiên đăng nhập không còn hiệu lực." | ADMIN-07 (TC-ADM-18) |
| `peekDemoOtp` | *(chỉ mô phỏng — bỏ khi có backend; OTP gửi qua email)* | P | `email` | bản ghi OTP | — | AUTH-04 |
| `devFindUser`, `resetMockAccounts` | *(chỉ mô phỏng/dev — bỏ)* | — | — | — | — | — |

## 2. Thực đơn, combo — `menu.js` (MENU-01…03)

| Hàm | REST đề xuất | Vai trò | Vào | Ra | Mã lỗi | Mã CN |
|---|---|---|---|---|---|---|
| `getCategories` | GET /api/menu/categories | P | — | `[{ id, name }]` | — | MENU-01 |
| `getDishes` | GET /api/menu/dishes?category=&q=&price=&sort=&featured= | P | bộ lọc | `[Dish]` (không gồm món HIDDEN) | — | MENU-01 |
| `getDish` | GET /api/menu/dishes/:id | P | `id` | `Dish` | 404 DISH_NOT_FOUND "Không tìm thấy món." (cả món ngừng bán) | MENU-02 |
| `getCombos` | GET /api/menu/combos | P | — | `[ComboAsDish]` (status AVAILABLE/SOLD_OUT, `soldOutReason`, `combo.parts`) | — | MENU-03 (TC-MENU-08/09) |
| `getSetMenus` | GET /api/menu/set-menus | P | — | `[Combo]` đang bán | — | MENU-03 |
| `setDishStatus` | PATCH /api/menu/dishes/:id/status | K M | `{ status }` | `Dish` | 403 | KITCHEN-05 (dùng nội bộ, xem `reportOutOfStock`) |

## 3. Giỏ hàng — `cart.js` (ORDER-01)

Giỏ hiện lưu ở trình duyệt (theo khóa: giỏ khách đăng nhập, hoặc giỏ QR theo bàn). Có thể **giữ ở FE**; backend chỉ cần kiểm tra lại khi tạo đơn. Nếu muốn giỏ đồng bộ nhiều máy: dùng các endpoint dưới đây.

| Hàm | REST đề xuất | Vai trò | Vào | Ra | Mã lỗi | Mã CN |
|---|---|---|---|---|---|---|
| `getCart` | GET /api/cart | C (chủ) / P (giỏ QR) | — | `[CartLine]` | — | ORDER-01 |
| `addToCart` | POST /api/cart/lines | như trên | `{ dishId, qty, note }` | `[CartLine]` | 409 DISH_SOLD_OUT "… đã hết món."; 404 DISH_NOT_FOUND "Món này không còn phục vụ."; 400 QTY_INVALID (1–99), QTY_LIMIT, NOTE_TOO_LONG (≤200) | ORDER-01 (TC-ORD-07/08/13) |
| `setQty` | PATCH /api/cart/lines/:dishId | như trên | `{ qty }` | `[CartLine]` | 400 QTY_INVALID | ORDER-01 |
| `setNote` | PATCH /api/cart/lines/:dishId | như trên | `{ note }` | `[CartLine]` | 400 NOTE_TOO_LONG | ORDER-01 |
| `removeFromCart` | DELETE /api/cart/lines/:dishId | như trên | — | `[CartLine]` | — | ORDER-01 |
| `clearCart` | DELETE /api/cart | như trên | — | `[]` | — | ORDER-01 |
| `cartStore(key)`, `qrCartKey(code)`, `cartSubtotal`, `cartCount`, `validateQty`, `validateNote` | *(hàm hỗ trợ ở FE)* | — | — | — | — | — |

## 4. Đơn hàng — `orders.js` (ORDER-01…04)

| Hàm | REST đề xuất | Vai trò | Vào | Ra | Mã lỗi | Mã CN |
|---|---|---|---|---|---|---|
| `placeTakeawayOrder` | POST /api/orders (header `Idempotency-Key`) | C | `{ type:'TAKEAWAY', customer:{name, phone}, pickupAt, note, items:[{dishId, qty, note}] }` | `{ order, batch, duplicate }` | 400 IDEMPOTENCY_KEY_REQUIRED, EMPTY_CART, VALIDATION_ERROR "Thông tin nhận món chưa hợp lệ." (giờ lấy ≥15 phút, trong khung bếp), QTY_INVALID, NOTE_TOO_LONG; 409 DISH_SOLD_OUT | ORDER-03 (BR-01, BR-02, BR-03) |
| `placeTableOrder` | POST /api/tables/:id/order-batches (header `Idempotency-Key`) | P (QR, BR-17) / S M (nhân viên, `source:'STAFF'`) | `{ tableId, items, note, source }` | `{ order, batch, duplicate, appended }` (bàn có đơn mở: thêm đợt mới) | 400 TABLE_REQUIRED "Đơn tại bàn cần chọn bàn."; 404 TABLE_NOT_FOUND; 409 TABLE_NOT_OPEN "… chưa được mở…" (QR), TABLE_NOT_AVAILABLE (nhân viên, bàn đang dọn/chờ thanh toán), DISH_SOLD_OUT | ORDER-02, SERVE-01 (TC-ORD-05, MENU-07, TBL-02) |
| `getTableOrder` | GET /api/tables/:id/open-order | P (QR của bàn) / S M | `tableId` | `Order \| null` | — | ORDER-04 (BR-17) |
| `getMyOrders` | GET /api/me/orders?status=&q= | C (chủ) | bộ lọc | `[Order]` | — | ORDER-04 |
| `getOrder` | GET /api/me/orders/:id | C (chủ) | `id` | `Order` | 404 ORDER_NOT_FOUND "Không tìm thấy đơn hàng." (đơn người khác cũng 404 — TC-MGMT-04) | ORDER-04 |
| `newIdempotencyKey` | *(FE tự sinh UUID, gửi trong header)* | — | — | chuỗi | — | BR-03 |

## 5. Bếp, phục vụ, đơn tại chỗ — `kitchen.js` (KITCHEN-01…06, SERVE-01/02, ADMIN-02/10)

| Hàm | REST đề xuất | Vai trò | Vào | Ra | Mã lỗi | Mã CN |
|---|---|---|---|---|---|---|
| `getKitchenTickets` | GET /api/kitchen/tickets | K S M | — | `[Ticket]` (mỗi đợt gọi món một phiếu; gồm `cook`, `startedAt`, `allergy`, `alert`, `cancelledWhole`) | 403 | KITCHEN-01 |
| `startTicket` | POST /api/kitchen/tickets/:orderId/:batch/start | K | — | `Order` | 409 ALREADY_STARTED "Phiếu X đã được <tên> nhận lúc HH:mm." / "…đang được đầu bếp khác nhận…"; 403 "Chỉ đầu bếp được bắt đầu chế biến." | KITCHEN-02 (TC-KIT-03/04) |
| `changeItemStatus` | PATCH /api/orders/:id/items/:itemId/status | K | `{ to: 'COOKING' \| 'READY' }` | `Order` | 409 INVALID_TRANSITION (bỏ bước, quay ngược), ORDER_CLOSED; 404 ITEM_NOT_FOUND | KITCHEN-03 (TC-KIT-06/15) |
| `markTicketReady` | POST /api/kitchen/tickets/:orderId/:batch/ready | K | — | `Order` | 409 NOT_READY / INVALID_TRANSITION "Phiếu chưa bắt đầu chế biến…" | KITCHEN-03 (TC-KIT-05) |
| `confirmServed` | POST /api/orders/:id/items/:itemId/served | S M | — | `Order` | 409 NOT_READY (món chưa Sẵn sàng), ORDER_CLOSED | SERVE-02 (TC-KIT-07/08) |
| `reportOutOfStock` | POST /api/menu/dishes/:id/out-of-stock | K M | — | `Dish` | 404 DISH_NOT_FOUND | KITCHEN-05 (TC-KIT-11) |
| `restockDish` | POST /api/menu/dishes/:id/restock | K M | — | `Dish` | 404 | KITCHEN-05 |
| `getPrinter` | GET /api/kitchen/printer | K M | — | `{ status, reason }` | — | KITCHEN-06 |
| `setPrinterStatus` | PUT /api/kitchen/printer *(chỉ mô phỏng — máy in thật tự báo)* | K M | `{ status, reason }` | — | — | KITCHEN-06 |
| `printTicket` | POST /api/kitchen/tickets/:id/print | K M | — | `{ printedAt }` | 503 PRINTER_ERROR "Máy in lỗi: <lý do>. Kiểm tra máy in rồi bấm "In lại"." | KITCHEN-06 (TC-KIT-09/10) |
| `updateItemQty` | PATCH /api/orders/:id/items/:itemId | S M | `{ qty }` | `Order` | 403 ITEM_IN_PROGRESS "Món … đang nấu: chỉ Quản lý được…"; 409 ITEM_CLOSED, ORDER_CLOSED | ADMIN-02 (TC-MGMT-08) |
| `cancelItem` | POST /api/orders/:id/items/:itemId/cancel | S (món Mới) / M (mọi món chưa phục vụ) | `{ reason }` | `Order` (món hủy đã nấu có `waste`) | 400 REASON_REQUIRED "Vui lòng nhập lý do hủy."; 403 FORBIDDEN "Món đã bắt đầu nấu: chỉ Quản lý được hủy."; 409 ITEM_CLOSED, ORDER_CLOSED | ADMIN-10 (TC-MGMT-10/11/13, KIT-12; BR-12) |
| `cancelOrder` | POST /api/orders/:id/cancel | M | `{ reason }` | `Order` (CANCELLED, `cancelledWhole`) | 400 REASON_REQUIRED; 403 "Chỉ Quản lý được hủy toàn bộ đơn."; 409 ORDER_CLOSED, HAS_SERVED | ADMIN-10 (TC-MGMT-12) |
| `addItemsToOrder` | POST /api/orders/:id/batches (header `Idempotency-Key`) | S M | `{ items }` | `{ order, batch }` | 409 ORDER_CLOSED "Đơn đã thanh toán, không thể thêm món."; 409 DISH_SOLD_OUT | SERVE-01 (TC-MGMT-05/14) |
| `getOpenOrders` | GET /api/orders?open=1 | S M | — | `[Order]` | 403 | ADMIN-02 |
| `getAllOrders` | GET /api/orders?status=&q= | S M | `{ status, q }` (q: mã đơn hoặc số bàn) | `[Order]` (không gồm đơn đã gộp) | 403 | ADMIN-02 (TC-MGMT-01) |
| `getStaffOrder` | GET /api/orders/:id | S M K | `id` | `Order` | 404 ORDER_NOT_FOUND | ADMIN-02 (TC-MGMT-03) |
| `notify` | *(server phát sự kiện — xem mục 18c)* | hệ thống | `{ to, text, meta }` | — | — | BR-05 |
| `getNotifications` | GET /api/notifications?to=SERVER | S M | — | `[Notice]` | — | BR-05 |

## 6. Bàn — `tables.js`, `tableOps.js` (ADMIN-01, 04, 09; SERVE-03)

| Hàm | REST đề xuất | Vai trò | Vào | Ra | Mã lỗi | Mã CN |
|---|---|---|---|---|---|---|
| `getTableByQr` | GET /api/qr/:code | P | `code` | `Table` | 404 QR_INVALID "Mã QR không hợp lệ hoặc đã hết hiệu lực." | ORDER-02 (TC-MENU-02, BR-17) |
| `getTables` | GET /api/tables | S M | — | `[Table]` | — | ADMIN-01 |
| `getTableBoard` | GET /api/tables/board | S M | — | `[Table + order{ code, total, portions, readyPortions }]` | — | ADMIN-01 (TC-TBL-01) |
| `changeTableStatus` | PATCH /api/tables/:id/status | S M | `{ action }` (RESERVE, CHECK_IN, CANCEL_RESERVATION, REQUEST_PAYMENT, LEAVE, CLEANED) hoặc `{ to }` | `Table` | 409 ORDER_UNPAID "Bàn X còn đơn #… chưa thanh toán (…). Không thể chuyển về …"; 409 INVALID_TRANSITION, NO_OPEN_ORDER; 403 | ADMIN-04 (TC-TBL-03/04/09) |
| `transferTable` | POST /api/tables/:id/transfer | S M | `{ toTableId }` | `{ order, from, to }` | 409 TABLE_BUSY "Bàn X đang …. Chỉ chuyển sang bàn Trống (BR-19)."; 409 NO_OPEN_ORDER; 400 TARGET_REQUIRED, SAME_TABLE | SERVE-03 (TC-TBL-05/06) |
| `mergeTables` | POST /api/tables/:id/merge | S M | `{ sourceTableId }` | `{ order, total, source }` | 409 ORDER_PAID "Đơn #… của bàn X đã thanh toán, không thể gộp bàn (BR-19)."; 409 NO_OPEN_ORDER; 400 SOURCE_REQUIRED, SAME_TABLE | SERVE-03 (TC-TBL-07/08) |
| `createTable` | POST /api/tables | M | `{ id, area, seats, status, note }` | `Table` (sinh mã QR riêng) | 400 VALIDATION "Chưa thể tạo bàn · Có N lỗi cần sửa." (`details.fields`: số bàn trùng/sai dạng, khu vực, sức chứa 1–20); 403 "Chỉ Quản lý được thêm bàn." | ADMIN-09 (TC-TBL-10/12) |
| `updateTable` | PATCH /api/tables/:id | M | `{ id, area, seats, note }` | `Table` | 400 VALIDATION (sức chứa ≥ số khách đang ngồi); 409 TABLE_IN_USE (đổi số bàn khi bàn không Trống) | ADMIN-09 (TC-TBL-13) |
| `checkDeleteTable` | GET /api/tables/:id/delete-check | M | — | `{ table, block }` | 404 TABLE_NOT_FOUND | ADMIN-09 |
| `deleteTable` | DELETE /api/tables/:id | M | — | `{ id }` | 409 TABLE_HAS_ORDER, TABLE_RESERVED, TABLE_IN_USE; 403 | ADMIN-09 (TC-TBL-11) |

## 7. Thanh toán, hóa đơn, voucher — `payments.js` (ADMIN-03, SERVE-04)

| Hàm | REST đề xuất | Vai trò | Vào | Ra | Mã lỗi | Mã CN |
|---|---|---|---|---|---|---|
| `getBill` | GET /api/orders/:id/bill | S M; C (chủ) | `orderId` | `{ order, place, bill{subtotal, discount, serviceRate, serviceFee, vatRate, vat, total, portions}, voucher, unserved, invoice }` | 404 ORDER_NOT_FOUND (khách với đơn người khác cũng 404); 403 | ADMIN-03 (TC-PAY-01) |
| `applyVoucher` | POST /api/orders/:id/voucher | S M; C (chủ) | `{ code }` | như `getBill` | 400 VOUCHER_NOT_FOUND "Mã X không hợp lệ.", VOUCHER_EXPIRED, VOUCHER_NOT_STARTED, VOUCHER_USED_UP, VOUCHER_MIN_ORDER, VOUCHER_DISABLED, VOUCHER_REQUIRED; 409 VOUCHER_ALREADY_APPLIED "Đơn đã áp mã X. Mỗi đơn chỉ dùng một mã…"; 409 ALREADY_PAID | ADMIN-03 (TC-PAY-02…10; BR-14) |
| `removeVoucher` | DELETE /api/orders/:id/voucher | S M; C (chủ) | — | như `getBill` | 409 ALREADY_PAID | ADMIN-03 |
| `payOrder` | POST /api/orders/:id/payments (header `Idempotency-Key`) | S M (tiền mặt, QR); C (chủ, chỉ QR) | `{ method: 'CASH' \| 'QR', cashGiven?, earlyApproval?{confirmed, reason}, qrRef? }` | `{ invoice, order }` | 400 METHOD_REQUIRED, CASH_REQUIRED, CASH_NOT_ENOUGH "Tiền khách đưa (…) thấp hơn tổng thanh toán (…).", METHOD_NOT_ALLOWED (khách trả tiền mặt), REASON_REQUIRED; 409 ALREADY_PAID "Đơn #… đã thanh toán lúc HH:mm (hóa đơn …). Không thể thanh toán lại (BR-07).", PAYMENT_IN_PROGRESS "Đơn … đang được thanh toán ở phiên khác…", NOT_ALL_SERVED (BR-15), EMPTY_ORDER, ORDER_CLOSED, VOUCHER_* | ADMIN-03 (TC-PAY-11…13, 17, 20, 21, 23) |
| `createQrPayment` | POST /api/orders/:id/qr-payments | S M; C (chủ) | — | `{ ref, orderCode, amount, payload, status:'PENDING', expiresAt }` (5 phút) | 409 ALREADY_PAID | ADMIN-03 (TC-PAY-14) |
| `resolveQrPayment` | POST /api/qr-payments/:ref/result *(khi có cổng thật: webhook từ ngân hàng)* | S M; C (chủ) — mô phỏng | `{ outcome: SUCCESS \| FAILED \| EXPIRED }` | `{ invoice, order }` | 409 QR_FAILED, QR_EXPIRED "…Đơn vẫn chưa thanh toán…", QR_CLOSED, QR_AMOUNT_CHANGED; 404 QR_NOT_FOUND | ADMIN-03 (TC-PAY-15/16) |
| `getInvoices` | GET /api/invoices?q= | S M | `{ q }` | `[Invoice]` (mới nhất trước) | 403 | ADMIN-03 (TC-PAY-18) |
| `getInvoice` | GET /api/invoices/:no | S M; C (chủ) | `no` | `Invoice` | 404 INVOICE_NOT_FOUND (khách với hóa đơn người khác cũng 404) | ADMIN-03 (TC-PAY-19) |
| `getMyPayState` | GET /api/me/orders/:id/pay-state | C (chủ) | — | `{ payable, invoiceNo, total }` | 404 | ADMIN-03 (3C) |
| `getPaymentBoard` | GET /api/payments/board | S M | — | `{ open:[{code, place, total, status, tableStatus, unservedPortions}], invoices }` | 403 | ADMIN-03 |
| `getVouchers` | GET /api/vouchers?valid=1 | S M | `{ onlyValid }` | `[Voucher + state, remaining]` | — | SERVE-04 (TC-PAY-22) |

## 8. Đặt bàn — `bookings.js` (BOOK-01…03)

| Hàm | REST đề xuất | Vai trò | Vào | Ra | Mã lỗi | Mã CN |
|---|---|---|---|---|---|---|
| `getAvailableTables` | GET /api/tables/available?at=&guests=&area= | C S M | `{ at, guests, area }` | `[Table]` (bàn nhỏ nhất vừa đủ trước) | 400 TIME_PAST, OUTSIDE_HOURS, TIME_INVALID, GUESTS_INVALID, OVER_CAPACITY | BOOK-03 (TC-BOOK-11) |
| `createBooking` | POST /api/bookings | C (gắn `ownerId`), S M (đặt hộ) | `{ date, time, guests, purpose, setMenu, area, tableId?, name, phone, note }` | `Booking` (BOOKED, mã DBnnn) | 401 LOGIN_REQUIRED "Vui lòng đăng nhập để đặt bàn."; 400 TIME_PAST "Thời gian đặt bàn đã qua…", OUTSIDE_HOURS, OVER_CAPACITY "Mỗi bàn tối đa N khách…ghép bàn…", NAME_REQUIRED, PHONE_INVALID, NOTE_TOO_LONG; 409 NO_TABLE "Không còn bàn … Gợi ý giờ khác: …" (`details.suggestions`), TABLE_TAKEN | BOOK-01 (TC-BOOK-01…06; BR-10, BR-17) |
| `updateBooking` | PATCH /api/bookings/:id | C (chủ, trước ≥2 giờ), S M | `{ date, time, guests, note }` | `Booking` | 409 TOO_LATE "Chỉ tự đổi lịch trước giờ hẹn ít nhất 2 giờ…", NO_TABLE (giữ lịch cũ), BOOKING_CLOSED; 404 BOOKING_NOT_FOUND | BOOK-02 (TC-BOOK-09/10) |
| `cancelBooking` | POST /api/bookings/:id/cancel | C (chủ, trước ≥2 giờ), S M | `{ reason }` | `Booking` (CANCELLED) | 409 TOO_LATE, BOOKING_CLOSED; 404 | BOOK-02 (TC-BOOK-07/08) |
| `checkInBooking` | POST /api/bookings/:id/check-in | S M | — | `Booking` (CHECKED_IN), bàn Đang phục vụ | 409 TABLE_BUSY, BOOKING_CLOSED; 403 | BOOK-01, ADMIN-04 |
| `getMyBookings` | GET /api/me/bookings | C (chủ) | — | `[Booking]` | 403 | BOOK-02 |
| `getBookings` | GET /api/bookings?date=&status=&q= | S M | bộ lọc | `[Booking]` | 403 | BOOK-03 (TC-BOOK-12) |

## 9. Quản trị thực đơn, voucher, phí — `admin.js` (ADMIN-06, 11)

| Hàm | REST đề xuất | Vai trò | Vào | Ra | Mã lỗi | Mã CN |
|---|---|---|---|---|---|---|
| `getBillingConfig` | GET /api/config/billing | S M | — | `{ serviceRate, vatRate }` | — | ADMIN-11 |
| `updateBillingConfig` | PUT /api/config/billing | M | `{ servicePercent, vatPercent }` | `{ serviceRate, vatRate }` | 400 VALIDATION (phí 0–30%, VAT 0–20%) | ADMIN-11 (TC-ADM-15) |
| `createVoucher` | POST /api/vouchers | M | `{ code, name, type, value, maxDiscount, minOrder, startAt, endAt, usageLimit }` | `Voucher` | 400 VALIDATION (`details.fields.code` "Mã X đã tồn tại." …); 403 | ADMIN-11 (TC-ADM-14) |
| `updateVoucher` | PATCH /api/vouchers/:code | M | như trên (không đổi mã) | `Voucher` | 400; 404 VOUCHER_NOT_FOUND | ADMIN-11 |
| `setVoucherDisabled` | POST /api/vouchers/:code/disable \| /enable | M | `{ disabled }` | `Voucher` | 404 | ADMIN-11 |
| `getAdminDishes` | GET /api/admin/dishes | M | — | `[Dish]` (cả món ẩn) | 403 | ADMIN-06 |
| `createDish` | POST /api/menu/dishes | M | `{ name, price, categoryId, description }` | `Dish` | 400 VALIDATION (tên trống/trùng, giá ≤0, danh mục) | ADMIN-06 (TC-ADM-04/10) |
| `updateDish` | PATCH /api/menu/dishes/:id | M | như trên | `Dish` | 400; 404 | ADMIN-06 (TC-ADM-05, TC-ORD-10) |
| `setDishState` | PATCH /api/menu/dishes/:id/status | M | `{ status: AVAILABLE \| SOLD_OUT \| HIDDEN }` | `Dish` | 400 STATUS_INVALID; 404 | ADMIN-06 (TC-ADM-11/12, BR-11) |
| `createCombo` | POST /api/menu/combos | M | `{ name, purpose, price, servings, description, items:[{dishId, qty}] }` | `Combo` | 400 VALIDATION (≥2 món, giá >0) | ADMIN-06 (TC-ADM-13) |
| `updateCombo` | PATCH /api/menu/combos/:id | M | các trường trên hoặc `{ disabled }` | `Combo` | 400; 404 COMBO_NOT_FOUND | ADMIN-06 |

## 10. Nhân sự, cấu hình nhà hàng — `staff.js` (ADMIN-07, 08)

| Hàm | REST đề xuất | Vai trò | Vào | Ra | Mã lỗi | Mã CN |
|---|---|---|---|---|---|---|
| `getStaff` | GET /api/staff | M | — | `[User]` (không có mật khẩu) | 403 | ADMIN-07 |
| `createStaff` | POST /api/staff | M | `{ fullName, username, email, phone, role, password }` | `User` | 400 VALIDATION (tên đăng nhập/email trùng, mật khẩu yếu…) | ADMIN-07 (TC-ADM-17) |
| `updateStaff` | PATCH /api/staff/:id | M | `{ fullName, email, phone, role }` | `User` | 400; 404 USER_NOT_FOUND; 409 LAST_MANAGER | ADMIN-07 |
| `setStaffLocked` | POST /api/staff/:id/lock \| /unlock | M | `{ locked }` | `User` | 409 LAST_MANAGER "Không thể khóa Quản lý cuối cùng…"; 404 | ADMIN-07 (TC-ADM-18/19) |
| `getRestaurantConfig` | GET /api/config/restaurant | P/M | — | `{ name, branch, address, open, close, prepMinutes, waitAlertMinutes }` | — | ADMIN-08 |
| `updateRestaurantConfig` | PUT /api/config/restaurant | M | như trên | cấu hình | 400 VALIDATION ("Giờ đóng cửa phải sau giờ mở cửa.", số phút 1–180) | ADMIN-08 (TC-ADM-16) |

## 11. Báo cáo — `reports.js` (ADMIN-05)

| Hàm | REST đề xuất | Vai trò | Vào | Ra | Mã lỗi | Mã CN |
|---|---|---|---|---|---|---|
| `getDashboard` | GET /api/reports/dashboard | M | — | `{ revenue, invoices, orders, cancelled, merged, tablesServing, tablesTotal, kitchen{waiting, cooking, ready, late, avgWait} }` | 403 "Chỉ Quản lý xem dashboard và báo cáo." | ADMIN-05 (TC-ADM-01/03) |
| `getReport` | GET /api/reports?from=&to=&group=day\|week\|month | M | `{ from, to, group }` (yyyy-MM-dd) | `{ revenue, invoices, series[], topDishes[], byStatus{}, mergedExcluded, totalOrders, empty }` | 400 RANGE_INVALID; 403 | ADMIN-05 (TC-ADM-02) |

## 12. Nhật ký thao tác — `audit.js` (BR-09)

| Hàm | REST đề xuất | Vai trò | Vào | Ra | Mã lỗi | Mã CN |
|---|---|---|---|---|---|---|
| `getAuditLog` | GET /api/audit-log?type=&q= | M | `{ type, q }` | `[{ at, by, role, type, text }]` | 403 | ADMIN-10 (TC-ADM-20) |
| `logAction` | *(server tự ghi trong cùng giao dịch — không mở endpoint)* | hệ thống | — | — | — | BR-09 |

## 13. Màn chủ các vai trò — `dashboard.js` (dữ liệu tĩnh theo ảnh)

| Hàm | REST đề xuất | Vai trò | Vào | Ra | Mã lỗi | Mã CN |
|---|---|---|---|---|---|---|
| `getShift` | GET /api/shift/current | S K M | — | ca làm hiện tại | — | — |
| `getManagerHome` | GET /api/home/manager *(nên thay bằng `getDashboard`)* | M | — | số liệu trang chủ | — | ADMIN-05 |
| `getServerHome` | GET /api/home/server | S | — | lịch hẹn, thông báo | — | SERVE |
| `getKitchenBoard` | GET /api/kitchen/board | K | — | `{ tickets, now, … }` | — | KITCHEN-01 |
| `getCustomerHome` | GET /api/home/customer | C | — | đơn đang theo dõi, gợi ý | — | ORDER-04 |
| `updateTicketStatus` | *(cũ — thay bằng `startTicket`/`markTicketReady`)* | K | — | — | — | — |

## 14. Thời gian thực — `realtime.js`

| Hàm | Thay bằng | Ghi chú |
|---|---|---|
| `publish(key)` | server phát sự kiện | Hiện gọi tự động mỗi khi `mockStore.set` ghi một khóa. |
| `subscribe(keys, cb)` | client WebSocket/SSE | Hook `useLive` dùng để tải lại dữ liệu khi khóa đổi. |

## 15. Đồng hồ — `clock.js`

`now()` trả mốc mô phỏng 28/10/2026 19:30 GMT+7. Khi có backend: **giờ do server quyết định** (trả kèm `serverTime` hoặc header `Date`). `isValidPickup`, `pickupSlots` nên có ở cả hai phía: FE để gợi ý, server để kiểm tra lại. `setMockNow`, `minutesOfDayVN` chỉ dùng trong test.

## 16. Cấu hình — `config.js`

`billingConfigNow()` → thay bằng `GET /api/config/billing` (mục 9).

## 17. Hàm nội bộ / hỗ trợ (không thành endpoint)

`client.js`: `mockRequest`, `mockStore`, `ApiError` (giữ `ApiError` làm kiểu lỗi phía FE) · `orders.js`: `readPlaced`, `writePlaced`, `itemsTotal`, `deriveOrderStatus`, `buildItems`, `idempotentResult`, `rememberKey`, `setItemStatusNow`, `kitchenTicketsFromOrders` · `menu.js`: `currentDishes`, `allCombosNow`, `comboAsDish`, `findDishNow` · `tables.js`: `allTablesNow`, `writeTables`, `findTableNow`, `patchTableNow`, `setTableStatus` · `tableOps.js`: `openOrderOfNow`, `actionsFor` (giữ ở FE để hiện nút), `changeTableStatusNow`, `validateTableInput` (giữ ở FE để báo lỗi sớm; server kiểm lại), `deleteBlockNow` · `payments.js`: `allVouchersNow`, `voucherState`, `billOfNow`, `invoicesNow`, `payNow` · `bookings.js`: `toAt`, `dateKey`, `maxSeatsNow`, `availableTablesNow` · `admin.js`: `validateVoucher`, `validateDish`, `validateCombo` · `staff.js`: `validateStaff`, `restaurantConfigNow` · `auth.js`: `loadUsersNow`, `saveUsersNow` · `utils/billing.js`: `computeBill`, `discountOf`, `voucherProblem`, `changeOf`, `roundVnd`, `parseVnd` (công thức BR-13, giữ ở FE để hiện tạm tính và **bắt buộc tính lại ở server**).

---

## 18a. Thực thể và trường dữ liệu (`src/mock`)

| Thực thể | File mẫu | Trường |
|---|---|---|
| **User** | `users.js` | `id, username, email, phone, fullName, role (CUSTOMER\|SERVER\|KITCHEN\|MANAGER), status (ACTIVE\|LOCKED), password` (server: băm mật khẩu — BR-16), bộ đếm đăng nhập sai `{count, lockedUntil}`, OTP `{email, code, expiresAt, used}` |
| **Table** | `tables.js` | `id (số bàn), name, area, floor, seats, qr, status (EMPTY\|RESERVED\|SERVING\|WAITING_PAYMENT\|CLEANING), guests, note, reservation{code, name, at, guests}`; **Area** `{ id, floor }` |
| **Dish** | `menu.js` | `id, name, categoryId, price, image, shortDescription, description, ingredients, allergyNote, servings, prepTime, spicy, chefNote, tag, status (AVAILABLE\|SOLD_OUT\|HIDDEN), featured`; **Category** `{ id, name }` |
| **Combo** | `menu.js` (`setMenus`) | `id, name, purpose, description, price, servings, image, items[{dishId, qty}], disabled` |
| **Order** | `orders.js` | `id, code (#039, NEP-M-…, NEP-T-…), ownerId, type (DINE_IN\|TAKEAWAY), table, customer{name, phone}, pickupAt, createdAt, status (NEW\|PREPARING\|READY\|COMPLETED\|PAID\|CANCELLED), paymentStatus (UNPAID\|PAID), note, batches[{no, at, source (QR\|STAFF\|CUSTOMER), note, cook{id, name}, startedAt, mergedFrom}], moves[], merges[], mergedInto, cancelReason, cancelledBy, cancelledAt, cancelledWhole, paidAt, paidBy, invoiceNo, earlyApproval` |
| **OrderItem** | trong Order | `id, dishId, name, price (chốt lúc đặt — BR-02), qty, note, status (NEW\|COOKING\|READY\|SERVED\|CANCELLED), batch, startedAt, readyAt, servedAt, servedBy, cancelReason, cancelledBy, cancelledAt, cancelledWithOrder, waste{qty, value}` |
| **Invoice** | `payments.js`, `reportHistory.js` | `no (HDyyyyMMdd-nnnn), orderId, orderCode, orderType, place, ownerId, items[{name, qty, price}], subtotal, discount, serviceRate, serviceFee, vatRate, vat, total, portions, voucher{code, name}, method (CASH\|QR), cashGiven, change, qrRef, paidAt, cashier{id, name}, earlyApproval{by, reason, unservedPortions}` |
| **QrPayment** | `payments.js` | `ref, orderId, orderCode, amount, payload, status (PENDING\|SUCCESS\|FAILED\|EXPIRED), createdAt, expiresAt, resolvedAt` |
| **PaymentDraft** | `payments.js` | theo `orderId`: `{ voucherCode, by, at }` (voucher đã áp, chưa trả) |
| **Voucher** | `vouchers.js` | `code, name, type (PERCENT\|FIXED), value, maxDiscount, minOrder, startAt, endAt, usageLimit, used, disabled` |
| **Booking** | `bookings.js` | `id, code (DBnnn), ownerId, customer{name, phone}, purpose, setMenu, at, guests, tableId, note, status (BOOKED\|CHECKED_IN\|CANCELLED\|EXPIRED), createdAt, createdBy, cancelReason, cancelledAt, cancelledBy, checkedInAt, checkedInBy, expiredAt, history[]` |
| **AuditLog** | `audit.js` | `id, at, by, role, type (CANCEL\|DISCOUNT\|PRICE\|PAYMENT\|MENU\|VOUCHER\|STAFF\|CONFIG), text` |
| **Notice** | `kitchen.js` | `id, to (SERVER\|KITCHEN), text, at, meta{orderId, dishId}` |
| **Config** | `vouchers.js`, `staff.js` | billing `{ serviceRate 0.05, vatRate 0.08 }`; restaurant `{ name, branch, address, open, close, prepMinutes, waitAlertMinutes }`; printer `{ status, reason }` |
| **Idempotency** | `orders.js` | `{ key: { orderId, batch } }` |

## 18b. Quy tắc tính toán phải giữ ở server

- **BR-13 (tiền):**
  - Tạm tính = Σ(giá × số lượng) của món chưa hủy.
  - Giảm giá tính trên Tạm tính, không vượt Tạm tính; voucher % có giới hạn `maxDiscount`.
  - Phí dịch vụ = tỷ lệ × (Tạm tính − Giảm giá).
  - VAT = tỷ lệ × (Tạm tính − Giảm giá + Phí dịch vụ).
  - **Làm tròn từng dòng đến đồng ở một chỗ** (`roundVnd`), Tổng = cộng các dòng đã làm tròn.
  - Hóa đơn lưu tỷ lệ tại thời điểm lập: đổi tỷ lệ không đổi hóa đơn cũ.
  - Không tin số tiền FE gửi lên.
- **BR-14 (voucher):** mỗi đơn tối đa một voucher; voucher hợp lệ khi còn hạn (`startAt ≤ now ≤ endAt`), còn lượt (`used < usageLimit`), đạt `minOrder`, chưa vô hiệu. Kiểm tra lại ngay trước khi thanh toán; **tăng `used` trong cùng giao dịch thanh toán**.
- **BR-07, BR-15 (thanh toán):** không thanh toán lại đơn đã trả. Chỉ thanh toán khi mọi món Đã phục vụ hoặc Đã hủy; ngoại lệ do Quản lý duyệt (lưu người duyệt và lý do). Khách trả QR trước được cho đơn mang đi.
- **BR-08:** thanh toán xong thì bàn chuyển Đang dọn; chỉ "Dọn xong" mới về Trống.
- **Bảng chuyển trạng thái bàn 3.4.3:** chặn về Trống/Đang dọn khi còn đơn chưa thanh toán.
- **BR-18 (đặt bàn):**
  - Giữ bàn đến 15 phút sau giờ hẹn; quá hạn thì chuyển EXPIRED và nhả bàn. **Nên chạy bằng tác vụ định kỳ ở server**; FE hiện chỉ kiểm khi đọc danh sách.
  - Khung giữ bàn 2 giờ. Giờ nhận đặt 11:00–13:30, 17:30–21:00. Khách tự hủy/đổi trước giờ hẹn ít nhất 2 giờ.
- **BR-19:**
  - Chuyển bàn chỉ sang bàn Trống.
  - Gộp bàn chỉ khi cả hai đơn chưa thanh toán. Đơn nguồn thành Đã hủy kèm `mergedInto`, và **báo cáo không tính đơn này vào số đơn hủy**.
  - Mỗi bàn tối đa một đơn mở.
- **BR-02:** giá món chốt vào OrderItem lúc đặt. Đổi giá không ảnh hưởng đơn cũ.
- **BR-11:** món ngừng bán dùng xóa mềm (HIDDEN). Món hết hoặc ngừng bán không được đặt mới. Combo có món hết thì không đặt được; combo có món ngừng bán thì ẩn.
- **BR-12:** món Mới do Phục vụ hoặc Quản lý hủy; món Đang nấu/Sẵn sàng và hủy cả đơn chỉ Quản lý; mọi hủy phải có lý do; hủy món đã nấu thì ghi hao hụt.
- **Trạng thái món, đơn:** món chỉ đi Mới → Đang nấu → Sẵn sàng → Đã phục vụ (không bỏ bước, không quay ngược). Trạng thái đơn do server tính từ trạng thái món (`deriveOrderStatus`).
- **Khóa đồng thời (BR-10):**
  - *Vé bếp:* hai đầu bếp không cùng nhận một phiếu. FE dùng Web Locks `nep-ticket-<orderId>-<batch>`; server dùng khóa dòng hoặc cập nhật có điều kiện `WHERE cook IS NULL`, phiên thua nhận 409 ALREADY_STARTED.
  - *Thanh toán:* FE dùng Web Locks `nep-pay-<orderId>`; server dùng giao dịch kèm điều kiện `status <> 'PAID'` (khóa lạc quan theo version) cộng `Idempotency-Key`, phiên thua nhận 409.
  - *Đặt bàn:* FE dùng Web Locks `nep-booking-<ngày>`; server dùng ràng buộc "không trùng khung giờ" cho cùng bàn, phiên thua nhận 409 NO_TABLE hoặc TABLE_TAKEN.
- **BR-03:** chống tạo đơn trùng bằng `Idempotency-Key` (lưu kết quả theo khóa).
- **BR-09:** ghi nhật ký người thực hiện và thời điểm cho: tạo đơn, đổi trạng thái, hủy, áp giảm giá, sửa giá, thanh toán, nhân sự, cấu hình.

## 18c. Thời gian thực

Hiện tại: `mockStore.set(key)` gọi `publish(key)`, phát qua **BroadcastChannel `nep-mock`** (giữa các tab cùng máy) và sự kiện `storage`. Màn hình đăng ký bằng `useLive(fn, keys)` để tải lại dữ liệu.

| Khóa (sự kiện) | Ai nghe | Dùng cho |
|---|---|---|
| `orders` | bếp, phục vụ, khách (trang đơn, QR), quản lý, thanh toán | đơn mới, đợt gọi thêm, đổi trạng thái món, hủy, thanh toán (KIT-01, ORD-14, KIT-05/07, TBL-05) |
| `tables` | sơ đồ bàn, QR, tạo đơn | trạng thái bàn, chuyển/gộp, thêm/xóa bàn (TBL-01/02/05) |
| `menu-status`, `menu-dishes`, `menu-combos` | thực đơn khách, QR, bếp, quản lý | hết món, đổi giá, combo (KIT-11, ADM-11) |
| `notifications` | phục vụ | "… đã sẵn sàng ra món", "Bếp báo hết món", "Quản lý đã hủy toàn bộ đơn" |
| `printer` | bếp | trạng thái máy in |
| `invoices`, `payment-drafts`, `vouchers`, `qr-payments` | thanh toán, hóa đơn | voucher đã áp, kết quả QR |
| `bookings` | đặt bàn (khách, nhân viên) | đặt mới, hủy, nhận bàn, quá hạn |
| `users-v2` | mọi phiên | khóa tài khoản → đăng xuất ngay (ADM-18) |
| `billing-config`, `restaurant-config`, `audit-log` | quản lý | cấu hình, nhật ký |

**Sau này:** dùng **WebSocket** (ví dụ Socket.IO hoặc ws) hoặc **SSE** (`EventSource`, đơn giản hơn vì chỉ cần một chiều server → client). Server phát sự kiện dạng `{ type: 'orders.updated', id }`, chia theo phòng: `kitchen`, `server`, `table:<id>` (khách QR chỉ nhận sự kiện của bàn mình — BR-17), `user:<id>`. Phía FE chỉ cần đổi phần thân `subscribe` thành nghe kênh mới và gọi lại `cb(key)`; `useLive` giữ nguyên. Yêu cầu ≤3 giây (TC-KIT-01, ORD-14) vẫn kiểm được bằng Playwright.

## 18d. Những việc FE đang tự làm, lẽ ra thuộc backend

- **Kiểm tra quyền:** hiện ở cả route FE (`RequireRole`) lẫn hàm `src/api`. Khi có backend, server phải kiểm mọi request (BR-06); FE chỉ ẩn nút.
- **Phiên đăng nhập:** token giả trong localStorage, hết hạn 30 phút tính ở FE, khóa tài khoản phát hiện qua sự kiện. Server cần cấp token thật (JWT hoặc phiên), băm mật khẩu, thu hồi phiên khi khóa.
- **Sinh mã:** đơn (#…, NEP-M-…, NEP-T-…), hóa đơn HDyyyyMMdd-nnnn (dùng chuỗi tăng trong ngày, phải duy nhất), đặt bàn DBnnn, mã QR bàn QR-BAN-nn, mã tham chiếu QR. Server phải sinh mã trong giao dịch để không trùng.
- **Giờ hiện tại:** `clock.now()` là mốc cố định; phải lấy giờ server.
- **QR thanh toán:** sinh nội dung QR và hết hạn 5 phút ở FE; kết quả giao dịch là nút giả lập. Server phải tạo giao dịch, đếm hạn, nhận webhook từ cổng thanh toán.
- **Tính hóa đơn, kiểm voucher, trừ lượt, tính tiền thừa:** FE tính để hiện; server phải tính lại và là nguồn đúng duy nhất.
- **Quá hạn đặt bàn (BR-18):** FE chuyển EXPIRED khi đọc danh sách; server nên chạy tác vụ định kỳ.
- **Khóa đồng thời:** Web Locks chỉ có tác dụng trong cùng một trình duyệt; server phải khóa thật (mục 18b).
- **Nhật ký thao tác, hao hụt, thông báo bếp/phục vụ:** FE tự ghi; server phải ghi trong cùng giao dịch với thao tác.
- **Thời gian thực:** BroadcastChannel chỉ trong một trình duyệt; cần WebSocket hoặc SSE (mục 18c).
- **Máy in bếp:** trạng thái máy in đang giả lập; cần dịch vụ in thật (hoặc in từ trình duyệt bằng CSS 80mm như hiện tại).
- **OTP quên mật khẩu:** đang hiện ở màn mô phỏng (`peekDemoOtp`); cần gửi email thật.
- **Lưu trữ:** toàn bộ dữ liệu nằm trong localStorage (`nep.mock.*`); cần cơ sở dữ liệu.
