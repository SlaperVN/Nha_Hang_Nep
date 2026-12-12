# Ảnh chụp các màn đợt 1 (khổ 1440px)

## Cách tạo ảnh

- Ảnh do test `e2e/screens.spec.js` tạo ra trên Chrome, khung nhìn rộng 1440px, chụp toàn trang.
- Mỗi lần chạy `npm run test:all` (hoặc `npm run test:e2e`), ảnh được ghi đè.
- Test kiểm tra bề rộng trang đúng 1440px trước khi chụp.
- Ảnh gốc để so sánh nằm trong `D:\nha-hang\figma`.
- Chi tiết lý do của từng khác biệt: xem `../khac-biet-so-voi-figma.md`.

## Bảng so sánh với ảnh gốc

| Ảnh | Màn | Ảnh Figma gốc | Khác biệt chính so với thiết kế |
|---|---|---|---|
| `01-trang-chu-nha-hang.png` | Trang chủ nhà hàng | `Nếp — Trang chủ nhà hàng.png` | Giá dạng `128.000đ` (ảnh: `128.000 ₫`). Ghi chú giá đổi thành "chưa gồm phí dịch vụ và VAT". Ảnh món và không gian cắt từ PNG gốc nên kém nét hơn. Logo vẽ lại bằng SVG. |
| `02-dang-nhap.png` | Đăng nhập | `Nếp — Đăng nhập khách hàng.png` | Nhãn nhỏ "Tài khoản Nếp" (ảnh: "Tài khoản khách hàng"), vì màn dùng chung 4 vai trò. Nút "Đăng nhập" (ảnh: "Đăng Nhập tài khoản"). Thêm khung "Tài khoản mẫu". |
| `03-dang-nhap-khong-thanh-cong.png` | Đăng nhập sai | `Nếp — Đăng nhập không thành công.png` | Nội dung lỗi giữ như ảnh. Thêm khung "Tài khoản mẫu". |
| `04-dang-nhap-tam-khoa.png` | Tài khoản tạm khóa 15 phút | *không có trong ảnh* | Màn bổ sung theo phong cách màn lỗi đăng nhập. |
| `05-dang-ky.png` | Đăng ký | `Nếp — Đăng ký khách hàng.png` | Giữ như ảnh. Không có trường tên đăng nhập (câu hỏi Q1). |
| `06-dang-ky-kiem-tra-thong-tin.png` | Đăng ký: lỗi từng trường | `Nếp — Kiểm tra thông tin đăng ký.png` | Câu lỗi mật khẩu nêu cụ thể phần thiếu, ví dụ "Mật khẩu chưa đủ 8 ký tự, thiếu chữ hoa và số.". |
| `07-dang-ky-thanh-cong.png` | Đăng ký thành công | `Nếp — Đăng ký thành công.png` | Hiện thêm email vừa đăng ký. |
| `08-quen-mat-khau.png` | Quên mật khẩu | `Nếp — Quên mật khẩu.png` | Trước khi gửi chưa hiện hộp "Đã tiếp nhận yêu cầu"; ảnh gốc là trạng thái đã gửi (xem ảnh 09). |
| `09-quen-mat-khau-da-gui.png` | Quên mật khẩu: đã gửi | `Nếp — Quên mật khẩu.png` | Nội dung nói rõ gửi mã OTP 10 phút. Thêm nút "Nhập mã OTP" và "Gửi lại yêu cầu". |
| `10-dat-lai-mat-khau-otp-sai.png` | Nhập OTP và đặt lại mật khẩu | *không có trong ảnh* | Màn bổ sung: 6 ô OTP, lỗi OTP sai, "Gửi lại mã OTP". |
| `11-trang-chu-khach-hang.png` | Trang chủ khách | `Nếp — Trang chủ khách hàng.png` | Bỏ mục "Tư vấn" và nút "Tư vấn". Các bước theo dõi đơn đổi thành Mới → Đang chế biến → Sẵn sàng → Hoàn tất. "Mang đi · Giờ lấy dự kiến" (ảnh: giao hàng). Giỏ hàng (0) vì giỏ mẫu rỗng. |
| `12-trang-chu-phuc-vu.png` | Trang chủ phục vụ | `Nếp — Tổng quan phục vụ mới.png` | Thêm mục menu "Sơ đồ bàn". Thẻ chỉ số "Đơn mới"/"Sẵn sàng" (ảnh: "Đơn chờ bếp"/"Hoàn tất món"). Trạng thái đặt bàn theo đặc tả (Đã đặt, Đã nhận bàn). Tiền dạng `594.000đ`. |
| `13-trang-chu-bep.png` | Trang chủ bếp | `Nếp — Trang chủ nhân viên bếp.png` | Bộ lọc "Mang đi" (ảnh: "Giao đi"). Thêm phiếu mang đi `#M12`. Phiếu chờ quá 15 phút có viền đỏ. Phiếu `#044` có cảnh báo hủy món. Mỗi phiếu có nút in. Nhãn trạng thái theo quy ước. |
| `14-trang-chu-quan-ly.png` | Trang chủ quản lý | `Nếp — Trang chủ quản lý.png` | Menu 9 mục (thêm "Quản lý đặt bàn", "Voucher & phí", "Cấu hình"). Tình trạng bàn đủ 5 trạng thái. "Mang đi" (ảnh: "Giao đi"). Trạng thái đơn theo quy ước. |
| `15-thong-tin-ca-nhan.png` | Thông tin cá nhân | `Nếp — Thông tin cá nhân.png` | Đặt trong khu làm việc có thanh bên (ảnh: khung công khai có ảnh bên trái). Thêm khối Tài khoản/Bảo mật. |
| `16-doi-mat-khau.png` | Đổi mật khẩu | *không có trong ảnh* | Màn bổ sung theo phong cách Thông tin cá nhân. |
| `17-trang-tam-dot-sau.png` | Trang tạm (ví dụ Quản lý bàn) | `Nếp — Quản lý bàn.png` | Chưa dựng: chỉ có tiêu đề và mã chức năng (đợt sau). |
| `18-trang-thai-dang-tai.png` | Trạng thái đang tải | `Nếp — Trạng thái đang tải.png` | Đặt trong khung đầy đủ 1440px (ảnh gốc là khung 1000px rút gọn). |
| `19-trang-thai-trong.png` | Trạng thái trống (bếp) | `Nếp — Trạng thái trống theo vai trò.png` | Ảnh gốc gộp 4 vai trò trên một trang; web hiện đúng thẻ của vai trò đang đăng nhập. |
| `20-trang-thai-loi-tai.png` | Lỗi tải và thử lại (bếp) | `Nếp — Lỗi tải đơn và thử lại.png` | Đặt trong khung đầy đủ 1440px; nội dung giữ như ảnh. |
| `21-menu-tai-khoan-mo-rong.png` | Menu tài khoản | `Nếp — Menu tài khoản mở rộng.png` | Thêm mục "Đổi mật khẩu". Chân menu: "…trở về màn hình đăng nhập". |
| `22-xac-nhan-dang-xuat.png` | Xác nhận đăng xuất | `Nếp — Xác nhận đăng xuất.png` | Nội dung: "…trở về màn hình đăng nhập" (ảnh: "trang chủ Nếp"), theo TC-AUTH-11. |
| `23-khong-co-quyen-truy-cap.png` | Mở trang của vai trò khác | *không có trong ảnh* | Màn bổ sung: hộp cảnh báo trên trang chủ của vai trò hiện tại. |
