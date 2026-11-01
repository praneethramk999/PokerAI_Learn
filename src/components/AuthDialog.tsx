import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { useAuth } from '../auth'
import { SUPABASE_CONFIG_ERROR } from '../supabase'

type AuthMode = 'signin' | 'signup'

interface AuthDialogProps {
  onClose: () => void
}

export function AuthDialog({ onClose }: AuthDialogProps) {
  const { configured, user, signIn, signUp, clearError } = useAuth()
  const [mode, setMode] = useState<AuthMode>('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  useEffect(() => {
    if (user) onClose()
  }, [user, onClose])

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode)
    setFormError(null)
    setNotice(null)
    setPassword('')
    clearError()
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const trimmedEmail = email.trim()

    if (!trimmedEmail || !password) {
      setFormError('Enter your email and password.')
      return
    }

    if (mode === 'signup' && password.length < 6) {
      setFormError('Use a password with at least 6 characters.')
      return
    }

    setSubmitting(true)
    setFormError(null)
    setNotice(null)

    const result =
      mode === 'signin' ? await signIn(trimmedEmail, password) : await signUp(trimmedEmail, password)

    setSubmitting(false)

    if (result.error) {
      setFormError(result.error)
      return
    }

    if (mode === 'signup' && result.needsEmailConfirmation) {
      setNotice('Account created. Check your email to confirm your address, then sign in.')
      setPassword('')
    }
  }

  return (
    <div className="auth-overlay" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose()
    }}>
      <section className="auth-dialog" role="dialog" aria-modal="true" aria-labelledby="auth-title">
        <div className="auth-dialog-head">
          <div>
            <span className="auth-kicker">PokerAI account</span>
            <h2 id="auth-title">{mode === 'signin' ? 'Welcome back' : 'Create your account'}</h2>
          </div>
          <button type="button" className="auth-close" aria-label="Close account dialog" onClick={onClose}>
            ×
          </button>
        </div>

        {!configured ? (
          <div className="auth-setup">
            <p>{SUPABASE_CONFIG_ERROR}</p>
            <p className="muted">Guest play, local hand history, and training progress still work without an account.</p>
            <button type="button" className="btn btn-primary" onClick={onClose}>
              Continue as guest
            </button>
          </div>
        ) : (
          <>
            <div className="auth-tabs" role="tablist" aria-label="Account action">
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'signin'}
                className={mode === 'signin' ? 'auth-tab active' : 'auth-tab'}
                onClick={() => switchMode('signin')}
              >
                Sign in
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'signup'}
                className={mode === 'signup' ? 'auth-tab active' : 'auth-tab'}
                onClick={() => switchMode('signup')}
              >
                Sign up
              </button>
            </div>

            <form className="auth-form" onSubmit={handleSubmit}>
              <label>
                <span>Email</span>
                <input
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  disabled={submitting}
                  autoFocus
                  required
                />
              </label>
              <label>
                <span>Password</span>
                <input
                  type="password"
                  autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  disabled={submitting}
                  required
                />
              </label>

              {formError ? (
                <p className="auth-error" role="alert">
                  {formError}
                </p>
              ) : null}

              {notice ? (
                <p className="auth-notice" role="status">
                  {notice}
                </p>
              ) : null}

              <button type="submit" className="btn btn-primary auth-submit" disabled={submitting}>
                {submitting
                  ? 'Please wait...'
                  : mode === 'signin'
                    ? 'Sign in'
                    : 'Create account'}
              </button>
            </form>

            <p className="auth-footnote">
              Guest progress stays in this browser. Signing in imports your local history and training
              progress without deleting it.
            </p>
          </>
        )}
      </section>
    </div>
  )
}
