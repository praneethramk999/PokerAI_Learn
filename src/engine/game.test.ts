import { describe, expect, it } from 'vitest'
import { cardId, createDeck, mulberry32, parseCard, parseCards } from './cards'
import { stepBot } from './bot'
import {
  applyAction,
  chipsInPlay,
  createGame,
  getLegalActions,
  getPotSize,
  startNewHand,
} from './game'
import { buildPots } from './pots'
import type { Card, GameState } from './types'

function scriptedDeck(holes: string[], board: string, dealerIndex = 0): Card[] {
  const holeCards = holes.map((text) => parseCards(text))
  const boardCards = parseCards(board)
  const n = holeCards.length
  const sb = (dealerIndex + 1) % n
  const order = [0, 1, 2, 3].map((step) => (sb + step) % n)
  const deck: Card[] = []
  for (const idx of order) {
    const card = holeCards[idx]?.[0]
    if (card) deck.push(card)
  }
  for (const idx of order) {
    const card = holeCards[idx]?.[1]
    if (card) deck.push(card)
  }

  const used = new Set(deck.concat(boardCards).map(cardId))
  const unused = createDeck().filter((card) => !used.has(cardId(card)))
  let u = 0
  const burn = (): Card => {
    const card = unused[u]
    u += 1
    if (!card) throw new Error('Need burn cards')
    return card
  }

  deck.push(burn())
  deck.push(boardCards[0]!, boardCards[1]!, boardCards[2]!)
  deck.push(burn())
  deck.push(boardCards[3]!)
  deck.push(burn())
  deck.push(boardCards[4]!)
  return deck.concat(unused.slice(u))
}

function assertInvariant(state: GameState): void {
  expect(chipsInPlay(state)).toBe(4000)
  for (const player of state.players) {
    expect(player.chips).toBeGreaterThanOrEqual(0)
    expect(player.committed).toBeGreaterThanOrEqual(0)
    expect(player.betThisStreet).toBeGreaterThanOrEqual(0)
  }
}

describe('betting rules', () => {
  it('rejects a check when facing a bet', () => {
    const state = createGame({ rng: mulberry32(1) })
    const legal = getLegalActions(state)
    expect(legal.canCheck).toBe(false)
    expect(legal.canCall).toBe(true)
    expect(() => applyAction(state, { type: 'check' })).toThrow(/Check is not legal/)
  })

  it('posts blinds and keeps the chip total conserved', () => {
    const state = createGame({ rng: mulberry32(2) })
    expect(getPotSize(state)).toBe(30)
    expect(state.players[1]?.committed).toBe(10)
    expect(state.players[2]?.committed).toBe(20)
    expect(state.players[1]?.chips).toBe(990)
    expect(state.players[2]?.chips).toBe(980)
    assertInvariant(state)
  })

  it('moves from preflop to flop after calls and a big-blind check', () => {
    let state = createGame({ rng: mulberry32(3) })
    expect(state.street).toBe('preflop')
    expect(state.players[state.actionIndex ?? -1]?.id).toBe('quinn')

    state = applyAction(state, { type: 'call' })
    state = applyAction(state, { type: 'call' })
    state = applyAction(state, { type: 'call' })
    const legal = getLegalActions(state)
    expect(legal.canCheck).toBe(true)
    state = applyAction(state, { type: 'check' })

    expect(state.street).toBe('flop')
    expect(state.community).toHaveLength(3)
    expect(state.currentBet).toBe(0)
    expect(getPotSize(state)).toBe(80)
    assertInvariant(state)
  })

  it('awards the pot when everyone folds to one player', () => {
    let state = createGame({ rng: mulberry32(4) })
    state = applyAction(state, { type: 'fold' })
    state = applyAction(state, { type: 'fold' })
    state = applyAction(state, { type: 'fold' })
    expect(state.street).toBe('complete')
    expect(state.result?.uncontested).toBe(true)
    expect(state.result?.awards[0]?.amount).toBe(30)
    const winner = state.players.find((player) => player.id === state.result?.awards[0]?.playerId)
    expect(winner?.id).toBe('ridge')
    expect(winner?.chips).toBe(1010)
    assertInvariant(state)
  })

  it('does not allow betting more chips than a player has', () => {
    const state = createGame({ rng: mulberry32(5) })
    expect(() => applyAction(state, { type: 'raise', amount: 99999 })).toThrow(
      /Cannot bet more chips than you have/,
    )
  })
})

