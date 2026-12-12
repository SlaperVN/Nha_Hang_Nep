import { useContext } from 'react';
import { AuthContext } from '../auth/authContext.js';

/** Đầu trang trong khu làm việc: nhãn nhỏ vàng, tiêu đề serif lớn, mô tả, vùng hành động bên phải. */
export default function PageHeader({ eyebrow, title, description, actions }) {
  // Thu ngân (THU_NGAN) dùng chung màn Phục vụ: nhãn nhỏ ghi đúng vai trò.
  const user = useContext(AuthContext)?.user;
  const cashier = String(user?.backendRole ?? '').toUpperCase() === 'THU_NGAN';
  const shownEyebrow = cashier && typeof eyebrow === 'string' ? eyebrow.replace(/^Nhân viên phục vụ/, 'Thu ngân') : eyebrow;
  return (
    <header className="page-header">
      <div className="page-header__text">
        {shownEyebrow ? <p className="eyebrow">{shownEyebrow}</p> : null}
        <h1 className="page-header__title">{title}</h1>
        {description ? <p className="page-header__desc">{description}</p> : null}
      </div>
      {actions ? <div className="page-header__actions">{actions}</div> : null}
    </header>
  );
}

/** Tiêu đề khu vực: serif + liên kết bên phải. */
export function SectionHeader({ title, description, action, as = 'h2' }) {
  const Tag = as;
  return (
    <div className="section-header">
      <div>
        <Tag className="section-header__title">{title}</Tag>
        {description ? <p className="section-header__desc">{description}</p> : null}
      </div>
      {action ? <div className="section-header__action">{action}</div> : null}
    </div>
  );
}
