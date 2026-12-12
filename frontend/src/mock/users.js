// Tài khoản mẫu. Mật khẩu chung: Abc@12345 (chỉ dùng cho dữ liệu mẫu, không phải tài khoản thật).
export const DEFAULT_PASSWORD = 'Abc@12345';

export const ROLES = {
  CUSTOMER: 'CUSTOMER',
  SERVER: 'SERVER',
  KITCHEN: 'KITCHEN',
  MANAGER: 'MANAGER',
};

export const seedUsers = [
  {
    id: 'u-khach01',
    username: 'khach01',
    email: 'linhan@example.com',
    phone: '0900000000',
    fullName: 'Nguyễn Linh An',
    role: ROLES.CUSTOMER,
    status: 'ACTIVE',
    password: DEFAULT_PASSWORD,
  },
  {
    id: 'u-phucvu01',
    username: 'phucvu01',
    email: 'khang.tran@example.com',
    phone: '0900000002',
    fullName: 'Trần Minh Khang',
    role: ROLES.SERVER,
    status: 'ACTIVE',
    password: DEFAULT_PASSWORD,
  },
  {
    id: 'u-daubep01',
    username: 'daubep01',
    email: 'nam.le@example.com',
    phone: '0900000007',
    fullName: 'Lê Hoàng Nam',
    role: ROLES.KITCHEN,
    status: 'ACTIVE',
    password: DEFAULT_PASSWORD,
  },
  // Đầu bếp thứ hai — dùng khi kiểm thử hai đầu bếp cùng nhận một phiếu (TC-KIT-04).
  {
    id: 'u-daubep02',
    username: 'daubep02',
    email: 'phong.do@example.com',
    phone: '0900000005',
    fullName: 'Đỗ Hoài Phong',
    role: ROLES.KITCHEN,
    status: 'ACTIVE',
    password: DEFAULT_PASSWORD,
  },
  {
    id: 'u-quanly01',
    username: 'quanly01',
    email: 'ha.pham@example.com',
    phone: '0900000001',
    fullName: 'Phạm Thu Hà',
    role: ROLES.MANAGER,
    status: 'ACTIVE',
    password: DEFAULT_PASSWORD,
  },
  // Tài khoản đã bị Quản lý khóa — dùng cho TC-AUTH-09.
  {
    id: 'u-phucvu02',
    username: 'phucvu02',
    email: 'chau.vu@example.com',
    phone: '0900000004',
    fullName: 'Vũ Minh Châu',
    role: ROLES.SERVER,
    status: 'LOCKED',
    password: DEFAULT_PASSWORD,
  },
];

/** Danh sách hiển thị ở khung "Tài khoản mẫu" trên trang đăng nhập. */
export const demoAccounts = [
  { username: 'khach01', label: 'Khách hàng' },
  { username: 'phucvu01', label: 'Nhân viên phục vụ' },
  { username: 'daubep01', label: 'Đầu bếp' },
  { username: 'quanly01', label: 'Quản lý' },
];
