# Đối chiếu FE (Nếp) với backend của nhóm

Nguồn: `D:\nha-hang\backend-nhom\backend` (giải nén từ `Restaurant_ordering_kitchen_management-main.zip`, 14/11/2026): `swagger-output.json` và mã trong `src/` (đọc toàn bộ routes, controller, service, repository, middleware, realtime). FE: `web/DOCS/API-HOP-DONG.md`.
Tài liệu **không chứa bí mật** (không có nội dung `.env`).

## Tóm tắt

- **Backend:** Node 24 + Express 4 + `pg` (SQL thuần, nhiều hàm `fn_*` và view `v_*` nằm sẵn trong database) + socket.io + JWT (access 15 phút, refresh 7 ngày qua cookie HttpOnly, **table token** 4 giờ cho khách quét QR).
- **Endpoint:** 40 (swagger khớp 100% với routes), gồm 2 health, 6 auth, 5 menu, 5 bàn/QR, 9 đơn, 2 bếp, 2 thanh toán, 5 báo cáo, 3 khuyến mãi, 2 cấu hình, 1 nhật ký.
- **Logic nghiệp vụ** phần lớn nằm **trong database**: `fn_gui_xuong_bep`, `fn_cap_nhat_trang_thai_mon`, `fn_huy_don_hang`, `fn_chuyen_ban`, `fn_gop_ban`, `fn_ap_dung_ma_giam_gia`, `fn_go_ma_giam_gia`, `fn_tao_thong_bao_vai_tro`, cùng trigger sinh mã đơn `DH-…`, số hóa đơn `HD-…`, tính tiền và kiểm "BR.24". **Zip không có file SQL**, nên không đọc được các quy tắc này; phải xem trực tiếp trên database.
- **Kết quả đối chiếu 96 hàm FE** (các hàm có dòng ở mục a; đếm bằng script trên chính bảng này):

| Mức | Số hàm |
|---|---|
| Khớp (có endpoint tương đương, chỉ khác tên trường) | 12 |
| Khớp một phần (thiếu tham số, thiếu ràng buộc, khác luồng) | 28 |
| Thiếu | 40 |
| Không cần endpoint (mô phỏng, giỏ hàng, trang chủ tĩnh) | 16 |

- **Endpoint backend chưa có hàm FE tương ứng (7):** `POST /auth/refresh`, `POST /orders/:id/confirm` (gửi bếp), `POST /public/table-session/call-staff`, `PATCH /menu/items/:id/image`, `PATCH /payments/:id/confirm` (xác nhận chuyển khoản), `GET /reports/kitchen-performance`, `GET /reports/revenue/export` (Excel).

## Khác biệt chung (áp dụng mọi endpoint)

| Mục | FE hiện tại | Backend | Lớp chuyển đổi cần làm |
|---|---|---|---|
| Tiền tố | `/api/...` (đề xuất) | `/api/v1/...` | biến `VITE_API_BASE=http://localhost:5000/api/v1` |
| Bao gói thành công | trả thẳng dữ liệu | `{ success: true, data }` | lấy `.data` |
| Bao gói lỗi | `ApiError{ status, code, message, details }` | `{ success:false, error:{ code, message, details? } }` + HTTP status | đổi sang `ApiError(status, error.code, error.message, error.details)` |
| Mã lỗi | mã riêng theo nghiệp vụ (`TABLE_BUSY`, `ORDER_UNPAID`, …) | `BAD_REQUEST`, `NOT_FOUND`, `CONFLICT`, `VALIDATION_ERROR` (`details:[{path, message}]`), `ROLE_NOT_ALLOWED`, `INVALID_TOKEN`, `SESSION_REVOKED`, `IDEMPOTENCY_KEY_MISMATCH`, `TABLE_UNAVAILABLE`, `RATE_LIMITED`; lỗi Postgres map qua `pg-error-map` (23505 → DUPLICATE_DATA, 23503 → INVALID_REFERENCE, 23514/P0001 → BUSINESS_RULE_VIOLATION, 40001/40P01 → CONCURRENCY_CONFLICT) | FE đang so `e.code` ở nhiều chỗ: cần bảng ánh xạ mã, hoặc dựa vào HTTP status + `message` |
| Tên trường | tiếng Anh camelCase (`id, code, items, qty, price, status, table`) | tiếng Việt snake_case (`ma_don_hang, ma_mon_an, so_luong, don_gia, trang_thai_don, trang_thai_bep, ma_ban, ten_mon_an, ghi_chu, tong_tien`) | hàm `toOrder()`, `toDish()`, `toTable()` … trong `src/api/adapters/` |
| ID | chuỗi (`o-k041`, `A03`, `m-com-nieu`) | số nguyên tự tăng (`ma_don_hang`, `ma_ban`, `ma_mon_an`); mã hiển thị do trigger sinh (`DH-…`, `HD-…`) | FE phải dùng ID số khi gọi, mã chữ chỉ để hiển thị |
| Trạng thái đơn | `NEW, PREPARING, READY, COMPLETED, PAID, CANCELLED` | `MOI_TAO`, …, `HOAN_TAT`(?), `DA_THANH_TOAN`, `DA_HUY`, `DA_GOP` (mã chỉ thấy một phần; các giá trị giữa nằm trong DB) | bảng ánh xạ; thêm `DA_GOP` (FE đang lưu đơn gộp là `CANCELLED` + `mergedInto`) |
| Trạng thái món | `NEW, COOKING, READY, SERVED, CANCELLED` | `CHO_NAU, DANG_NAU, DA_XONG, DA_PHUC_VU, DA_HUY` | ánh xạ 1-1 |
| Trạng thái món ăn (thực đơn) | `AVAILABLE, SOLD_OUT, HIDDEN` | `CON_BAN, HET_MON, AN` | ánh xạ 1-1 |
| Trạng thái bàn | `EMPTY, RESERVED, SERVING, WAITING_PAYMENT, CLEANING` | trong view `v_so_do_ban` (mã chỉ thấy `BAO_TRI`) | cần đọc DB; FE chưa có trạng thái "Bảo trì" |
| Loại đơn | `DINE_IN, TAKEAWAY` | `TAI_BAN, MANG_DI, GIAO_HANG` | ánh xạ; FE không làm Giao hàng |
| Vai trò | `CUSTOMER, SERVER, KITCHEN, MANAGER` | `PHUC_VU, DAU_BEP, THU_NGAN, QUAN_LY` (+ `KHACH` có trong bảng vai trò nhưng không có luồng) | ánh xạ; **THU_NGAN** chưa có màn ở FE (FE để Phục vụ/Quản lý thu tiền); khách **không đăng nhập**, dùng table token |
| Đăng nhập | `{ identifier, password }` → `{ token, user }` | `{ identifier, mat_khau }` → `{ accessToken, refreshToken, user{ id, ten_dang_nhap, ho_ten, role }, stations }` + cookie refresh | đổi tên trường; thêm gọi `/auth/refresh` khi 401 `INVALID_TOKEN` |
| Thời gian thực | BroadcastChannel theo khóa dữ liệu | socket.io, phòng `ROLE_<vai trò>`, cần access token | xem mục c và d |

