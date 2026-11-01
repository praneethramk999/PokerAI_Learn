import { describe, expect, it } from 'vitest'
import { cardId } from '../engine'
import { HISTORY_STORAGE_KEY } from '../history'
import type { StorageLike } from '../history'
import { evaluateAnswer } from './evaluation'
import { TRAINING_SCENARIOS } from './scenarios'
import {
  completeSession,
  createEmptyProgress,
  createSessionResult,
  createTrainingAttempt,
  MAX_TRAINING_ATTEMPTS,
  recordAttempt,
  summarizeAttempts,
} from './scoring'
import {
  clearTrainingProgress,
  loadTrainingProgress,
  saveTrainingProgress,
  TRAINING_STORAGE_KEY,
} from './storage'
import type { TrainingAttempt, TrainingProgress, TrainingScenario } from './types'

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

function scenarioById(id: string): TrainingScenario {
  const scenario = TRAINING_SCENARIOS.find((entry) => entry.id === id)
  if (!scenario) throw new Error('Missing scenario: ' + id)
  return scenario
}

function attemptFor(id: string, action: 'fold' | 'call' | 'raise', answeredAt = 1000): TrainingAttempt {
  const scenario = scenarioById(id)
  const evaluation = evaluateAnswer(scenario, action)
  return createTrainingAttempt(scenario, evaluation, answeredAt)
}

describe('training scenarios', () => {
  it('contains valid, uniquely identified scenarios', () => {
    const ids = new Set<string>()

    for (const scenario of TRAINING_SCENARIOS) {
      expect(ids.has(scenario.id)).toBe(false)
      ids.add(scenario.id)
      expect(scenario.holeCards).toHaveLength(2)
      expect(new Set(scenario.holeCards.map(cardId)).size).toBe(2)
      expect(scenario.effectiveStackBb).toBeGreaterThan(0)
      expect(scenario.blinds.small).toBeGreaterThan(0)
      expect(scenario.blinds.big).toBeGreaterThan(scenario.blinds.small)
      expect(scenario.actionBefore.length).toBeGreaterThan(0)
      expect(scenario.explanation.length).toBeGreaterThan(20)
      expect(scenario.availableActions.length).toBeGreaterThan(0)
      expect(new Set(scenario.availableActions).size).toBe(scenario.availableActions.length)
      expect(scenario.availableActions).toContain(scenario.recommendedAction)
      expect(scenario.acceptableActions).not.toContain(scenario.recommendedAction)
      for (const action of scenario.acceptableActions) {
        expect(scenario.availableActions).toContain(action)
      }
    }
  })
})

describe('answer evaluation', () => {
  it('recognizes the recommended action', () => {
    const result = evaluateAnswer(scenarioById('btn-ako-vs-utg'), 'raise')
    expect(result.grade).toBe('correct')
    expect(result.correct).toBe(true)
    expect(result.recommendedAction).toBe('raise')
    expect(result.explanation.length).toBeGreaterThan(0)
  })

  it('distinguishes reasonable alternatives from poor choices', () => {
    const alternative = evaluateAnswer(scenarioById('btn-ako-vs-utg'), 'call')
    expect(alternative.grade).toBe('acceptable')
    expect(alternative.correct).toBe(false)

    const poor = evaluateAnswer(scenarioById('btn-ako-vs-utg'), 'fold')
    expect(poor.grade).toBe('poor')
    expect(poor.correct).toBe(false)
  })

  it('uses the scenario context instead of a fixed hand ranking', () => {
    expect(evaluateAnswer(scenarioById('utg-72o-open'), 'fold').grade).toBe('correct')
    expect(evaluateAnswer(scenarioById('utg-72o-open'), 'raise').grade).toBe('poor')
    expect(evaluateAnswer(scenarioById('sb-kjo-vs-btn'), 'call').grade).toBe('acceptable')
    expect(evaluateAnswer(scenarioById('sb-kjo-vs-btn'), 'fold').grade).toBe('correct')
  })

  it('rejects actions that are not offered in the scenario', () => {
    expect(() => evaluateAnswer(scenarioById('btn-aa-open'), 'call')).toThrow(/not available/)
  })
})

