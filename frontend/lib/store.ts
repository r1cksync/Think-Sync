'use client';

import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export interface User {
  id: string;
  email: string;
  fullName: string;
  avatarUrl?: string;
  defaultOrgId?: string;
}

interface AuthState {
  user: User | null;
  token: string | null;
  setAuth: (user: User, token: string) => void;
  clear: () => void;
}

export const useAuth = create<AuthState>()(
  persist(
    (set) => ({
      user: null,
      token: null,
      setAuth: (user, token) => {
        if (typeof window !== 'undefined') window.localStorage.setItem('thinksync.token', token);
        set({ user, token });
      },
      clear: () => {
        if (typeof window !== 'undefined') window.localStorage.removeItem('thinksync.token');
        set({ user: null, token: null });
      },
    }),
    { name: 'thinksync.auth' },
  ),
);