## a) Bảng đối chiếu từng hàm

Ký hiệu: ✅ khớp · 🟡 khớp một phần · ❌ THIẾU · ➖ không cần (mô phỏng/hỗ trợ).

### Xác thực (`auth.js`)
| Hàm FE | Backend | | Khác biệt |
|---|---|---|---|
| `login` | POST /api/v1/auth/login | ✅ | body `mat_khau`; lỗi 401 INVALID_CREDENTIALS "Sai tên đăng nhập hoặc mật khẩu", 403 ACCOUNT_LOCKED / ACCOUNT_INACTIVE; **không tự khóa sau 5 lần sai** (chỉ tăng bộ đếm; FE có TC-AUTH-08 khóa 15 phút); rate limit 10 lần/phút → 429 RATE_LIMITED; khách hàng không có tài khoản đăng nhập |
| `logout` | POST /api/v1/auth/logout | ✅ | thu hồi phiên trong DB |
| `register` | — | ❌ | không có đăng ký khách |
| `requestPasswordReset`, `resetPasswordWithOtp` | — | ❌ | không có quên mật khẩu/OTP |
| `changePassword` | POST /api/v1/auth/change-password | 🟡 | body không có schema (tên trường đọc ở controller); không kiểm mật khẩu mạnh, không thu hồi phiên khác |
| `updateProfile` | — | ❌ | chỉ có GET /auth/me |
| `checkSessionNow` | (mọi request: `authenticate` kiểm `phien_dang_nhap.da_thu_hoi`) | 🟡 | khóa tài khoản không thu hồi phiên tự động (không có API khóa) |
| (mới) `refresh` | POST /api/v1/auth/refresh | — | FE cần thêm |
| `peekDemoOtp`, `devFindUser`, `resetMockAccounts` | — | ➖ | |

### Thực đơn (`menu.js`, `admin.js`)
| Hàm FE | Backend | | Khác biệt |
|---|---|---|---|
| `getDishes` | GET /api/v1/menu | 🟡 | trả cả view `v_thuc_don_hien_hanh` (cột chưa biết); **không có lọc/tìm/sắp xếp** ở server → FE lọc phía client |
| `getCategories` | — | ❌ | có thể suy từ `ten_danh_muc` trong menu |
| `getDish` | GET /api/v1/menu/:id | 🟡 | trả cả món `AN` (ẩn) — FE cần chặn |
| `getCombos`, `getSetMenus` | — | ❌ | không có combo/set menu |
| `setDishStatus`, `reportOutOfStock`, `restockDish`, `setDishState` | PATCH /api/v1/menu/items/:id/status `{ status: CON_BAN\|HET_MON\|AN }` (QUAN_LY, DAU_BEP) | ✅ | không thông báo cho phục vụ (FE có KIT-11) |
| `createDish` | POST /api/v1/menu/items | 🟡 | **không validate** (giá âm/thiếu tên không bị chặn ở tầng API — TC-ADM-10), trường `ma_danh_muc, ten_mon_an, don_gia, ma_tram, mo_ta` |
| (mới) upload ảnh | PATCH /api/v1/menu/items/:id/image | 🟡 | lỗi khi thiếu file (xem c) |
| `updateDish` (sửa tên/giá) | — | ❌ | TC-ADM-05, ORD-10 |
| `getAdminDishes` | GET /api/v1/menu (không có món ẩn?) | 🟡 | |
| `createCombo`, `updateCombo` | — | ❌ | |

### Giỏ hàng (`cart.js`)
Backend không có giỏ: ➖ (giữ ở FE như hiện tại).

### Đơn hàng (`orders.js`, `kitchen.js`)
| Hàm FE | Backend | | Khác biệt |
|---|---|---|---|
| `placeTakeawayOrder` | POST /api/v1/orders `{ loai_don:'MANG_DI', ten_nguoi_nhan, so_dien_thoai_nhan, ghi_chu, items[{ma_mon_an, so_luong (≤20), ghi_chu}] }`, header `Idempotency-Key` | 🟡 | **cần token** (nhân viên hoặc table token) → khách online không có tài khoản không đặt được; **không có giờ lấy** (`pickupAt`); số lượng tối đa 20 (FE 99) |
| `placeTableOrder` (QR) | POST /api/v1/orders với table token (server tự gán `ma_ban`, `TAI_BAN`) | 🟡 | đơn mới ở `MOI_TAO`, **chưa vào bếp** cho tới khi nhân viên gọi `/orders/:id/confirm` (FE: vào bếp ngay — TC-KIT-01); gọi thêm món gộp vào đơn mở (get-or-create) và gộp dòng cùng món/ghi chú đang `CHO_NAU` (FE tách "đợt") |
| `placeTableOrder` (nhân viên) | POST /api/v1/orders (access token) | 🟡 | bàn trống có tự chuyển "Đang phục vụ" hay không: do DB |
| (mới) gửi bếp | POST /api/v1/orders/:id/confirm (PHUC_VU, QUAN_LY) | — | FE không có bước này |
| `getTableOrder` (khách QR xem đơn bàn) | — (QR chỉ trả `existing_order_id`; GET /orders/:id cần access token nhân viên) | ❌ | khách **không theo dõi được món** (ORD-14, ORD-15) |
| `getMyOrders`, `getOrder` (khách) | — | ❌ | không có tài khoản khách |
| `getOpenOrders`, `getAllOrders` | GET /api/v1/orders (PHUC_VU, QUAN_LY) | 🟡 | bỏ `DA_HUY`, `DA_GOP`; **không lọc trạng thái, không tìm** (MGMT-01) |
| `getStaffOrder` | GET /api/v1/orders/:id | 🟡 | mọi vai trò đã đăng nhập đều xem được |
| `getKitchenTickets` | GET /api/v1/kitchen/tickets (view `v_man_hinh_bep`) | ✅ | phiếu theo trạm (`fn_gui_xuong_bep` tách phiếu theo trạm chế biến) |
| `startTicket` (nhận phiếu, lưu người làm, chống 2 người cùng nhận) | — (chỉ đổi từng món DANG_NAU) | ❌ | KIT-03/04 |
| `changeItemStatus` | PATCH /api/v1/kitchen/items/:itemId/status `{ status: DANG_NAU\|DA_XONG }` | ✅ | kiểm bỏ bước/quay ngược nằm trong `fn_cap_nhat_trang_thai_mon` |
| `markTicketReady` | — | 🟡 | làm bằng cách đổi từng món |
| `confirmServed` | PATCH /api/v1/orders/items/:itemId/serve | ✅ | 400 nếu món chưa `DA_XONG` (FE dùng 409) |
| `updateItemQty` | — | ❌ | MGMT-08 |
| `cancelItem` | POST /api/v1/orders/items/:itemId/cancel `{ ly_do }` (PHUC_VU, QUAN_LY, **DAU_BEP**) | 🟡 | không bắt buộc lý do ở tầng API; quyền theo trạng thái nằm ở DB; không thấy ghi hao hụt |
| `cancelOrder` | POST /api/v1/orders/:id/cancel `{ ly_do }` (**PHUC_VU**, QUAN_LY) | 🟡 | BR-12 chỉ Quản lý được hủy cả đơn — backend cho cả Phục vụ |
| `addItemsToOrder` | POST /api/v1/orders (đơn tại bàn: get-or-create) | 🟡 | không có endpoint thêm món theo `ma_don_hang` cho đơn mang đi |
| `getNotifications` | — (DB có `fn_tao_thong_bao_vai_tro`, không có API đọc) | ❌ | |
| `getPrinter`, `setPrinterStatus`, `printTicket` | — | ❌ | in phiếu 80mm giữ ở FE (CSS in) |

