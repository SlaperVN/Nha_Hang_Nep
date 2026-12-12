# Hỏi đáp bảo vệ — 30 câu (dẫn file thật trong gói)

1. **Hệ thống gồm mấy lớp?** Ba lớp: React/Vite (`web/`), Express (`backend-nhom/backend/src/`), PostgreSQL (`backend-nhom/sql/nep_day_du.sql`).
2. **Dùng mẫu thiết kế nào ở backend?**
   - Factory Method: `modules/order/factory/order.factory.js` (`BaseOrderFactory`, `DineInOrderFactory`, `TakeAwayOrderFactory`, `OrderFactory.getFactory(loai_don)`).
   - Facade: `modules/payment/payment.facade.js` (`PaymentFacade.pay`, `confirmManualPayment`).
   - Observer: `realtime/event-bus.js` (`EventEmitter`).
3. **Ở web có mẫu nào?** Adapter: `web/src/api/real/adapters.js` đổi bản ghi SQL thành đối tượng của giao diện. Observer: `subscribe(keys)` ở `web/src/api/realtime.js`, cùng hook `useLive`.
4. **Vì sao web chạy được khi không có backend?** Có chế độ mô phỏng: `mockRequest` và `mockStore` (`web/src/api/client.js`) lưu dữ liệu trong `localStorage`. `isRealApi()` (`web/src/api/apiMode.js`) đọc `VITE_USE_REAL_API` để chọn chế độ.
5. **Một yêu cầu đi qua những bước nào ở backend?** `helmet`, `cors`, `express.json` (`app.js`), rồi `authenticate`, `authorize`, `validate`, rồi service, rồi `withTx`.
6. **Xác thực thế nào?** JWT access và refresh (`shared/jwt.js`). `middlewares/authenticate.js` kiểm token, rồi kiểm `phien_dang_nhap.da_thu_hoi`, nên khóa tài khoản thì phiên mất hiệu lực ngay.
7. **Token hết hạn thì sao?** `web/src/api/real/http.js` (`refreshTokens`) gom các lệnh cùng nhận 401 lại, chỉ gọi `/auth/refresh` một lần, rồi chạy lại các lệnh đó.
8. **Phân quyền ở đâu?** Ở máy chủ: `authorize(...roles)` trả 403 `ROLE_NOT_ALLOWED` (`middlewares/authorize.js`). Ở web: `RequireRole.jsx` chặn route, `readOnly.js` ẩn nút ghi cho THU_NGAN.
9. **Kiểm dữ liệu vào thế nào?** Dùng zod qua `validate(schema)`. Lỗi trả `VALIDATION_ERROR` kèm `details` theo từng trường.
10. **Mật khẩu lưu ra sao?** Băm bằng bcrypt (`auth.service.js`, `bcrypt.compare` và `bcrypt.hash(…, 12)`). OTP cũng được băm (`auth.account.service.js`).
11. **Đăng nhập sai nhiều lần?** Đếm ở cột `so_lan_dang_nhap_sai`. Đạt `SO_LAN_DANG_NHAP_SAI_TOI_DA` (mặc định 5) thì đặt `khoa_den`; thời gian khóa là `THOI_GIAN_KHOA_PHUT` (15 phút).
12. **Chống tạo đơn trùng khi bấm hai lần?** Web gửi header `Idempotency-Key`. Backend lưu khóa vào bảng `khoa_idempotency` kèm `request_hash` (`order.service.js`): gửi lại cùng khóa thì nhận lại kết quả cũ.
13. **Hai người đặt cùng bàn cùng giờ?** Ràng buộc `ex_dat_ban_khong_trung EXCLUDE USING gist` trong DB, nên chỉ một bản ghi được ghi.
14. **Hai người cùng thanh toán một đơn?** `PaymentFacade.pay` khóa dòng đơn bằng `SELECT … FOR UPDATE` trong giao dịch.
15. **Tổng tiền tính ở đâu?** Trong DB: `fn_tinh_tong_tien_don`, gồm phí dịch vụ `PHI_DICH_VU_PHAN_TRAM` (5) và VAT `VAT_PHAN_TRAM` (8). Cấu hình `GIA_DA_BAO_GOM_VAT` quyết định giá đã gồm VAT hay cộng thêm. Web không tự tính tổng.
16. **Gửi bếp làm gì?** `POST /orders/:id/confirm` gọi `fn_gui_xuong_bep`, tạo phiếu bếp theo trạm chế biến.
17. **Trạng thái món?** `CHO_NAU`, `DANG_NAU`, `DA_XONG`, `DA_PHUC_VU`, `DA_HUY`. Trigger tự đổi trạng thái phiếu; web đổi sang mã nội bộ ở `web/src/utils/status.js`.
18. **Cột "Sẵn sàng ra món" lấy từ đâu?** Từ `toKitchenTickets` (`adapters.js`). Phiếu `HOAN_THANH` còn món `DA_XONG` vẫn được giữ; món nào cũng đã phục vụ hoặc hủy thì phiếu bị lọc khỏi màn bếp.
19. **Thời gian thực hoạt động ra sao?** Trigger gọi `pg_notify('nep_events')`; `realtime/pg-listener.js` nghe `LISTEN nep_events`; `realtime/socket.js` phát tới phòng `ROLE_*`. Web đổi sự kiện thành khóa dữ liệu (`web/src/api/real/socket.js`).
20. **Lỡ sự kiện socket thì sao?** Sơ đồ bàn và màn bếp tự làm mới định kỳ, chuông kiểm lại mỗi 30 giây. Ở chế độ mô phỏng, các tab báo nhau qua `BroadcastChannel`.
21. **Khách QR có cần đăng nhập không?** Không. `GET /public/qr/:token` cấp table token (`shared/table-jwt.js`), được kiểm ở `middlewares/authenticate-table.js`.
22. **Bàn đang có người, khách khác quét QR thì sao?** `POST /public/table-session/claim` trả 409 `TABLE_OCCUPIED`. Web (`pages/qr/QrLayout.jsx`) báo "Bàn đã có người", không mở thực đơn, gợi ý gọi nhân viên.
23. **Nhận chỗ mà không gọi món?** Backend v5 tự nhả bàn sau `QR_NHAN_CHO_PHUT` (mặc định 10 phút). Đã có đơn thì không nhả.
24. **Tồn kho món?** Cột `so_luong_ton` (null = không giới hạn). Web hiện "Còn X phần" khi còn từ 1 đến 5 (`showStockLabel`, `web/src/api/menu.js`). Đặt vượt thì nhận 409 `OUT_OF_STOCK`, và `stockError` (`web/src/api/real/orders.js`) báo "Món X chỉ còn N phần".
25. **Khách đặt bàn tự nhận bàn?** Dùng `POST /bookings/check-in-qr {ma_xac_thuc_qr}` (nút "Nhận bàn bằng QR" ở `pages/bookings/BookingPage.jsx`). Chỉ nhận được tối đa `DAT_BAN_NHAN_SOM_PHUT` (30) phút trước giờ hẹn.
26. **Nhật ký thao tác?** `withTx` đặt `app.ma_tai_khoan`; trigger `fn_audit_trigger` (ví dụ `trg_tai_khoan_99_audit`) ghi vào `nhat_ky_he_thong`.
27. **Kiểm thử web thế nào?**
   - Vitest: 536 test, ví dụ `src/api/real/round7.test.jsx`.
   - Playwright: 260 test, chạy trên bản build (`e2e/*.spec.js`).
   - Mỗi đợt chạy 3 lần giống nhau; kết quả ở `web/DOCS/kiem-thu-3-lan.txt`.
28. **Test chế độ thật khi không có máy chủ?** Dùng fetch giả trong Vitest (`real.test.js`, `round7.test.jsx`) và `page.route` trong Playwright (`e2e/real-backend.spec.js`), viết đúng tên trường theo hợp đồng API.
29. **Hạn chế còn lại?**
   - Khách vào bằng QR không có socket.
   - Phần nối API v5 ở web chưa chạy với backend v5 thật (mới kiểm bằng fetch giả).
   - OTP chưa gửi thật.
   - Chưa có API ca làm việc.
30. **Bảo vệ bí mật?** `.env` không có trong gói; gói nộp được quét `postgres://`, `JWT_*SECRET=`, `.npmrc`. Tài khoản demo chỉ dùng trên DB cục bộ.
