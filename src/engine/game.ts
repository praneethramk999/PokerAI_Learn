import { createDeck, draw, mulberry32, shuffle } from './cards'
import { compareHands, describeHandValue, evaluateBest } from './evaluator'
import { buildPots, potTotal } from './pots'
import type {
  BettingAction,
  GameOptions,
  GameState,
  HandAction,
  HandResult,
  LegalActions,
  Player,
  PotAward,
  Street,
} from './types'

export const STARTING_STACK = 1000
export const SMALL_BLIND = 10
export const BIG_BLIND = 20

const PLAYER_SETUP = [
  { id: 'you', name: 'You', isHuman: true },
  { id: 'nova', name: 'Nova', isHuman: false },
  { id: 'ridge', name: 'Ridge', isHuman: false },
  { id: 'quinn', name: 'Quinn', isHuman: false },
] as const

export function createGame(options: GameOptions = {}): GameState {
  const startingStack = options.startingStack ?? STARTING_STACK
  const smallBlind = options.smallBlind ?? SMALL_BLIND
  const bigBlind = options.bigBlind ?? BIG_BLIND
  const rng = options.rng ?? mulberry32(Date.now() % 2 ** 31)

  const players: Player[] = PLAYER_SETUP.map((setup) => ({
    id: setup.id,
    name: setup.name,
    isHuman: setup.isHuman,
    chips: startingStack,
    holeCards: [],
    folded: false,
    allIn: false,
    betThisStreet: 0,
    committed: 0,
    hasActed: false,
    lastAction: null,
  }))

  const state: GameState = {
    players,
    deck: [],
    community: [],
    dealerIndex: 0,
    street: 'complete',
    currentBet: 0,
    minRaise: bigBlind,
    actionIndex: null,
    handNumber: 0,
    smallBlind,
    bigBlind,
    result: null,
    log: [],
    actions: [],
    handStartChips: {},
    rng,
  }

  return beginHand(state, options.deck)
}

export function startNewHand(state: GameState, deck?: GameState['deck']): GameState {
  const n = state.players.length
  const next: GameState = {
    ...cloneState(state),
    dealerIndex: (state.dealerIndex + 1) % n,
  }
  return beginHand(next, deck)
}

export function getPotSize(state: GameState): number {
  return potTotal(state.players)
}

export function getLegalActions(state: GameState): LegalActions {
  const empty: LegalActions = {
    canFold: false,
    canCheck: false,
    canCall: false,
    callAmount: 0,
    canBet: false,
    canRaise: false,
    minBetTo: 0,
    maxBetTo: 0,
    minRaiseTo: 0,
    maxRaiseTo: 0,
    canAllIn: false,
  }

  if (state.actionIndex === null || state.street === 'complete') {
    return empty
  }

  const player = state.players[state.actionIndex]
  if (!player || player.folded || player.allIn || player.chips <= 0) {
    return empty
  }

  const toCall = Math.max(0, state.currentBet - player.betThisStreet)
  const maxTo = player.betThisStreet + player.chips
  const canCheck = toCall === 0
  const canCall = toCall > 0 && player.chips > 0
  const canBet = state.currentBet === 0 && player.chips > 0
  const canRaise = state.currentBet > 0 && player.chips > toCall
  const minBetTo = Math.min(maxTo, Math.max(state.bigBlind, 1))
  const minRaiseTo = Math.min(maxTo, state.currentBet + state.minRaise)

  return {
    canFold: true,
    canCheck,
    canCall,
    callAmount: Math.min(toCall, player.chips),
    canBet,
    canRaise,
    minBetTo,
    maxBetTo: maxTo,
    minRaiseTo,
    maxRaiseTo: maxTo,
    canAllIn: player.chips > 0,
  }
}

export function applyAction(state: GameState, action: BettingAction): GameState {
  if (state.actionIndex === null || state.street === 'complete') {
    throw new Error('No player to act')
  }

  const legal = getLegalActions(state)
  const street = state.street
  const next = cloneState(state)
  const player = next.players[next.actionIndex ?? -1]
  if (!player) {
    throw new Error('Invalid actor')
  }

  if (action.type === 'fold') {
    if (!legal.canFold) throw new Error('Fold is not legal')
    player.folded = true
    player.hasActed = true
    player.lastAction = 'Fold'
    next.log = pushLog(next.log, player.name + ' folds')
    recordAction(next, player, street, 'fold', 0)
    return continueAfterAction(next)
  }

  if (action.type === 'check') {
    if (!legal.canCheck) throw new Error('Check is not legal')
    player.hasActed = true
    player.lastAction = 'Check'
    next.log = pushLog(next.log, player.name + ' checks')
    recordAction(next, player, street, 'check', 0)
    return continueAfterAction(next)
  }

  if (action.type === 'call') {
    if (!legal.canCall) throw new Error('Call is not legal')
    const put = contribute(player, legal.callAmount)
    player.hasActed = true
    player.lastAction = player.allIn ? 'All-in' : 'Call ' + put
    next.log = pushLog(next.log, player.name + ' calls ' + put)
    recordAction(next, player, street, 'call', put, player.betThisStreet)
    return continueAfterAction(next)
  }

  if (action.type === 'allin') {
    return applyAllIn(next, player, street)
  }

  if (action.type === 'bet') {
    if (!legal.canBet) throw new Error('Bet is not legal')
    const target = action.amount
    if (target === undefined) throw new Error('Bet requires an amount')
    return applyBetOrRaise(next, player, target, legal, 'bet', street)
  }

  if (action.type === 'raise') {
    if (!legal.canRaise) throw new Error('Raise is not legal')
    const target = action.amount
    if (target === undefined) throw new Error('Raise requires an amount')
    return applyBetOrRaise(next, player, target, legal, 'raise', street)
  }

  throw new Error('Unknown action')
}

