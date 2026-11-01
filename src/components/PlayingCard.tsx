import { rankLabel } from '../engine'
import type { Card } from '../engine'

const SUIT_MARK: Record<Card['suit'], string> = {
  s: '♠',
  h: '♥',
  d: '♦',
  c: '♣',
}

interface PlayingCardProps {
  card?: Card
  hidden?: boolean
  placeholder?: boolean
}

export function PlayingCard({ card, hidden = false, placeholder = false }: PlayingCardProps) {
  if (placeholder || (!card && !hidden)) {
    return <div className="card card-empty" aria-hidden="true" />
  }

  if (hidden || !card) {
    return (
      <div className="card card-back" aria-label="Facedown card">
        <div className="card-back-inner" />
      </div>
    )
  }

  const red = card.suit === 'h' || card.suit === 'd'
  return (
    <div className={red ? 'card card-face red' : 'card card-face black'} aria-label={rankLabel(card.rank) + SUIT_MARK[card.suit]}>
      <span className="card-rank">{rankLabel(card.rank)}</span>
      <span className="card-suit">{SUIT_MARK[card.suit]}</span>
    </div>
  )
}
