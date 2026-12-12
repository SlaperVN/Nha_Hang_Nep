# Khác biệt so với Figma — Đợt 1

Nguồn chuẩn: ảnh trong `D:\nha-hang\figma` (73 PNG, rộng 1440px).
Các khác biệt dưới đây là **có chủ ý**: theo quy ước nghiệp vụ của nhóm, theo quyết định đã hỏi, hoặc là màn bổ sung không có trong ảnh.

Ký hiệu cột "Lý do":
- **QƯ**: quy ước nghiệp vụ của nhóm, ghi đè ảnh.
- **QĐ**: nhóm đã chọn khi được hỏi trong đợt 1.
- **BS**: màn hoặc trạng thái bổ sung, không có trong ảnh.
- **KT**: giới hạn kỹ thuật hoặc dữ liệu mẫu.

## 1. Quy ước chung (áp dụng mọi màn)

| Hạng mục | Trong ảnh | Trên web | Lý do |
|---|---|---|---|
| Định dạng tiền | `128.000 ₫`, `128.000 đ` (có khoảng trắng, ký hiệu ₫) | `128.000đ` (không khoảng trắng, chữ đ) — hàm `formatMoney` | QƯ |
| Ngày giờ | Lẫn lộn: `25 / 10 / 2026`, `19:28`, `28/10/2026 20:00` | `dd/MM/yyyy HH:mm` theo GMT+7 (hàm `formatDateTime`); cột chỉ có giờ thì dùng `HH:mm` | QƯ |
| Trạng thái order | Chờ bếp nhận, Chờ xác nhận, Đang chuẩn bị, Hoàn thành, Hoàn tất món… | Mới, Đang chế biến, Sẵn sàng, Hoàn tất, Đã thanh toán, Đã hủy | QƯ |
| Trạng thái món | Xong, Chờ phục vụ nhận… | Mới, Đang nấu, Sẵn sàng, Đã phục vụ, Đã hủy | QƯ |
| Trạng thái bàn | Có khách, Trống, Đã đặt, Chờ dọn, Đang sử dụng | Trống, Đã đặt trước, Đang phục vụ, Chờ thanh toán, Đang dọn | QƯ |
| Màu trạng thái bàn | Chỉ có 4 màu, không có "Chờ thanh toán" | Thêm màu xanh xám `#4F6D7A` cho "Chờ thanh toán" (biến `--table-waiting-payment`) | QƯ |
| Nhãn món hết | `Tạm hết món` | `Hết món` | QƯ |
| Giao hàng | "Giao tận nơi", "Giao đi", "Phí giao hàng", bước "Đang giao" | Bỏ toàn bộ; thay bằng "Mang đi" (tên, SĐT, giờ lấy) | QƯ |
| Ghi chú giá | "Giá đã bao gồm VAT" | "Giá món chưa gồm phí dịch vụ và VAT (được tách dòng trên hóa đơn)" | QƯ |
| Dấu bông lúa của logo | Ảnh bitmap | Vẽ lại bằng SVG nét mảnh, gần giống, không trùng khít | KT |
| Ảnh món, ảnh không gian | Ảnh trong thiết kế | Cắt từ chính các PNG thiết kế (`public/images`); độ phân giải thấp hơn ảnh gốc | KT |

## 2. Khung ứng dụng và menu

| Màn / thành phần | Ảnh gốc | Khác biệt | Lý do |
|---|---|---|---|
| Menu Nhân viên phục vụ | Có 3 phiên bản menu khác nhau ("Trang chủ nhân viên phục vụ", "Trang chủ nhân viên", "Tổng quan phục vụ mới") | Dùng bộ "mới": Trang chủ, Quản lý đặt bàn, Quản lý đơn món, Quản lý thanh toán, Tiến độ bếp; **thêm "Sơ đồ bàn"** (mục thứ 2) | QĐ |
| Menu Quản lý | "Trang chủ quản lý" có 6 mục, "Quản lý bàn" có 7 mục | 7 mục như "Quản lý bàn" **+ "Voucher & phí" + "Cấu hình"** (ADMIN-11, ADMIN-08) | QĐ |
| Khách đã đăng nhập | Trang chủ dùng thanh bên trái; thực đơn, giỏ hàng, đơn hàng dùng thanh ngang công khai | Mọi trang của khách đã đăng nhập dùng thanh bên trái; trang công khai (trang chủ nhà hàng, đăng nhập, đăng ký) giữ thanh ngang | QĐ |
| Mục "Tư vấn" của khách | Có trong menu và nút "Tư vấn" ở trang chủ khách | Bỏ khỏi menu và bỏ nút "Tư vấn" ở dải "Dành một chiếc bàn…" | QĐ |
| Menu tài khoản mở rộng | Thông tin cá nhân, Đăng xuất | Thêm "Đổi mật khẩu"; ở trang công khai thêm "Trang của tôi" | BS |
| Hộp xác nhận đăng xuất | "…sẽ trở về trang chủ Nếp" | "…sẽ trở về màn hình đăng nhập"; sau khi đăng xuất chuyển về `/dang-nhap` (theo TC-AUTH-11) | QƯ |
| Thanh trên Nhân viên phục vụ | Có ô tìm kiếm | Ô tìm kiếm chỉ là giao diện, chưa tìm thật | KT (đợt sau) |
| Chuông thông báo | Có chấm vàng | Chỉ là giao diện, chưa có danh sách thông báo | KT (đợt sau) |
| Khối ca làm (thanh bên) | `CA TỐI · 28/10/2026 · 17:30 – 22:00` | Giữ nguyên, lấy từ dữ liệu mẫu `mock/dashboards.js` | — |
| Thông báo khi mở trang sai vai trò | Không có trong ảnh | Hộp cảnh báo "Không có quyền truy cập" trên trang chủ của vai trò hiện tại | BS |
| Bố cục điện thoại | Không có ảnh điện thoại | Thanh bên thành ngăn kéo (nút ☰), lưới về 1 cột; không cuộn ngang ở 390px | BS |

