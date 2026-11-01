import { useState } from 'react'
import type { CloudSyncStatus } from '../cloud'
import type { HandAction } from '../engine'
import type { HandPlayerRecord, HandRecord } from '../history'
import { CloudSyncNotice } from './CloudSyncNotice'
import { PlayingCard } from './PlayingCard'

const ACTION_STREETS = ['preflop', 'flop', 'turn', 'river'] as const
type ActionStreet = (typeof ACTION_STREETS)[number]

const STREET_LABELS: Record<ActionStreet, string> = {
  preflop: 'Preflop',
  flop: 'Flop',
  turn: 'Turn',
  river: 'River',
}

interface HandHistoryProps {
  hands: HandRecord[]
  onClear: () => void
  syncStatus: CloudSyncStatus
  onRetrySync: () => void
}

export function HandHistory({ hands, onClear, syncStatus, onRetrySync }: HandHistoryProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const selected = hands.find((hand) => hand.id === selectedId) ?? hands[0] ?? null
  const storageCopy =
    syncStatus.state === 'guest'
      ? 'Saved in this browser. Sign in to sync to your account.'
      : 'Saved to your account and cached in this browser.'

  if (hands.length === 0) {
    return (
      <section className="panel history-panel">
        <div className="panel-heading">
          <div>
            <h1>Hand History</h1>
            <p className="panel-copy">{storageCopy}</p>
          </div>
        </div>
        <CloudSyncNotice status={syncStatus} onRetry={onRetrySync} />
        <p className="muted">Play a hand to see it listed here.</p>
      </section>
    )
  }

  return (
    <section className="panel history-panel">
      <div className="panel-heading">
        <div>
          <h1>Hand History</h1>
          <p className="panel-copy">
            {hands.length} saved hand{hands.length === 1 ? '' : 's'} · {storageCopy}
          </p>
        </div>
        <button
          type="button"
          className="btn"
          disabled={syncStatus.state === 'syncing'}
          onClick={onClear}
        >
          Clear history
        </button>
      </div>

      <CloudSyncNotice status={syncStatus} onRetry={onRetrySync} />

      <div className="history-layout">
        <ol className="history-list">
          {hands.map((hand) => (
            <li key={hand.id}>
              <button
                type="button"
                className={hand.id === selected?.id ? 'history-item selected' : 'history-item'}
                onClick={() => setSelectedId(hand.id)}
              >
                <span className="history-item-title">{hand.summary}</span>
                <span className="history-item-meta">
                  {formatDateTime(hand.completedAt)} · Pot {formatChips(hand.potSize)} ·{' '}
                  {hand.community.length > 0 ? hand.community.length + ' board cards' : 'No board'}
                </span>
              </button>
            </li>
          ))}
        </ol>

        {selected ? <HandDetail hand={selected} /> : null}
      </div>
    </section>
  )
}

function HandDetail({ hand }: { hand: HandRecord }) {
  const grouped = groupActions(hand.actions)
  const hasActions = hand.actions.length > 0

  return (
    <article className="history-detail">
      <header className="detail-header">
        <div>
          <h2>Hand #{hand.handNumber}</h2>
          <p className="muted">
            {formatDateTime(hand.completedAt)} · Blinds {hand.smallBlind}/{hand.bigBlind}
          </p>
        </div>
        <div className={netClass(hand.humanChipChange)}>{formatSigned(hand.humanChipChange)}</div>
      </header>

      <div className="detail-section">
        <h3>Board</h3>
        <div className="community detail-community">
          {Array.from({ length: 5 }, (_, index) => (
            <PlayingCard key={index} card={hand.community[index]} placeholder={!hand.community[index]} />
          ))}
        </div>
      </div>

      <div className="detail-section">
        <h3>Result</h3>
        <p className="detail-result">{resultSummary(hand)}</p>
        <p className="muted">
          Pot {formatChips(hand.potSize)}
          {hand.result.uncontested ? ' · uncontested' : ''}
        </p>
      </div>

      <div className="detail-section">
        <h3>Players</h3>
        <div className="detail-players">
          {hand.players.map((player) => (
            <PlayerSummary key={player.id} hand={hand} player={player} />
          ))}
        </div>
      </div>

      <div className="detail-section">
        <h3>Actions</h3>
        {hasActions ? (
          <div className="action-streets">
            {ACTION_STREETS.map((street) => (
              <div key={street} className="action-street">
                <h4>{STREET_LABELS[street]}</h4>
                {grouped[street].length === 0 ? (
                  <p className="muted">No actions</p>
                ) : (
                  <ol className="action-list">
                    {grouped[street].map((action, index) => (
                      <li key={index}>
                        <strong>{action.playerName}</strong> {actionLabel(action)}
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            ))}
          </div>
        ) : (
          <p className="muted">No action details recorded.</p>
        )}
      </div>
    </article>
  )
}

function PlayerSummary({ hand, player }: { hand: HandRecord; player: HandPlayerRecord }) {
  const visible = player.isHuman || (!hand.result.uncontested && !player.folded)

  return (
    <div className={player.folded ? 'detail-player folded' : 'detail-player'}>
      <div className="detail-player-head">
        <strong>
          {player.name}
          {player.isHuman ? ' (you)' : ''}
        </strong>
        <span className={netClass(player.chipChange)}>{formatSigned(player.chipChange)}</span>
      </div>
      <div className="detail-player-cards">
        {Array.from({ length: 2 }, (_, index) => {
          const card = player.holeCards[index]
          return (
            <PlayingCard
              key={index}
              card={card}
              hidden={!visible && Boolean(card)}
              placeholder={!card}
            />
          )
        })}
      </div>
      <span className="muted detail-player-stack">
        {formatChips(player.startChips)} → {formatChips(player.endChips)}
      </span>
    </div>
  )
}

function groupActions(actions: HandAction[]): Record<ActionStreet, HandAction[]> {
  const grouped: Record<ActionStreet, HandAction[]> = {
    preflop: [],
    flop: [],
    turn: [],
    river: [],
  }
  for (const action of actions) {
    grouped[action.street].push(action)
  }
  return grouped
}

function actionLabel(action: HandAction): string {
  if (action.type === 'fold') return 'folds'
  if (action.type === 'check') return 'checks'
  if (action.type === 'call') return 'calls ' + formatChips(action.amount)
  if (action.type === 'bet') return 'bets ' + formatChips(action.total ?? action.amount)
  if (action.type === 'raise') return 'raises to ' + formatChips(action.total ?? action.amount)
  return 'is all-in for ' + formatChips(action.amount)
}

function resultSummary(hand: HandRecord): string {
  if (hand.result.awards.length === 0) return 'No winner recorded.'
  return hand.result.awards
    .map((award) => {
      const name = hand.players.find((player) => player.id === award.playerId)?.name ?? award.playerId
      const handText = award.handName && award.handName !== 'Uncontested' ? ' with ' + award.handName : ''
      return name + ' wins ' + formatChips(award.amount) + handText
    })
    .join(' · ')
}

function netClass(value: number): string {
  if (value > 0) return 'chip-up'
  if (value < 0) return 'chip-down'
  return 'muted'
}

function formatSigned(value: number): string {
  if (!Number.isFinite(value) || value === 0) return '0'
  return (value > 0 ? '+' : '') + formatChips(value)
}

function formatChips(value: number): string {
  if (!Number.isFinite(value)) return '0'
  return value.toLocaleString('en-US')
}

function formatDateTime(value: number): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Unknown time'
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}