describe('training scoring', () => {
  it('tracks attempts, correct answers, alternatives, and accuracy', () => {
    let progress = createEmptyProgress()
    progress = recordAttempt(progress, attemptFor('btn-ako-vs-utg', 'raise', 1000))
    progress = recordAttempt(progress, attemptFor('bb-t9s-vs-btn', 'raise', 2000))
    progress = recordAttempt(progress, attemptFor('utg-72o-open', 'raise', 3000))

    const stats = summarizeAttempts(progress.attempts)
    expect(stats).toEqual({
      attempted: 3,
      correct: 1,
      reasonable: 1,
      poor: 1,
      accuracy: 33,
    })
    expect(progress.updatedAt).toBe(3000)
  })

  it('completes sessions without losing attempts', () => {
    let progress = createEmptyProgress()
    progress = recordAttempt(progress, attemptFor('btn-aa-open', 'raise', 1000))
    const result = createSessionResult(progress.attempts, 500, 1500)

    progress = completeSession(progress, result)

    expect(progress.sessionsCompleted).toBe(1)
    expect(progress.lastSession).toEqual({
      attempted: 1,
      correct: 1,
      reasonable: 0,
      poor: 0,
      accuracy: 100,
      startedAt: 500,
      completedAt: 1500,
    })
    expect(progress.attempts).toHaveLength(1)
  })

  it('caps stored attempts while keeping the most recent ones', () => {
    let progress = createEmptyProgress()
    const attempt = attemptFor('btn-aa-open', 'raise')

    for (let index = 0; index < MAX_TRAINING_ATTEMPTS + 3; index++) {
      progress = recordAttempt(progress, { ...attempt, answeredAt: index })
    }

    expect(progress.attempts).toHaveLength(MAX_TRAINING_ATTEMPTS)
    expect(progress.attempts[0]?.answeredAt).toBe(3)
  })
})

describe('training persistence', () => {
  it('uses a separate storage key from hand history', () => {
    expect(TRAINING_STORAGE_KEY).not.toBe(HISTORY_STORAGE_KEY)
  })

  it('round-trips progress through storage', () => {
    const storage = new MemoryStorage()
    let progress = createEmptyProgress()
    progress = recordAttempt(progress, attemptFor('btn-aa-open', 'raise', 1000))
    progress = completeSession(progress, createSessionResult(progress.attempts, 500, 1500))

    saveTrainingProgress(progress, storage)

    expect(loadTrainingProgress(storage)).toEqual(progress)
  })

  it('returns empty progress for missing or malformed data', () => {
    const storage = new MemoryStorage()
    expect(loadTrainingProgress(storage)).toEqual(createEmptyProgress())

    storage.setItem(TRAINING_STORAGE_KEY, '{not-json')
    expect(loadTrainingProgress(storage)).toEqual(createEmptyProgress())

    storage.setItem(TRAINING_STORAGE_KEY, JSON.stringify({ attempts: 'nope' }))
    expect(loadTrainingProgress(storage)).toEqual(createEmptyProgress())
  })

  it('drops invalid attempts while keeping valid progress', () => {
    const storage = new MemoryStorage()
    const attempt = attemptFor('btn-aa-open', 'raise', 1000)
    const progress: TrainingProgress = {
      ...createEmptyProgress(),
      attempts: [attempt],
      sessionsCompleted: 2,
      updatedAt: 1000,
    }

    storage.setItem(
      TRAINING_STORAGE_KEY,
      JSON.stringify({ ...progress, attempts: [attempt, { scenarioId: 'bad' }, null] }),
    )

    const loaded = loadTrainingProgress(storage)
    expect(loaded.attempts).toEqual([attempt])
    expect(loaded.sessionsCompleted).toBe(2)
  })

  it('keeps guest and account caches separate', () => {
    const storage = new MemoryStorage()
    const guest = recordAttempt(createEmptyProgress(), attemptFor('btn-aa-open', 'raise', 1000))
    const account = recordAttempt(createEmptyProgress(), attemptFor('btn-aa-open', 'raise', 2000))
    const accountKey = TRAINING_STORAGE_KEY + '.user.account-a'

    saveTrainingProgress(guest, storage)
    saveTrainingProgress(account, storage, accountKey)

    expect(loadTrainingProgress(storage)).toEqual(guest)
    expect(loadTrainingProgress(storage, accountKey)).toEqual(account)
  })

  it('clears saved progress and tolerates missing storage', () => {
    const storage = new MemoryStorage()
    const progress = recordAttempt(createEmptyProgress(), attemptFor('btn-aa-open', 'raise'))

    saveTrainingProgress(progress, storage)
    clearTrainingProgress(storage)

    expect(loadTrainingProgress(storage)).toEqual(createEmptyProgress())
    expect(loadTrainingProgress(null)).toEqual(createEmptyProgress())
    expect(() => saveTrainingProgress(progress, null)).not.toThrow()
    expect(() => clearTrainingProgress(null)).not.toThrow()
  })
})