## 3. Màn xác thực

| Màn | Ảnh gốc | Khác biệt | Lý do |
|---|---|---|---|
| Đăng nhập | Nút "Đăng Nhập tài khoản" (màn thường) và "Đăng nhập" (màn lỗi) không thống nhất | Dùng thống nhất "Đăng nhập" | QƯ (nhất quán) |
| Đăng nhập | Nhãn nhỏ "Tài khoản khách hàng" | "Tài khoản Nếp", vì màn dùng chung cho 4 vai trò | QĐ (dùng chung một màn đăng nhập) |
| Đăng nhập | — | Thêm khung "Tài khoản mẫu" (bấm để điền khach01, phucvu01, daubep01, quanly01) và nút "Khôi phục dữ liệu tài khoản mẫu" | BS (đợt 1 dùng dữ liệu mẫu) |
| Đăng nhập | Chỉ có lỗi sai thông tin | Thêm lỗi "Tài khoản tạm khóa 15 phút" (sau 5 lần sai), "Tài khoản đã bị khóa" (Quản lý khóa), "Phiên làm việc đã hết hạn" (30 phút), thông báo "Bạn đã đăng xuất" và "Mật khẩu đã được đặt lại" | BS |
| Đăng ký | Có trường SĐT, email, mật khẩu; **không có trường tên đăng nhập** | Giữ như ảnh: bắt buộc cả SĐT và email (đặc tả ghi "email hoặc số điện thoại"); đăng nhập bằng email, tên đăng nhập sinh tự động từ phần trước @ của email; chưa chặn trùng SĐT | Giữ ảnh, chờ nhóm quyết |
| Đăng nhập | Thông báo lỗi "Email, tên đăng nhập hoặc mật khẩu chưa đúng…" | Giữ câu trong ảnh; đặc tả AUTH-02 ghi "Tên đăng nhập hoặc mật khẩu không đúng". Hai câu cùng ý, đều không lộ tài khoản có tồn tại hay không | Giữ ảnh, chờ nhóm quyết |
| Quên mật khẩu | Chỉ nhập email | Chỉ nhập email; đặc tả AUTH-05 cho phép email hoặc số điện thoại | Giữ ảnh, chờ nhóm quyết |
| Đăng ký | Gợi ý mật khẩu "chữ hoa, chữ thường và số" | Kiểm tra đúng quy tắc này; thông báo lỗi nêu cụ thể phần thiếu (ví dụ "Mật khẩu chưa đủ 8 ký tự, thiếu chữ hoa và số.") | — |
| Đăng ký | Không có ảnh lỗi email đã dùng cho khách (chỉ có ở màn nhân viên) | Báo tại trường Email: "Email này đã được dùng cho một tài khoản khác…" | BS |
| Đăng ký thành công | Giữ nguyên | Hiện thêm email vừa đăng ký; mở trực tiếp URL mà chưa đăng ký sẽ quay về màn Đăng ký | BS |
| Quên mật khẩu | Thông báo "hướng dẫn đặt lại mật khẩu" | Nói rõ là gửi **mã OTP** (hiệu lực 10 phút, dùng một lần); sau khi gửi có nút "Nhập mã OTP" | QƯ |
| Nhập OTP và đặt lại mật khẩu | **Không có trong ảnh** | Màn mới `/quen-mat-khau/dat-lai` theo phong cách màn Quên mật khẩu: 6 ô OTP, mật khẩu mới, xác nhận; lỗi OTP sai, hết hạn, đã dùng; "Gửi lại mã OTP" (chờ 60 giây) | BS |
| Hộp thư mô phỏng | — | Chỉ hiện khi chạy `npm run dev`: hiển thị mã OTP vừa gửi để kiểm thử (bản build không có; mã OTP luôn được ghi ra console) | BS |
| Thông tin cá nhân | Nằm trong khung công khai (ảnh trái, biểu mẫu phải) | Nằm trong khu làm việc của từng vai trò (thanh bên trái); thêm khối "Tài khoản" (tên đăng nhập, vai trò, trạng thái) và liên kết "Đổi mật khẩu" | QĐ (layout) + BS |
| Đổi mật khẩu | **Không có trong ảnh** | Màn mới `<vai trò>/doi-mat-khau` theo phong cách Thông tin cá nhân; lỗi mật khẩu cũ sai, mới trùng cũ, không khớp, mật khẩu yếu | BS |

## 4. Trang chủ theo vai trò

