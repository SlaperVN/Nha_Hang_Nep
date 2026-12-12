import { createContext, useContext } from 'react';

export const ToastContext = createContext(null);

/** Dùng: const toast = useToast(); toast.show('Đã lưu', 'success' | 'error'). */
export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast phải dùng bên trong ToastProvider');
  return ctx;
}
