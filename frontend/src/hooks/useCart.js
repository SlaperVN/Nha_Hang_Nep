import { useCallback, useEffect, useMemo, useState } from 'react';
import { cartStore, cartSubtotal, cartCount, DEFAULT_CART } from '../api/cart.js';
import { subscribe } from '../api/realtime.js';
import { CART_EVENT, notifyCartChanged } from './useCartCount.js';

/** Giỏ hàng theo khóa ('cart' cho khách đăng nhập, 'qr-cart-<mã>' cho khách tại bàn). */
export default function useCart(key = DEFAULT_CART) {
  const api = useMemo(() => cartStore(key), [key]);
  const [lines, setLines] = useState(null);

  const load = useCallback(() => api.getCart().then(setLines), [api]);

  useEffect(() => {
    load();
    window.addEventListener(CART_EVENT, load);
    const off = subscribe([key], load);
    return () => {
      window.removeEventListener(CART_EVENT, load);
      off();
    };
  }, [load, key]);

  const wrap = (fn) => async (...args) => {
    const next = await fn(...args);
    setLines(next);
    notifyCartChanged();
    return next;
  };

  return {
    lines,
    loading: lines === null,
    subtotal: lines ? cartSubtotal(lines) : 0,
    count: lines ? cartCount(lines) : 0,
    add: wrap(api.addToCart),
    setQty: wrap(api.setQty),
    setNote: wrap(api.setNote),
    remove: wrap(api.removeFromCart),
    clear: wrap(api.clearCart),
    reload: load,
  };
}
