# Đối chiếu API: đặc tả ↔ backend v4 ↔ web (21/11/2026)

**Nguồn đối chiếu:**
- Đặc tả: `SEP_Nhom03_SoftwareRequirementsOverview_ver1.1.docx`, gồm 42 mã chức năng AUTH, MENU, BOOK, ORDER, KITCHEN, SERVE, ADMIN, ma trận phân quyền mục 1.4.2, quy tắc BR-01 đến BR-19.
- Kiểm thử: `SEP-Nhom03-TestCase-v1.1.xlsx`, 139 ca.
- Route backend: đọc từ `backend-nhom/backend/src/app.js` và `modules/*/*.routes.js`, tổng **101 route**.
- Hàm web: đọc từ `web/src/api/real/*.js` và `web/src/api/*.js`.

Bảng được lập bằng cách đọc mã nguồn. **Chưa chạy với DB thật**, vì máy FE không có PostgreSQL.

**Trạng thái:**
- **ĐỦ**: backend có route, web đã nối.
- **WEB CHƯA NỐI**: backend có route, web chưa gọi.
- **BACKEND THIẾU**: web cần nhưng backend chưa có route hoặc chặn quyền.
- **CẢ HAI THIẾU**.
- **KHÔNG BẮT BUỘC**: kèm lý do theo đặc tả.

## Tóm tắt

| Trạng thái | Số chức năng |
|---|---|
| ĐỦ | 43 |
| WEB CHƯA NỐI | 0 |
| BACKEND THIẾU | 11 |
| CẢ HAI THIẾU | 0 |
| KHÔNG BẮT BUỘC | 6 |

## 1. Bảng đối chiếu theo chức năng

