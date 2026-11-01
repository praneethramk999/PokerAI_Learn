import type { Card, GameState, HandAction, HandResult } from '../engine'
import type { HandPlayerRecord, HandRecord } from './types'
import { isCard, isHandAction } from './validation'

interface BuildHandRecordOptions {
  id?: string
  completedAt?: number
}

export function buildHandRecord(state: GameState, options: BuildHandRecordOptions = {}): HandRecord | null {
  if (state.street !== 'complete' || !state.result) return null

  const completedAt = options.completedAt ?? Date.now()
  const players = state.players.map((player): HandPlayerRecord => {
    const recordedStart = state.handStartChips?.[player.id]
    const startChips =
      typeof recordedStart === 'number' && Number.isFinite(recordedStart) ? recordedStart : player.chips
    const endChips = player.chips
    return {
      id: player.id,
      name: player.name,
      isHuman: player.isHuman,
      holeCards: player.holeCards.filter(isCard).map(copyCard),
      folded: player.folded,
      allIn: player.allIn,
      startChips,
      endChips,
      chipChange: endChips - startChips,
    }
  })

  const community = state.community.filter(isCard).map(copyCard)
  const actions = (state.actions ?? []).filter(isHandAction).map(copyAction)
  const result = copyResult(state.result)
  const potSize = result.awards.reduce((sum, award) => sum + Math.max(0, award.amount), 0)
  const human = players.find((player) => player.isHuman)
  const humanChipChange = human?.chipChange ?? 0

  return {
    id: options.id ?? createHandId(state.handNumber, completedAt),
    handNumber: state.handNumber,
    completedAt,
    smallBlind: state.smallBlind,
    bigBlind: state.bigBlind,
    community,
    actions,
    players,
    result,
    potSize,
    humanChipChange,
    summary: summarizeHand(state.handNumber, result, players),
  }
}

function createHandId(handNumber: number, completedAt: number): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return completedAt + '-' + handNumber + '-' + Math.random().toString(36).slice(2, 8)
}

function copyCard(card: Card): Card {
  return { rank: card.rank, suit: card.suit }
}

function copyAction(action: HandAction): HandAction {
  return { ...action }
}

function copyResult(result: HandResult): HandResult {
  return {
    uncontested: result.uncontested,
    awards: result.awards.map((award) => ({ ...award })),
    pots: result.pots.map((pot) => ({ amount: pot.amount, eligibleIds: pot.eligibleIds.slice() })),
  }
}

function summarizeHand(handNumber: number, result: HandResult, players: HandPlayerRecord[]): string {
  const human = players.find((player) => player.isHuman)
  const net = human?.chipChange ?? 0
  const netText = net > 0 ? 'You +' + net : net < 0 ? 'You ' + net : 'You even'
  const winners = result.awards
    .map((award) => {
      const name = players.find((player) => player.id === award.playerId)?.name ?? award.playerId
      const handText = award.handName && award.handName !== 'Uncontested' ? ' (' + award.handName + ')' : ''
      return name + ' +' + award.amount + handText
    })
    .join(', ')
  return 'Hand #' + handNumber + ' · ' + netText + (winners ? ' · ' + winners : '')
}
