# Nếp — Giao diện quản lý đặt món và vận hành bếp

Đồ án nhóm 3 (SEP). Giao diện React (Vite) cho 4 vai trò: Khách hàng, Nhân viên phục vụ, Đầu bếp, Quản lý.

> **Dữ liệu mặc định là mô phỏng** (riêng thực đơn có thể đọc từ backend thật, xem mục bên dưới). Ngoài thực đơn, FE chưa nối backend: dữ liệu nằm trong trình duyệt (`src/mock`, `src/api`, localStorage), "thời gian thực" dùng BroadcastChannel giữa các tab. Giờ hệ thống cố định ở **28/10/2026 19:30** (GMT+7) để demo và test ổn định. Hợp đồng API để nối backend: [`DOCS/API-HOP-DONG.md`](DOCS/API-HOP-DONG.md).

## Cài và chạy

Yêu cầu: Node.js 20+ (đã thử với 24). Chạy trong thư mục `web`:

```bash
npm install          # cài gói (cache npm đặt trong dự án bằng .npmrc)
npm run dev          # chạy thử: http://localhost:5173
npm run build        # bản dựng vào dist/
npm run test:all     # build + Vitest + Playwright (cần Chrome và Edge cài sẵn trên máy)
```

Trên máy nhóm, các lệnh được chạy qua `node scripts/with-tmp.mjs <lệnh>` để thư mục tạm nằm trong `D:\nha-hang\tools\tmp` (ví dụ `node scripts/with-tmp.mjs npm run test:all`).

## Bật chế độ backend thật (Bước 2A: thực đơn; Bước 2B: luồng nhân viên, QR)

Mặc định FE chạy hoàn toàn bằng dữ liệu mô phỏng. Có thể cho **phần thực đơn của khách** (`/khach/thuc-don`, chi tiết món) đọc từ backend của nhóm (`GET /api/v1/menu`, `GET /api/v1/menu/:id`); mọi phần khác (giỏ, đơn, bếp, bàn, thanh toán…) vẫn là mô phỏng.

1. Chạy backend của nhóm ở `http://localhost:5000` (xem `D:\nha-hang\backend-nhom\backend`; `.env` của backend do chủ dự án giữ, không đưa vào web).
2. Tạo `web/.env.local` (đã bị `.gitignore` bỏ qua) từ `web/.env.example`, đặt `VITE_USE_REAL_API=true`. Để `VITE_API_BASE_URL` trống để đi qua proxy `/api` của Vite (tránh CORS). Hoặc đặt biến ngay trên dòng lệnh.
3. `npm run dev` rồi mở `/khach/thuc-don`.

Backend tắt hoặc lỗi: trang hiện "Chưa tải được thực đơn" kèm nút **Dùng dữ liệu mô phỏng** (lưu lựa chọn `nep.apiMode=mock` trong trình duyệt). Muốn bật lại backend thật: xóa khóa `nep.apiMode` trong localStorage (hoặc đặt `real`).

**Ngoại lệ có chủ đích:** chỉ thư mục `src/api/real/` có mã gọi mạng thật (`fetch`). Phần còn lại của `src/api` không gọi mạng. Test tự động không bao giờ gọi backend thật: Vitest dùng `fetch` giả, Playwright chặn `/api/v1/menu` bằng `page.route`.

Kiểm tra thực tế một lần (cần backend và `npm run dev` đang chạy với chế độ thật): `node scripts/kiem-tra-thuc-don-that.mjs http://localhost:5173 96` → in số món, ghi ảnh vào `DOCS/anh-chup/`.

### Bước 2B — các luồng nhân viên và QR với backend thật

Khi `VITE_USE_REAL_API=true`, các phần sau gọi backend thật: đăng nhập nhân viên, QR gọi món, đơn hàng, bếp, sơ đồ bàn (chuyển/gộp), thanh toán tiền mặt, báo cáo, voucher, cấu hình, nhật ký, nhân viên, thời gian thực (socket.io). Chi tiết và danh sách chức năng backend còn thiếu: `DOCS/DOI-CHIEU-BACKEND.md` mục h.
- Đăng nhập bằng **tài khoản nhân viên do nhóm cấp** (tài khoản mẫu `khach01`, `phucvu01`… chỉ dùng ở chế độ mô phỏng). Thu ngân dùng màn Phục vụ.
- Khách mở `/qr/<ma_xac_thuc_qr>` (mã bí mật của bàn trong database, không phải `QR-BAN-05`).
- Đơn mới ở trạng thái `MOI_TAO`: nhân viên bấm **Gửi bếp** ở màn cập nhật đơn thì phiếu mới vào bếp.
- Chức năng backend chưa có (đặt bàn, đăng ký, CRUD bàn, QR thanh toán, lịch sử hóa đơn…) hiện thông báo "chưa có trên backend"; menu Đặt bàn bị ẩn.
- Test tự động vẫn không gọi backend thật: `src/api/real/real.test.js` dùng fetch và socket giả, `e2e/real-backend.spec.js` giả lập bằng `page.route` và chặn `/socket.io`.