| # | Chức năng (mã) | Route backend | Hàm web (`api/real`) | Màn hình web | Trạng thái |
|---|---|---|---|---|---|
| 1 | Đăng ký OTP (AUTH-01) | `POST /auth/register/otp`, `POST /auth/register` | `auth.requestRegisterOtp`, `auth.register` | Đăng ký | ĐỦ (mã OTP xem ở `otp_demo`) |
| 2 | Đăng nhập (AUTH-02) | `POST /auth/login`, `POST /auth/refresh` | `auth.login`, `http.refreshTokens` | Đăng nhập | ĐỦ |
| 3 | Đăng xuất (AUTH-03) | `POST /auth/logout` | `auth.logout` | Mọi trang | ĐỦ |
| 4 | Đổi mật khẩu (AUTH-04) | `POST /auth/change-password` | `auth.changePassword` | Tài khoản | ĐỦ |
| 5 | Quên mật khẩu (AUTH-05) | `POST /auth/forgot-password/otp`, `POST /auth/reset-password` | `auth.requestResetOtp`, `auth.resetPassword` | Quên mật khẩu | ĐỦ |
| 6 | Hồ sơ cá nhân (thêm ngoài mã) | `GET`/`PATCH /auth/me` | `auth.me`, `auth.updateProfile` | Hồ sơ | ĐỦ (mới nối) |
| 7 | Xem thực đơn (MENU-01) | `GET /menu` | `menu.fetchMenu` | Thực đơn | ĐỦ |
| 8 | Chi tiết món (MENU-02) | `GET /menu/:id` | `menu.fetchDish` | Chi tiết món | ĐỦ |
| 9 | Combo, set menu (MENU-03) | `GET /menu` (danh mục "Combo"), `GET /menu/combos` | `menu.fetchMenu`, `menu.fetchSetMenus` | Thực đơn, Trang chủ | ĐỦ (set menu trang chủ mới nối) |
| 10 | Đặt bàn online (BOOK-01) | `POST /bookings` | `bookings.createBooking` | Đặt bàn (khách), Đặt bàn (nhân viên) | ĐỦ (mới nối) |
| 11 | Hủy, đổi lịch (BOOK-02) | `POST /bookings/:id/cancel`, `PATCH /bookings/:id`, `GET /bookings/mine` | `bookings.cancelBooking`, `updateBooking`, `listMine` | Đặt bàn của tôi | ĐỦ (mới nối) |
| 12 | Bàn trống theo giờ (BOOK-03) | `GET /bookings/availability` | `bookings.getAvailableTables` | Đặt bàn, Kiểm tra bàn trống | ĐỦ (mới nối) |
| 13 | Giỏ order (ORDER-01) | không cần API | `cart.js` | Giỏ | ĐỦ (xử lý ở trình duyệt) |
| 14 | Đặt món tại bàn hoặc qua QR (ORDER-02) | `GET /public/qr/:token`, `POST /orders` (table token, `X-Customer-Token`) | `tables.getTableByQr`, `orders.placeTableOrder` | QR, Đặt món | ĐỦ |
| 15 | Đặt món mang đi (ORDER-03) | `POST /orders` | `orders.placeCustomerTakeaway` | Đặt món | ĐỦ (giờ lấy ghi trong `ghi_chu`, xem B9) |
| 16 | Theo dõi món (ORDER-04) | `GET /orders/mine`, `GET /orders/:id`, `GET /public/table-session/order` | `orders.listMyOrders`, `getMyOrder`, `getTableSessionOrder` | Đơn của tôi, Trang QR | ĐỦ (cập nhật tức thì cho khách QR: xem B10) |
| 17 | Nhận order mới (KITCHEN-01) | `GET /kitchen/tickets`, socket `kitchen:newTicket` | `kitchen.getTickets` | Đơn vào bếp | ĐỦ |
| 18 | Chi tiết order (KITCHEN-02) | `GET /kitchen/tickets` (`danh_sach_mon`) | `toKitchenTickets` | Thẻ phiếu | ĐỦ |
| 19 | Cập nhật trạng thái món (KITCHEN-03) | `PATCH /kitchen/items/:itemId/status {status}` | `kitchen.setItemStatus`, `startTicket`, `markTicketReady` | Đơn vào bếp, Món đang làm | ĐỦ |
| 20 | Đồng bộ trạng thái (KITCHEN-04) | socket `item:ready`, `item:served`, `order:created`, `table:changed`, `payment:completed`, `table:freed` | `socket.SOCKET_EVENT_KEYS` | Mọi màn nhân viên | ĐỦ |
| 21 | In phiếu bếp (KITCHEN-05) | không cần API | `printTicket` (in ở trình duyệt, khổ 80 mm) | Đơn vào bếp | ĐỦ |
| 22 | Báo hết món (KITCHEN-06) | `PATCH /menu/items/:id/status` (DAU_BEP) | `kitchen.setDishStatus` | Bếp | ĐỦ (thông báo Phục vụ: xem B11) |
| 23 | Đặt bàn, đặt món tại chỗ (SERVE-01) | `POST /orders` (nhân viên), `POST /bookings`, `POST /bookings/:id/check-in` | `orders.placeTableOrder`, `bookings.createBooking`, `bookings.checkIn` | Quản lý đơn món, Đặt bàn | ĐỦ |
| 24 | Xác nhận đã phục vụ (SERVE-02) | `PATCH /orders/items/:itemId/serve` | `orders.serveItem` | Quản lý đơn món, Tiến độ bếp | ĐỦ (báo khách tức thì: xem B10) |
| 25 | Chuyển bàn, gộp bàn (SERVE-03) | `POST /transfer-order`, `POST /merge-orders` | `tables.transferTable`, `mergeTables` | Sơ đồ bàn | ĐỦ |
| 26 | Kiểm tra bàn trống (SERVE-04, phần 1) | `GET /bookings/availability` | `bookings.getAvailableTables` | Kiểm tra bàn trống | ĐỦ (mới nối) |
| 27 | Sơ đồ bàn (ADMIN-01) | `GET /tables/map`, `GET /tables` | `tables.getTableMap` | Sơ đồ bàn | ĐỦ |
| 28 | Theo dõi order (ADMIN-02) | `GET /orders` | `orders.listOrders` | Quản lý đơn | ĐỦ |
| 29 | Thanh toán, voucher, hóa đơn (ADMIN-03) | `POST /orders/:id/payments`, `PATCH /payments/:id/confirm`, `POST`/`DELETE /orders/:id/coupons`, `GET /invoices`, `GET /invoices/:id`, `POST /invoices/:id/print`, `POST /public/table-session/pay-qr` | `payments.*`, `listInvoices`, `getInvoice`, `markInvoicePrinted` | Thanh toán, Hóa đơn | ĐỦ (lịch sử hóa đơn, xem lại, ghi nhận in: mới nối; QR do nhân viên tạo: xem B2) |
| 30 | Cập nhật trạng thái bàn (ADMIN-04) | `PATCH /tables/:id/status` | `tables.setTableStatus` | Sơ đồ bàn | ĐỦ (theo luật backend; các bước khác tự động) |
| 31 | Dashboard, báo cáo (ADMIN-05) | `GET /reports/dashboard`, `/reports/revenue?group=`, `/reports/summary`, `/reports/best-selling`, `/reports/kitchen-performance`, `/reports/revenue/export` | `manager.getDashboard`, `getReport`, `exportRevenueExcel` | Báo cáo | ĐỦ (tuần/tháng, số đơn hoàn tất/hủy, xuất Excel: mới nối) |
| 32 | Thực đơn, giá, combo (ADMIN-06) | `/menu/admin/*`, `POST`/`PATCH /menu/items`, `PATCH /menu/items/:id/status`, `POST`/`PATCH /menu/combos(/:id)`, `POST`/`PATCH /menu/categories(/:id)`, `PATCH /menu/items/:id/image` | `menuAdmin.*` | Thực đơn (Quản lý) | ĐỦ (sửa combo kèm thành phần, thêm/sửa/ẩn danh mục, tải ảnh: mới nối) |
| 33 | Quản lý nhân viên (ADMIN-07) | `GET`/`POST /auth/employees`, `PATCH /auth/employees/:id`, `POST /auth/employees/:id/lock`, `/unlock` | `manager.getEmployees`, `createEmployee`, `updateEmployee`, `setEmployeeLocked` | Nhân sự | ĐỦ (sửa, khóa, mở khóa: mới nối) |
| 34 | Cấu hình, thời gian bếp (ADMIN-08, phần 1) | `GET /settings`, `PATCH /settings/:khoa`, `GET /settings/public` | `manager.getSettings`, `updateSetting` | Cấu hình hệ thống | ĐỦ (thông tin nhà hàng/chi nhánh: xem B5) |
| 35 | Cấu hình sơ đồ bàn (ADMIN-09, phần bàn) | `POST /tables`, `PATCH /tables/:id`, `DELETE /tables/:id`, `POST /tables/:id/qr`, `GET /areas` | `tables.createTable`, `updateTable`, `deleteTable`, `regenerateQr`, `bookings.listAreas` | Quản lý bàn | ĐỦ (mới nối; khu vực: xem B6) |
| 36 | Hủy món, hủy đơn (ADMIN-10) | `POST /orders/items/:itemId/cancel`, `POST /orders/:id/cancel` | `orders.cancelItem`, `cancelOrder` | Quản lý đơn | ĐỦ (sửa số lượng: xem B7) |
| 37 | Voucher, phí dịch vụ, VAT (ADMIN-11) | `GET`/`POST /promotions`, `PATCH /promotions/:id`, `PATCH /promotions/:id/status`, `PATCH /settings/PHI_DICH_VU_PHAN_TRAM`, `/settings/VAT_PHAN_TRAM` | `manager.*Promotion*`, `getBillingConfig`, `updateBillingConfig` | Voucher, Cấu hình | ĐỦ (sửa voucher, biểu mẫu phí/VAT: mới nối) |
| 38 | Quản lý khách hàng (thêm) | `GET /customers`, `POST /customers/:id/lock`, `/unlock` | `customers.listCustomers`, `setLocked` | Khách hàng | ĐỦ |
| 39 | Thông báo (thêm) | `GET /notifications`, `POST /notifications/:id/read`, `/read-all` | `notifications.*` | Chuông | ĐỦ |
| 40 | Nhật ký (thêm, BR-09) | `GET /audit-logs` | `manager.getAuditLog` | Nhật ký | ĐỦ |
| 41 | Lịch sử chế biến (thêm) | `GET /kitchen/history` | `kitchen.getHistory` | Lịch sử chế biến | ĐỦ |
| 42 | Tiến độ bếp của Phục vụ (thêm) | `GET /kitchen/tickets` (PHUC_VU) | `kitchen.getTickets` | Tiến độ bếp | ĐỦ |
| 43 | Trang chủ Quản lý, Phục vụ, Khách | ghép từ `/reports/dashboard`, `/tables/map`, `/orders`, `/invoices`, `/bookings`, `/kitchen/tickets`, `/orders/mine`, `/settings/public` | `home.getManagerHome`, `getServerHome`, `getCustomerHome` | Trang chủ 3 vai trò | ĐỦ (mới nối; trước đây hiện dữ liệu mô phỏng cố định) |
| B1 | Tra cứu mã khuyến mãi cho Phục vụ (SERVE-04, phần 2) | `GET /promotions` chỉ QUAN_LY | `payments.getVouchers` | Thanh toán › Voucher | **BACKEND THIẾU** (Phục vụ nhận 403) |
| B2 | Thanh toán QR do nhân viên tạo (ADMIN-03: "Tiền mặt hoặc QR") | không có (chỉ có `pay-qr` cho table token) | chặn "Thanh toán QR" | Thanh toán | **BACKEND THIẾU** |
| B3 | Khách tự thanh toán đơn mang đi (ma trận 1.4.2: "chỉ thanh toán QR đơn của mình"; ĐX-4) | không có | chỉ kiểm thẻ tượng trưng | Đơn của tôi | **BACKEND THIẾU** |
| B4 | Khách xem hóa đơn của mình | `GET /invoices*` không cho KHACH | `payments.getInvoice` (403) | Hóa đơn (khách) | **BACKEND THIẾU** |
| B5 | Thông tin nhà hàng, chi nhánh, giờ mở cửa dạng biểu mẫu (ADMIN-08, phần 2) | không có `PATCH` cho `chi_nhanh` / `nha_hang` | chặn `getRestaurantConfig` | Cấu hình nhà hàng | **BACKEND THIẾU** |
| B6 | Thêm, sửa khu vực (ADMIN-09, phần khu vực) | chỉ `GET /areas` | không có | Quản lý bàn | **BACKEND THIẾU** |
| B7 | Sửa số lượng món trong đơn | không có (chỉ hủy món) | chặn `updateItemQty` | Sửa đơn | **BACKEND THIẾU** |
| B8 | Gọi thêm món cho đơn mang đi | không có | chặn `addItems` (mang đi) | Sửa đơn | **BACKEND THIẾU** |
| B9 | Giờ hẹn lấy món mang đi lưu riêng (BR-04; ĐX-1) | không có cột / trường | ghi vào `ghi_chu` | Đặt món | **BACKEND THIẾU** |
| B10 | Khách tại bàn nhận cập nhật món tức thì (ORDER-04, SERVE-02 "thông báo khách"; ĐX-6) | socket không nhận table token | trang QR tự tải lại | Trang QR | **BACKEND THIẾU** |
| B11 | Báo Phục vụ khi bếp báo hết món (KITCHEN-06) | không ghi `thong_bao`, không phát socket khi đổi `trang_thai_phuc_vu` | chỉ báo trong trình duyệt của bếp | Phục vụ | **BACKEND THIẾU** |
| K1 | Tồn kho theo số lượng (ĐX-8) | không có | — | — | KHÔNG BẮT BUỘC (BR-11 chỉ yêu cầu báo "Hết món") |
| K2 | Khách quét QR để tự nhận chỗ (ĐX-9) | không có | — | — | KHÔNG BẮT BUỘC (BR-18: nhân viên nhận bàn) |
| K3 | Gửi OTP thật qua email / SMS | chỉ trả `otp_demo` | "Hộp thư mô phỏng" | Đăng ký, Quên mật khẩu | KHÔNG BẮT BUỘC (đồ án; BR-16 chỉ quy định hiệu lực 10 phút, dùng một lần) |
| K4 | Quản lý đặt lại mật khẩu nhân viên | `POST /auth/employees/:id/reset-password` | chưa có màn | — | KHÔNG BẮT BUỘC (đặc tả không có; nhân viên dùng AUTH-05) |
| K5 | Khách gọi nhân viên qua QR | `POST /public/table-session/call-staff` | chưa có nút | — | KHÔNG BẮT BUỘC (đặc tả chỉ "hướng dẫn gọi nhân viên") |
| K6 | Vai trò Thu ngân | có trong DB | coi như Phục vụ | — | KHÔNG BẮT BUỘC (đặc tả chỉ có 4 vai trò), xem mục 2c |

