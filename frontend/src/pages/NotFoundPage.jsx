import Button from '../components/Button.jsx';

export default function NotFoundPage() {
  return (
    <section className="not-found">
      <p className="eyebrow">Lỗi 404</p>
      <h1>Không tìm thấy trang.</h1>
      <p className="muted">Đường dẫn có thể đã thay đổi hoặc không còn tồn tại.</p>
      <Button to="/" iconRight="arrowRight">
        Về trang chủ Nếp
      </Button>
    </section>
  );
}