### Bàn (`tables.js`, `tableOps.js`)
| Hàm FE | Backend | | Khác biệt |
|---|---|---|---|
| `getTableByQr` | GET /api/v1/public/qr/:token → `{ table_token, ma_ban, ten_ban, existing_order_id }` | ✅ | token là `ma_xac_thuc_qr` (chuỗi bí mật), không phải "QR-BAN-05"; bàn `BAO_TRI` → 403 TABLE_UNAVAILABLE; FE phải lưu `table_token` để gọi món |
| (mới) gọi phục vụ | POST /api/v1/public/table-session/call-staff (table token) | — | FE chưa có nút |
| `getTables`, `getTableBoard` | GET /api/v1/tables/map (view `v_so_do_ban`) | 🟡 | cột chưa biết; không lọc |
| `changeTableStatus` | — | ❌ | đặt trước/nhận bàn/khách rời/dọn xong (TBL-03/04/09) |
| `transferTable` | POST /api/v1/transfer-order `{ ma_don_hang, ma_ban_dich }` | ✅ | theo **đơn** chứ không theo bàn |
| `mergeTables` | POST /api/v1/merge-orders `{ ma_don_nguon, ma_don_dich }` | ✅ | theo đơn; đơn nguồn → `DA_GOP` |
| `createTable`, `updateTable`, `deleteTable`, `checkDeleteTable` | — | ❌ | TBL-10…13 |

### Thanh toán (`payments.js`)
| Hàm FE | Backend | | Khác biệt |
|---|---|---|---|
| `getBill` | — (tổng `tong_tien` của đơn do DB tính) | ❌ | không có API hóa đơn tạm tính tách Tạm tính/Giảm giá/Phí DV/VAT |
| `applyVoucher` | POST /api/v1/orders/:id/coupons `{ code }` → `{ so_tien_giam }` (PHUC_VU, QUAN_LY, THU_NGAN) | ✅ | điều kiện voucher kiểm trong `fn_ap_dung_ma_giam_gia` |
| `removeVoucher` | DELETE /api/v1/orders/:id/coupons | ✅ | |
| `payOrder` | POST /api/v1/orders/:id/payments `{ phuong_thuc, so_tien, tien_khach_dua }` | 🟡 | **không có schema validate**; `so_tien` do client gửi; trigger "BR.24" + tính tiền thừa ở DB; không thấy chặn BR-15 (món chưa phục vụ) ở tầng API; khóa `FOR UPDATE` đơn chống trả trùng ✅ |
| (mới) xác nhận chuyển khoản | PATCH /api/v1/payments/:id/confirm (THU_NGAN, QUAN_LY) | — | luồng `CHO_XU_LY` → `THANH_CONG`; FE dùng "QR mô phỏng" thay chuyển khoản |
| `createQrPayment`, `resolveQrPayment` | — | ❌ | (có thể ánh xạ: tạo thanh toán `CHO_XU_LY` + confirm) |
| `getInvoices`, `getInvoice` | — | ❌ | **không xem lại / in lại hóa đơn** (PAY-18/19) |
| `getMyPayState` (khách) | — | ❌ | khách không tự thanh toán (PAY-14…16 phía khách) |
| `getPaymentBoard` | — (dùng GET /orders) | 🟡 | |
| `getVouchers` (nhân viên tra cứu) | GET /api/v1/promotions (**chỉ QUAN_LY**) | 🟡 | phục vụ không xem được (PAY-22) |

### Đặt bàn (`bookings.js`)
`getAvailableTables`, `createBooking`, `updateBooking`, `cancelBooking`, `checkInBooking`, `getMyBookings`, `getBookings`: **❌ THIẾU toàn bộ** (BOOK-01…12).

