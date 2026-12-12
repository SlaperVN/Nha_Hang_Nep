// Cấu hình theo vai trò: đường dẫn gốc, menu bên trái, nhãn hiển thị.
// Mỗi vai trò chỉ thấy menu và màn hình của mình (BR phân quyền, NFR-04).
import { ROLES } from '../mock/users.js';

export { ROLES };

export const ROLE_CONFIG = {
  [ROLES.CUSTOMER]: {
    label: 'Khách hàng',
    base: '/khach',
    workspaceLabel: 'Trải nghiệm Nếp',
    menu: [
      { to: '/khach', label: 'Trang chủ', icon: 'home', end: true },
      { to: '/khach/thuc-don', label: 'Thực đơn / Đặt món', icon: 'utensils' },
      { to: '/khach/dat-ban', label: 'Đặt bàn', icon: 'calendar' },
      { to: '/khach/don-hang', label: 'Đơn hàng & Thanh toán', icon: 'receipt' },
    ],
    topLink: { to: '/khach/thuc-don', label: 'Thực đơn / Đặt món' },
    // Tiêu đề thanh trên cho các màn không nằm trong menu.
    titles: { '/khach/gio-hang': 'Giỏ hàng', '/khach/dat-mon': 'Đặt món mang đi' },
  },
  [ROLES.SERVER]: {
    label: 'Nhân viên phục vụ',
    base: '/phuc-vu',
    workspaceLabel: 'Không gian làm việc',
    menu: [
      { to: '/phuc-vu', label: 'Trang chủ', icon: 'home', end: true },
      { to: '/phuc-vu/so-do-ban', label: 'Sơ đồ bàn', icon: 'grid' },
      { to: '/phuc-vu/dat-ban', label: 'Quản lý đặt bàn', icon: 'calendar' },
      { to: '/phuc-vu/don-mon', label: 'Quản lý đơn món', icon: 'receipt' },
      { to: '/phuc-vu/thanh-toan', label: 'Quản lý thanh toán', icon: 'wallet' },
      { to: '/phuc-vu/tien-do-bep', label: 'Tiến độ bếp', icon: 'pot' },
    ],
    search: 'Tìm mã đơn, đặt bàn, khách hàng…',
  },
  [ROLES.KITCHEN]: {
    label: 'Nhân viên bếp',
    base: '/bep',
    workspaceLabel: 'Không gian làm việc',
    menu: [
      { to: '/bep', label: 'Trang chủ', icon: 'home', end: true },
      { to: '/bep/don-vao-bep', label: 'Đơn vào bếp', icon: 'receipt' },
      { to: '/bep/mon-dang-lam', label: 'Món đang làm', icon: 'pot' },
      { to: '/bep/lich-su', label: 'Lịch sử chế biến', icon: 'history' },
      { to: '/bep/tinh-trang-mon', label: 'Tình trạng món', icon: 'utensils' },
    ],
    topLink: { to: '/bep/don-vao-bep', label: 'Đơn vào bếp' },
  },
  [ROLES.MANAGER]: {
    label: 'Quản lý',
    base: '/quan-ly',
    workspaceLabel: 'Không gian làm việc',
    menu: [
      { to: '/quan-ly', label: 'Trang chủ', icon: 'home', end: true },
      { to: '/quan-ly/don-hang', label: 'Đơn hàng', icon: 'receipt' },
      { to: '/quan-ly/ban', label: 'Quản lý bàn', icon: 'grid' },
      { to: '/quan-ly/dat-ban', label: 'Quản lý đặt bàn', icon: 'calendar' },
      { to: '/quan-ly/thuc-don', label: 'Thực đơn', icon: 'utensils' },
      { to: '/quan-ly/nhan-su', label: 'Nhân sự', icon: 'users' },
      { to: '/quan-ly/khach-hang', label: 'Khách hàng', icon: 'user' },
      { to: '/quan-ly/bao-cao', label: 'Báo cáo', icon: 'chart' },
      { to: '/quan-ly/voucher', label: 'Voucher & phí', icon: 'ticket' },
      { to: '/quan-ly/cau-hinh', label: 'Cấu hình', icon: 'settings' },
    ],
    topLink: { to: '/quan-ly/bao-cao', label: 'Báo cáo hôm nay' },
  },
};

/** Menu của vai trò; chế độ backend thật ẩn mục backend chưa có (realHidden). Đặt bàn đã có API từ backend v4 nên không còn ẩn (final8). */
export const visibleMenu = (config, real) => config.menu.filter((m) => !(real && m.realHidden));

export function homePathFor(role) {
  return ROLE_CONFIG[role]?.base ?? '/';
}

/** Trang trống của đợt sau: đường dẫn -> mã chức năng trong đặc tả. */
export const PLACEHOLDER_PAGES = {
  '/khach/thuc-don': ['MENU-01', 'MENU-02', 'MENU-03', 'ORDER-01', 'ORDER-02', 'ORDER-03'],
  '/khach/dat-ban': ['BOOK-01', 'BOOK-02', 'BOOK-03'],
  '/khach/don-hang': ['ORDER-04', 'ADMIN-03'],
  '/khach/gio-hang': ['ORDER-01', 'ORDER-03'],
  '/phuc-vu/so-do-ban': ['SERVE-03', 'ADMIN-04'],
  '/phuc-vu/dat-ban': ['SERVE-01', 'SERVE-04', 'BOOK-02'],
  '/phuc-vu/don-mon': ['SERVE-01', 'SERVE-02', 'ORDER-02'],
  '/phuc-vu/don-mon/tao': ['SERVE-01', 'ORDER-02'],
  '/phuc-vu/thanh-toan': ['ADMIN-03', 'SERVE-04'],
  '/phuc-vu/tien-do-bep': ['KITCHEN-04', 'SERVE-02'],
  '/bep/don-vao-bep': ['KITCHEN-01', 'KITCHEN-02', 'KITCHEN-05'],
  '/bep/mon-dang-lam': ['KITCHEN-03', 'KITCHEN-04'],
  '/bep/lich-su': ['KITCHEN-03'],
  '/bep/tinh-trang-mon': ['KITCHEN-06'],
  '/quan-ly/don-hang': ['ADMIN-02', 'ADMIN-10'],
  '/quan-ly/ban': ['ADMIN-01', 'ADMIN-04', 'ADMIN-09'],
  '/quan-ly/dat-ban': ['BOOK-02', 'BOOK-03'],
  '/quan-ly/thuc-don': ['ADMIN-06'],
  '/quan-ly/nhan-su': ['ADMIN-07'],
  '/quan-ly/khach-hang': ['ADMIN-07'],
  '/quan-ly/bao-cao': ['ADMIN-05'],
  '/quan-ly/voucher': ['ADMIN-11'],
  '/quan-ly/cau-hinh': ['ADMIN-08', 'ADMIN-09'],
};

/** Nhãn vai trò HIỂN THỊ: THU_NGAN (đăng nhập như Phục vụ, chỉ đọc) ghi "Thu ngân". */
export const CASHIER_LABEL = 'Thu ngân';
export function roleLabelOf(user) {
  if (String(user?.backendRole ?? '').toUpperCase() === 'THU_NGAN') return CASHIER_LABEL;
  return ROLE_CONFIG[user?.role]?.label ?? '';
}
