import type { Card, Rank, Rng, Suit } from './types'

export const SUITS: Suit[] = ['s', 'h', 'd', 'c']
export const RANKS: Rank[] = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]

export function createDeck(): Card[] {
  const deck: Card[] = []
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      deck.push({ rank, suit })
    }
  }
  return deck
}

export function shuffle(deck: Card[], rng: Rng): Card[] {
  const next = deck.slice()
  for (let i = next.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    const current = next[i]
    const swap = next[j]
    if (current === undefined || swap === undefined) continue
    next[i] = swap
    next[j] = current
  }
  return next
}

export function cardId(card: Card): string {
  return rankChar(card.rank) + card.suit
}

export function rankChar(rank: Rank): string {
  if (rank === 14) return 'A'
  if (rank === 13) return 'K'
  if (rank === 12) return 'Q'
  if (rank === 11) return 'J'
  if (rank === 10) return 'T'
  return String(rank)
}

export function rankLabel(rank: Rank): string {
  if (rank === 14) return 'A'
  if (rank === 13) return 'K'
  if (rank === 12) return 'Q'
  if (rank === 11) return 'J'
  return String(rank)
}

const RANK_PARSE: Record<string, Rank> = {
  A: 14,
  K: 13,
  Q: 12,
  J: 11,
  T: 10,
  '10': 10,
  '9': 9,
  '8': 8,
  '7': 7,
  '6': 6,
  '5': 5,
  '4': 4,
  '3': 3,
  '2': 2,
}

export function parseCard(text: string): Card {
  const raw = text.trim()
  const suitChar = raw.slice(-1).toLowerCase()
  if (suitChar !== 's' && suitChar !== 'h' && suitChar !== 'd' && suitChar !== 'c') {
    throw new Error('Invalid suit: ' + raw)
  }
  const rankPart = raw.slice(0, -1).toUpperCase()
  const rank = RANK_PARSE[rankPart]
  if (rank === undefined) {
    throw new Error('Invalid rank: ' + raw)
  }
  return { rank, suit: suitChar }
}

export function parseCards(text: string): Card[] {
  return text
    .trim()
    .split(/\s+/)
    .filter((part) => part.length > 0)
    .map(parseCard)
}

export function mulberry32(seed: number): Rng {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function draw(deck: Card[], count: number): { cards: Card[]; deck: Card[] } {
  if (deck.length < count) {
    throw new Error('Deck does not have enough cards')
  }
  return {
    cards: deck.slice(0, count),
    deck: deck.slice(count),
  }
}