export function actingPlayer(state: GameState): Player | null {
  if (state.actionIndex === null) return null
  return state.players[state.actionIndex] ?? null
}

export function chipsInPlay(state: GameState): number {
  let total = 0
  for (const player of state.players) {
    total += player.chips + player.committed
  }
  return total
}

function applyAllIn(state: GameState, player: Player, street: Street): GameState {
  const legal = getLegalActions(state)
  const target = player.betThisStreet + player.chips
  if (legal.canBet) {
    return applyBetOrRaise(state, player, target, legal, 'bet', street)
  }
  if (target <= state.currentBet) {
    if (!legal.canCall) throw new Error('All-in is not legal')
    const put = contribute(player, player.chips)
    player.hasActed = true
    player.lastAction = 'All-in'
    state.log = pushLog(state.log, player.name + ' is all-in for ' + put)
    recordAction(state, player, street, 'allin', put, player.betThisStreet)
    return continueAfterAction(state)
  }
  if (!legal.canRaise && player.chips <= 0) throw new Error('All-in is not legal')
  return applyBetOrRaise(state, player, target, { ...legal, canRaise: true }, 'raise', street)
}

function applyBetOrRaise(
  state: GameState,
  player: Player,
  target: number,
  legal: LegalActions,
  kind: 'bet' | 'raise',
  street: Street,
): GameState {
  const maxTo = player.betThisStreet + player.chips
  const minTo = kind === 'bet' ? legal.minBetTo : legal.minRaiseTo
  if (target > maxTo) {
    throw new Error('Cannot bet more chips than you have')
  }
  if (target < minTo && target !== maxTo) {
    throw new Error(kind === 'bet' ? 'Bet is below the minimum' : 'Raise is below the minimum')
  }
  if (target <= player.betThisStreet) {
    throw new Error('Amount must increase the current street bet')
  }

  const previousBet = state.currentBet
  const put = contribute(player, target - player.betThisStreet)
  const actualTo = player.betThisStreet
  const raiseBy = actualTo - previousBet
  const fullRaise = actualTo >= minTo && raiseBy >= (kind === 'bet' ? minTo : state.minRaise)

  state.currentBet = Math.max(state.currentBet, actualTo)
  if (fullRaise) {
    state.minRaise = kind === 'bet' ? actualTo : raiseBy
    reopenBetting(state, player.id)
  }

  player.hasActed = true
  if (player.allIn) {
    player.lastAction = 'All-in'
    state.log = pushLog(state.log, player.name + ' is all-in for ' + put)
  } else if (kind === 'bet') {
    player.lastAction = 'Bet ' + actualTo
    state.log = pushLog(state.log, player.name + ' bets ' + actualTo)
  } else {
    player.lastAction = 'Raise to ' + actualTo
    state.log = pushLog(state.log, player.name + ' raises to ' + actualTo)
  }

  recordAction(state, player, street, player.allIn ? 'allin' : kind, put, actualTo)
  return continueAfterAction(state)
}

function recordAction(
  state: GameState,
  player: Player,
  street: Street,
  type: HandAction['type'],
  amount: number,
  total?: number,
): void {
  if (street === 'complete') return
  const action: HandAction = {
    street,
    playerId: player.id,
    playerName: player.name,
    type,
    amount,
  }
  if (total !== undefined) action.total = total
  state.actions = state.actions.concat(action)
}

function reopenBetting(state: GameState, aggressorId: string): void {
  for (const player of state.players) {
    if (player.id === aggressorId || player.folded || player.allIn) continue
    player.hasActed = false
  }
}

function contribute(player: Player, amount: number): number {
  if (amount < 0) {
    throw new Error('Cannot contribute a negative amount')
  }
  const actual = Math.min(amount, player.chips)
  player.chips -= actual
  player.betThisStreet += actual
  player.committed += actual
  if (player.chips === 0) {
    player.allIn = true
  }
  if (player.chips < 0) {
    throw new Error('Negative chip stack')
  }
  return actual
}