## 2. Kiểm tra thêm

### a) Route backend mà web không gọi (10/101, so bằng script đọc mã)
- `GET /auth/employees/:id`, `GET /promotions/:id`, `GET /customers/:id`: web dùng danh sách, không cần xem từng mục.
- `GET /menu/categories`: web lấy danh mục từ chính `GET /menu`.
- `GET /menu/stations`: web chưa có chọn trạm cho món.
- `DELETE /menu/items/:id`, `DELETE /menu/combos/:id`: web ngừng bán bằng `PATCH …/status {AN}`, tác dụng như nhau.
- `POST /public/table-session/call-staff` (K5), `POST /public/table-session/request-payment`: web dùng `pay-qr` thay cho việc báo thanh toán.
- `POST /auth/employees/:id/reset-password` (K4).

### b) Màn hình có giao diện nhưng không gọi API thật (ở chế độ thật)
Trước đợt này có: 3 trang chủ (Quản lý, Phục vụ, Khách), set menu ở trang chủ công khai, tab "Hóa đơn" ở màn Thanh toán (trống), và báo cáo tuần/tháng (chỉ theo ngày). **Tất cả đã nối trong đợt này.**

Còn lại chỉ là các chỗ chặn có thông báo rõ, do backend thiếu (B2, B5, B7, B8) hoặc chỉ có ở mô phỏng (ảnh và danh mục cố định trong mô phỏng).

