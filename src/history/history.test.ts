import { describe, expect, it } from 'vitest'
import { applyAction, createGame, mulberry32, stepBot } from '../engine'
import type { GameState } from '../engine'
import { buildHandRecord } from './record'
import {
  clearHandHistory,
  HISTORY_STORAGE_KEY,
  loadHandHistory,
  MAX_HISTORY_HANDS,
  saveHandHistory,
} from './storage'
import type { StorageLike } from './storage'
import type { HandRecord } from './types'

class MemoryStorage implements StorageLike {
  private data = new Map<string, string>()

  getItem(key: string): string | null {
    return this.data.get(key) ?? null
  }

  setItem(key: string, value: string): void {
    this.data.set(key, value)
  }

  removeItem(key: string): void {
    this.data.delete(key)
  }
}

function playToCompletion(seed: number): GameState {
  let state = createGame({ rng: mulberry32(seed) })
  let guard = 0
  while (state.street !== 'complete') {
    guard += 1
    if (guard > 100) throw new Error('Hand did not complete')
    state = stepBot(state)
  }
  return state
}

function completedRecord(id: string): HandRecord {
  const record = buildHandRecord(playToCompletion(30), { id, completedAt: 1_700_000_000_000 })
  if (!record) throw new Error('Expected a completed hand record')
  return record
}

describe('hand recording', () => {
  it('does not record an incomplete hand', () => {
    const state = createGame({ rng: mulberry32(1) })
    expect(buildHandRecord(state)).toBeNull()
  })

  it('records hole cards, board, result, actions, and chip changes', () => {
    const state = playToCompletion(2)
    const record = buildHandRecord(state, { id: 'hand-1', completedAt: 123456 })

    expect(record).not.toBeNull()
    const hand = record!
    expect(hand.id).toBe('hand-1')
    expect(hand.handNumber).toBe(state.handNumber)
    expect(hand.completedAt).toBe(123456)
    expect(hand.community).toEqual(state.community)
    expect(hand.actions.length).toBeGreaterThan(0)
    expect(hand.actions.every((action) => ['preflop', 'flop', 'turn', 'river'].includes(action.street))).toBe(true)

    const human = hand.players.find((player) => player.isHuman)
    expect(human?.holeCards).toHaveLength(2)
    expect(hand.result.awards.length).toBeGreaterThan(0)
    expect(hand.potSize).toBe(hand.result.awards.reduce((sum, award) => sum + award.amount, 0))
    expect(hand.players.reduce((sum, player) => sum + player.chipChange, 0)).toBe(0)
    expect(hand.summary).toContain('Hand #' + state.handNumber)
  })

  it('records actions under the street they were taken on', () => {
    let state = createGame({ rng: mulberry32(3) })
    state = applyAction(state, { type: 'call' })
    state = applyAction(state, { type: 'call' })
    state = applyAction(state, { type: 'call' })
    state = applyAction(state, { type: 'check' })

    expect(state.street).toBe('flop')
    expect(state.actions.filter((action) => action.street === 'preflop')).toHaveLength(4)
    expect(state.actions[0]).toMatchObject({ playerId: 'quinn', type: 'call', amount: 20, street: 'preflop' })

    let guard = 0
    while (state.street !== 'complete') {
      guard += 1
      if (guard > 100) throw new Error('Hand did not complete')
      state = stepBot(state)
    }

    const record = buildHandRecord(state, { id: 'street-test' })
    expect(record?.actions.some((action) => action.street === 'preflop')).toBe(true)
    expect(record?.actions.some((action) => action.street !== 'preflop')).toBe(true)
  })

  it('keeps recording safe when optional state data is missing', () => {
    const completed = playToCompletion(4)
    const record = buildHandRecord(
      { ...completed, actions: [], handStartChips: {} },
      { id: 'missing-data', completedAt: 1000 },
    )

    expect(record).not.toBeNull()
    expect(record?.actions).toEqual([])
    expect(record?.players.every((player) => player.chipChange === 0)).toBe(true)
  })
})

describe('hand history persistence', () => {
  it('round-trips hands through storage', () => {
    const storage = new MemoryStorage()
    const hand = completedRecord('persisted')

    saveHandHistory([hand], storage)

    expect(loadHandHistory(storage)).toEqual([hand])
  })

  it('returns an empty history for missing or malformed data', () => {
    const storage = new MemoryStorage()
    expect(loadHandHistory(storage)).toEqual([])

    storage.setItem(HISTORY_STORAGE_KEY, '{not-json')
    expect(loadHandHistory(storage)).toEqual([])

    storage.setItem(HISTORY_STORAGE_KEY, JSON.stringify({ hands: [] }))
    expect(loadHandHistory(storage)).toEqual([])
  })

  it('drops invalid entries while keeping valid hands', () => {
    const storage = new MemoryStorage()
    const hand = completedRecord('valid')

    storage.setItem(HISTORY_STORAGE_KEY, JSON.stringify([hand, { id: 'bad' }, null]))

    expect(loadHandHistory(storage)).toEqual([hand])
  })

  it('caps stored history and clears it on request', () => {
    const storage = new MemoryStorage()
    const hand = completedRecord('cap')
    const many = Array.from({ length: MAX_HISTORY_HANDS + 5 }, (_, index) => ({
      ...hand,
      id: 'cap-' + index,
    }))

    saveHandHistory(many, storage)
    expect(loadHandHistory(storage)).toHaveLength(MAX_HISTORY_HANDS)

    clearHandHistory(storage)
    expect(loadHandHistory(storage)).toEqual([])
  })

  it('keeps guest and account caches separate', () => {
    const storage = new MemoryStorage()
    const guest = completedRecord('guest')
    const account = completedRecord('account')
    const accountKey = HISTORY_STORAGE_KEY + '.user.account-a'

    saveHandHistory([guest], storage)
    saveHandHistory([account], storage, accountKey)

    expect(loadHandHistory(storage)).toEqual([guest])
    expect(loadHandHistory(storage, accountKey)).toEqual([account])
  })

  it('works without a storage implementation', () => {
    const hand = completedRecord('no-storage')
    expect(loadHandHistory(null)).toEqual([])
    expect(() => saveHandHistory([hand], null)).not.toThrow()
    expect(() => clearHandHistory(null)).not.toThrow()
  })
})
