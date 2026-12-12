# Kịch bản demo 10 phút — Nếp

**Chuẩn bị (trước giờ demo):**
- Backend v5 chạy trên DB **cục bộ** dựng từ `nep_day_du.sql` (xem `backend-nhom/BAN-GIAO.md` mục 2).
- Chạy thêm `backend-nhom/sql/08_qr_demo_TUY_CHON.sql` (chỉ trên DB demo) để Bàn 05 có mã QR `QR-BAN-05`. Không chạy file này thì lấy mã QR của bàn ở **Quản lý > Bàn** (mã có phân biệt chữ hoa/thường).
- Web chạy `npm run dev` với `VITE_USE_REAL_API=true`.
- Mở sẵn 3 cửa sổ trình duyệt: **Khách** (ẩn danh), **Phục vụ**, **Bếp**. Thêm một cửa sổ **Quản lý** nếu kịp.
- Nếu nối backend lỗi: tắt chế độ thật (`VITE_USE_REAL_API=false`) rồi demo bằng dữ liệu mô phỏng. Mô phỏng dùng mật khẩu `Abc@12345` (tài khoản `khach01`, `phucvu01`, `daubep01`, `quanly01`).

**Tài khoản demo khi chạy backend thật** (mật khẩu `Admin@123`, chỉ dùng cho demo, đổi hoặc khóa sau khi nộp):

| Vai trò | Tài khoản |
|---|---|
| Quản lý | `admin` |
| Phục vụ | `phucvu01` |
| Đầu bếp | `daubep01` |
| Thu ngân (chỉ đọc) | `thungan01` |
| Khách hàng | `khach01` |

| Phút | Vai | Bước | Điều cần chỉ ra |
|---|---|---|---|
| 0:00–1:00 | Người trình bày | Giới thiệu kiến trúc 3 lớp (`MO-TA-HE-THONG.md` mục 1) | FE React, BE Express, PostgreSQL; luật nằm trong DB |
| 1:00–2:30 | Khách (ẩn danh) | Mở `http://localhost:5173/qr/QR-BAN-05`. Bàn trống thì bấm **Nhận bàn**. Thêm 2 món, vào giỏ, bấm **Gửi** | Table token; thông báo giữ chỗ; món hết bị khóa; "Còn X phần" khi còn ít |
| 2:30–3:30 | Phục vụ `phucvu01` | Thấy toast **"Đơn mới"** và chuông. Vào **Quản lý đơn món**, mở đơn, bấm **Gửi bếp** | Socket `order:created`; đơn `MOI_TAO` sang gửi bếp; một phiếu cho mỗi trạm |
| 3:30–4:30 | Bếp `daubep01` | **Đơn vào bếp** hiện phiếu mới. Bấm **Bắt đầu chế biến**, rồi ✓ từng món | `kitchen:newTicket`; trigger chuyển phiếu; cột "Sẵn sàng ra món" |
| 4:30–5:15 | Phục vụ | Toast **"Món đã xong"**. Bấm **Đã phục vụ** | `item:ready`; phiếu rời màn bếp, sang **Lịch sử chế biến** |
| 5:15–6:30 | Phục vụ | **Quản lý thanh toán**: chọn đơn, xem tạm tính, phí dịch vụ 5%, VAT 8%. Thu **tiền mặt** | Tổng do DB tính (`fn_tinh_tong_tien_don`, BR-13; cấu hình GIA_DA_BAO_GOM_VAT); hóa đơn có số; bàn sang **Đang dọn** |
| 6:30–7:00 | Phục vụ | **Sơ đồ bàn**: bàn 05 "Đang dọn", bấm **Dọn xong** | `table:changed` cập nhật ngay ở cửa sổ khác |
| 7:00–8:00 | Khách `khach01` | Đăng nhập, **Đặt bàn**: chọn ngày giờ, **Kiểm tra bàn trống**, xác nhận. Ở "Đặt bàn của tôi" có nút **Nhận bàn bằng QR** | `/bookings/availability`; giờ theo giờ mở cửa; nhận được trong 30 phút trước giờ hẹn |
| 8:00–9:00 | Thu ngân `thungan01` | Mở Sơ đồ bàn, Đơn món | Thu ngân chỉ xem: không có nút đổi trạng thái hay gửi bếp; thanh toán vẫn làm được |
| 9:00–10:00 | Quản lý `admin` | **Báo cáo** (30 ngày, nhóm tuần/tháng, **Xuất Excel**), **Thực đơn** (sửa "Số phần còn lại"), **Khách hàng** (khóa/mở khóa), **Nhật ký** | Quản trị đầy đủ; nhật ký ghi người thao tác (BR-09) |

**Câu chốt:** web có 536 unit test và 260 test e2e (mock) chạy 3 lần giống nhau. Backend có các bộ kiểm thử trên PostgreSQL thật (`backend-nhom/kiem-thu`, bản v5 ở `claude/backend-v5`).

**Lưu ý khi demo:**
- `kitchen:newTicket` chỉ phát khi bấm **Gửi bếp**, không phát lúc khách gọi món.
- Khách vào bằng QR không có socket, nên phải tải lại trang đơn của bàn để thấy món đổi trạng thái.
- Không dùng DB Render dùng chung cho demo thử.
