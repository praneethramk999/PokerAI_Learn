import type { BettingAction, GameState, LegalActions } from '../engine'
import { getPotSize } from '../engine'
import { ActionBar } from './ActionBar'
import { PlayingCard } from './PlayingCard'
import { PlayerSeat } from './PlayerSeat'

const SEAT_POSITIONS = ['bottom', 'right', 'top', 'left'] as const

interface PokerTableProps {
  state: GameState
  legal: LegalActions
  humanTurn: boolean
  error: string | null
  onAction: (action: BettingAction) => void
  onNextHand: () => void
}

export function PokerTable({ state, legal, humanTurn, error, onAction, onNextHand }: PokerTableProps) {
  const pot = getPotSize(state)
  const n = state.players.length
  const sbIndex = (state.dealerIndex + 1) % n
  const bbIndex = (state.dealerIndex + 2) % n
  const showCards = state.street === 'complete' && state.result !== null && !state.result.uncontested

  return (
    <div className="table-shell">
      <div className="table-felt">
        <div className="felt-ring" />
        <div className="board">
          <div className="board-meta">
            <span>Pot {pot.toLocaleString('en-US')}</span>
            <span>Blinds {state.smallBlind}/{state.bigBlind}</span>
            <span>Bet {state.currentBet}</span>
            <span>{streetText(state.street)}</span>
          </div>
          <div className="community">
            {Array.from({ length: 5 }, (_, index) => (
              <PlayingCard key={index} card={state.community[index]} placeholder={!state.community[index]} />
            ))}
          </div>
          {state.result ? (
            <div className="hand-result" role="status">
              {resultText(state)}
            </div>
          ) : (
            <p className="hand-hint">Play chips only. Four-handed Texas Hold&apos;em.</p>
          )}
        </div>

        {state.players.map((player, index) => (
          <PlayerSeat
            key={player.id}
            player={player}
            position={SEAT_POSITIONS[index] ?? 'bottom'}
            dealer={index === state.dealerIndex}
            acting={state.actionIndex === index}
            showCards={showCards && !player.folded}
            blindLabel={index === sbIndex ? 'SB' : index === bbIndex ? 'BB' : null}
          />
        ))}
      </div>

      {error ? <p className="error-banner">{error}</p> : null}

      <ActionBar
        legal={legal}
        enabled={humanTurn}
        streetComplete={state.street === 'complete'}
        onAction={onAction}
        onNextHand={onNextHand}
      />
    </div>
  )
}

function streetText(street: GameState['street']): string {
  if (street === 'complete') return 'Hand complete'
  if (street === 'preflop') return 'Preflop'
  if (street === 'flop') return 'Flop'
  if (street === 'turn') return 'Turn'
  return 'River'
}

function resultText(state: GameState): string {
  if (!state.result) return ''
  if (state.result.uncontested) {
    const award = state.result.awards[0]
    const winner = state.players.find((player) => player.id === award?.playerId)
    return (winner?.name ?? 'Player') + ' wins ' + (award?.amount ?? 0) + ' uncontested'
  }
  return state.result.awards
    .map((award) => {
      const player = state.players.find((entry) => entry.id === award.playerId)
      return (player?.name ?? award.playerId) + ' wins ' + award.amount + ' with ' + award.handName
    })
    .join(' · ')
}
