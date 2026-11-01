import { applyAction, getLegalActions, getPotSize } from './game'
import type { BettingAction, GameState } from './types'

export function isBotToAct(state: GameState): boolean {
  if (state.actionIndex === null || state.street === 'complete') return false
  const player = state.players[state.actionIndex]
  return Boolean(player && !player.isHuman && !player.folded && !player.allIn)
}

export function chooseBotAction(state: GameState): BettingAction {
  const legal = getLegalActions(state)
  const player = state.players[state.actionIndex ?? -1]
  if (!player) throw new Error('No bot to act')

  const rng = state.rng
  const roll = rng()
  const pot = Math.max(1, getPotSize(state))

  if (legal.canCheck) {
    if (legal.canBet && roll > 0.78) {
      const sized = Math.min(legal.maxBetTo, Math.max(legal.minBetTo, Math.floor(pot * 0.6)))
      return { type: 'bet', amount: sized }
    }
    return { type: 'check' }
  }

  if (legal.canCall) {
    const callPct = legal.callAmount / Math.max(1, player.chips)
    const potOdds = legal.callAmount / (pot + legal.callAmount)

    if (legal.callAmount >= player.chips) {
      return roll < 0.55 ? { type: 'call' } : { type: 'fold' }
    }

    if (legal.canRaise && roll > 0.88 && callPct < 0.35) {
      const raiseTo = Math.min(legal.maxRaiseTo, Math.max(legal.minRaiseTo, state.currentBet * 2))
      return { type: 'raise', amount: raiseTo }
    }

    if (callPct > 0.45 || potOdds > 0.45) {
      return roll < 0.55 ? { type: 'fold' } : { type: 'call' }
    }

    if (roll < 0.18) return { type: 'fold' }
    return { type: 'call' }
  }

  if (legal.canAllIn) return { type: 'allin' }
  if (legal.canFold) return { type: 'fold' }
  throw new Error('Bot could not choose a legal action')
}

export function stepBot(state: GameState): GameState {
  if (state.actionIndex === null || state.street === 'complete') return state
  return applyAction(state, chooseBotAction(state))
}