describe('side pots and showdown', () => {
  it('builds main and side pots from unequal commitments', () => {
    const pots = buildPots([
      { id: 'a', committed: 50, folded: false },
      { id: 'b', committed: 100, folded: false },
      { id: 'c', committed: 100, folded: false },
      { id: 'd', committed: 20, folded: true },
    ])
    expect(pots).toEqual([
      { amount: 80, eligibleIds: ['a', 'b', 'c'] },
      { amount: 90, eligibleIds: ['a', 'b', 'c'] },
      { amount: 100, eligibleIds: ['b', 'c'] },
    ])
  })

  it('sends the main pot to the best all-in hand and the side pot to the remaining winner', () => {
    const deck = scriptedDeck(['As Ah', '7c 2d', '9s 8d', 'Kc Kd'], 'Ad 4c 2s Kh 3c')
    let state = createGame({ rng: mulberry32(6), deck, startingStack: 100 })

    expect(state.players[0]?.holeCards.map(cardId).join('')).toBe('AsAh')
    expect(state.players[3]?.holeCards.map(cardId).join('')).toBe('KcKd')

    state = applyAction(state, { type: 'allin' })
    while (state.street !== 'complete') {
      const legal = getLegalActions(state)
      if (legal.canCall) state = applyAction(state, { type: 'call' })
      else if (legal.canCheck) state = applyAction(state, { type: 'check' })
      else if (legal.canAllIn) state = applyAction(state, { type: 'allin' })
      else throw new Error('Hand did not complete')
    }

    expect(state.community).toHaveLength(5)
    expect(state.result?.uncontested).toBe(false)
    const you = state.players.find((player) => player.id === 'you')
    const others = state.players.filter((player) => player.id !== 'you')
    expect(you?.chips).toBe(400)
    expect(others.every((player) => player.chips === 0)).toBe(true)
    expect(state.players.reduce((sum, player) => sum + player.chips, 0)).toBe(400)
  })

  it('splits the pot when two players have the same best hand', () => {
    const deck = scriptedDeck(['As Kh', '9c 8d', 'Ad Kc', '2s 7d'], 'Ah Kd 3c 4s 8h')
    let state = createGame({ rng: mulberry32(7), deck })
    state = applyAction(state, { type: 'fold' })
    state = applyAction(state, { type: 'call' })
    state = applyAction(state, { type: 'fold' })
    const bbLegal = getLegalActions(state)
    if (bbLegal.canCheck) state = applyAction(state, { type: 'check' })

    while (state.street !== 'complete') {
      const legal = getLegalActions(state)
      if (legal.canCheck) state = applyAction(state, { type: 'check' })
      else if (legal.canCall) state = applyAction(state, { type: 'call' })
      else throw new Error('Unexpected action')
    }

    const you = state.players.find((player) => player.id === 'you')
    const ridge = state.players.find((player) => player.id === 'ridge')
    expect(you?.chips).toBe(ridge?.chips)
    expect(you?.chips).toBe(1005)
    assertInvariant(state)
  })
})

describe('round rotation and bots', () => {
  it('rotates the dealer button on a new hand', () => {
    let state = createGame({ rng: mulberry32(8) })
    expect(state.dealerIndex).toBe(0)
    state = applyAction(state, { type: 'fold' })
    state = applyAction(state, { type: 'fold' })
    state = applyAction(state, { type: 'fold' })
    state = startNewHand(state)
    expect(state.dealerIndex).toBe(1)
    expect(state.street).toBe('preflop')
    expect(state.handNumber).toBe(2)
    expect(state.players.every((player) => player.holeCards.length === 2)).toBe(true)
  })

  it('lets bots take only legal actions through a full hand', () => {
    let state = createGame({ rng: mulberry32(9) })
    let guard = 0
    while (state.street !== 'complete') {
      guard += 1
      if (guard > 80) throw new Error('Bot hand did not finish')
      state = stepBot(state)
      assertInvariant(state)
    }
    expect(state.result).not.toBeNull()
    expect(state.players.reduce((sum, player) => sum + player.chips, 0)).toBe(4000)
  })
})

describe('cards', () => {
  it('parses ranks and suits', () => {
    expect(parseCard('As')).toEqual({ rank: 14, suit: 's' })
    expect(parseCard('Td')).toEqual({ rank: 10, suit: 'd' })
  })
})