### c) Vai trò bị 403 ở màn hình mà web cho vào
Tài khoản `thungan01` (`THU_NGAN`) được web coi là Phục vụ, nên vào được các màn Phục vụ. Nhưng backend chặn vai trò này ở:
- `GET /orders`
- `GET /tables/map`, `GET /tables`
- `GET /kitchen/tickets`
- `/bookings`
- `PATCH /orders/items/:id/serve`
- `POST /orders/:id/confirm`

Backend chỉ cho Thu ngân dùng thanh toán, hóa đơn và voucher áp vào đơn. Web hiện đúng thông điệp 403 và không lách quyền. Hướng xử lý: không dùng `thungan01` khi demo (đặc tả chỉ có 4 vai trò).

Phục vụ nhận 403 ở `GET /promotions` (B1).

### d) Socket
- **Backend phát:**
  - `kitchen:newTicket` (cho ROLE_DAU_BEP);
  - `item:ready` (ROLE_PHUC_VU);
  - `item:served`, `payment:completed`, `table:freed`, `order:created`, `table:changed` (ROLE_PHUC_VU, ROLE_QUAN_LY, có sự kiện gửi cả ROLE_THU_NGAN).
- **Web nghe:** đủ cả 7 sự kiện (`web/src/api/real/socket.js`), và có toast theo vai trò.
- Backend **không** có socket cho thông báo mới (`thong_bao`). Web kiểm lại chuông mỗi 30 giây và tải lại ngay khi có sự kiện liên quan.

