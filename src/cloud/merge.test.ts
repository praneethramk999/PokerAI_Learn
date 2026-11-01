import { describe, expect, it } from 'vitest'
import { MAX_HISTORY_HANDS } from '../history'
import type { HandRecord } from '../history'
import { createEmptyProgress, MAX_TRAINING_ATTEMPTS } from '../training'
import type {
  EvaluationGrade,
  TrainingAttempt,
  TrainingProgress,
  TrainingSessionResult,
} from '../training'
import { getTrainingAttemptKey, mergeHandHistory, mergeTrainingProgress } from './merge'
import { getUserStorageKey } from './storageKeys'

function hand(id: string, completedAt: number, summary = id): HandRecord {
  return {
    id,
    handNumber: completedAt,
    completedAt,
    smallBlind: 1,
    bigBlind: 2,
    community: [],
    actions: [],
    players: [],
    result: { uncontested: true, awards: [], pots: [] },
    potSize: 0,
    humanChipChange: 0,
    summary,
  }
}

function attempt(
  scenarioId: string,
  answeredAt: number,
  grade: EvaluationGrade = 'correct',
): TrainingAttempt {
  return {
    scenarioId,
    category: 'opening-range',
    position: 'BTN',
    chosenAction: grade === 'correct' ? 'raise' : 'fold',
    recommendedAction: 'raise',
    grade,
    correct: grade === 'correct',
    answeredAt,
  }
}

function session(completedAt: number): TrainingSessionResult {
  return {
    attempted: 1,
    correct: 1,
    reasonable: 0,
    poor: 0,
    accuracy: 100,
    startedAt: completedAt - 100,
    completedAt,
  }
}

function progress(
  attempts: TrainingAttempt[],
  sessionsCompleted: number,
  lastSession: TrainingSessionResult | null,
  updatedAt: number,
): TrainingProgress {
  return {
    ...createEmptyProgress(),
    attempts,
    sessionsCompleted,
    lastSession,
    updatedAt,
  }
}

describe('hand history cloud merge', () => {
  it('unions local and cloud hands without duplicating ids', () => {
    const merged = mergeHandHistory(
      [hand('local-only', 100), hand('shared', 200, 'local copy')],
      [hand('cloud-only', 300), hand('shared', 200, 'cloud copy')],
    )

    expect(merged.map((entry) => entry.id)).toEqual(['cloud-only', 'shared', 'local-only'])
    expect(merged.find((entry) => entry.id === 'shared')?.summary).toBe('cloud copy')
  })

  it('keeps the most recent hands within the local history cap', () => {
    const many = Array.from({ length: MAX_HISTORY_HANDS + 5 }, (_, index) => hand('hand-' + index, index))

    const merged = mergeHandHistory(many, [])

    expect(merged).toHaveLength(MAX_HISTORY_HANDS)
    expect(merged[0]?.completedAt).toBe(MAX_HISTORY_HANDS + 4)
    expect(merged.at(-1)?.completedAt).toBe(5)
  })
})

describe('training progress cloud merge', () => {
  it('unions attempts by stable key and keeps cloud copies of duplicates', () => {
    const localAttempt = attempt('btn-aa-open', 1000)
    const cloudAttempt = { ...localAttempt, recommendedAction: 'call' as const }
    const merged = mergeTrainingProgress(
      progress([localAttempt, attempt('btn-ako-vs-utg', 2000, 'acceptable')], 1, session(2000), 2000),
      progress([cloudAttempt, attempt('utg-72o-open', 3000, 'poor')], 2, session(3000), 3000),
    )

    expect(merged.attempts).toHaveLength(3)
    expect(merged.attempts.map((entry) => entry.answeredAt)).toEqual([1000, 2000, 3000])
    expect(merged.attempts[0]?.recommendedAction).toBe('call')
    expect(merged.sessionsCompleted).toBe(2)
    expect(merged.lastSession?.completedAt).toBe(3000)
    expect(merged.updatedAt).toBe(3000)
  })

  it('is idempotent when the same local and cloud progress are merged twice', () => {
    const local = progress([attempt('btn-aa-open', 1000)], 1, session(1000), 1000)
    const cloud = progress([attempt('btn-ako-vs-utg', 2000)], 2, session(2000), 2000)

    const first = mergeTrainingProgress(local, cloud)
    const second = mergeTrainingProgress(first, cloud)

    expect(second).toEqual(first)
  })

  it('caps attempts while retaining the latest answers', () => {
    const many = Array.from({ length: MAX_TRAINING_ATTEMPTS + 5 }, (_, index) =>
      attempt('scenario-' + index, index),
    )

    const merged = mergeTrainingProgress(progress(many, 0, null, 0), createEmptyProgress())

    expect(merged.attempts).toHaveLength(MAX_TRAINING_ATTEMPTS)
    expect(merged.attempts[0]?.answeredAt).toBe(5)
    expect(merged.attempts.at(-1)?.answeredAt).toBe(MAX_TRAINING_ATTEMPTS + 4)
  })

  it('creates stable keys for duplicate detection', () => {
    expect(getTrainingAttemptKey(attempt('btn-aa-open', 1000))).toBe(
      getTrainingAttemptKey(attempt('btn-aa-open', 1000)),
    )
    expect(getTrainingAttemptKey(attempt('btn-aa-open', 1000))).not.toBe(
      getTrainingAttemptKey(attempt('btn-aa-open', 2000)),
    )
  })
})

describe('account-scoped local caches', () => {
  it('keeps each user cache separate from the guest key', () => {
    const guestKey = 'pokerai.hand-history.v1'

    expect(getUserStorageKey(guestKey, 'user-a')).not.toBe(guestKey)
    expect(getUserStorageKey(guestKey, 'user-a')).not.toBe(getUserStorageKey(guestKey, 'user-b'))
  })
})
