import type { Card } from '../engine'

export type TrainingPosition = 'UTG' | 'MP' | 'CO' | 'BTN' | 'SB' | 'BB'
export type TrainingCategory = 'opening-range' | 'facing-open' | 'facing-three-bet' | 'blind-defense'
export type TrainingAction = 'fold' | 'call' | 'raise'
export type EvaluationGrade = 'correct' | 'acceptable' | 'poor'

export interface TrainingBlinds {
  small: number
  big: number
}

export interface TrainingScenario {
  id: string
  title: string
  category: TrainingCategory
  position: TrainingPosition
  effectiveStackBb: number
  blinds: TrainingBlinds
  holeCards: Card[]
  actionBefore: string
  availableActions: TrainingAction[]
  recommendedAction: TrainingAction
  acceptableActions: TrainingAction[]
  explanation: string
}

export interface AnswerEvaluation {
  grade: EvaluationGrade
  correct: boolean
  chosenAction: TrainingAction
  recommendedAction: TrainingAction
  feedback: string
  explanation: string
}

export interface TrainingAttempt {
  scenarioId: string
  category: TrainingCategory
  position: TrainingPosition
  chosenAction: TrainingAction
  recommendedAction: TrainingAction
  grade: EvaluationGrade
  correct: boolean
  answeredAt: number
}

export interface TrainingStats {
  attempted: number
  correct: number
  reasonable: number
  poor: number
  accuracy: number
}

export interface TrainingSessionResult extends TrainingStats {
  startedAt: number
  completedAt: number
}

export interface TrainingProgress {
  version: 1
  attempts: TrainingAttempt[]
  sessionsCompleted: number
  lastSession: TrainingSessionResult | null
  updatedAt: number
}
