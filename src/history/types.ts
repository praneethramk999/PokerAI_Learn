import type { Card, HandAction, HandResult } from '../engine'

export interface HandPlayerRecord {
  id: string
  name: string
  isHuman: boolean
  holeCards: Card[]
  folded: boolean
  allIn: boolean
  startChips: number
  endChips: number
  chipChange: number
}

export interface HandRecord {
  id: string
  handNumber: number
  completedAt: number
  smallBlind: number
  bigBlind: number
  community: Card[]
  actions: HandAction[]
  players: HandPlayerRecord[]
  result: HandResult
  potSize: number
  humanChipChange: number
  summary: string
}
