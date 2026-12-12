# Mô tả hệ thống — Nếp (Hệ thống quản lý đặt món và vận hành bếp nhà hàng)

Nhóm 03 · Môn Mẫu thiết kế phần mềm · Cập nhật 21/11/2026.

## 1. Kiến trúc 3 lớp

```
Trình duyệt (React + Vite)  ──HTTP /api/v1 (JSON) + Socket.io──▶  Backend Node/Express  ──SQL (pg)──▶  PostgreSQL
   web/                                                              backend-nhom/backend/                backend-nhom/sql/
```

| Lớp | Thư mục | Vai trò |
|---|---|---|
| Giao diện (FE) | `web/` | React 19 + React Router. Hai chế độ: **mô phỏng** (dữ liệu trong `localStorage`, chạy không cần máy chủ) và **thật** (`VITE_USE_REAL_API=true`, gọi backend). Mọi lệnh gọi mạng thật nằm trong `web/src/api/real/*`. |
| Nghiệp vụ (BE) | `backend-nhom/backend/src/` | Express. Mỗi nghiệp vụ một module (`modules/<tên>/<tên>.routes.js`, `.service.js`…): auth, menu, order, kitchen, table, booking, payment, invoice, promotion, report, setting, notification, customer, audit. |
| Dữ liệu | `backend-nhom/sql/` | PostgreSQL. `nep_day_du.sql` dựng DB trống: 31 bảng, 57 hàm, 44 trigger (bản v5). Nhiều luật nghiệp vụ nằm ngay trong DB, ví dụ `fn_tinh_tong_tien_don` tính tiền, `fn_gui_xuong_bep` gửi bếp, ràng buộc `ex_dat_ban_khong_trung` chặn đặt trùng khung giờ. |

**Đường đi của một yêu cầu:**
1. Web gọi `request()` ở `web/src/api/real/http.js`, gửi kèm token.
2. Express đi qua `helmet`, `cors`, `express.json` (`app.js`).
3. Tới route: `authenticate` kiểm JWT và kiểm phiên chưa bị thu hồi (`middlewares/authenticate.js`), `authorize(...vai trò)` kiểm quyền (`middlewares/authorize.js`), `validate(schema zod)` kiểm dữ liệu vào (`middlewares/validate.js`).
4. Service chạy SQL trong giao dịch `withTx` (`database/with-tx.js`). Hàm này đặt `app.ma_tai_khoan` để trigger ghi nhật ký biết ai thao tác.
5. Phản hồi luôn có dạng `{ success, data }` hoặc `{ success: false, error: { code, message, details } }`.
6. Web chuyển dữ liệu qua `web/src/api/real/adapters.js`: đổi cột SQL thành mã nội bộ trong `web/src/utils/status.js`.

## 2. Vai trò (4 vai trò theo đặc tả; THU_NGAN có trong DB)
| Vai trò | Mã DB | Mã web | Làm gì |
|---|---|---|---|
| Khách hàng | `KHACH` | `CUSTOMER` | Xem thực đơn, đặt món mang đi, đặt bàn, xem đơn của mình. Khách vãng lai quét QR bàn: nhận bàn, gọi món, trả thẻ tượng trưng (không cần đăng nhập). |
| Phục vụ | `PHUC_VU` | `SERVER` | Sơ đồ bàn, tạo đơn tại chỗ, gửi bếp, xác nhận đã phục vụ, chuyển/gộp bàn, đặt bàn hộ khách, thu tiền, xác nhận giao dịch thẻ. |
| Đầu bếp | `DAU_BEP` | `KITCHEN` | Màn bếp: nhận phiếu, Đang nấu, Đã xong từng món, báo hết món, lịch sử chế biến, in phiếu. |
| Quản lý | `QUAN_LY` | `MANAGER` | Mọi việc của nhân viên, cộng thêm: thực đơn, combo, danh mục, ảnh, tồn kho; bàn và QR; nhân sự; khách hàng; voucher, phí dịch vụ, VAT; báo cáo, xuất Excel; cấu hình; nhật ký. |
| Thu ngân | `THU_NGAN` | `SERVER`, chỉ đọc | Vào khu Phục vụ: xem sơ đồ bàn, đơn, đặt bàn, tiến độ bếp; thu tiền. Web ẩn các nút ghi (`web/src/auth/readOnly.js`). |

Quyền luôn được kiểm ở máy chủ (`authorize`, luật BR-06). Web chỉ ẩn nút để giao diện gọn.

## 3. Luồng chính
**Khách quét QR tại bàn**
1. Mở `/qr/<mã>`; web gọi `GET /public/qr/:token`, lấy **table token** riêng cho bàn.
2. Bàn trống thì bấm **Nhận bàn** (`POST /public/table-session/claim`), được giữ chỗ `QR_NHAN_CHO_PHUT` phút (mặc định 10) nếu chưa gọi món; `server.js` quét mỗi 60 giây để nhả bàn quá hạn.
3. Chọn món, rồi **Gửi** (`POST /orders` bằng table token, kèm `Idempotency-Key` chống gửi trùng). Khách đã đăng nhập gửi thêm `X-Customer-Token` để đơn vào lịch sử của mình.
4. Xem trạng thái món; trả thẻ tượng trưng (`POST /public/table-session/pay-qr`). Số thẻ không lưu, không gửi đi.