### e) Swagger
`backend-nhom/backend/swagger-output.json` chỉ có **43 thao tác** trên 39 đường dẫn, trong khi mã nguồn có **101 route**. Swagger chưa có các phần sau, nên **swagger đã lỗi thời**, cần chạy lại `swagger.js`:
- `/customers`
- `/kitchen/history`
- `/bookings`
- `/invoices`
- phần lớn `/menu/admin`
- `/reports/revenue`, `/reports/summary`, `/reports/revenue/export`

## 3. Đối chiếu backend v5 (áp ngày 21/11/2026, theo `claude/backend-v5/.../API-BO-SUNG-V5.md` và mã `backend-nhom/backend/src` v5)

Mục 2c phía trên là tình trạng v4. Từ v5, `THU_NGAN` được ĐỌC (xem dòng "Thu ngân" bên dưới).

| Chức năng v5 | Backend v5 (route, mã lỗi, file) | Web | Kết quả |
|---|---|---|---|
| Nhận bàn bằng QR | `POST /public/table-session/claim`, table token (`table.routes.js:26`, `table.service.js` `claimTable`). 200 `{ma_ban, ten_ban, thoi_gian_nhan_cho, da_nhan, giu_cho_phut}`. 409 `TABLE_OCCUPIED` / `TABLE_RESERVED` / `TABLE_CLEANING`, 403 `TABLE_UNAVAILABLE` | `api/real/tables.js` `claimTable`; `pages/qr/QrLayout.jsx`: nút "Nhận bàn", báo giữ `giu_cho_phut` phút, 409/403 báo rõ và gợi ý gọi nhân viên, không mở thực đơn | Đã sửa (mới) |
| Phản hồi QR không có trạng thái bàn | `GET /public/qr/:token` chỉ trả `table_token, ma_ban, ten_ban, existing_order_id` | Web coi bàn chưa có đơn và chưa nhận là Trống, nên hiện nút "Nhận bàn". Bàn đặt trước hoặc đang dọn thì claim trả 409 và web báo đúng lý do | Đã khớp |
| Tồn kho | `GET /menu` có `so_luong_ton` (null = không giới hạn), `con_ban`. `PATCH /menu/items/:id {so_luong_ton}` (zod `int ≥ 0 | null`) | `adapters.js` `toStock`; nhãn "Còn X phần" khi 1–5 (`showStockLabel`); 0 = Hết món, khóa nút; giỏ không vượt tồn (`cart.js`); ô "Số phần còn lại" (`ManagerMenuPage.jsx`, `menuAdmin.js` gửi `so_luong_ton`) | Đã sửa (mới) |
| Đặt món vượt tồn hoặc món hết | `pg-error-map.js`: NE002 → 409 `OUT_OF_STOCK`, NE001 → 409 `DISH_UNAVAILABLE` (trước v5 là 400 `BUSINESS_RULE_VIOLATION`), `details {ma_mon_an, con_lai}` | `api/real/orders.js` `stockError`: "Món X chỉ còn N phần" / "Món X đã hết", làm mới thực đơn, giữ giỏ. Tên món lấy từ thực đơn, chưa có thì lấy trong câu báo backend | Đã sửa |
| Khách check-in QR | `POST /bookings/check-in-qr {ma_xac_thuc_qr}` (`booking.routes.js:32`). 200 lượt đặt + `da_nhan_truoc_do`; 404 `QR_INVALID`, 404 `NO_BOOKING_FOR_TABLE`, 400 `TOO_EARLY_TO_CHECK_IN`, 401 | `api/real/bookings.js` `checkInByQr`; "Đặt bàn của tôi" có nút "Nhận bàn bằng QR". Mã QR giữ nguyên chữ hoa/thường (`qrTokenOf`) | Đã sửa (mới) |
| Thu ngân chỉ đọc | `THU_NGAN` được GET `/orders`, `/orders/:id`, `/tables/map`, `/tables`, `/tables/:id`, `/areas`, `/bookings`, `/kitchen/tickets`; ghi vẫn 403 | `auth/readOnly.js`; ẩn nút đổi trạng thái/chuyển/gộp bàn, gửi bếp, gọi thêm món, đã phục vụ, hủy món, tạo đơn, tạo/nhận/hủy đặt bàn. Thanh toán giữ nguyên | Đã sửa |
| Màn bếp giữ phiếu xong | `GET /kitchen/tickets` trả thêm phiếu `HOAN_THANH` còn món `DA_XONG` | `adapters.js` `toKitchenTickets`: phiếu còn món chưa phục vụ thì ở cột "Sẵn sàng ra món"; hết món chưa phục vụ thì bỏ. "Bếp chưa có phiếu" chỉ khi danh sách rỗng | Đã sửa |
| Body cập nhật món bếp | `{"status": "DANG_NAU" \| "DA_XONG"}` | `api/real/kitchen.js` gửi `status` (kèm `trang_thai` cùng giá trị) từ trước | Đã khớp |

