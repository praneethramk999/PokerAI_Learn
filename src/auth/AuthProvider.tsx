import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { isSupabaseConfigured, supabase } from '../supabase'
import { SUPABASE_CONFIG_ERROR } from '../supabase/config'
import { AuthContext } from './context'
import type { AuthActionResult, AuthContextValue } from './context'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(isSupabaseConfigured)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!supabase) return

    let active = true
    void supabase.auth
      .getSession()
      .then(({ data, error: sessionError }) => {
        if (!active) return
        if (sessionError) setError(sessionError.message)
        setSession(data.session)
        setLoading(false)
      })
      .catch((err: unknown) => {
        if (!active) return
        setError(toErrorMessage(err))
        setLoading(false)
      })

    const { data } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return
      setSession(nextSession)
      setLoading(false)
    })

    return () => {
      active = false
      data.subscription.unsubscribe()
    }
  }, [])

  const signIn = useCallback(async (email: string, password: string): Promise<AuthActionResult> => {
    if (!supabase) return { error: SUPABASE_CONFIG_ERROR, needsEmailConfirmation: false }

    setError(null)
    try {
      const { error: authError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      })
      if (authError) {
        setError(authError.message)
        return { error: authError.message, needsEmailConfirmation: false }
      }
      return { error: null, needsEmailConfirmation: false }
    } catch (err) {
      const message = toErrorMessage(err)
      setError(message)
      return { error: message, needsEmailConfirmation: false }
    }
  }, [])

  const signUp = useCallback(async (email: string, password: string): Promise<AuthActionResult> => {
    if (!supabase) return { error: SUPABASE_CONFIG_ERROR, needsEmailConfirmation: false }

    setError(null)
    try {
      const { data, error: authError } = await supabase.auth.signUp({
        email: email.trim(),
        password,
      })
      if (authError) {
        setError(authError.message)
        return { error: authError.message, needsEmailConfirmation: false }
      }
      return { error: null, needsEmailConfirmation: data.session === null }
    } catch (err) {
      const message = toErrorMessage(err)
      setError(message)
      return { error: message, needsEmailConfirmation: false }
    }
  }, [])

  const signOut = useCallback(async (): Promise<AuthActionResult> => {
    if (!supabase) return { error: SUPABASE_CONFIG_ERROR, needsEmailConfirmation: false }

    setError(null)
    try {
      const { error: authError } = await supabase.auth.signOut()
      if (authError) {
        setError(authError.message)
        return { error: authError.message, needsEmailConfirmation: false }
      }
      return { error: null, needsEmailConfirmation: false }
    } catch (err) {
      const message = toErrorMessage(err)
      setError(message)
      return { error: message, needsEmailConfirmation: false }
    }
  }, [])

  const clearError = useCallback(() => setError(null), [])

  const value = useMemo<AuthContextValue>(
    () => ({
      user: session?.user ?? null,
      session,
      loading,
      configured: isSupabaseConfigured,
      error,
      signIn,
      signUp,
      signOut,
      clearError,
    }),
    [session, loading, error, signIn, signUp, signOut, clearError],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}


function toErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message
  return 'Unable to reach the authentication service. Check your connection and try again.'
}
