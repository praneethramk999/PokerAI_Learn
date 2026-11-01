import type { Card, Rank } from './types'

export type HandValue = number[]

export const HAND_CATEGORY = {
  highCard: 0,
  pair: 1,
  twoPair: 2,
  threeOfAKind: 3,
  straight: 4,
  flush: 5,
  fullHouse: 6,
  fourOfAKind: 7,
  straightFlush: 8,
} as const

const RANK_WORD: Record<number, string> = {
  2: 'Twos',
  3: 'Threes',
  4: 'Fours',
  5: 'Fives',
  6: 'Sixes',
  7: 'Sevens',
  8: 'Eights',
  9: 'Nines',
  10: 'Tens',
  11: 'Jacks',
  12: 'Queens',
  13: 'Kings',
  14: 'Aces',
}

export function compareHands(a: HandValue, b: HandValue): number {
  const len = Math.max(a.length, b.length)
  for (let i = 0; i < len; i++) {
    const av = a[i] ?? 0
    const bv = b[i] ?? 0
    if (av !== bv) return av - bv
  }
  return 0
}

export function evaluateFive(cards: Card[]): HandValue {
  if (cards.length !== 5) {
    throw new Error('evaluateFive requires exactly 5 cards')
  }

  const ranks = cards.map((card) => card.rank).sort((a, b) => b - a)
  const isFlush = cards.every((card) => card.suit === cards[0]?.suit)

  const counts = new Map<Rank, number>()
  for (const rank of ranks) {
    const typedRank = rank as Rank
    counts.set(typedRank, (counts.get(typedRank) ?? 0) + 1)
  }

  const groups = [...counts.entries()].sort((a, b) => {
    if (b[1] !== a[1]) return b[1] - a[1]
    return b[0] - a[0]
  })

  const uniqueDesc = [...new Set(ranks)].sort((a, b) => b - a)
  const straightHigh = straightHighFrom(uniqueDesc)
  const isStraight = straightHigh !== null

  if (isStraight && isFlush) {
    return [HAND_CATEGORY.straightFlush, straightHigh]
  }
  if (groups[0]?.[1] === 4) {
    return [HAND_CATEGORY.fourOfAKind, groups[0][0], groups[1]?.[0] ?? 0]
  }
  if (groups[0]?.[1] === 3 && groups[1]?.[1] === 2) {
    return [HAND_CATEGORY.fullHouse, groups[0][0], groups[1][0]]
  }
  if (isFlush) {
    return [HAND_CATEGORY.flush, ...ranks]
  }
  if (isStraight) {
    return [HAND_CATEGORY.straight, straightHigh]
  }
  if (groups[0]?.[1] === 3) {
    const kickers = ranks.filter((rank) => rank !== groups[0]?.[0])
    return [HAND_CATEGORY.threeOfAKind, groups[0][0], ...kickers]
  }
  if (groups[0]?.[1] === 2 && groups[1]?.[1] === 2) {
    const kicker = groups[2]?.[0] ?? 0
    return [HAND_CATEGORY.twoPair, groups[0][0], groups[1][0], kicker]
  }
  if (groups[0]?.[1] === 2) {
    const kickers = ranks.filter((rank) => rank !== groups[0]?.[0])
    return [HAND_CATEGORY.pair, groups[0][0], ...kickers]
  }
  return [HAND_CATEGORY.highCard, ...ranks]
}

export function evaluateBest(cards: Card[]): HandValue {
  if (cards.length < 5) {
    throw new Error('Need at least 5 cards to evaluate a poker hand')
  }
  if (cards.length === 5) {
    return evaluateFive(cards)
  }

  let best: HandValue | null = null
  const combos = chooseFive(cards)
  for (const combo of combos) {
    const value = evaluateFive(combo)
    if (best === null || compareHands(value, best) > 0) {
      best = value
    }
  }
  if (best === null) {
    throw new Error('Failed to evaluate hand')
  }
  return best
}

export function describeHandValue(value: HandValue): string {
  const category = value[0] ?? 0
  if (category === HAND_CATEGORY.straightFlush && value[1] === 14) {
    return 'Royal Flush'
  }
  if (category === HAND_CATEGORY.straightFlush) return 'Straight Flush'
  if (category === HAND_CATEGORY.fourOfAKind) return 'Four of a Kind'
  if (category === HAND_CATEGORY.fullHouse) return 'Full House'
  if (category === HAND_CATEGORY.flush) return 'Flush'
  if (category === HAND_CATEGORY.straight) return 'Straight'
  if (category === HAND_CATEGORY.threeOfAKind) return 'Three of a Kind'
  if (category === HAND_CATEGORY.twoPair) return 'Two Pair'
  if (category === HAND_CATEGORY.pair) {
    const rank = value[1]
    return rank ? 'Pair of ' + (RANK_WORD[rank] ?? String(rank)) : 'Pair'
  }
  return 'High Card'
}

function straightHighFrom(uniqueDesc: number[]): number | null {
  if (uniqueDesc.length !== 5) return null
  const first = uniqueDesc[0]
  const last = uniqueDesc[4]
  if (first === undefined || last === undefined) return null
  if (first - last === 4) return first
  if (
    uniqueDesc[0] === 14 &&
    uniqueDesc[1] === 5 &&
    uniqueDesc[2] === 4 &&
    uniqueDesc[3] === 3 &&
    uniqueDesc[4] === 2
  ) {
    return 5
  }
  return null
}

function chooseFive(cards: Card[]): Card[][] {
  const out: Card[][] = []
  const n = cards.length
  for (let a = 0; a < n - 4; a++) {
    for (let b = a + 1; b < n - 3; b++) {
      for (let c = b + 1; c < n - 2; c++) {
        for (let d = c + 1; d < n - 1; d++) {
          for (let e = d + 1; e < n; e++) {
            const ca = cards[a]
            const cb = cards[b]
            const cc = cards[c]
            const cd = cards[d]
            const ce = cards[e]
            if (!ca || !cb || !cc || !cd || !ce) continue
            out.push([ca, cb, cc, cd, ce])
          }
        }
      }
    }
  }
  return out
}
