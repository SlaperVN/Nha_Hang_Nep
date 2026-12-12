/** Bố cục 2 cột của các màn tài khoản: ảnh không gian bên trái, biểu mẫu bên phải. */
export default function AuthShell({ eyebrow = 'Tài khoản khách hàng', title, subtitle, children, testId }) {
  return (
    <section className="auth-shell" data-testid={testId}>
      <div className="auth-shell__photo">
        <img src="/images/khong-gian-cua-vom.jpg" alt="Không gian nhà hàng Nếp với cửa vòm và cây xanh" />
        <div className="auth-shell__overlay">
          <p className="auth-shell__brand">Nếp • Bếp Việt đương đại</p>
          <div>
            <span className="auth-shell__rule" aria-hidden="true" />
            <p className="auth-shell__quote">
              Một chút nếp nhà,
              <br />
              một miền thương nhớ.
            </p>
            <p className="auth-shell__sub">
              Vẫn là hương vị Việt thân thương, được kể lại trong một không gian đương đại, ấm áp và gần gũi.
            </p>
          </div>
        </div>
      </div>
      <div className="auth-shell__panel">
        <div className="auth-shell__form">
          <p className="eyebrow">{eyebrow}</p>
          <h1 className="auth-shell__title">{title}</h1>
          {subtitle ? <p className="auth-shell__subtitle">{subtitle}</p> : null}
          {children}
        </div>
      </div>
    </section>
  );
}