| Màn | Ảnh gốc | Khác biệt | Lý do |
|---|---|---|---|
| Trang chủ nhà hàng | Giá kèm ₫; nút "+" trên thẻ món | Giá `128.000đ`; bấm "+", "Đặt món ngay" hoặc "Đặt bàn ngay" khi chưa đăng nhập thì chuyển sang đăng nhập (BR-17, TC-BOOK-06) | QƯ |
| Trang chủ nhà hàng | Biểu mẫu "Hẹn một bữa ngon" gửi ngay | Biểu mẫu chuyển sang màn Đặt bàn của khách (đợt sau), giữ dữ liệu đã nhập; ô ngày là ô chọn ngày của trình duyệt | KT (đợt sau) |
| Trang chủ quản lý | Thẻ "Bàn có khách"; tình trạng bàn có 4 dòng | Thẻ "Bàn đang phục vụ"; tình trạng bàn đủ 5 trạng thái theo quy ước | QƯ |
| Trang chủ quản lý | Chân biểu đồ "Giao đi · 4.000.000 ₫" | "Mang đi · 4.000.000đ" | QƯ |
| Trang chủ quản lý | "Doanh thu đã thu … Gồm VAT" | "… Gồm phí dịch vụ và VAT" | QƯ |
| Trang chủ quản lý | Nút chọn ngày, biểu đồ | Nút chọn ngày chưa mở lịch; biểu đồ vẽ bằng CSS | KT (đợt sau) |
| Trang chủ nhân viên bếp | Bộ lọc "Giao đi (0)" | "Mang đi (n)"; thêm một phiếu mang đi mẫu (`#M12`, tên khách, giờ lấy) | QƯ |
| Trang chủ nhân viên bếp | Chỉ tô viền phiếu chờ lâu | Phiếu chờ **quá 15 phút** có viền đỏ, dòng thời gian "… phút · quá 15 phút" và thẻ "Chờ lâu nhất" tô đỏ (TC-KIT-13) | QƯ |
| Trang chủ nhân viên bếp | Không có cảnh báo hủy món | Phiếu `#044` có dòng cảnh báo đỏ "Quản lý đã hủy …"; món bị hủy gạch ngang kèm nhãn "Đã hủy" (TC-KIT-12) | BS |
| Trang chủ nhân viên bếp | Không có nút in | Mỗi phiếu có nút in phiếu bếp (biểu tượng máy in); đợt 1 chỉ hiện thông báo mô phỏng (KITCHEN-05) | BS |
| Trang chủ nhân viên bếp | Trạng thái từng món chỉ có chữ "Xong" | Cột "Đang chế biến" hiện nhãn trạng thái từng món (Sẵn sàng / Đang nấu) | QƯ |
| Trang chủ nhân viên bếp | Nút "Bắt đầu chế biến", "Đánh dấu sẵn sàng" | Bấm được: phiếu chuyển cột theo đúng thứ tự Mới → Đang chế biến → Sẵn sàng (dữ liệu mẫu, chưa đồng bộ thời gian thực) | KT |
| Trang chủ phục vụ ("Tổng quan phục vụ mới") | Thẻ "Đơn chờ bếp", "Hoàn tất món" | "Đơn mới", "Sẵn sàng" | QƯ |
| Trang chủ phục vụ | Trạng thái đặt bàn "Chờ xác nhận", "Đã xác nhận", "Đã đến"; thao tác "Xác nhận" | Theo đặc tả mục 3.4.4: Đã đặt, Đã nhận bàn, Đã hủy, Quá hạn; thao tác "Nhận bàn" cho đặt bàn ở trạng thái Đã đặt | QƯ (đặc tả) |
| Trang chủ phục vụ | Khối "Thanh toán": "Hoàn tất món · Tiền mặt" | "Sẵn sàng · Tiền mặt" | QƯ |
| Trang chủ khách hàng | "Bữa ngon đang đến" có 4 bước Đã nhận → Đang nấu → Đang giao → Đã đến; "Dự kiến nhận: 19:50 – 20:00" | 4 bước theo trạng thái order: Mới → Đang chế biến → Sẵn sàng → Hoàn tất; dòng "Mang đi · Giờ lấy dự kiến: 19:50" | QƯ |
| Trang chủ khách hàng | Giỏ hàng (4) | Số trong giỏ lấy từ giỏ thật (mô phỏng); bấm "Thêm vào giỏ" thì số tăng; món hết có nhãn "Hết món", nút bị khóa | — |
| Trang chủ khách hàng | Chỉ có nút "Tìm kiếm" | Tìm kiếm chuyển sang `/khach/thuc-don?q=…` (màn đợt sau) | KT |
| Trạng thái đang tải / trống / lỗi | Chỉ có ảnh minh họa chung (khổ 1000px) | Làm thành thành phần dùng chung; mở bằng tham số URL `?demo=dang-tai`, `?demo=trong`, `?demo=loi` trên các trang chủ vai trò | BS |

## 5. Chưa so khớp được (để đợt sau)

Các màn sau mới có trang tạm, chưa dựng giao diện. Danh sách đầy đủ ở `src/auth/roles.js`, biến `PLACEHOLDER_PAGES`.

- Thực đơn & đặt món, chi tiết món, giỏ hàng, thanh toán, đơn hàng của khách
- Đặt bàn, đặt tiệc
- Sơ đồ bàn, quản lý đặt bàn, đơn món, thanh toán, tiến độ bếp của phục vụ
- Đơn vào bếp, món đang làm, lịch sử, tình trạng món của bếp
- Đơn hàng, bàn, đặt bàn, thực đơn, nhân sự, báo cáo, voucher, cấu hình của quản lý
- Trang Liên hệ

## 6. Đợt 2A-1 — Thực đơn, giỏ hàng, đặt mang đi, đơn hàng của khách

