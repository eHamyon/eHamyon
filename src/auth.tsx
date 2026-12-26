import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Session, User } from '@supabase/supabase-js'
import { isSupabaseConfigured, normalizeUsername, requireSupabase, supabase } from './services/supabase'

export interface UserProfile {
  id: string
  full_name: string
  username: string
}

interface AuthContextValue {
  configured: boolean
  guestMode: boolean
  loading: boolean
  session: Session | null
  user: User | null
  profile: UserProfile | null
  error: string | null
  register: (email: string, username: string, password: string) => Promise<boolean>
  login: (username: string, password: string) => Promise<void>
  loginWithGoogle: () => Promise<void>
  logout: () => Promise<void>
  updateProfile: (fullName: string) => Promise<void>
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>
  clearError: () => void
}

const AuthContext = createContext<AuthContextValue | null>(null)

function normalizeError(error: unknown) {
  if (error instanceof Error) {
    if ('status' in error && error.status === 429 || /rate limit|too many requests/i.test(error.message)) return 'RATE_LIMITED'
    if ('status' in error && error.status === 404 || /function not found|database error saving new user|schema cache|relation .* does not exist/i.test(error.message)) return 'BACKEND_SETUP'
    if ('status' in error && typeof error.status === 'number' && error.status >= 500) return 'AUTH_SERVICE_ERROR'
    if (/invalid credentials/i.test(error.message)) return 'INVALID_CREDENTIALS'
    if (error.message === 'CURRENT_PASSWORD_INVALID') return 'CURRENT_PASSWORD_INVALID'
    if (error.message === 'PASSWORD_TOO_SHORT') return 'PASSWORD_TOO_SHORT'
    if (error.message === 'EMAIL_NOT_CONFIRMED') return 'EMAIL_NOT_CONFIRMED'
    if (error.message === 'TOO_MANY_ATTEMPTS') return 'TOO_MANY_ATTEMPTS'
    if (/user already registered|already been registered/i.test(error.message)) return 'EMAIL_TAKEN'
    if (/profiles.*username|duplicate key.*username/i.test(error.message)) return 'USERNAME_TAKEN'
    if (/password should be at least|parol kamida/i.test(error.message)) return 'PASSWORD_TOO_SHORT'
    if (/3–30|username/i.test(error.message)) return 'INVALID_USERNAME'
    if (error.message === 'LOGIN_BACKEND_UNAVAILABLE') return 'LOGIN_BACKEND_UNAVAILABLE'
    if (/service unavailable|503/i.test(error.message)) return 'AUTH_SERVICE_ERROR'
    if (/failed to fetch|network/i.test(error.message)) return 'NETWORK_ERROR'
  }
  return 'UNEXPECTED_ERROR'
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<UserProfile | null>(null)
  const [loading, setLoading] = useState(isSupabaseConfigured)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!supabase) return
    let active = true
    void supabase.auth.getSession().then(({ data, error: sessionError }) => {
      if (!active) return
      if (sessionError) setError(normalizeError(sessionError))
      setSession(data.session)
      setLoading(false)
    }).catch((sessionError: unknown) => {
      if (!active) return
      setError(normalizeError(sessionError))
      setLoading(false)
    })
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession)
      setProfile((current) => current?.id === nextSession?.user.id ? current : null)
      setLoading(false)
    })
    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [])

  useEffect(() => {
    if (!session?.user) return
    let active = true
    void Promise.resolve(requireSupabase().from('profiles').select('id, full_name, username').eq('id', session.user.id).maybeSingle())
      .then(({ data, error: profileError }) => {
        if (!active) return
        if (profileError) {
          setError(normalizeError(profileError))
          return
        }
        if (data) setProfile(data)
      }).catch((profileError: unknown) => {
        if (active) setError(normalizeError(profileError))
      })
    return () => { active = false }
  }, [session?.user])

  const runAuth = useCallback(async <T,>(action: () => Promise<T>): Promise<T> => {
    setError(null)
    try {
      return await action()
    } catch (reason) {
      const message = normalizeError(reason)
      setError(message)
      throw new Error(message)
    }
  }, [])

  const register = useCallback((email: string, username: string, password: string) => runAuth(async () => {
    if (password.length < 8) throw new Error('PASSWORD_TOO_SHORT')
    const normalizedUsername = normalizeUsername(username)
    const client = requireSupabase()
    const { data, error: signUpError } = await client.auth.signUp({
      email: email.trim().toLowerCase(),
      password,
      options: { data: { full_name: normalizedUsername, username: normalizedUsername } },
    })
    if (signUpError) throw signUpError
    return !data.session
  }), [runAuth])

  const login = useCallback((username: string, password: string) => runAuth(async () => {
    const client = requireSupabase()
    const { data, error: invokeError } = await client.functions.invoke<{
      access_token?: string
      refresh_token?: string
      error?: string
    }>('login-by-username', {
      body: { username: normalizeUsername(username), password },
    })
    if (invokeError) {
      const response = invokeError.context
      if (response instanceof Response && response.status === 503) {
        throw new Error('LOGIN_BACKEND_UNAVAILABLE')
      }
      if (response instanceof Response && response.status === 404) throw new Error('BACKEND_SETUP')
      throw invokeError
    }
    if (data?.error === 'INVALID_CREDENTIALS') throw new Error(data.error)
    if (data?.error === 'EMAIL_NOT_CONFIRMED') throw new Error(data.error)
    if (data?.error === 'TOO_MANY_ATTEMPTS') throw new Error(data.error)
    if (data?.error === 'SERVICE_UNAVAILABLE') throw new Error('SERVICE_UNAVAILABLE')
    if (data?.error === 'INVALID_REQUEST' || data?.error === 'METHOD_NOT_ALLOWED') throw new Error('AUTH_SERVICE_ERROR')
    if (!data?.access_token || !data.refresh_token) throw new Error('Authentication service returned an invalid session.')
    const { error: sessionError } = await client.auth.setSession({
      access_token: data.access_token,
      refresh_token: data.refresh_token,
    })
    if (sessionError) throw sessionError
  }), [runAuth])

  const loginWithGoogle = useCallback(() => runAuth(async () => {
    const { error: oauthError } = await requireSupabase().auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin + import.meta.env.BASE_URL },
    })
    if (oauthError) throw oauthError
  }), [runAuth])

  const logout = useCallback(() => runAuth(async () => {
    const { error: signOutError } = await requireSupabase().auth.signOut()
    if (signOutError) throw signOutError
  }), [runAuth])

  const updateProfile = useCallback((fullName: string) => runAuth(async () => {
    if (!session?.user) throw new Error('Avval tizimga kiring.')
    const { error: updateError } = await requireSupabase().from('profiles')
      .update({ full_name: fullName.trim() }).eq('id', session.user.id)
    if (updateError) throw updateError
    setProfile((current) => current ? { ...current, full_name: fullName.trim() } : current)
  }), [runAuth, session])

  const changePassword = useCallback((currentPassword: string, newPassword: string) => runAuth(async () => {
    const email = session?.user.email
    if (!email) throw new Error('Faol autentifikatsiya sessiyasi topilmadi.')
    if (newPassword.length < 8) throw new Error('PASSWORD_TOO_SHORT')
    const client = requireSupabase()
    const { error: reauthError } = await client.auth.signInWithPassword({ email, password: currentPassword })
    if (reauthError) throw new Error('CURRENT_PASSWORD_INVALID')
    const { error: updateError } = await client.auth.updateUser({ password: newPassword })
    if (updateError) throw updateError
  }), [runAuth, session])

  const value = useMemo<AuthContextValue>(() => ({
    configured: isSupabaseConfigured,
    guestMode: import.meta.env.DEV && !session,
    loading,
    session,
    user: session?.user ?? null,
    profile,
    error,
    register,
    login,
    loginWithGoogle,
    logout,
    updateProfile,
    changePassword,
    clearError: () => setError(null),
  }), [loading, session, profile, error, register, login, loginWithGoogle, logout, updateProfile, changePassword])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside AuthProvider')
  return context
}
