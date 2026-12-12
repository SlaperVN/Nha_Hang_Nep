import { createContext, useContext } from 'react';

export const AuthContext = createContext(null);

/** { user, status, login, logout, updateUser, sessionMessage, clearSessionMessage } */
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth phải dùng bên trong AuthProvider');
  return ctx;
}