| Màn | Ảnh gốc | Khác biệt | Lý do |
|---|---|---|---|
| Thực đơn `/khach/thuc-don` | `Nếp — Thực đơn & đặt món.png` | Dùng khung thanh bên của khách (ảnh: thanh ngang công khai) | QĐ |
| Thực đơn | Nhãn "Tạm hết món"; khối giỏ có "Giao tận nơi · 35–45 phút", "Phí giao hàng" | Nhãn "Hết món"; khối giỏ ghi "Mang đi · Tự đến lấy tại Nếp", bỏ phí giao hàng; nút "Đặt món mang đi" (ảnh: "Tiến hành thanh toán") | QƯ |
| Thực đơn | Có 6 món | Thêm món "Phở bò tái lăn" để kiểm thử tìm "Phở" (TC-MENU-04) — ảnh món tạm dùng ảnh mâm cơm; có món ẩn (Canh chua) không hiện | KT (dữ liệu mẫu) |
| Thực đơn | Không có trạng thái không tìm thấy | Thêm "Không tìm thấy món phù hợp" + "Xem toàn bộ thực đơn" | BS |
| Thực đơn (390px) | Không có ảnh điện thoại | Giỏ nhỏ ẩn, thay bằng nút "Xem giỏ hàng (n)" | BS |
| Chi tiết món | "Đã bao gồm VAT"; ghi chú 26/200 | "Chưa gồm phí dịch vụ và VAT"; ô ghi chú không cắt ngầm — quá 200 ký tự hiện lỗi và khóa nút thêm (TC-ORD-13) | QƯ |
| Chi tiết món | — | Món hết: nhãn "Hết món", nút "Hết món" bị khóa; sau khi thêm hiện hộp "Đã thêm vào giỏ" | BS |
| Giỏ hàng | Bước "Giỏ hàng — Thông tin giao hàng — Thanh toán"; chọn "Giao tận nơi / Tự đến lấy"; phí giao hàng | Bước "Giỏ hàng — Thông tin nhận món — Đặt món thành công"; chỉ "Mang đi · Tự đến lấy"; chỉ hiện Tạm tính, ghi chú "giảm giá, phí dịch vụ, VAT tách dòng trên hóa đơn" | QƯ |
| Giỏ hàng | Nhập số lượng không có kiểm tra | Số lượng chỉ nhận 1–99; 0, âm, 100, 1000 báo lỗi và giữ số cũ (TC-ORD-07/08); xóa món có hộp xác nhận | QƯ + BS |
| Giỏ hàng trống | Không có ảnh | Trạng thái trống "Giỏ hàng đang trống" | BS |
| Thông tin nhận món `/khach/dat-mon` | **Không có trong ảnh** | **Bổ sung ngoài thiết kế** theo phong cách Giỏ hàng: tên, SĐT, giờ lấy (mốc 15 phút, ≥15 phút sau hiện tại, đến 21:30), lời nhắn ≤200 ký tự; nút "Xác nhận đặt món" (`btn-place-order`) có khóa chống trùng | BS |
| Chi tiết đơn `/khach/don-hang/:id` | **Không có trong ảnh** | **Bổ sung ngoài thiết kế**: thông báo "Đặt món thành công", bảng món kèm trạng thái từng món, "Tổng tiền món", thông tin nhận món; đơn của người khác hiện "Không tìm thấy đơn hàng" (TC-MGMT-04) | BS |
| Đơn hàng `/khach/don-hang` | Trạng thái "Chờ xác nhận / Đang chuẩn bị / Hoàn thành"; "Giao tận nơi"; bộ lọc khoảng ngày; nút "Thanh toán" | Trạng thái theo quy ước; "Mang đi · Lấy lúc …" hoặc "Tại bàn …"; bỏ bộ lọc ngày; chưa có nút "Thanh toán" (thanh toán thuộc đợt sau); có "Đặt lại" | QƯ + KT (đợt sau) |
| Thanh trên (390px) | — | Chữ "Giỏ hàng" ẩn, chỉ còn biểu tượng + số; tiêu đề tự rút gọn | BS |

## 7. Đợt 2A-2 — Gọi món tại bàn qua QR (bổ sung ngoài thiết kế)

Thiết kế Figma **không có màn điện thoại / QR**. Các màn dưới đây là **bổ sung ngoài thiết kế**, dựng theo phong cách màn "Thực đơn & đặt món" (màu, phông, thẻ món, nhãn trạng thái), ưu tiên khổ 360–430px; trên màn rộng hiển thị cột giữa 480px.

| Màn | Đường dẫn | Nội dung | Lý do |
|---|---|---|---|
| Thực đơn tại bàn | `/qr/:code` (ví dụ `/qr/QR-BAN-05`) | Đầu trang có logo và nhãn "Bàn A05 · Khu A"; ô tìm, danh mục cuộn ngang, danh sách món dạng hàng (ảnh 76px, tên, giá, nút "+"); món hết có nhãn "Hết món", nút khóa; thanh "Giỏ (n) · tạm tính · Xem giỏ" dính đáy màn hình | BS |
| Giỏ tại bàn | `/qr/:code/gio-hang` | Tăng giảm, xóa, ghi chú ≤200 ký tự, tạm tính; nút `btn-place-order` "Gửi món xuống bếp" (hoặc "Gọi thêm món" khi bàn đã có đơn mở) | BS |
| Đơn của bàn | `/qr/:code/don` | Mã đơn `NEP-T-…`, trạng thái đơn, món theo **từng đợt gọi** (giờ, nguồn QR/nhân viên), trạng thái từng món tự cập nhật không tải lại; "Gọi thêm món" | BS |
| QR không hợp lệ | `/qr/<mã sai>` | "Mã QR không hợp lệ", hướng dẫn quét lại hoặc gọi nhân viên; không hiện thực đơn (TC-MENU-02) | BS |
| Bàn chưa mở | `/qr/QR-BAN-01` | "Bàn A01 chưa được mở — vui lòng gọi nhân viên"; không cho tạo order (TC-MENU-07) | BS |

Ghi chú kỹ thuật (không phải backend):
- Cập nhật "thời gian thực" là **mô phỏng trong trình duyệt** (`src/api/realtime.js`: BroadcastChannel + sự kiện `storage`); khi có backend sẽ thay bằng WebSocket/SSE.
- Mã đơn tại bàn dùng tiền tố `NEP-T-`, đơn mang đi `NEP-M-`. Bếp hiện mỗi đợt gọi món là một phiếu, nhãn "· Đợt n" khi đơn có nhiều đợt.
- Bàn mẫu và mã QR: `QR-BAN-01`…`QR-BAN-12` ứng với A01–A06, B01–B06 (`src/mock/tables.js`).