**Khách đặt mang đi / đặt bàn**
1. Đăng nhập, chọn món, chọn giờ lấy (trong giờ mở cửa lấy từ `GET /settings/public`), rồi `POST /orders`.
2. Đặt bàn: `GET /bookings/availability`, rồi `POST /bookings`.
3. Khi đến nơi, khách tự **Nhận bàn bằng QR** (`POST /bookings/check-in-qr`) hoặc nhờ nhân viên nhận bàn (`POST /bookings/:id/check-in`).

**Phục vụ**
1. Sơ đồ bàn (`GET /tables/map`).
2. Đơn mới (trạng thái `MOI_TAO`), bấm **Gửi bếp** (`POST /orders/:id/confirm`, gọi `fn_gui_xuong_bep`): sinh một phiếu bếp cho mỗi trạm chế biến.
3. Món xong thì bấm **Đã phục vụ** (`PATCH /orders/items/:id/serve`).
4. Thanh toán (`POST /orders/:id/payments`): tổng tiền do DB tính (BR-13). Sau đó bàn sang **Đang dọn**, rồi **Dọn xong**.

**Bếp**
1. `GET /kitchen/tickets`.
2. **Bắt đầu chế biến** gửi `DANG_NAU` cho từng món (`PATCH /kitchen/items/:id/status {status}`). Trigger tự chuyển phiếu `CHO_TIEP_NHAN → DANG_CHE_BIEN → HOAN_THANH`.
3. Phiếu đã xong nhưng còn món chưa mang ra thì nằm ở cột "Sẵn sàng ra món". Mang ra hết thì phiếu sang **Lịch sử chế biến**.

**Thu ngân**: xem sơ đồ bàn, đơn và tiến độ bếp; thu tiền mặt hoặc thẻ; xem hóa đơn.

**Quản lý**: dashboard và báo cáo (`/reports/*`), thực đơn (`/menu/admin/*`), nhân sự (`/auth/employees`), khách hàng (`/customers`), voucher (`/promotions`), cấu hình (`/settings`), nhật ký (`/audit-logs`).

## 4. Thời gian thực
- **Nguồn sự kiện:**
  - service phát qua `eventBus` (`realtime/event-bus.js`), ví dụ món xong, thanh toán xong;
  - trigger trong DB gọi `pg_notify('nep_events', …)` khi có đơn mới hoặc bàn đổi trạng thái. `realtime/pg-listener.js` chạy `LISTEN nep_events` rồi phát lại.
- **Phát tới trình duyệt:** `realtime/socket.js` dùng Socket.io. Mỗi kết nối xác thực bằng JWT và vào phòng theo vai trò (`ROLE_DAU_BEP`, `ROLE_PHUC_VU`…). Các sự kiện: `kitchen:newTicket`, `item:ready`, `item:served`, `payment:completed`, `table:freed`, `order:created`, `table:changed`.
- **Phía web:**
  - `web/src/api/real/socket.js` đổi mỗi sự kiện thành "khóa dữ liệu" (`orders`, `tables`, `notifications`…), các màn đang nghe khóa đó tự tải lại;
  - hiện toast theo vai trò (`realtimeEvents.js`), chuông thông báo kiểm lại mỗi 30 giây;
  - sơ đồ bàn và màn bếp còn tự làm mới mỗi 15 giây, phòng trường hợp lỡ sự kiện.
- **Chế độ mô phỏng:** dùng BroadcastChannel giữa các tab (`web/src/api/realtime.js`), cùng cách đăng ký `subscribe(keys)`.
- **Hạn chế:** khách vào bằng QR (table token) không có socket, nên trang đơn của bàn phải tải lại.

## 5. An toàn và độ tin cậy
- **Mật khẩu:** băm bằng `bcrypt` (`auth.service.js`). Sai 5 lần thì khóa tạm, theo cấu hình `SO_LAN_DANG_NHAP_SAI_TOI_DA` (BR-16).
- **Phiên:** JWT access + refresh (`shared/jwt.js`); mỗi phiên lưu ở `phien_dang_nhap`, nên khóa tài khoản là thu hồi được ngay.
- **Chống tạo đơn trùng:** bảng `khoa_idempotency` (`order.service.js`), luật BR-03.
- **Đặt bàn đồng thời:** ràng buộc `EXCLUDE USING gist` trong DB, nên chỉ một yêu cầu thắng (BR-10).
- **Bí mật:** `.env` không đưa vào gói. Tài liệu chỉ ghi tên biến (`backend-nhom/BAN-GIAO.md`).
