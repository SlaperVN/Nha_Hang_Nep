# Bảng công cụ — dùng để làm gì, nằm ở đâu, vì sao chọn

| Công cụ | Dùng để làm gì | Nằm ở file nào (ví dụ thật) | Vì sao chọn |
|---|---|---|---|
| **React 19** | Dựng giao diện theo component. Hook quản lý trạng thái (`useState`, `useEffect`) | `web/src/pages/**`, `web/src/components/**`; hook tự viết `web/src/hooks/useLive.js` (tải dữ liệu, tự tải lại khi có sự kiện) | Phổ biến, nhiều tài liệu. Component dùng lại được (`DishCard`, `DataTable`, `StatusBadge`) |
| **React Router 6** | Điều hướng theo vai trò (`/khach`, `/phuc-vu`, `/bep`, `/quan-ly`, `/qr/:code`) | `web/src/App.jsx`, chặn vai trò ở `web/src/auth/RequireRole.jsx` | Định nghĩa route lồng nhau, gắn quyền vào từng nhánh |
| **Vite 6** | Chạy dev (`npm run dev`), build (`npm run build`), proxy `/api`, `/uploads`, `/socket.io` tới backend cổng 5000 | `web/vite.config.js` | Khởi động nhanh. Proxy giúp web và backend cùng nguồn, không vướng CORS khi dev |
| **Vitest** | Unit test cho adapter, API mô phỏng và component (jsdom) | `web/vite.config.js` (`environment: 'jsdom'`, `setupFiles: ./src/test/setup.js`); test ví dụ `web/src/api/real/round7.test.jsx` | Dùng chung cấu hình Vite; cú pháp giống Jest |
| **Playwright** | Test e2e trên trình duyệt thật (Chrome, Edge) với bản build (`vite preview`, cổng 4173); chụp ảnh màn hình | `web/playwright.config.js`, `web/e2e/*.spec.js`; hồ sơ trình duyệt riêng cho mỗi test ở `web/e2e/fixtures.js` | Kiểm luồng như người dùng bấm thật; giả lập backend bằng `page.route` (`e2e/real-backend.spec.js`) |
| **socket.io-client** | Nhận sự kiện thời gian thực ở chế độ thật | `web/src/api/real/socket.js` (bảng `SOCKET_EVENT_KEYS`) | Cùng họ với Socket.io phía máy chủ; tự kết nối lại; chỉ tải khi bật chế độ thật |
| **Express 4** | Máy chủ HTTP, gom middleware và route | `backend-nhom/backend/src/app.js` (mount `/api/v1/...`), `modules/*/*.routes.js` | Gọn, dễ hiểu luồng middleware (xác thực, phân quyền, kiểm dữ liệu) |
| **pg** (node-postgres) | Kết nối PostgreSQL, chạy câu SQL có tham số (`$1`), giao dịch | `backend-nhom/backend/src/database/pool.js`, `database/with-tx.js` (`BEGIN`/`COMMIT`/`ROLLBACK`) | Gần SQL, không che logic; tham số hóa chống SQL injection; dùng được hàm và trigger của DB |
| **zod** | Kiểm và chuẩn hóa dữ liệu vào (body) của từng route | `backend-nhom/backend/src/middlewares/validate.js`; schema ở `order.schema.js`, `menu.routes.js`, `booking.routes.js` | Khai báo ngắn. Lỗi trả về theo từng trường (`details: [{ path, message }]`), web hiện đúng ô |
| **JWT** (jsonwebtoken) | Access token và refresh token cho nhân viên và khách; table token riêng cho khách QR | `backend-nhom/backend/src/shared/jwt.js`, `shared/table-jwt.js`; kiểm ở `middlewares/authenticate.js` | Không cần lưu phiên trong RAM. Vẫn thu hồi được nhờ đối chiếu `phien_dang_nhap.da_thu_hoi` |
| **Socket.io** | Phát sự kiện theo phòng vai trò (`ROLE_PHUC_VU`…) | `backend-nhom/backend/src/realtime/socket.js`, `realtime/pg-listener.js` (`LISTEN nep_events`) | Phòng theo vai trò; xác thực JWT khi kết nối; có cơ chế dự phòng khi WebSocket bị chặn |
| **PostgreSQL** | Lưu dữ liệu, ràng buộc và luật nghiệp vụ (hàm `fn_*`, trigger), `pg_notify` cho thời gian thực | `backend-nhom/sql/nep_day_du.sql` (31 bảng, 57 hàm, 44 trigger, bản v5), ví dụ `fn_tinh_tong_tien_don`, `fn_gui_xuong_bep`, ràng buộc `ex_dat_ban_khong_trung` | Giao dịch ACID; ràng buộc `EXCLUDE` chặn đặt trùng giờ; trigger giữ dữ liệu nhất quán dù gọi từ đâu |

**Công cụ phụ:**
- `bcrypt`: băm mật khẩu và OTP (`auth.service.js`).
- `helmet`, `cors`: an toàn HTTP (`app.js`).
- `multer`: tải ảnh món (`middlewares/upload.js`).
- `exceljs`: xuất báo cáo Excel (`report.service.js`).
- `pino`: ghi log (`config/logger.js`).
- ESLint: kiểm mã web (`npm run lint`).