## 8. Đợt 2B — Bếp và phục vụ

| Màn | Ảnh gốc | Khác biệt | Lý do |
|---|---|---|---|
| Bảng bếp `/bep`, `/bep/don-vao-bep` | `Nếp — Bếp · Trang chủ` | Giữ bố cục 3 cột (Đơn mới / Đang chế biến / Sẵn sàng ra món) và 4 thẻ số; dữ liệu lấy từ đơn mô phỏng thật (đơn khách, QR, phục vụ tạo đều hiện ở đây) | QƯ |
| Bảng bếp | — | Thêm nút "Xong" cho từng món, nhãn trạng thái từng món, dòng "Nhận bởi <đầu bếp> · HH:mm"; nút "Đánh dấu sẵn sàng" chỉ chạy khi mọi món Sẵn sàng | BS |
| Bảng bếp | — | **Bổ sung ngoài thiết kế**: dải "Phiếu mới: #…" kèm âm báo (Web Audio) khi có phiếu mới; cảnh báo chờ quá 15 phút (viền đỏ + dải ưu tiên); khung dị ứng tách khỏi ghi chú thường | BS |
| Cảnh báo hủy món | **Không có trong ảnh** | **Bổ sung ngoài thiết kế**: khung đỏ "<Vai trò> đã hủy n <món> · Lý do: …", món bị gạch, nhãn "Đã hủy" | BS |
| In phiếu bếp | **Không có trong ảnh** | **Bổ sung ngoài thiết kế**: hộp "In phiếu bếp" xem trước khổ 80mm (chữ đơn cách, mã, bàn/mang đi, giờ vào bếp, món, ghi chú); trạng thái "Máy in: Sẵn sàng/Lỗi" trên thanh lọc | BS |
| Lỗi máy in | **Không có trong ảnh** | **Bổ sung ngoài thiết kế**: khung "Chưa in được phiếu", nêu lý do, nút "In lại"; phiếu vẫn giữ trên bảng | BS |
| Tình trạng món `/bep/tinh-trang-mon` | **Không có trong ảnh** | **Bổ sung ngoài thiết kế**: danh sách món, "Báo hết nguyên liệu" (có xác nhận) / "Có hàng lại"; món chuyển "Hết món" dùng chung với thực đơn khách, QR và màn phục vụ; nhân viên phục vụ nhận thông báo | BS |
| Tiến độ bếp `/phuc-vu/tien-do-bep` | `Nếp — Phục vụ · Tiến độ bếp` | Dữ liệu thật theo phiếu; nút "Đã phục vụ" từng món chỉ bật khi món Sẵn sàng (khác: hiện "Chưa sẵn sàng"); khung thông báo "… đã sẵn sàng ra món" / "Bếp báo hết món" | QƯ + BS |
| Đơn món `/phuc-vu/don-mon`, tạo đơn `/tao`, cập nhật `/:id` | **Không có ảnh riêng** | **Bổ sung ngoài thiết kế**, dựng theo phong cách Tiến độ bếp: chọn bàn bắt buộc ("Vui lòng chọn bàn trước khi gửi đơn."), bàn đã có đơn mở thì gọi thêm thành đợt mới; món đang nấu khóa số lượng ("chỉ Quản lý được đổi"), hủy món phải nhập lý do; đơn đã thanh toán chỉ xem | BS |
| Đơn hàng của quản lý `/quan-ly/don-hang[/tao|/:id]` | `Nếp — Quản lý · Đơn hàng` | Tạm dùng chung màn đơn món của phục vụ (quản lý được đổi số lượng và hủy món đang nấu); bảng lọc/thống kê đơn của ảnh thuộc đợt sau | KT (đợt sau) |

Dữ liệu mẫu thêm: đơn `#039`, `#041`, `#043`, `#044`, `#047`, `#048`, `#M12`, `#037` (đã thanh toán); bàn A04, B01 chuyển "Đang phục vụ"; thêm đầu bếp `daubep02` (Đỗ Hoài Phong). Hai đầu bếp không thể cùng nhận một phiếu: kiểm tra trong kho mô phỏng và khóa theo phiếu giữa các tab bằng Web Locks của trình duyệt (không phải máy chủ).

## 9. Đợt 3A — Sơ đồ bàn, trạng thái bàn, chuyển/gộp bàn, quản lý bàn