## Tài khoản thử

Mật khẩu chung: **Abc@12345**

| Tài khoản | Vai trò | Trang chủ |
|---|---|---|
| `khach01` | Khách hàng | `/khach` |
| `phucvu01` | Nhân viên phục vụ | `/phuc-vu` |
| `daubep01` | Đầu bếp | `/bep` |
| `quanly01` | Quản lý | `/quan-ly` |

Ở màn đăng nhập có nút "Khôi phục dữ liệu tài khoản mẫu". Muốn xóa toàn bộ dữ liệu demo: xóa localStorage của trang (các khóa `nep.*`).

## Gọi món tại bàn bằng QR (không cần đăng nhập)

Mở **`/qr/QR-BAN-05`** (bàn A05, đang phục vụ). Mã bàn chưa mở để thử: `/qr/QR-BAN-01`. Mã sai: `/qr/ABC`.

## Đường dẫn chính

| Vai trò | Màn |
|---|---|
| Khách hàng | `/khach/thuc-don` (thực đơn, combo), `/khach/gio-hang`, `/khach/dat-mon` (mang đi), `/khach/don-hang` và `/khach/don-hang/:id` (theo dõi món), `/khach/don-hang/:id/thanh-toan` (QR), `/khach/don-hang/:id/hoa-don`, `/khach/dat-ban` |
| Nhân viên phục vụ | `/phuc-vu/so-do-ban`, `/phuc-vu/dat-ban`, `/phuc-vu/don-mon` (tạo, gọi thêm, hủy món), `/phuc-vu/thanh-toan` (thu tiền, hóa đơn, mã khuyến mãi), `/phuc-vu/tien-do-bep` |
| Đầu bếp | `/bep` và `/bep/don-vao-bep` (phiếu bếp, in 80mm), `/bep/tinh-trang-mon` (báo hết món) |
| Quản lý | `/quan-ly/don-hang`, `/quan-ly/ban`, `/quan-ly/dat-ban`, `/quan-ly/thanh-toan`, `/quan-ly/thuc-don`, `/quan-ly/voucher`, `/quan-ly/bao-cao`, `/quan-ly/nhan-su`, `/quan-ly/cau-hinh`, `/quan-ly/nhat-ky` |

Thử "thời gian thực": mở 2 tab (ví dụ tab bếp `/bep` và tab QR `/qr/QR-BAN-05`), gọi món ở tab QR, phiếu hiện ở tab bếp kèm âm báo.

## Tài liệu

- `DOCS/TIEN-DO.md`: tiến độ, kết quả test, phân chia 139 test case.
- `DOCS/khac-biet-so-voi-figma.md`: điểm khác ảnh thiết kế, màn bổ sung.
- `DOCS/API-HOP-DONG.md`: hợp đồng API, thực thể, quy tắc nghiệp vụ để nối backend.
- `DOCS/DOI-CHIEU-BACKEND.md`: đối chiếu với backend của nhóm, lỗi đã thấy, kế hoạch nối, kết quả chạy thật.
- `DOCS/anh-chup/`: ảnh màn hình 1440px và 390px.
- `../tools/DANH-SACH-CAI-DAT.md`: gói đã cài và nơi lưu.

## Bản nộp

- `D:\nha-hang\nop-bai\web-nhom03.zip`: mã nguồn web + tài liệu + ảnh chụp (không có node_modules, dist, .env). Sau khi giải nén: `npm ci` rồi `npm run dev`. Muốn chạy test: cần Chrome (và Edge cho test @cross) đã cài trên máy, rồi `npm run test:all`.
- `D:\nha-hang\nop-bai\backend-doi-chieu.zip`: `DOI-CHIEU-BACKEND.md` và `API-HOP-DONG.md` cho nhóm backend.
- Đóng gói lại: `powershell -ExecutionPolicy Bypass -File D:\nha-hang\tools\tmp\dong-goi.ps1`.