**Chưa chạy với backend v5 thật:** máy này không có PostgreSQL cục bộ, nên mọi dòng trên chỉ được kiểm bằng fetch giả (Vitest `src/api/real/round7.test.jsx`) và `page.route` (Playwright `e2e/real-backend.spec.js`). Các test đó dùng đúng tên trường theo `API-BO-SUNG-V5.md`.

## 4. Sửa sau lần chạy thật final6 + backend v5 (F8–F10, gói final7)

| Mã | Lỗi khi chạy thật (`claude/BAO-CAO-KIEM-THU-FINAL6.md`) | Đã sửa |
|---|---|---|
| F8 | Thẻ bàn, ô thống kê, nhãn đọc màn hình, hộp đổi trạng thái/chuyển/gộp/xóa bàn, ngăn chi tiết, đơn, phiếu in, toast socket hiện `ma_ban` nội bộ (Bàn 08 hiện "2") | Hiện **số bàn** lấy từ `ten_ban` (`utils/tableCode.js`: `tableNo`, `orderTableNo`). `t.id` chỉ dùng cho thao tác nội bộ (`data-table-id`, gọi API). Toast socket (payload chỉ có `ma_ban`) tra tên bàn đã tải ở sơ đồ (`rememberTableNames`); chưa biết tên thì không ghi số bàn. Mock không đổi (id = số bàn). |
| F9 | Thu ngân thấy nhãn "Nhân viên phục vụ" | `roleLabelOf(user)` (`auth/roles.js`) ghi "Thu ngân" ở menu tài khoản, trang Hồ sơ; `PageHeader` đổi nhãn nhỏ "Nhân viên phục vụ · …" thành "Thu ngân · …" |
| F10 | Ô "Số bàn" ghi "ví dụ A07" trong khi dữ liệu mẫu thật là "Bàn 01" … | Chế độ thật: ví dụ "05", gợi ý "Nhập 05 sẽ lưu thành “Bàn 05”", câu báo lỗi định dạng "ví dụ 05". Mô phỏng giữ "A07" (dữ liệu mẫu A01–B06). |