### Quản trị (`admin.js`, `staff.js`, `reports.js`, `audit.js`)
| Hàm FE | Backend | | Khác biệt |
|---|---|---|---|
| `getBillingConfig`, `updateBillingConfig` | GET /api/v1/settings, PATCH /api/v1/settings/:khoa `{ gia_tri }` (QUAN_LY) | 🟡 | cấu hình dạng khóa–giá trị (tên khóa phí/VAT nằm trong DB); không validate giá trị |
| `getRestaurantConfig`, `updateRestaurantConfig` | GET/PATCH /api/v1/settings | 🟡 | như trên; không kiểm "giờ đóng sau giờ mở" (ADM-16) |
| `createVoucher` | POST /api/v1/promotions `{ code, loai, gia_tri, don_toi_thieu, giam_toi_da }` | 🟡 | **thời hạn cố định now → +1 tháng**, không đặt số lượt; không validate; mã trùng → 409 DUPLICATE_DATA từ DB |
| `updateVoucher` | — | ❌ | |
| `setVoucherDisabled` | PATCH /api/v1/promotions/:id/status `{ status }` | ✅ | |
| `getStaff` | GET /api/v1/auth/employees (QUAN_LY; có lọc, phân trang) | ✅ | |
| `createStaff` | POST /api/v1/auth/employees | 🟡 | chỉ tạo PHUC_VU, DAU_BEP, THU_NGAN (không tạo QUAN_LY); mật khẩu ≥8 (không kiểm mạnh); gán trạm cho đầu bếp |
| `updateStaff`, `setStaffLocked` | — | ❌ | ADM-18/19 |
| `getDashboard` | GET /api/v1/reports/dashboard (view `v_dashboard_van_hanh`) | 🟡 | cột chưa biết |
| `getReport` | GET /api/v1/reports/revenue/daily, /best-selling (top 10), /kitchen-performance, /revenue/export (Excel) | 🟡 | **không có tham số khoảng ngày, không gom tuần/tháng**, không có đơn theo trạng thái; có xuất Excel (FE chưa có) |
| `getAuditLog` | GET /api/v1/audit-logs?page= (QUAN_LY) | ✅ | không lọc loại thao tác; ghi bằng trigger qua `app.ma_tai_khoan` |
| `logAction` | (trigger DB) | ➖ | |

### Khác
`getShift`, `getManagerHome`, `getServerHome`, `getKitchenBoard`, `getCustomerHome`, `updateTicketStatus` (dữ liệu tĩnh trang chủ): ➖/❌, có thể thay bằng dashboard + tickets.

## b) Chức năng FE có mà backend THIẾU (đã kiểm từng cái trong mã)

| Chức năng | Kiểm chứng trong mã backend | TC bị ảnh hưởng |
|---|---|---|
| Đăng ký khách, quên mật khẩu/OTP, sửa hồ sơ | auth.routes chỉ có login/refresh/logout/change-password/employees/me | AUTH-01, 04, 05, 12–16 |
| Tài khoản khách và "đơn của tôi" | không có luồng `KHACH` (repo lọc bỏ `KHACH`); GET /orders chỉ PHUC_VU, QUAN_LY | ORD-02…04, 06…09, MGMT-04 |
| Khách đặt mang đi online (không token) | POST /orders bắt buộc token; không có `pickupAt` | ORD-03, 04, 11, 12 |
| Khách QR theo dõi món của bàn | không có GET đơn bằng table token; socket bắt buộc access token nhân viên | ORD-14, 15, NFR-05 (phần theo dõi) |
| QR vào bếp ngay | đơn `MOI_TAO`, phải `/confirm` | KIT-01 |
| Nhận phiếu bếp (người làm, giờ bắt đầu, chống trùng) | chỉ cập nhật từng món | KIT-03, 04 |
| Thông báo cho phục vụ/khách | socket chỉ 2 sự kiện; không có API đọc thông báo | KIT-05, 07, 11 |
| In phiếu bếp, máy in lỗi | không có | KIT-09, 10 |
| Sửa số lượng món | không có | MGMT-08 |
| Đặt bàn (tạo, sửa, hủy, nhận bàn, quá hạn, bàn trống theo giờ) | không có module booking | BOOK-01…12 |
| CRUD bàn, đổi trạng thái bàn thủ công | table.routes chỉ map/QR/transfer/merge/call-staff | TBL-03, 04, 09, 10–13 |
| Sửa/xóa (ẩn) món, sửa giá | menu chỉ có create + status + image | ADM-05, 12, ORD-10 |
| Combo / set menu | không có | MENU-08, 09, ADM-13 |
| Sửa voucher, thời hạn và số lượt tùy chọn | promotion chỉ list/create (hạn cố định 1 tháng)/status | ADM-14, PAY-05, 06 |
| Hóa đơn tạm tính tách dòng; xem lại/in lại hóa đơn; lịch sử hóa đơn | không có GET hóa đơn | PAY-01, 18, 19 |
| QR thanh toán (tạo mã, thất bại/hết hạn) | chỉ có chuyển khoản chờ xác nhận | PAY-14…16 |
| Khách tự thanh toán | thanh toán chỉ nhân viên | 3C |
| Phục vụ tra cứu voucher | promotions chỉ QUAN_LY | PAY-22 |
| Khóa/sửa nhân viên, tạo Quản lý | chỉ list + create (không QUAN_LY) | ADM-18, 19 |
| Báo cáo theo khoảng ngày, tuần/tháng; đơn theo trạng thái | các view không nhận tham số | ADM-02 |
| Lọc/tìm danh sách đơn | GET /orders không tham số | MGMT-01 |
| Hủy cả đơn chỉ Quản lý | backend cho cả PHUC_VU | MGMT-12 (BR-12) |
| Giờ mô phỏng cố định | server dùng `now()` thật | toàn bộ test FE dựa vào 28/10/2026 19:30 |

## c) Lỗi / rủi ro thấy khi đọc mã (đã kiểm chứng)

1. **`order.routes.js` dùng `AppError` nhưng không import** (7 dòng import không có `app-error.js`). Gọi POST /api/v1/orders **không kèm header Authorization** sẽ ném `ReferenceError`, trả 500 INTERNAL_ERROR thay vì 401. **Đúng như nghi vấn.**
2. **`menu.controller.js` cũng dùng `AppError` mà không import** (chỉ import `menu.service`, `response`). PATCH /menu/items/:id/image không kèm file sẽ trả 500 thay vì 400. **Lỗi mới, ngoài danh sách nghi vấn.**
3. **`.env.example` chỉ có `PORT, NODE_ENV, FRONTEND_ORIGIN`.** Thiếu `JWT_ACCESS_SECRET, JWT_REFRESH_SECRET, TABLE_JWT_SECRET` (bắt buộc: thiếu thì `process.exit(1)`), `DATABASE_URL` hoặc `DB_HOST/DB_PORT/DB_NAME/DB_USER/DB_PASSWORD`, `JWT_*_EXPIRES_IN, BCRYPT_ROUNDS, LOG_LEVEL`. Mã đọc **`FRONTEND_URL`** (mặc định `http://localhost:3000` → CORS sai nếu không đặt), không đọc `FRONTEND_ORIGIN`. **Đúng như nghi vấn.**
4. **Socket chỉ chuyển 2 trong 5 sự kiện của event-bus.**
   - `KITCHEN_TICKET_CREATED` → `kitchen:newTicket` (phòng `ROLE_DAU_BEP`).
   - `ITEM_READY` → `item:ready` (phòng `ROLE_PHUC_VU`).
   - `PAYMENT_COMPLETED` và `TABLE_FREED` được phát ở thanh toán nhưng **không có ai nghe**.
   - `ITEM_SERVED` **không bao giờ được phát**.
   - Quản lý (`ROLE_QUAN_LY`) và khách (table token) không nhận gì.
   - **Đúng như nghi vấn.**
