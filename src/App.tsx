import { useCallback, useState } from 'react'
import { useAuth } from './auth'
import { AccountControl } from './components/AccountControl'
import { AuthDialog } from './components/AuthDialog'
import { HandHistory } from './components/HandHistory'
import { PokerTable } from './components/PokerTable'
import { TrainingMode } from './components/TrainingMode'
import { usePokerGame } from './hooks/usePokerGame'

type Tab = 'play' | 'history' | 'training' | 'coach'

export default function App() {
  const [tab, setTab] = useState<Tab>('play')
  const [authOpen, setAuthOpen] = useState(false)
  const { error: authError, clearError } = useAuth()
  const game = usePokerGame()
  const closeAuth = useCallback(() => setAuthOpen(false), [])
  const openAuth = useCallback(() => {
    clearError()
    setAuthOpen(true)
  }, [clearError])

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark">♠</span>
          <div>
            <strong>PokerAI</strong>
            <p>Texas Hold&apos;em trainer</p>
          </div>
        </div>
        <div className="topbar-right">
          <nav className="nav">
            <NavButton id="play" current={tab} onClick={setTab}>
              Play
            </NavButton>
            <NavButton id="history" current={tab} onClick={setTab}>
              Hand History
            </NavButton>
            <NavButton id="training" current={tab} onClick={setTab}>
              Training
            </NavButton>
            <NavButton id="coach" current={tab} onClick={setTab}>
              AI Coach
            </NavButton>
          </nav>
          <AccountControl onOpenAuth={openAuth} />
        </div>
      </header>

      {authError && !authOpen ? (
        <div className="app-alert" role="alert">
          <span>{authError}</span>
          <button type="button" className="link-btn" onClick={clearError}>
            Dismiss
          </button>
        </div>
      ) : null}

      <main className="main">
        {tab === 'play' ? (
          <PokerTable
            state={game.state}
            legal={game.legal}
            humanTurn={game.humanTurn}
            error={game.error}
            onAction={game.act}
            onNextHand={game.nextHand}
          />
        ) : null}

        {tab === 'history' ? (
          <HandHistory
            hands={game.history}
            onClear={game.clearHistory}
            syncStatus={game.syncStatus}
            onRetrySync={game.retrySync}
          />
        ) : null}

        {tab === 'training' ? <TrainingMode /> : null}

        {tab === 'coach' ? (
          <section className="panel">
            <h1>AI Coach</h1>
            <p className="panel-copy">
              The adaptive coach is intentionally not part of this phase. It will later review leaks and build
              exercises from your play.
            </p>
          </section>
        ) : null}
      </main>

      {authOpen ? <AuthDialog onClose={closeAuth} /> : null}
    </div>
  )
}

function NavButton({
  id,
  current,
  onClick,
  children,
}: {
  id: Tab
  current: Tab
  onClick: (tab: Tab) => void
  children: string
}) {
  return (
    <button type="button" className={current === id ? 'nav-btn active' : 'nav-btn'} onClick={() => onClick(id)}>
      {children}
    </button>
  )
}
