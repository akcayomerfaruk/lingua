import { api, ApiError } from './client'

export interface Account {
  id: number
  email: string
  time_zone: string
}

export const accountApi = {
  /** The signed-in account, or null if nobody is signed in. */
  me: async (): Promise<Account | null> => {
    try {
      return await api.get<Account>('/api/auth/me')
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) return null
      throw error
    }
  },
  login: (email: string, password: string) =>
    api.post<Account>('/api/auth/login', { email, password }),
  register: (email: string, password: string) =>
    api.post<Account>('/api/auth/register', {
      email,
      password,
      time_zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    }),
  logout: () => api.post<void>('/api/auth/logout'),
}