5. **README gốc nói "PostgreSQL + Prisma" và `/api/health`.** Mã dùng `pg` thuần, không có Prisma, route là `/api/v1/health`. `docs/api/health.md` và `docs/testing/SCRUM-69.md` cũng ghi `/api/health`, message "Restaurant API is running" (mã: "Bep Nha Backend is running"), biến `FRONTEND_ORIGIN`. **Đúng như nghi vấn.**
6. **Zip không có file SQL tạo database** (không có `*.sql`, migration hay seed). Mã phụ thuộc khoảng 18 bảng, 8 view và 8 hàm `fn_*`; không dựng lại được DB local. **Đúng như nghi vấn.**
7. **`auth.service.refresh` sai truy vấn vai trò.** `(SELECT ten_vai_tro FROM vai_tro WHERE ma_vai_tro = ma_vai_tro)`: cả hai vế là cột của `vai_tro`, nên điều kiện luôn đúng. Kết quả: PostgreSQL báo lỗi "more than one row returned by a subquery" (500), hoặc trả về vai trò đầu tiên. **Làm mới token có thể hỏng hoặc đổi sai vai trò.** **Lỗi mới.**
8. **`paymentRoutes` gắn ở `/api/v1` với `router.use(authenticate, authorize('THU_NGAN','QUAN_LY','PHUC_VU'))` ở gốc router.** Mọi request `/api/v1/*` đi qua router này (trừ các route khớp trước) đều bị yêu cầu đăng nhập và vai trò. Ảnh hưởng: route không tồn tại trả 401/403 thay vì 404; `DAU_BEP` gọi `/reports`, `/promotions`, `/settings`, `/audit-logs` bị chặn ở tầng thanh toán (vẫn đúng quyền nhưng sai mã lỗi). **Lỗi mới.**
9. **Thanh toán tin số tiền client gửi** (`so_tien`), không có schema validate. Hóa đơn ghi `tong_tien_hoa_don = order.tong_tien`. Nếu trigger "BR.24" không đối chiếu, có thể lệch số tiền.
10. **Đăng nhập sai không tự khóa tài khoản.** Có ghi chú trong mã ("không khóa tự động ở đây"); `khoa_den` chỉ được đọc. Lệch TC-AUTH-08.
11. **`createEmployee` và `changePassword` dùng `bcrypt` với 12 vòng cố định**, bỏ qua `BCRYPT_ROUNDS`. `changePassword` không có schema và không thu hồi phiên khác.
12. **`GET /api/v1/health/ready` trả nguyên `err.message` của PostgreSQL** khi lỗi. Thường không chứa mật khẩu nhưng có thể lộ host hoặc tên DB; nên trả thông điệp chung.
13. **Thư mục `public/uploads` không có trong zip.** Multer ghi vào `public/uploads/` (đường dẫn tương đối), không tự tạo thư mục, nên upload ảnh sẽ lỗi ENOENT nếu chưa tạo tay.
14. **QR khách gọi món vẫn ở `MOI_TAO` cho tới khi nhân viên confirm.** Nếu nhóm muốn QR vào bếp ngay (KIT-01) thì phải đổi luồng.
15. **`GET /api/v1/orders/:id` không giới hạn vai trò** (DAU_BEP, THU_NGAN đều xem được). Khách (table token) không xem được đơn của bàn mình.
16. **`createMenuItem` / `createPromotion` không có validate**: dữ liệu sai chỉ bị chặn nếu ràng buộc DB bắt được (lỗi 23514 → 400 BUSINESS_RULE_VIOLATION).

## d) Kế hoạch nối từng cụm

**Lớp chuyển đổi (làm trước):**
- **Công tắc:** `VITE_USE_REAL_API` (`false` mặc định = mô phỏng như hiện tại). Thêm `VITE_API_BASE`.
- **`src/api/http.js`:**
  - `fetch` có `Authorization: Bearer`, `credentials: 'include'` (cookie refresh), tự gọi `/auth/refresh` một lần khi nhận 401 `INVALID_TOKEN`.
  - Bóc `{ success, data | error }` thành dữ liệu hoặc `ApiError`. Thêm header `Idempotency-Key` cho POST /orders.
- **`src/api/adapters/*.js`:** ánh xạ tên trường, ID số ↔ mã hiển thị, trạng thái (`MOI_TAO`…, `CHO_NAU`…, `CON_BAN`…), vai trò (`PHUC_VU`→SERVER, `DAU_BEP`→KITCHEN, `QUAN_LY`→MANAGER, `THU_NGAN`→mới).
- **Theo từng module:** `export const login = USE_REAL ? real.login : mock.login`. Màn hình giữ nguyên.
- **`realtime.js`:** khi bật API thật, `subscribe` nghe socket.io. `kitchen:newTicket` → khóa `orders`; `item:ready` → `orders`, `notifications`. Các khóa khác: tải lại định kỳ (polling 5–10 giây) cho tới khi backend phát thêm sự kiện.
- **Test:** giữ bộ test hiện tại chạy với mô phỏng. Thêm bộ test hợp đồng chạy trên **DB riêng** (không dùng DB chung của nhóm).

