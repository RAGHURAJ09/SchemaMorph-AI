import { create } from 'zustand'
import { persist } from 'zustand/middleware'

const useAuthStore = create(
  persist(
    (set) => ({
      token: null,
      user: null,
      tempToken: null,
      requires2fa: false,

      setToken: (token) => set({ token }),
      setUser: (user) => set({ user }),
      setTempToken: (tempToken) => set({ tempToken }),
      setRequires2fa: (requires2fa) => set({ requires2fa }),
      set2faSession: (token, tempToken, requires2fa) =>
        set({ token, tempToken, requires2fa }),
      clear2fa: () => set({ tempToken: null, requires2fa: false }),
      logout: () => set({ token: null, tempToken: null, user: null, requires2fa: false }),
    }),
    {
      name: 'auth-storage', // name of the item in the storage
    }
  )
)

export default useAuthStore
