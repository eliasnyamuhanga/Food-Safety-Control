import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { api } from '../lib/api'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)

  const logout = useCallback(() => {
    localStorage.removeItem('fsc_token')
    setUser(null)
  }, [])

  const refreshUser = useCallback(async () => {
    const token = localStorage.getItem('fsc_token')
    if (!token) {
      setUser(null)
      setLoading(false)
      return null
    }
    try {
      const current = await api.get('/api/auth/me')
      setUser(current)
      return current
    } catch {
      localStorage.removeItem('fsc_token')
      setUser(null)
      return null
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    refreshUser()
    const handleUnauthorized = () => {
      localStorage.removeItem('fsc_token')
      setUser(null)
    }
    window.addEventListener('fsc:unauthorized', handleUnauthorized)
    return () => window.removeEventListener('fsc:unauthorized', handleUnauthorized)
  }, [refreshUser])

  const login = useCallback(async (email, password) => {
    const response = await api.post('/api/auth/login', { email, password })
    localStorage.setItem('fsc_token', response.access_token)
    setUser(response.user)
    return response.user
  }, [])

  const register = useCallback(async (payload) => {
    const response = await api.post('/api/auth/register', payload)
    localStorage.setItem('fsc_token', response.access_token)
    setUser(response.user)
    return response.user
  }, [])

  const value = useMemo(
    () => ({
      user,
      loading,
      isAuthenticated: Boolean(user),
      login,
      register,
      logout,
      refreshUser,
      setUser,
    }),
    [user, loading, login, register, logout, refreshUser],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used within AuthProvider')
  return context
}