| Cụm | Nối được ngay? | Ghi chú |
|---|---|---|
| Đăng nhập nhân viên (login, logout, me, refresh) | ✅ ngay | đổi trường, lưu access token trong bộ nhớ + cookie refresh; thêm vai trò Thu ngân (gộp vào màn Phục vụ/Thanh toán); **sửa lỗi c-7 trước** |
| Đăng ký, quên mật khẩu, hồ sơ, khách đăng nhập | ❌ giữ mô phỏng | backend thiếu |
| Thực đơn (xem, hết món) | ✅ ngay | lọc/tìm phía FE; combo giữ mô phỏng |
| Quản lý món (thêm, ảnh) | 🟡 một phần | sửa giá, ẩn món, combo giữ mô phỏng |
| QR gọi món | 🟡 | đổi mã QR sang `ma_xac_thuc_qr` + table token; vẫn thiếu xem đơn của bàn → cần backend bổ sung `GET /public/table-session/order` |
| Đơn tại bàn của nhân viên, gọi thêm, hủy món/đơn | 🟡 | thêm bước "Gửi bếp" (`/confirm`); bỏ sửa số lượng; hủy cả đơn cần chặn ở FE (chỉ Quản lý) |
| Đơn mang đi của khách | ❌ giữ mô phỏng | cần token khách + giờ lấy |
| Bếp | 🟡 | xem phiếu, đổi món, phục vụ món nối được; "nhận phiếu"/in phiếu giữ ở FE; socket `kitchen:newTicket` |
| Sơ đồ bàn, chuyển/gộp | 🟡 | map + transfer/merge nối được; đổi trạng thái thủ công, CRUD bàn giữ mô phỏng |
| Thanh toán | 🟡 | áp/gỡ voucher, trả tiền mặt nối được; hóa đơn tách dòng, xem lại/in, QR, khách tự trả giữ mô phỏng; cần backend thêm `GET /orders/:id/bill`, `GET /invoices` |
| Đặt bàn | ❌ giữ mô phỏng | backend thiếu toàn bộ |
| Báo cáo | 🟡 | dashboard, doanh thu ngày, món bán chạy, hiệu suất bếp nối được; khoảng ngày/tuần/tháng giữ mô phỏng; thêm nút xuất Excel |
| Voucher | 🟡 | list/create/status nối được; sửa, hạn tùy chọn, số lượt giữ mô phỏng |
| Cấu hình (phí, VAT, nhà hàng) | 🟡 | cần biết tên khóa trong `cau_hinh_he_thong` (đọc khi có quyền) |
| Nhân sự | 🟡 | list/create nối được; khóa/sửa giữ mô phỏng |
| Nhật ký | ✅ ngay | |

**Đề nghị nhóm backend bổ sung (theo thứ tự ưu tiên):**
1. Sửa các lỗi c-1, c-2, c-7, c-8 và `.env.example`.
2. Đưa file SQL (schema + seed) vào repo.
3. Phát đủ sự kiện socket; cho table token kết nối và xem đơn của bàn.
4. `GET /orders/:id/bill`, `GET /invoices[/:no]`.
5. Module đặt bàn.
6. CRUD bàn + đổi trạng thái.
7. Sửa món/giá + combo.
8. Khóa/sửa nhân viên.
9. Báo cáo theo khoảng ngày.

---
## e) Kết quả chạy thật (14/11/2026, chỉ GET, không đăng nhập)

Backend chạy local (`npm start`, cổng 5000) nối **database dùng chung trên Render**; đã dừng sau khi kiểm tra.

| Endpoint | HTTP | Kết quả |
|---|---|---|
| GET /api/v1/health | 200 | `{ success: true, message: "Bep Nha Backend is running" }` |
| GET /api/v1/health/ready | 200 | kết nối DB được: **PostgreSQL 18.6**, múi giờ DB **UTC** |
| GET /api/v1/menu | 200 | **12 món**, 4 danh mục × 3 món (Khai vị, Món chính, Đồ uống, Tráng miệng), tất cả `CON_BAN` |
| GET /api/v1/menu/1 | 200 | chi tiết món |
| GET /api/v1/menu/999999 | 404 | NOT_FOUND "Không tìm thấy món ăn" |
| GET /api/v1/public/qr/khong-hop-le | 404 | NOT_FOUND "Mã QR không hợp lệ hoặc đã hết hạn" (truy vấn `ma_qr_ban` ⨝ `ban_an` chạy được) |
| GET /tables/map, /orders, /kitchen/tickets, /reports/dashboard, /promotions, /settings, /audit-logs (không token) | 401 | UNAUTHORIZED "Thiếu token xác thực (Bearer)" — không đăng nhập nên không đọc được dữ liệu |
| GET /api/v1/khong-ton-tai | **401** | **xác nhận lỗi c-8** (đáng ra 404) |
| GET /api/khong-ton-tai | 404 | ROUTE_NOT_FOUND (ngoài `/api/v1` thì đúng) |
| GET /api-docs/ | 200 | Swagger UI |

**Bảng/view đã xác nhận tồn tại** (truy vấn chạy thành công): `v_thuc_don_hien_hanh`, `mon_an`, `danh_muc_mon_an`, `ma_qr_ban`, `ban_an`. Các bảng còn lại mà mã dùng (`don_hang`, `chi_tiet_don_hang`, `thanh_toan`, `hoa_don`, `ma_giam_gia`, `tai_khoan`, `vai_tro`, `phien_dang_nhap`, `tai_khoan_tram`, `tram_che_bien`, `cau_hinh_he_thong`, `nhat_ky_he_thong`, `khoa_idempotency`, các view `v_so_do_ban`, `v_man_hinh_bep`, `v_don_hang_tong_quan`, `v_dashboard_van_hanh`, `v_doanh_thu_ngay`, `v_mon_ban_chay`, `v_hieu_suat_bep` và các hàm `fn_*`) **chưa kiểm được** vì đều nằm sau đăng nhập.

**Khác với điều đọc từ mã / bổ sung cho mục a:**
- Cột thực đơn (view): `ma_mon_an, ten_mon_an, mo_ta, don_gia, duong_dan_hinh_anh, trang_thai_phuc_vu, con_ban, la_mon_chay, thanh_phan, thong_tin_di_ung, thoi_gian_che_bien_du_kien, ma_danh_muc, ten_danh_muc, ma_tram, thu_tu_hien_thi`. Chi tiết món thêm `ngay_tao, ngay_cap_nhat`. Ánh xạ sang FE: name ← ten_mon_an, price ← don_gia, image ← duong_dan_hinh_anh, status ← trang_thai_phuc_vu (CON_BAN/HET_MON/AN), categoryId/tên ← ma_danh_muc/ten_danh_muc, allergyNote ← thong_tin_di_ung, ingredients ← thanh_phan, prepTime ← thoi_gian_che_bien_du_kien; có thêm `la_mon_chay` (FE chưa có), `thu_tu_hien_thi` (sắp xếp).
- **`don_gia` trả về dạng chuỗi số thập phân** (`"40000.00"`, kiểu NUMERIC của pg) → adapter phải `Number()`; FE đang giả định số nguyên đồng.
- **Múi giờ DB là UTC** (Node ở máy local GMT+7): mọi mốc thời gian cần trả ISO có múi giờ; FE đã hiển thị theo GMT+7.
- Dữ liệu thực đơn **khác hẳn dữ liệu mẫu của FE** (FE: 8 món "Nếp", ví dụ "Cơm niêu sườn nướng 198.000đ"; DB: 12 món như "Salad rau củ 40.000", "Bún chả Hà Nội 68.000"); `GET /menu/1` trả cả khi `AN` (đúng như mục a, chưa có món ẩn để thử).
- Danh mục DB: Khai vị, Món chính, Đồ uống, Tráng miệng (FE: Khai vị, Món chính, Món chay, Tráng miệng & Đồ uống).
- Mã QR thật là chuỗi bí mật `ma_xac_thuc_qr` (không đoán được); FE `/qr/QR-BAN-05` sẽ không dùng được với backend.

