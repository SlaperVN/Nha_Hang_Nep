/** In riêng một vùng trên trang (CSS in trong styles/payments.css): chỉ phần tử được đánh dấu hiện ra khi in. */
export function printElement(el) {
  if (!el) return;
  el.classList.add('is-printing');
  document.body.classList.add('printing');
  try {
    window.print();
  } finally {
    el.classList.remove('is-printing');
    document.body.classList.remove('printing');
  }
}
