import { create } from 'zustand'
import { clearTokens } from '@/lib/session'
import type { User } from '@/types'
import { NO_KYC } from '@/lib/kyc'

interface AuthState {
  user: User | null
  isAuthenticated: boolean
  isRestoring: boolean // true until the startup session check finishes
  setUser: (user: User) => void
  updateUser: (changes: Partial<User>) => void
  restoreUser: (user: User | null) => void
  logout: () => void
}

// AUTH REMOVED: there's no sign-in for now, so everyone is this guest user and the
// app opens straight onto the dashboard. To bring auth back, search the code for
// "AUTH REMOVED", then restore the commented-out initial state below.
export const GUEST_USER: User = {
  id: 'guest',
  name: 'Guest',
  email: '',
  kyc: NO_KYC,
  role: 'partner',
}

export const useAuthStore = create<AuthState>()((set) => ({
  // AUTH REMOVED: original initial state.
  // user: null,
  // isAuthenticated: false,
  // isRestoring: true,
  user: GUEST_USER,
  isAuthenticated: true,
  isRestoring: false,
  setUser: (user) => {
    set({ user, isAuthenticated: true })
  },
  // Edits to the signed-in user (e.g. profile save).
  updateUser: (changes) => {
    set((state) => (state.user ? { user: { ...state.user, ...changes } } : {}))
  },
  // Startup restore: while the restore was still in flight, keep that session instead of overwriting it.
  restoreUser: (user) => {
    set((state) =>
      state.isAuthenticated
        ? { isRestoring: false }
        : { user, isAuthenticated: user !== null, isRestoring: false }
    )
  },
  logout: () => {
    clearTokens()
    set({ user: null, isAuthenticated: false })
  },
}))