Test: `src/api/real/round8.test.jsx` (bàn id="2", tên "Bàn 08" phải hiện "08").

## 5. Đối chiếu backend v6 (8 ý kiến tester, gói final8; hợp đồng `backend-nhom/API-BO-SUNG-V6.md`)

| Ý | API v6 | Web (thật / mô phỏng) | Kết quả |
|---|---|---|---|
| 1. Đăng ký trùng SĐT | `POST /auth/register/otp` và `POST /auth/register` nhận `so_dien_thoai`; 409 `DUPLICATE_DATA` với `details.field` | `api/real/auth.js`: gửi `so_dien_thoai` ở cả hai bước, bỏ `PATCH /auth/me`; lỗi hiện dưới đúng ô (`RegisterPage.jsx`). Mô phỏng chặn trùng SĐT (`api/auth.js`) | Đã sửa |
| 2. Xóa món | (giỏ ở web) + hủy món chờ (mục 4) | Nút "Xóa khỏi giỏ" trên thực đơn khách (`DishCard`, `MenuPage`) và thực đơn QR (`QrMenuPage`); nút "Xóa" có chữ trong giỏ | Đã sửa |
| 3. Thanh toán QR | `POST /public/table-session/pay-qr`, `GET /public/table-session/payments/:id` (`con_lai_giay`), `POST /public/table-session/request-payment` | `pages/payments/TableQrPayment.jsx` (QR, số tiền, nội dung CK, đếm ngược, trạng thái, "Gọi nhân viên thanh toán"); đơn mang đi: "Thanh toán tại quầy". Bỏ "thanh toán thẻ" phía khách. Mô phỏng: `startTableQrPayment`, `getTableQrPayment`, `callStaffToPay` | Đã sửa |
| 4. Khách hủy món/đơn | `POST /orders/items/:itemId/cancel`, `POST /orders/:id/cancel` (Table Token hoặc token khách); 409 `ITEM_NOT_PENDING` / `ORDER_NOT_PENDING` | `api/guestOrders.js`, `api/real/guestOrders.js`, `pages/orders/GuestOrderActions.jsx` ở `QrOrderPage` và `OrderDetailPage` | Đã sửa |
| 5. Khách sửa/thêm món | `PATCH /orders/items/:itemId {so_luong}`, `POST /orders/:id/items`; 409 `OUT_OF_STOCK` / `DISH_UNAVAILABLE` | Nút −/+ trên món còn chờ; "Gọi thêm món" ở chi tiết đơn khách; lỗi tồn kho dùng `stockError` | Đã sửa |
| 6. Sơ đồ bàn theo khung giờ | `GET /bookings/table-slots?thoi_gian_hen&so_nguoi` (`+` gửi `%2B`) | `pages/bookings/TableSlotMap.jsx` ở `BookingPage` (khách chọn bàn Trống, bàn khác mờ) và `StaffBookingsPage` (tên, SĐT, trạng thái). Menu đặt bàn không còn ẩn ở chế độ thật | Đã sửa |
| 7. Phục vụ mở bàn | `POST /tables/:id/open {so_khach}`; 409 `TABLE_HAS_OPEN_ORDER` / `TABLE_RESERVED` / `TABLE_UNAVAILABLE` / `TABLE_CLEANING` | Nút "Mở bàn" + `OpenTableDialog`; `api/staffTables.js` (thật: open -> `POST /orders/:id/items` -> `POST /orders/:id/confirm`). Gọi thêm món của nhân viên chuyển sang `POST /orders/:id/items` | Đã sửa |
| 8. QR bàn cho phục vụ | `ma_xac_thuc_qr` ở `/tables`, `/tables/:id`, `/tables/map` cho PHUC_VU | Thẻ QR trong ngăn chi tiết bàn hiện cho phục vụ (không cho thu ngân); chỉ Quản lý có "Đổi mã QR". "Đặt món hộ khách" (`OrderFormPage`, `?ban=`) | Đã sửa |

**Chưa chạy với backend v6 thật** (máy không có PostgreSQL): kiểm bằng fetch giả trong `src/api/real/round9.test.jsx` (18 test) và Playwright mô phỏng `e2e/final8.spec.js` (6 test).
Chưa có ở backend: khách mang đi tự trả bằng QR (thu tại quầy), khách sửa ghi chú món (hủy rồi gọi lại).

