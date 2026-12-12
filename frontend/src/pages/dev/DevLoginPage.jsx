import { useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../auth/authContext.js';
import { devFindUser } from '../../api/auth.js';

/** Chỉ có khi chạy `npm run dev`: /__dev-login?u=quanly01&next=/quan-ly — đăng nhập nhanh để chụp màn hình/kiểm thử. */
export default function DevLoginPage() {
  const [params] = useSearchParams();
  const { devLogin } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    const user = devFindUser(params.get('u') ?? '');
    if (user) devLogin(user);
    navigate(params.get('next') || '/', { replace: true });
  }, [params, devLogin, navigate]);

  return null;
}
