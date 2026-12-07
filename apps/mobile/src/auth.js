import { createContext, createElement, useCallback, useContext, useEffect, useState } from 'react';
import { api, getToken, setToken } from './api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        if (await getToken()) setUser((await api('/auth/me')).user);
      } catch {
        await setToken(null);
      } finally {
        setReady(true);
      }
    })();
  }, []);

  const login = useCallback(async (phone, password) => {
    const d = await api('/auth/login', { method: 'POST', body: { phone, password } });
    await setToken(d.token);
    setUser(d.user);
  }, []);

  const register = useCallback(async (payload) => {
    const d = await api('/auth/register', { method: 'POST', body: payload });
    await setToken(d.token);
    setUser(d.user);
  }, []);

  const logout = useCallback(async () => {
    await setToken(null);
    setUser(null);
  }, []);

  return createElement(AuthContext.Provider, { value: { user, ready, login, register, logout } }, children);
}

export const useAuth = () => useContext(AuthContext);
