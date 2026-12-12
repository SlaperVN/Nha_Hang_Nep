import { useNavigate } from 'react-router-dom';
import ConfirmDialog from '../components/ConfirmDialog.jsx';
import { useAuth } from '../auth/authContext.js';
import { shortName } from '../utils/format.js';

/** Hộp xác nhận đăng xuất (theo ảnh "Xác nhận đăng xuất"). Sau khi đăng xuất về màn hình đăng nhập. */
export default function LogoutDialog({ open, onClose }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  if (!user) return null;
  return (
    <ConfirmDialog
      open={open}
      icon="logout"
      title="Bạn muốn đăng xuất?"
      description={`${shortName(user.fullName)} sẽ trở về màn hình đăng nhập. Dữ liệu đã lưu vẫn được giữ; bạn có thể đăng nhập lại để tiếp tục.`}
      confirmLabel="Xác nhận đăng xuất"
      confirmIcon="logout"
      onCancel={onClose}
      onConfirm={async () => {
        await logout();
        onClose();
        navigate('/dang-nhap', { replace: true, state: { loggedOut: true } });
      }}
    />
  );
}
