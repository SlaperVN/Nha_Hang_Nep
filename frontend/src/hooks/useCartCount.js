import { useEffect, useState } from 'react';
import { getCart } from '../api/cart.js';

export const CART_EVENT = 'nep:cart-changed';

/** Tổng số phần trong giỏ của khách; cập nhật khi có sự kiện CART_EVENT. */
export function useCartCount(enabled = true) {
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (!enabled) return undefined;
    let alive = true;
    const load = () =>
      getCart().then((lines) => {
        if (alive) setCount(lines.reduce((s, l) => s + l.qty, 0));
      });
    load();
    window.addEventListener(CART_EVENT, load);
    return () => {
      alive = false;
      window.removeEventListener(CART_EVENT, load);
    };
  }, [enabled]);
  return count;
}

export function notifyCartChanged() {
  window.dispatchEvent(new Event(CART_EVENT));
}
