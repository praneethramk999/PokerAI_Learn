import type { Player } from '../engine'
import { PlayingCard } from './PlayingCard'

interface PlayerSeatProps {
  player: Player
  position: 'bottom' | 'top' | 'left' | 'right'
  dealer: boolean
  acting: boolean
  showCards: boolean
  blindLabel: string | null
}

export function PlayerSeat({
  player,
  position,
  dealer,
  acting,
  showCards,
  blindLabel,
}: PlayerSeatProps) {
  const className = [
    'seat',
    'seat-' + position,
    acting ? 'acting' : '',
    player.folded ? 'folded' : '',
    player.allIn ? 'allin' : '',
  ]
    .filter(Boolean)
    .join(' ')

  const hideHoles = !player.isHuman && !showCards

  return (
    <article className={className}>
      <div className="seat-cards">
        <PlayingCard card={player.holeCards[0]} hidden={hideHoles} />
        <PlayingCard card={player.holeCards[1]} hidden={hideHoles} />
      </div>
      <div className="seat-panel">
        <div className="seat-name-row">
          <strong>{player.name}</strong>
          {dealer ? <span className="dealer-button" title="Dealer">D</span> : null}
          {blindLabel ? <span className="blind-chip">{blindLabel}</span> : null}
        </div>
        <div className="seat-chips">{formatChips(player.chips)}</div>
        <div className="seat-action">{player.lastAction ?? (acting ? 'Thinking…' : ' ')}</div>
      </div>
    </article>
  )
}

function formatChips(value: number): string {
  return value.toLocaleString('en-US')
}
