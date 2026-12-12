/** Thanh bước của luồng đặt món mang đi (theo ảnh "Giỏ hàng", bỏ bước giao hàng). */
const STEPS = ['Giỏ hàng', 'Thông tin nhận món', 'Đặt món thành công'];

export default function CheckoutSteps({ current }) {
  return (
    <ol className="steps-bar" aria-label="Các bước đặt món">
      {STEPS.map((label, i) => (
        <li key={label} className={`steps-bar__item ${i < current ? 'is-done' : ''} ${i === current ? 'is-current' : ''}`} aria-current={i === current ? 'step' : undefined}>
          <span className="steps-bar__num">{i + 1}</span>
          {label}
        </li>
      ))}
    </ol>
  );
}
