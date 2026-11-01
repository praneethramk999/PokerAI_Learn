import type { ActionType, Card, HandAction, HandResult } from '../engine'
import type { HandPlayerRecord, HandRecord } from './types'

const SUITS = new Set(['s', 'h', 'd', 'c'])
const ACTION_TYPES = new Set<ActionType>(['fold', 'check', 'call', 'bet', 'raise', 'allin'])
const ACTION_STREETS = new Set(['preflop', 'flop', 'turn', 'river'])

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

export function isCard(value: unknown): value is Card {
  return (
    isObject(value) &&
    isFiniteNumber(value.rank) &&
    Number.isInteger(value.rank) &&
    value.rank >= 2 &&
    value.rank <= 14 &&
    typeof value.suit === 'string' &&
    SUITS.has(value.suit)
  )
}

export function isHandAction(value: unknown): value is HandAction {
  return (
    isObject(value) &&
    typeof value.street === 'string' &&
    ACTION_STREETS.has(value.street) &&
    typeof value.playerId === 'string' &&
    typeof value.playerName === 'string' &&
    typeof value.type === 'string' &&
    ACTION_TYPES.has(value.type as ActionType) &&
    isFiniteNumber(value.amount) &&
    value.amount >= 0 &&
    (value.total === undefined || (isFiniteNumber(value.total) && value.total >= 0))
  )
}

function isHandPlayerRecord(value: unknown): value is HandPlayerRecord {
  return (
    isObject(value) &&
    typeof value.id === 'string' &&
    typeof value.name === 'string' &&
    typeof value.isHuman === 'boolean' &&
    Array.isArray(value.holeCards) &&
    value.holeCards.every(isCard) &&
    typeof value.folded === 'boolean' &&
    typeof value.allIn === 'boolean' &&
    isFiniteNumber(value.startChips) &&
    isFiniteNumber(value.endChips) &&
    isFiniteNumber(value.chipChange)
  )
}

function isPotAward(value: unknown): boolean {
  return (
    isObject(value) &&
    typeof value.playerId === 'string' &&
    isFiniteNumber(value.amount) &&
    typeof value.handName === 'string'
  )
}

function isPot(value: unknown): boolean {
  return (
    isObject(value) &&
    isFiniteNumber(value.amount) &&
    Array.isArray(value.eligibleIds) &&
    value.eligibleIds.every((id) => typeof id === 'string')
  )
}

function isHandResult(value: unknown): value is HandResult {
  return (
    isObject(value) &&
    typeof value.uncontested === 'boolean' &&
    Array.isArray(value.awards) &&
    value.awards.every(isPotAward) &&
    Array.isArray(value.pots) &&
    value.pots.every(isPot)
  )
}

export function isHandRecord(value: unknown): value is HandRecord {
  return (
    isObject(value) &&
    typeof value.id === 'string' &&
    isFiniteNumber(value.handNumber) &&
    isFiniteNumber(value.completedAt) &&
    isFiniteNumber(value.smallBlind) &&
    isFiniteNumber(value.bigBlind) &&
    Array.isArray(value.community) &&
    value.community.every(isCard) &&
    Array.isArray(value.actions) &&
    value.actions.every(isHandAction) &&
    Array.isArray(value.players) &&
    value.players.every(isHandPlayerRecord) &&
    isHandResult(value.result) &&
    isFiniteNumber(value.potSize) &&
    isFiniteNumber(value.humanChipChange) &&
    typeof value.summary === 'string'
  )
}
