import { create } from 'zustand';
import {
  api,
  registerUnauthorizedHandler,
  setAuthToken,
  type AuthUser,
} from '../api/client';

interface AuthStore {
  checking: boolean;
  initialized: boolean;
  user: AuthUser | null;
  passwordModalOpen: boolean;

  checkAuth: () => Promise<void>;
  setupAdmin: (username: string, password: string) => Promise<void>;
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  setPasswordModalOpen: (open: boolean) => void;
  forceLogoutLocal: () => void;
}

export const useAuthStore = create<AuthStore>((set) => {
  registerUnauthorizedHandler(() => {
    set({ user: null, checking: false });
  });

  return {
    checking: true,
    initialized: true,
    user: null,
    passwordModalOpen: false,

    checkAuth: async () => {
      set({ checking: true });
      try {
        const status = await api.getAuthStatus();
        if (!status.initialized) {
          set({ initialized: false, user: null, checking: false });
          return;
        }
        try {
          const me = await api.authMe();
          set({ initialized: true, user: me, checking: false });
        } catch {
          set({ initialized: true, user: null, checking: false });
        }
      } catch {
        set({ initialized: true, user: null, checking: false });
      }
    },

    setupAdmin: async (username, password) => {
      const res = await api.authSetup(username, password);
      setAuthToken(res.token);
      set({ initialized: true, user: res.user, checking: false });
    },

    login: async (username, password) => {
      const res = await api.authLogin(username, password);
      setAuthToken(res.token);
      set({ initialized: true, user: res.user, checking: false });
    },

    logout: async () => {
      try {
        await api.authLogout();
      } catch {
        // ignore if already expired
      }
      setAuthToken(null);
      set({ user: null, passwordModalOpen: false });
    },

    changePassword: async (currentPassword, newPassword) => {
      const res = await api.authChangePassword(currentPassword, newPassword);
      setAuthToken(res.token);
      set({ user: res.user, passwordModalOpen: false });
    },

    setPasswordModalOpen: (passwordModalOpen) => set({ passwordModalOpen }),

    forceLogoutLocal: () => {
      setAuthToken(null);
      set({ user: null });
    },
  };
});