## f) Bước 2A — Nối thực đơn: lệch dữ liệu đã gặp và cách xử lý (14–15/11/2026)

Kiểm tra thực tế một lần: backend local nối DB dùng chung, web chạy `VITE_USE_REAL_API=true` qua proxy `/api` của Vite. Trình duyệt chỉ gửi `GET /api/v1/menu`. `/khach/thuc-don` hiện **đủ 12 món**, 4 danh mục, giá đúng, không cuộn ngang ở 1440px và 390px (ảnh `DOCS/anh-chup/96-thuc-don-backend-that*.png`).

| Lệch | Backend | FE cần | Xử lý (lớp `src/api/real/menuAdapter.js`) |
|---|---|---|---|
| Giá | `don_gia` chuỗi `"40000.00"` | số nguyên đồng | `toVnd()`: parse, làm tròn → 40000 |
| Trạng thái món | `CON_BAN / HET_MON / AN` (+ `con_ban` boolean) | `AVAILABLE / SOLD_OUT / HIDDEN` | ánh xạ 1-1; nhận thêm `HET_HANG`, `NGUNG_BAN`; `con_ban=false` → hết món; giá trị lạ → hết món (không cho đặt) |
| ID | `ma_mon_an` số | chuỗi | `String(ma_mon_an)` (đường dẫn `/khach/thuc-don/4`) |
| Danh mục | chỉ có trong từng món (`ma_danh_muc`, `ten_danh_muc`); không có endpoint danh mục | danh sách danh mục | ghép từ các món, giữ thứ tự, id `dm-<số>` |
| Ảnh | `duong_dan_hinh_anh` = `/images/mon/salad.jpg`… nhưng **backend không phục vụ thư mục `/images`** (chỉ `/uploads`) → ảnh vỡ | ảnh hiển thị được | chỉ dùng `/uploads/...` (gắn gốc backend/proxy) hoặc link `http(s)`; còn lại ảnh mặc định `/images/mam-com.jpg`. **Đề nghị backend:** đưa ảnh vào `/uploads` hoặc phục vụ `/images` |
| Mô tả | `mo_ta` ngắn | `shortDescription`, `description` | dùng `mo_ta` cho cả hai; trống → "Chưa có mô tả." |
| Thành phần, dị ứng, thời gian | `thanh_phan`, `thong_tin_di_ung`, `thoi_gian_che_bien_du_kien` (phút) | `ingredients`, `allergyNote`, `prepTime` | ánh xạ; thời gian → "N phút" |
| Món chay | `la_mon_chay` | (không có) | nhãn `tag: "Món chay"` |
| Món nổi bật | không có | `featured` | 4 món đầu theo `thu_tu_hien_thi` |
| Khẩu phần, độ cay, ghi chú bếp | không có | `servings`, `spicy`, `chefNote` | để trống (màn chi tiết ẩn dòng trống) |
| Combo / set menu | không có | mục "Combo & set menu" | ở chế độ backend thật **ẩn mục combo** (combo mô phỏng gồm món mẫu, không khớp thực đơn thật) |
| Món ẩn | `GET /menu/:id` trả cả món `AN` | không xem được món ngừng bán | FE coi món `AN` là 404 "Không tìm thấy món" |
| Lỗi mạng | — | không sập trang | lỗi `BACKEND_UNREACHABLE` thân thiện, hết giờ 8 giây, nút "Dùng dữ liệu mô phỏng" |
| CORS | backend cho phép `FRONTEND_URL` (5173) | dev/preview | proxy `/api`, `/uploads` trong `vite.config.js` (không sửa backend) |

Phạm vi: chỉ `/khach/thuc-don` và chi tiết món đi theo công tắc. Giỏ, đơn, bếp, QR, thanh toán vẫn mô phỏng. Món thật được lưu đệm để giỏ mô phỏng nhận diện (đặt món với món thật vẫn là đơn mô phỏng, không ghi vào DB).

## g) Lỗi đã vá trên bản sao cục bộ (14/11/2026)

Chỉ vá trong `D:\nha-hang\backend-nhom\backend`, repo và database dùng chung không đổi. Chi tiết từng lỗi, kết quả kiểm chứng và rủi ro chưa vá: `nop-bai\backend-bao-loi.md`; diff: `nop-bai\backend-ban-va.patch` (12 file, áp bằng `git apply`, đã thử áp lên bản gốc).

| # | Lỗi (mục c) | Trạng thái | Kiểm chứng |
|---|---|---|---|
| 1 | `order.routes.js` thiếu import `AppError` → POST /orders không token trả 500 | Đã vá | HTTP 401 |
| 2 | `menu.controller.js` thiếu import `AppError`; `upload.js` thư mục `public/uploads` chưa có, lỗi multer/fileFilter thành 500 | Đã vá (tạo thư mục, lỗi → 400) | node --check; cần đăng nhập để thử HTTP |
| 3 | `refresh`: subquery vai trò luôn đúng → nhiều dòng → 500 | Đã vá (JOIN; không có dòng → 401) | node --check; cần đăng nhập |
| 4 | `payment.routes.js` `router.use(authenticate)` ở `/api/v1` → đường dẫn sai trả 401 | Đã vá (xác thực theo từng route) | HTTP 404 ROUTE_NOT_FOUND |
| 5 | Socket thiếu `item:served`, `payment:completed`, `table:freed`; `serveItem` không phát sự kiện | Đã vá (phát sau commit, room Phục vụ + Quản lý) | node --check; cần đăng nhập |
| 6 | `pay` không kiểm tra đầu vào | Vá một phần: thêm zod. **Chưa** so `so_tien` với `tong_tien` (không có schema DB để xác nhận) | node --check |
| 7 | Khách không xem được đơn của bàn | Thêm `GET /api/v1/public/table-session/order` (chỉ đọc, Table Token) | HTTP 401 khi không token |

Kết quả GET sau khi vá: health 200, health/ready 200, menu 200 (12 món), `/api/v1/khong-co` 404. Hàm FE `fetchMenu` không cần đổi.

## h) Bước 2B — Nối FE với backend thật, lát cắt dọc (14/11/2026)