function continueAfterAction(state: GameState): GameState {
  const live = livePlayers(state)
  if (live.length <= 1) {
    return awardUncontested(state)
  }
  if (isBettingRoundOver(state)) {
    return finishBettingRound(state)
  }
  const from = state.actionIndex ?? 0
  state.actionIndex = nextActor(state, from)
  return state
}

function isBettingRoundOver(state: GameState): boolean {
  const live = livePlayers(state)
  if (live.length <= 1) return true

  const canAct = live.filter((player) => !player.allIn)
  if (canAct.length === 0) return true

  if (canAct.length === 1) {
    const player = canAct[0]
    return player !== undefined && player.betThisStreet >= state.currentBet
  }

  return canAct.every((player) => player.hasActed && player.betThisStreet === state.currentBet)
}

function finishBettingRound(state: GameState): GameState {
  const live = livePlayers(state)
  if (live.length <= 1) {
    return awardUncontested(state)
  }

  const canStillBet = live.filter((player) => !player.allIn && player.chips > 0)
  if (canStillBet.length < 2) {
    return showdown(dealRemainingBoard(state))
  }
  if (state.street === 'river') {
    return showdown(state)
  }
  return startNextStreet(state)
}

function startNextStreet(state: GameState): GameState {
  let next = state
  if (state.street === 'preflop') {
    next = dealBoard(next, 3)
    next.street = 'flop'
    next.log = pushLog(next.log, 'Flop dealt')
  } else if (state.street === 'flop') {
    next = dealBoard(next, 1)
    next.street = 'turn'
    next.log = pushLog(next.log, 'Turn dealt')
  } else if (state.street === 'turn') {
    next = dealBoard(next, 1)
    next.street = 'river'
    next.log = pushLog(next.log, 'River dealt')
  }

  for (const player of next.players) {
    player.betThisStreet = 0
    player.hasActed = false
    if (!player.folded) player.lastAction = null
  }
  next.currentBet = 0
  next.minRaise = next.bigBlind
  next.actionIndex = nextActor(next, next.dealerIndex)
  if (next.actionIndex === null || isBettingRoundOver(next)) {
    return finishBettingRound(next)
  }
  return next
}

function dealRemainingBoard(state: GameState): GameState {
  let next = state
  while (next.community.length < 5) {
    const needed = next.community.length === 0 ? 3 : 1
    next = dealBoard(next, needed)
  }
  return next
}

function dealBoard(state: GameState, count: number): GameState {
  const burned = draw(state.deck, 1)
  const dealt = draw(burned.deck, count)
  return {
    ...state,
    deck: dealt.deck,
    community: state.community.concat(dealt.cards),
  }
}

function awardUncontested(state: GameState): GameState {
  const live = livePlayers(state)
  const winner = live[0]
  const pot = potTotal(state.players)
  if (!winner) {
    return finalize(state, { uncontested: true, awards: [], pots: [] })
  }
  winner.chips += pot
  for (const player of state.players) {
    player.committed = 0
    player.betThisStreet = 0
  }
  state.log = pushLog(state.log, winner.name + ' wins ' + pot + ' uncontested')
  return finalize(state, {
    uncontested: true,
    awards: [{ playerId: winner.id, amount: pot, handName: 'Uncontested' }],
    pots: [{ amount: pot, eligibleIds: [winner.id] }],
  })
}

function showdown(state: GameState): GameState {
  const pots = buildPots(state.players)
  const awardsById = new Map<string, PotAward>()

  for (const pot of pots) {
    const contenders = state.players.filter(
      (player) => pot.eligibleIds.includes(player.id) && player.holeCards.length === 2 && !player.folded,
    )
    if (contenders.length === 0 || pot.amount <= 0) continue

    const scored = contenders.map((player) => ({
      player,
      value: evaluateBest(player.holeCards.concat(state.community)),
    }))

    let best = scored[0]?.value
    if (!best) continue
    for (const entry of scored) {
      if (compareHands(entry.value, best) > 0) best = entry.value
    }
    const winners = scored.filter((entry) => compareHands(entry.value, best) === 0)
    const share = Math.floor(pot.amount / winners.length)
    let remainder = pot.amount - share * winners.length

    for (const winner of winners) {
      winner.player.chips += share
      const handName = describeHandValue(winner.value)
      const existing = awardsById.get(winner.player.id)
      if (existing) {
        existing.amount += share
      } else {
        awardsById.set(winner.player.id, {
          playerId: winner.player.id,
          amount: share,
          handName,
        })
      }
    }

    remainder = assignOddChips(state, winners.map((entry) => entry.player.id), remainder, awardsById)
    if (remainder !== 0) {
      throw new Error('Failed to distribute pot remainder')
    }
  }

  for (const player of state.players) {
    player.committed = 0
    player.betThisStreet = 0
  }

  const awards = [...awardsById.values()]
  const names = awards
    .map((award) => {
      const player = state.players.find((entry) => entry.id === award.playerId)
      return (player?.name ?? award.playerId) + ' (' + award.handName + ') +' + award.amount
    })
    .join(', ')
  state.log = pushLog(state.log, 'Showdown: ' + names)
  return finalize(state, { uncontested: false, awards, pots })
}