## 6. Backend v6.1 và F11–F13 (gói final9)

| Mục | Backend v6.1 | Web | Kết quả |
|---|---|---|---|
| F12 gọi thêm món sau khi đã gửi bếp | `POST /orders/:id/confirm` gọi được nhiều lần; mỗi lần tạo phiếu cho món `CHO_NAU` chưa có phiếu (`so_phieu` có thể = 0); đơn đã kết thúc: 409 `ORDER_ENDED` | `api/real/kitchen.js` `addItems`: `POST /orders/:id/items` rồi `confirmOrder`; lỗi gửi bếp -> `KITCHEN_SEND_FAILED` (báo lỗi thật). `api/real/staffTables.js` `orderForTable` cũng vậy. `OrderEditorPage`: nút "Gửi bếp" hiện với mọi đơn còn mở có món chờ bếp (không chỉ `MOI_TAO`); toast "bếp đã nhận phiếu" chỉ khi gửi bếp thành công, `so_phieu = 0` -> "không có món mới cần gửi bếp" (`utils/kitchenSend.js`) | Đã sửa |
| F12 phía khách | `confirm` chỉ cho PHUC_VU, QUAN_LY; v6.1 báo nhân viên khi khách QR gọi thêm | Khách (QR / đăng nhập) gọi thêm món KHÔNG tự gửi bếp được: trang QR nay ghi "Nhân viên xác nhận xong là món chuyển xuống bếp" thay cho "Bếp đã nhận món" (chế độ thật) | Đã sửa |
| F11 nhãn đợt | Backend không lưu đợt/nguồn gọi theo món | Đơn thật: một đợt "Đợt 1", nguồn `BACKEND` (không ghi nhầm "Nhân viên gọi"); trang khách ghi "Khách gọi"; không còn "đợt null" | Đã sửa |
| F13 ngày đặt bàn | — | `BookingPage`: mặc định ngày mai theo đồng hồ (`tomorrowKey`, thật = giờ máy); họ tên, SĐT điền sẵn khi đã đăng nhập | Đã sửa |

**Chưa chạy với backend v6.1 thật** trên máy này: kiểm bằng `src/api/real/round10.test.jsx` (10 test) và `e2e/real-backend.spec.js` [ORD-11].

## 7. Backend v6.2 (gói final10)

| Mục | Backend v6.2 | Web | Kết quả |
|---|---|---|---|
| F14 SĐT đặt bàn | `POST /auth/login` trả `user.email`, `user.so_dien_thoai` (`GET /auth/me` có từ trước) | `toUser` đọc `phone`, `email`; phiên khôi phục khi tải lại trang mà thiếu SĐT/email -> `GET /auth/me` một lần (`auth/AuthProvider.jsx`, `api/auth.js fetchMe`); `BookingPage` điền sẵn | Đã sửa |
| BR-12 | Phục vụ hủy món/đơn đã vào bếp -> `403 BR12_MANAGER_ONLY`; Quản lý hủy mọi trạng thái | `OrderEditorPage` (thật): Phục vụ chỉ có "Hủy món" cho món chờ bếp, "Hủy toàn bộ đơn" chỉ khi mọi món còn chờ, chú thích `br12-note`. `real/kitchen.js cancelWholeOrder` để backend quyết định (thu ngân vẫn bị chặn). Lỗi 403 hiện đúng câu backend | Đã sửa |
| Nút "Gửi bếp" | Mỗi món có `da_gui_bep` | Adapter `sentToKitchen`; nút chỉ hiện khi còn món `CHO_NAU` có `da_gui_bep = false` (backend cũ không có cờ: coi như chưa biết, vẫn hiện); gửi xong đọc lại thì nút mất | Đã sửa |
| Mở bàn 409 | `409 TABLE_HAS_OPEN_ORDER` kèm `details.ma_don_hang`; `TABLE_RESERVED` / `TABLE_UNAVAILABLE` / `TABLE_CLEANING` / `400 CAPACITY_EXCEEDED` | Giữ xử lý cũ (`OpenTableDialog`, `link-open-existing-order`, `link-check-in-booking`); thêm test mô phỏng + thật + Playwright | Đã kiểm |

Test: `src/api/real/round11.test.jsx` (10), `e2e/real-backend.spec.js` [BOOK-15] [ORD-12] [TBL-20]. **Chưa chạy với backend v6.2 thật** trên máy Claude Code.