| Màn | Ảnh gốc | Khác biệt | Lý do |
|---|---|---|---|
| Quản lý bàn `/quan-ly/ban` | `Nếp — Quản lý bàn` | Nhãn trạng thái theo quy ước: "Đang phục vụ" (ảnh: Đang sử dụng), "Đã đặt trước" (Đã đặt), "Đang dọn" (Chờ dọn); thêm trạng thái "Chờ thanh toán" | QƯ |
| Quản lý bàn | 5 thẻ số | 6 thẻ: thêm "Chờ thanh toán" để đủ 5 trạng thái | QƯ |
| Quản lý bàn | Chỉ có khu vực, một tầng | Thêm bộ chọn tầng (Tất cả tầng / Tầng 1 / Tầng 2) và chú giải màu 5 trạng thái; Khu A ở Tầng 1, Khu B ở Tầng 2; mỗi thẻ có viền trên màu theo trạng thái (TC-TBL-01) | BS |
| Quản lý bàn | Lọc sức chứa "6 chỗ ngồi" | Lọc "Từ N chỗ ngồi" (để tìm bàn đủ chỗ cho nhóm khách); ô tìm kiếm tìm được cả mã đơn | BS |
| Quản lý bàn | Dải đặt bàn A06 cuối trang, mã đặt bàn DB0xx trên thẻ bàn đang phục vụ | Bỏ dải cuối trang; thẻ bàn đang phục vụ hiện mã đơn + tổng tiền + số phần đã sẵn sàng (dữ liệu đơn thật); đặt bàn liên quan chỉ hiện cho bàn đang giữ (A06) — đặt bàn làm ở đợt 3D | KT (đợt sau) |
| Chi tiết bàn | `Nếp — Chi tiết bàn A02` | Ngăn bên phải giữ bố cục; thêm tầng, mã QR gọi món (mở được trang QR), nút "Chuyển bàn", "Gộp bàn" khi bàn có đơn mở | BS |
| Sơ đồ bàn của phục vụ `/phuc-vu/so-do-ban` | Không có ảnh riêng | Dùng chung màn Quản lý bàn, ẩn "Tạo bàn mới", "Chỉnh sửa thông tin", "Xóa bàn" | BS |
| Cập nhật trạng thái | Chỉ có `Nếp — Xác nhận bàn B03 sẵn sàng` | Đang dọn → Trống dùng đúng bố cục ảnh; các thao tác khác (Đặt trước, Nhận bàn, Hủy giữ bàn, Yêu cầu thanh toán, Khách rời đi) là **bổ sung ngoài thiết kế**: danh sách lựa chọn theo bảng chuyển trạng thái 3.4.3, xem trước "trạng thái cũ → mới", báo lỗi trong hộp thoại khi bàn còn đơn chưa thanh toán | BS |
| Chuyển bàn | **Không có trong ảnh** | **Bổ sung ngoài thiết kế**: chọn bàn đích (bàn Trống xếp trước), từ chối bàn đang bận, báo lỗi trong hộp thoại | BS |
| Gộp bàn | **Không có trong ảnh** | **Bổ sung ngoài thiết kế**: chọn bàn cần gộp, xem trước tổng tiền hai đơn và tổng sau khi gộp; từ chối khi một đơn đã thanh toán | BS |
| Tạo bàn mới / Chỉnh sửa bàn | `Nếp — Tạo bàn mới`, `Chỉnh sửa bàn A02`, `Tạo bàn không hợp lệ` | Giữ bố cục; khu vực ghi kèm tầng; trạng thái ban đầu chỉ "Trống" hoặc "Đang dọn"; số bàn 2–6 chữ/số, sức chứa 1–20; đổi số bàn chỉ khi bàn Trống; sau khi tạo hiện thông báo kèm mã QR mới (dạng chữ, chưa có ảnh mã QR) | BS + QƯ |
| Xóa bàn | `Nếp — Không thể xóa bàn A02`, `Xác nhận xóa bàn B05` | Giữ bố cục; chặn thêm trường hợp bàn đang giữ cho đặt bàn và bàn đang có khách chưa gọi món | BS |
| Không có kết quả, Tạo bàn đầu tiên | Hai ảnh tương ứng | Giữ bố cục | — |
| Màn điện thoại (360–390px) | Không có ảnh | Thẻ số 2 cột, thẻ bàn 2 cột, bộ lọc 2 cột, ngăn chi tiết toàn màn hình, nút hộp thoại xếp dọc | BS |