function assignOddChips(
  state: GameState,
  winnerIds: string[],
  remainder: number,
  awardsById: Map<string, PotAward>,
): number {
  if (remainder <= 0) return remainder
  const n = state.players.length
  const winners = new Set(winnerIds)
  for (let step = 1; step <= n && remainder > 0; step++) {
    const idx = (state.dealerIndex + step) % n
    const player = state.players[idx]
    if (!player || !winners.has(player.id)) continue
    player.chips += 1
    remainder -= 1
    const existing = awardsById.get(player.id)
    if (existing) existing.amount += 1
  }
  return remainder
}

function finalize(state: GameState, result: HandResult): GameState {
  return {
    ...state,
    street: 'complete',
    actionIndex: null,
    currentBet: 0,
    result,
  }
}

function beginHand(state: GameState, deck?: GameState['deck']): GameState {
  const next = cloneState(state)
  next.handNumber += 1
  next.community = []
  next.result = null
  next.currentBet = 0
  next.minRaise = next.bigBlind
  next.street = 'preflop'
  next.actions = []

  for (const player of next.players) {
    if (player.chips <= 0) {
      player.chips = STARTING_STACK
      next.log = pushLog(next.log, player.name + ' rebuys for ' + STARTING_STACK)
    }
    player.holeCards = []
    player.folded = false
    player.allIn = false
    player.betThisStreet = 0
    player.committed = 0
    player.hasActed = false
    player.lastAction = null
  }

  next.handStartChips = Object.fromEntries(next.players.map((player) => [player.id, player.chips]))
  next.deck = deck ? deck.slice() : shuffle(createDeck(), next.rng)

  const n = next.players.length
  const sbIndex = (next.dealerIndex + 1) % n
  const bbIndex = (next.dealerIndex + 2) % n
  const sb = next.players[sbIndex]
  const bb = next.players[bbIndex]
  if (!sb || !bb) throw new Error('Missing blind seats')

  const sbPut = contribute(sb, next.smallBlind)
  sb.lastAction = 'Small blind ' + sbPut
  const bbPut = contribute(bb, next.bigBlind)
  bb.lastAction = 'Big blind ' + bbPut
  next.currentBet = Math.max(sb.betThisStreet, bb.betThisStreet)
  next.minRaise = next.bigBlind

  for (let round = 0; round < 2; round++) {
    for (let step = 1; step <= n; step++) {
      const idx = (next.dealerIndex + step) % n
      const player = next.players[idx]
      if (!player) continue
      const dealt = draw(next.deck, 1)
      next.deck = dealt.deck
      const card = dealt.cards[0]
      if (card) player.holeCards.push(card)
    }
  }

  next.log = pushLog(
    next.log,
    'Hand #' + next.handNumber + ' — ' + sb.name + ' posts SB ' + sbPut + ', ' + bb.name + ' posts BB ' + bbPut,
  )
  next.actionIndex = nextActor(next, bbIndex)
  if (next.actionIndex === null || isBettingRoundOver(next)) {
    return finishBettingRound(next)
  }
  return next
}

function nextActor(state: GameState, from: number): number | null {
  const n = state.players.length
  for (let step = 1; step <= n; step++) {
    const idx = (from + step) % n
    const player = state.players[idx]
    if (player && !player.folded && !player.allIn && player.chips > 0) {
      return idx
    }
  }
  return null
}

function livePlayers(state: GameState): Player[] {
  return state.players.filter((player) => !player.folded)
}

function cloneState(state: GameState): GameState {
  return {
    ...state,
    community: state.community.slice(),
    deck: state.deck.slice(),
    log: state.log.slice(),
    actions: state.actions.map((action) => ({ ...action })),
    handStartChips: { ...state.handStartChips },
    result: state.result
      ? {
          ...state.result,
          awards: state.result.awards.map((award) => ({ ...award })),
          pots: state.result.pots.map((pot) => ({
            amount: pot.amount,
            eligibleIds: pot.eligibleIds.slice(),
          })),
        }
      : null,
    players: state.players.map((player) => ({
      ...player,
      holeCards: player.holeCards.slice(),
    })),
  }
}

function pushLog(log: string[], line: string): string[] {
  const next = log.concat(line)
  return next.length > 16 ? next.slice(next.length - 16) : next
}
