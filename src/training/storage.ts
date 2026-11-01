import { getDefaultStorage } from '../history'
import type { StorageLike } from '../history'
import { createEmptyProgress, MAX_TRAINING_ATTEMPTS } from './scoring'
import type {
  EvaluationGrade,
  TrainingAction,
  TrainingAttempt,
  TrainingCategory,
  TrainingPosition,
  TrainingProgress,
  TrainingSessionResult,
} from './types'

export const TRAINING_STORAGE_KEY = 'pokerai.training-progress.v1'

const POSITIONS = new Set<TrainingPosition>(['UTG', 'MP', 'CO', 'BTN', 'SB', 'BB'])
const CATEGORIES = new Set<TrainingCategory>([
  'opening-range',
  'facing-open',
  'facing-three-bet',
  'blind-defense',
])
const ACTIONS = new Set<TrainingAction>(['fold', 'call', 'raise'])
const GRADES = new Set<EvaluationGrade>(['correct', 'acceptable', 'poor'])

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function isAttempt(value: unknown): value is TrainingAttempt {
  return (
    isObject(value) &&
    typeof value.scenarioId === 'string' &&
    typeof value.category === 'string' &&
    CATEGORIES.has(value.category as TrainingCategory) &&
    typeof value.position === 'string' &&
    POSITIONS.has(value.position as TrainingPosition) &&
    typeof value.chosenAction === 'string' &&
    ACTIONS.has(value.chosenAction as TrainingAction) &&
    typeof value.recommendedAction === 'string' &&
    ACTIONS.has(value.recommendedAction as TrainingAction) &&
    typeof value.grade === 'string' &&
    GRADES.has(value.grade as EvaluationGrade) &&
    typeof value.correct === 'boolean' &&
    isFiniteNumber(value.answeredAt)
  )
}

function isSessionResult(value: unknown): value is TrainingSessionResult {
  return (
    isObject(value) &&
    isFiniteNumber(value.attempted) &&
    isFiniteNumber(value.correct) &&
    isFiniteNumber(value.reasonable) &&
    isFiniteNumber(value.poor) &&
    isFiniteNumber(value.accuracy) &&
    isFiniteNumber(value.startedAt) &&
    isFiniteNumber(value.completedAt)
  )
}

export function parseTrainingProgress(value: unknown): TrainingProgress {
  if (!isObject(value)) return createEmptyProgress()

  const attempts = Array.isArray(value.attempts) ? value.attempts.filter(isAttempt) : []
  const sessionsCompleted =
    isFiniteNumber(value.sessionsCompleted) && value.sessionsCompleted >= 0
      ? Math.floor(value.sessionsCompleted)
      : 0
  const lastSession = isSessionResult(value.lastSession) ? value.lastSession : null
  const updatedAt = isFiniteNumber(value.updatedAt) ? value.updatedAt : 0

  return {
    version: 1,
    attempts: attempts.slice(-MAX_TRAINING_ATTEMPTS),
    sessionsCompleted,
    lastSession,
    updatedAt,
  }
}

export function loadTrainingProgress(
  storage: StorageLike | null = getDefaultStorage(),
  key: string = TRAINING_STORAGE_KEY,
): TrainingProgress {
  if (!storage) return createEmptyProgress()
  try {
    const raw = storage.getItem(key)
    if (!raw) return createEmptyProgress()
    return parseTrainingProgress(JSON.parse(raw) as unknown)
  } catch {
    return createEmptyProgress()
  }
}

export function saveTrainingProgress(
  progress: TrainingProgress,
  storage: StorageLike | null = getDefaultStorage(),
  key: string = TRAINING_STORAGE_KEY,
): void {
  if (!storage) return
  try {
    storage.setItem(key, JSON.stringify(progress))
  } catch {
    return
  }
}

export function clearTrainingProgress(
  storage: StorageLike | null = getDefaultStorage(),
  key: string = TRAINING_STORAGE_KEY,
): void {
  if (!storage) return
  try {
    storage.removeItem(key)
  } catch {
    return
  }
}
