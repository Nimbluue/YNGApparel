import type { AuthUserDto, RegisterRequestDto, RegisterResponseDto, UserRole } from '@yng/shared';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import * as authService from '../services/authService';

interface AuthContextValue {
  user: AuthUserDto | null;
  role: UserRole | null;
  isGuest: boolean;
  setUser: React.Dispatch<React.SetStateAction<AuthUserDto | null>>;
  loading: boolean;
  checked: boolean;
  checkSession: () => Promise<void>;
  login: (email: string, password: string, turnstileToken?: string | null) => Promise<AuthUserDto>;
  loginWithGoogle: (idToken: string, acceptedTerms?: boolean) => Promise<AuthUserDto>;
  register: (payload: RegisterRequestDto) => Promise<RegisterResponseDto>;
  verifyRegistrationOtp: (email: string, otp: string) => Promise<AuthUserDto>;
  logout: () => Promise<void>;
}

const AUTH_RECOVERY_PATHS = new Set([
  '/login',
  '/register',
  '/lupa-sandi',
  '/forgot-password',
  '/reset-password',
  '/atur-ulang-sandi',
]);

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUserDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [checked, setChecked] = useState(false);
  const inFlightCheckRef = useRef<Promise<void> | null>(null);
  const userRef = useRef<AuthUserDto | null>(null);
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    userRef.current = user;
  }, [user]);

  const checkSession = useCallback(async () => {
    if (inFlightCheckRef.current) {
      return inFlightCheckRef.current;
    }

    const task = (async () => {
      setLoading(true);
      try {
        const currentUser = await authService.getMe();
        setUser(currentUser);
      } catch {
        setUser(null);
      } finally {
        setChecked(true);
        setLoading(false);
        inFlightCheckRef.current = null;
      }
    })();

    inFlightCheckRef.current = task;
    return task;
  }, []);

  // Tangani event 401 dari Axios interceptor hanya saat sesi user yang sebelumnya login kedaluwarsa
  useEffect(() => {
    const handler = () => {
      const wasLoggedIn = userRef.current !== null;
      setUser(null);
      setChecked(true);
      if (wasLoggedIn && !AUTH_RECOVERY_PATHS.has(location.pathname)) {
        navigate('/login', { replace: true, state: { from: location } });
      }
    };
    window.addEventListener('yng:unauthorized', handler);
    return () => window.removeEventListener('yng:unauthorized', handler);
  }, [location, navigate]);

  useEffect(() => {
    void checkSession();
  }, [checkSession]);

  const login = useCallback(
    async (email: string, password: string, turnstileToken?: string | null) => {
      const loggedInUser = await authService.login({
        email,
        password,
        ...(turnstileToken !== undefined ? { turnstileToken } : {}),
      });
      setUser(loggedInUser);
      setChecked(true);
      return loggedInUser;
    },
    []
  );

  const loginWithGoogle = useCallback(async (idToken: string, acceptedTerms?: boolean) => {
    const loggedInUser = await authService.loginWithGoogle({
      idToken,
      ...(acceptedTerms !== undefined ? { acceptedTerms } : {}),
    });
    setUser(loggedInUser);
    setChecked(true);
    return loggedInUser;
  }, []);

  const register = useCallback(async (payload: RegisterRequestDto) => {
    return authService.register(payload);
  }, []);

  const verifyRegistrationOtp = useCallback(async (email: string, otp: string) => {
    const verifiedUser = await authService.verifyRegistrationOtp({ email, otp });
    setUser(verifiedUser);
    setChecked(true);
    return verifiedUser;
  }, []);

  const logout = useCallback(async () => {
    try {
      await authService.logout();
    } finally {
      setUser(null);
      setChecked(true);
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        role: user?.role ?? null,
        isGuest: user === null,
        setUser,
        loading,
        checked,
        checkSession,
        login,
        loginWithGoogle,
        register,
        verifyRegistrationOtp,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components -- Hook konteks auth dipakai bersama AuthProvider dalam satu modul
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth harus digunakan di dalam AuthProvider.');
  }
  return ctx;
}