Dữ liệu mẫu thay đổi: bàn A02 chuyển "Chờ thanh toán" (đơn #039); Khu B chuyển lên Tầng 2; thêm số khách, ghi chú, giữ bàn A06 (DB025). Thanh toán thành công → bàn Đang dọn (BR-08) đã có ở API mô phỏng (`settleOrderNow`), màn thanh toán làm ở đợt 3B.

Quyết định sau 3A (13/11/2026): "Khách rời đi" chuyển bàn sang **Đang dọn** (BR-08); chỉ "Dọn xong" mới đưa bàn về **Trống**. Không có đường tắt từ Đang phục vụ về thẳng Trống (TC-TBL-03 có ghi "hoặc Trống nếu nhóm cho phép" — nhóm chọn không cho phép).

## 10. Đợt 3B — Thanh toán, hóa đơn, voucher, tiền mặt

| Màn | Ảnh gốc | Khác biệt | Lý do |
|---|---|---|---|
| Quản lý thanh toán `/phuc-vu/thanh-toan`, `/quan-ly/thanh-toan` | `Nếp — Quản lý thanh toán mới` | Giữ 4 thẻ số và bảng; thẻ "Chuyển khoản đã thu" đổi thành "QR đã thu (mô phỏng)"; tổng tiền **gồm phí dịch vụ 5% và VAT 8%** (ảnh ghi "Giá món đã gồm VAT · Không có phí bổ sung"); bỏ bộ lọc ngày/phương thức, thay bằng 3 thẻ: Chờ thanh toán / Hóa đơn / Mã khuyến mãi và ô tìm mã đơn, số hóa đơn, bàn | QƯ (BR-13) + BS |
| Quản lý thanh toán | Cột "Xác nhận đã thu tiền" ngay trên dòng | Mọi thao tác thu tiền đi qua màn thanh toán từng đơn (để luôn thấy hóa đơn tạm tính, voucher, cảnh báo món chưa phục vụ) | BS |
| Thanh toán đơn `/…/thanh-toan/:orderId` | `Nếp — Chi tiết và xác nhận thu tiền` (khung trái) | Giữ bảng món; thêm ô "Mã ưu đãi" (áp/gỡ, báo lỗi ngay dưới ô), đủ 5 dòng Tạm tính, Giảm giá, Phí dịch vụ 5%, VAT 8%, Tổng cần thu (ảnh: "Phí bổ sung 0đ"); món đã hủy gạch ngang, ghi "không tính tiền" | QƯ (BR-13, BR-14) |
| Thanh toán đơn — phương thức | Ảnh có Tiền mặt / Chuyển khoản (chọn bằng ô thả) | Hai lựa chọn dạng thẻ: **Tiền mặt** (nhập tiền khách đưa, nút số tiền nhanh, báo "Khách đưa thiếu …", tiền thừa) và **QR (mô phỏng)**; bỏ "Chuyển khoản ngân hàng" | QƯ (đặc tả ADMIN-03 chỉ có Tiền mặt và QR) |
| Xác nhận đã thu tiền | `Chi tiết và xác nhận thu tiền` (khung giữa) | Giữ bố cục và ô "Tôi đã kiểm đếm và nhận đủ … tiền mặt" (phải tích mới bấm được); thêm dòng Khách đưa / Tiền thừa | BS |
| QR mô phỏng | `Nếp — Thanh toán đơn món` (khung "DEMO", phía khách) | **Bổ sung ngoài thiết kế** cho phía nhân viên: ảnh mã QR thật (dạng SVG, chứa mã đơn + số tiền + mã tham chiếu), số tiền, mã đơn, hết hạn sau 5 phút, nhãn "Đang chờ giao dịch", nút "Xác nhận đã nhận tiền", "Giả lập thất bại", "Giả lập hết hạn" | BS |
| QR thất bại / hết hạn | `Nếp — Thanh toán thất bại` (phía khách, đặt cọc) | Báo lỗi trong khung Thu tiền, đơn giữ nguyên, quay lại chọn phương thức; trang kết quả riêng của khách để đợt 3C | BS + KT (đợt 3C) |
| Cảnh báo món chưa phục vụ | **Không có trong ảnh** | **Bổ sung ngoài thiết kế**: khung cảnh báo "Còn N phần chưa phục vụ" (BR-15). Phục vụ không bấm được xác nhận; Quản lý tích "Quản lý duyệt thanh toán sớm" + nhập lý do; hóa đơn ghi lại người duyệt và lý do | BS (BR-15) |
| Hóa đơn `/…/thanh-toan/hoa-don/:no` | `Chi tiết và xác nhận thu tiền` (khung phải "Đã ghi nhận thu tiền") | Giữ khung xác nhận; thêm **bản in khổ 80mm** (chữ đơn cách, số hóa đơn HDyyyyMMdd-nnnn, món, giảm giá, phí, VAT, tổng, tiền khách đưa, tiền thừa) và nút "In hóa đơn" (CSS in chỉ in phần hóa đơn); số hóa đơn thay cho mã "GD039" | BS + QƯ |
| Lịch sử hóa đơn, Mã khuyến mãi | **Không có ảnh riêng** | **Bổ sung ngoài thiết kế**, theo kiểu bảng của "Quản lý thanh toán": hóa đơn (số, đơn/bàn, thời gian dd/MM/yyyy HH:mm, phương thức, tổng, thu ngân); mã khuyến mãi (ưu đãi, điều kiện, hiệu lực, lượt còn, trạng thái; mặc định chỉ mã còn hiệu lực — nhân viên chỉ xem) | BS |
| Chi tiết bàn (Quản lý) | `Nếp — Chi tiết bàn A02` | Thêm khung "Mã QR gọi món" (ảnh QR + nút "In mã QR") và nút "Thanh toán" trong khung đơn món | BS |

Ghi chú:
- Làm tròn: mỗi dòng tiền làm tròn đến đồng tại một chỗ (`roundVnd` trong `src/utils/billing.js`), nên các dòng in ra luôn cộng đúng bằng tổng.
- **Lệch có chủ đích với Figma về thuế phí (đã chốt 13/11/2026):** ảnh "Quản lý thanh toán mới" và "Thanh toán đơn món" ghi "Giá món đã gồm VAT · Không có phí bổ sung" / "Phí phục vụ 0đ". Ứng dụng làm theo BR-13: giá món **chưa** gồm VAT; hóa đơn cộng **phí dịch vụ 5%** trên (Tạm tính − Giảm giá) và **VAT 8%** trên (Tạm tính − Giảm giá + Phí dịch vụ). Hai tỷ lệ là mặc định do nhóm chọn (đặc tả: "đề xuất"); Quản lý cấu hình ở đợt 4A.
- Đã chốt: Quản lý tự duyệt thanh toán sớm trên màn thanh toán (không làm luồng Phục vụ gửi yêu cầu duyệt); mã QR thanh toán hết hạn sau 5 phút.
- Đơn gộp bàn: đơn nguồn lưu "Đã hủy" + lý do "Gộp vào đơn …"; báo cáo đợt 4B không tính vào số đơn hủy (ghi trong TIEN-DO.md).

## 11. Đợt 3C — Khách tự thanh toán QR (chế độ FE nhanh, chưa chụp ảnh)

| Màn | Ảnh gốc | Khác biệt | Lý do |
|---|---|---|---|
| Thanh toán đơn của khách `/khach/don-hang/:id/thanh-toan` | `Nếp — Thanh toán đơn món` | Giữ bố cục "Món ngon đã chọn" / "Bữa ngon của bạn" và ô mã ưu đãi; bỏ khối "Giao đến bạn" và "Phí giao hàng" (chỉ Mang đi / tại bàn); chỉ một phương thức **QR mô phỏng** (tiền mặt trả tại quầy qua nhân viên); hóa đơn đủ 5 dòng BR-13 thay cho "Giá đã bao gồm VAT" | QƯ |
| Đang chờ / thất bại | `Nếp — Đang chờ thanh toán`, `Nếp — Thanh toán thất bại` (ảnh cho đặt cọc) | Dùng cho đơn món, hiện ngay trong khung thanh toán (không sang trang riêng): ảnh QR thật, "Đang chờ thanh toán", nút giả lập thành công/thất bại/hết hạn, báo lỗi và cho tạo mã mới | BS |
| Hóa đơn của khách `/khach/don-hang/:id/hoa-don` | Không có ảnh riêng | **Bổ sung ngoài thiết kế**: "Thanh toán thành công" + bản in 80mm dùng chung với nhân viên | BS |
| Đơn tại bàn còn món chưa phục vụ | — | Khách không tự trả được (BR-15, khách không duyệt sớm); đơn **mang đi** được trả trước theo đặc tả ORDER ("thanh toán bằng QR trước") | QƯ |

## 12. Đợt 3D — Đặt bàn (chế độ FE nhanh, chưa chụp ảnh)

| Màn | Ảnh gốc | Khác biệt | Lý do |
|---|---|---|---|
| Đặt bàn của khách `/khach/dat-ban` | `Nếp — Đặt bàn thông thường` | Dùng khung trang khách (thanh bên); bỏ ô Email, số khách nhập một số (ảnh "4 người lớn · 1 em bé"); thêm Mục đích và Set menu (BOOK-01); bàn ưu tiên chọn từ danh sách bàn trống thật sau khi bấm "Kiểm tra bàn trống" (ảnh: lưới bàn minh họa); bỏ bước 2 "Kiểm tra đặt bàn" riêng — kiểm tra và báo lỗi ngay trên trang; thêm danh sách "Đặt bàn của tôi" (đổi lịch, hủy) | BS + QƯ |
| Quản lý đặt bàn `/phuc-vu/dat-ban`, `/quan-ly/dat-ban` | `Nếp — Quản lý đặt bàn mới` | Trạng thái theo đặc tả 3.4.4: **Đã đặt / Đã nhận bàn / Đã hủy / Quá hạn** (ảnh: Chờ xác nhận / Đã xác nhận / Đã đến / Đã hủy) — "xác nhận" của nhân viên là nút **Nhận bàn** khi khách đến; hủy bắt buộc lý do; thêm khung "Kiểm tra bàn trống"; chưa có nút "Tạo đặt bàn" hộ khách trên màn (API đã hỗ trợ nhân viên đặt hộ) | QƯ + KT |
| Quy tắc | — | Nhận đặt 11:00–13:30, 17:30–21:00 (nhà hàng mở 11:00–14:30, 17:30–22:00); giữ bàn theo khung 2 giờ; tối đa 6 khách/bàn (nhóm lớn: gọi nhà hàng ghép bàn); tự hủy/đổi trước giờ hẹn ≥2 giờ | QƯ (đề xuất trong đặc tả) |

## 13. Đợt 4A–4C — Quản trị (chế độ FE nhanh, chưa chụp ảnh)

Không có ảnh Figma cho các màn quản trị dưới đây; tất cả là **bổ sung ngoài thiết kế**, dựng theo kiểu bảng + hộp thoại của "Quản lý bàn" / "Quản lý thanh toán mới":
- `/quan-ly/thuc-don`: bảng món (sửa, đổi giá, Hết món, Mở bán, Ngừng bán = xóa mềm) và bảng combo (tạo, ngừng bán). Combo hiện trên thực đơn khách ở mục "Combo & set menu" (combo có món tạm hết: "Hết món" kèm lý do; combo có món đã ngừng bán: ẩn).
- `/quan-ly/voucher`: tỷ lệ phí dịch vụ, VAT (hóa đơn cũ giữ tỷ lệ đã lập) và bảng voucher (tạo, sửa, vô hiệu).
- `/quan-ly/bao-cao`: 4 chỉ số hôm nay + báo cáo theo khoảng ngày (ngày/tuần/tháng), món bán chạy, đơn theo trạng thái (không tính đơn gộp bàn vào đơn hủy). Trang chủ Quản lý (`/quan-ly`) vẫn là bản tĩnh theo ảnh "Trang chủ quản lý".
- `/quan-ly/nhan-su`, `/quan-ly/cau-hinh`, `/quan-ly/nhat-ky`: nhân sự (tạo, sửa, khóa), cấu hình nhà hàng, nhật ký thao tác.
- `/quan-ly/don-hang`: thêm thẻ lọc 6 trạng thái và ô tìm; màn cập nhật đơn có nút "Hủy toàn bộ đơn" (Quản lý).

## 14. Hoàn tất FE (14/11/2026)

| Màn | Ảnh gốc | Khác biệt | Lý do |
|---|---|---|---|
| Tạo đặt bàn (nhân viên/quản lý) | `Nếp — Quản lý đặt bàn mới` có nút "Tạo đặt bàn" nhưng không có ảnh hộp thoại | **Bổ sung ngoài thiết kế**: hộp thoại tên khách, SĐT, ngày, giờ, số người, mục đích, ghi chú, "Xem bàn trống" + chọn bàn (hoặc để hệ thống chọn); dùng chung kiểm tra với khách (trùng khung giờ, sức chứa, giờ nhận đặt, thời gian đã qua); đặt hộ không gắn tài khoản khách | BS |
| Báo cáo | — | Kỳ báo cáo hiển thị theo quy ước dd/MM/yyyy: "01/10/2026", "Tuần từ 28/09/2026", "Tháng 10/2026" | QƯ |

Ảnh chụp các màn 3C–4C: `DOCS/anh-chup/83`–`95` (1440px và 390px).