Bật bằng `VITE_USE_REAL_API=true` (hoặc `localStorage nep.apiMode=real`). Mặc định là mô phỏng, test cũ không đổi. Mạng thật chỉ nằm trong `src/api/real/`. Các hàm FE giữ nguyên tên và hình dạng dữ liệu, có thêm nhánh `if (isRealApi())` (đánh dấu `/* 2B */`).

**Chưa kiểm chứng với dữ liệu thật:** chưa có tài khoản thử nên chưa đăng nhập được backend. Tên cột của các view (`v_don_hang_tong_quan`, `v_man_hinh_bep`, `v_so_do_ban`, `v_dashboard_van_hanh`, `v_doanh_thu_ngay`, `v_mon_ban_chay`, `v_hieu_suat_bep`) không có trong repo. `real/adapters.js` đọc mỗi trường qua `pick()` với vài tên có thể có. Khi có tài khoản cần đối chiếu lại, nhất là các điểm sau:
- đơn có kèm danh sách món (`items`) hay không;
- tên cột mã đơn hiển thị (`DH-…`);
- các trạng thái đơn ở giữa (`DANG_CHE_BIEN`, `SAN_SANG`, `HOAN_TAT`…);
- tên trạng thái bàn ngoài `BAO_TRI`;
- giá trị `phuong_thuc_thanh_toan`: đang gửi `TIEN_MAT`;
- giá trị loại và trạng thái voucher: đang gửi `PHAN_TRAM`/`SO_TIEN` và `HOAT_DONG`/`NGUNG`.

| Mục | Endpoint | FE | Ghi chú |
|---|---|---|---|
| 1. Đăng nhập | POST /auth/login, /auth/refresh, /auth/logout, GET /auth/me, POST /auth/change-password | `real/auth.js`, `real/http.js`, `real/session.js` | Token lưu trong sessionStorage (không dùng localStorage). Khi gặp 401, gọi refresh **một lần dùng chung hàng đợi**. Refresh thất bại thì về trang đăng nhập. Vai trò: QUAN_LY→Quản lý, PHUC_VU và **THU_NGAN**→màn Phục vụ, DAU_BEP→Bếp. Ẩn tài khoản mẫu, link Đăng ký và Quên mật khẩu |
| 2. QR | GET /public/qr/:token, POST /orders (table token, `Idempotency-Key`), GET /public/table-session/order | `real/tables.js`, `real/orders.js` | Mã trên URL `/qr/<ma_xac_thuc_qr>`. Table token lưu theo bàn. Endpoint xem đơn của bàn **chỉ có khi áp bản vá 7** (`nop-bai/backend-ban-va.patch`); thiếu thì khách thấy "chưa có đơn" |
| 3. Đơn | GET /orders, /orders/:id, POST /orders/:id/confirm, PATCH /orders/items/:id/serve, POST …/cancel, POST/DELETE /orders/:id/coupons | `real/orders.js`, `real/kitchen.js` | Lọc và tìm làm ở FE. Thêm nút **"Gửi bếp"** cho đơn `MOI_TAO`. Hủy cả đơn: FE chỉ cho Quản lý (BR-12). Số lượng mỗi dòng tối đa 20 (giới hạn của backend). Gọi thêm món = POST /orders cùng bàn |
| 4. Bếp | GET /kitchen/tickets, PATCH /kitchen/items/:id/status | `real/kitchen.js` | Gom các dòng món theo `ma_phieu_bep`, không có thì gom theo đơn. "Nhận phiếu" và "Báo xong phiếu" = đổi lần lượt từng món, không bỏ bước. Hết món / bán lại: PATCH /menu/items/:id/status |
| 5. Bàn | GET /tables/map, POST /transfer-order, /merge-orders | `real/tables.js` | FE thao tác theo bàn, backend theo đơn: FE tra đơn đang mở của bàn trên sơ đồ |
| 6. Thanh toán | POST /orders/:id/payments, PATCH /payments/:id/confirm | `real/payments.js` | **Không tính lại tổng ở FE**: `so_tien` = `tong_tien` vừa đọc từ backend. Các dòng phí/VAT backend không trả thì hiện "—". Chỉ xem lại được hóa đơn vừa lập trong phiên |
| 7. Quản lý | GET /reports/dashboard, /revenue/daily, /best-selling, /kitchen-performance; /promotions; /settings; /audit-logs; /auth/employees | `real/manager.js`, `BackendSettingsPanel.jsx` | Báo cáo lọc khoảng ngày ở FE, không gom tuần/tháng. Cấu hình hiện thành bảng khóa–giá trị của backend. Tạo nhân viên: SERVER→PHUC_VU, KITCHEN→DAU_BEP |
| 8. Thời gian thực | socket.io: `kitchen:newTicket`, `item:ready`, `item:served`, `payment:completed`, `table:freed` | `real/socket.js`, `realtime.js` | Xác thực bằng accessToken; đổi token thì kết nối lại. Gói chỉ nạp ở chế độ thật (chunk riêng). Proxy `/socket.io` (ws) trong vite. 3 sự kiện sau **chỉ có khi áp bản vá 5** |

**Ở chế độ thật, các chức năng sau báo "… chưa có trên backend" (lỗi 501 `NOT_ON_BACKEND`, không bịa endpoint):**
- **Tài khoản khách:** đăng ký khách, quên mật khẩu/OTP, sửa hồ sơ, khách đặt mang đi online, "Đơn hàng của tôi".
- **Đặt bàn:** toàn bộ module; menu Đặt bàn bị ẩn.
- **Bàn:** thêm/sửa/xóa bàn, đổi trạng thái bàn thủ công.
- **Đơn và bếp:** sửa số lượng món, gọi thêm món cho đơn mang đi, in phiếu/máy in (vẫn chạy cục bộ).
- **Thanh toán:** thanh toán QR, khách tự thanh toán, lịch sử và xem lại hóa đơn cũ.
- **Thực đơn và voucher:** sửa voucher, thêm/sửa món từ màn Quản lý, sửa giá, combo/set menu.
- **Nhân sự:** khóa/sửa nhân viên.
- **Cấu hình:** phí/VAT và thông tin nhà hàng dạng biểu mẫu (thay bằng bảng khóa–giá trị).
- **Báo cáo:** gom tuần/tháng, số đơn theo trạng thái.
- **Thông báo:** API đọc thông báo chưa có (trả danh sách rỗng; sự kiện socket vẫn làm màn hình tải lại).

**Vẫn dùng dữ liệu mô phỏng ở chế độ thật:** số liệu tĩnh trên trang chủ của từng vai trò (`dashboard.js`, trừ màn bếp), giỏ hàng (backend không có giỏ).
