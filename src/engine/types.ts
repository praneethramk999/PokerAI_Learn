export type Suit = 's' | 'h' | 'd' | 'c'
export type Rank = 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14

export interface Card {
  rank: Rank
  suit: Suit
}

export type Street = 'preflop' | 'flop' | 'turn' | 'river' | 'complete'
export type ActionStreet = Exclude<Street, 'complete'>

export type ActionType = 'fold' | 'check' | 'call' | 'bet' | 'raise' | 'allin'

export interface BettingAction {
  type: ActionType
  /** Total chips committed on this street after the action (bet-to / raise-to). */
  amount?: number
}

export interface HandAction {
  street: ActionStreet
  playerId: string
  playerName: string
  type: ActionType
  /** Chips added to the pot by this action. */
  amount: number
  /** Total committed on the street after the action, when applicable. */
  total?: number
}

export interface Player {
  id: string
  name: string
  isHuman: boolean
  chips: number
  holeCards: Card[]
  folded: boolean
  allIn: boolean
  betThisStreet: number
  committed: number
  hasActed: boolean
  lastAction: string | null
}

export interface Pot {
  amount: number
  eligibleIds: string[]
}

export interface PotAward {
  playerId: string
  amount: number
  handName: string
}

export interface HandResult {
  uncontested: boolean
  awards: PotAward[]
  pots: Pot[]
}

export type Rng = () => number

export interface GameState {
  players: Player[]
  deck: Card[]
  community: Card[]
  dealerIndex: number
  street: Street
  currentBet: number
  minRaise: number
  actionIndex: number | null
  handNumber: number
  smallBlind: number
  bigBlind: number
  result: HandResult | null
  log: string[]
  actions: HandAction[]
  handStartChips: Record<string, number>
  rng: Rng
}

export interface LegalActions {
  canFold: boolean
  canCheck: boolean
  canCall: boolean
  callAmount: number
  canBet: boolean
  canRaise: boolean
  minBetTo: number
  maxBetTo: number
  minRaiseTo: number
  maxRaiseTo: number
  canAllIn: boolean
}

export interface GameOptions {
  rng?: Rng
  deck?: Card[]
  smallBlind?: number
  bigBlind?: number
  startingStack?: number
}
