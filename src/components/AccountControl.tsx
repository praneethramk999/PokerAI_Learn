import { useState } from 'react'
import { useAuth } from '../auth'

export function AccountControl({ onOpenAuth }: { onOpenAuth: () => void }) {
  const auth = useAuth()
  const [signingOut, setSigningOut] = useState(false)

  if (auth.loading) {
    return <span className="account-loading">Checking session...</span>
  }

  if (auth.user) {
    const email = auth.user.email ?? 'Signed in'
    const initial = email.slice(0, 1).toUpperCase()

    return (
      <div className="account-chip">
        <span className="account-avatar" aria-hidden="true">
          {initial}
        </span>
        <span className="account-email" title={email}>
          {email}
        </span>
        <button
          type="button"
          className="account-signout"
          disabled={signingOut}
          onClick={() => {
            setSigningOut(true)
            void auth.signOut().finally(() => setSigningOut(false))
          }}
        >
          {signingOut ? 'Signing out...' : 'Sign out'}
        </button>
      </div>
    )
  }

  return (
    <button type="button" className="btn account-btn" onClick={onOpenAuth}>
      {auth.configured ? 'Sign in' : 'Sign in / setup'}
    </button>
  )
}
