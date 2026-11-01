import type {
  AnswerEvaluation,
  TrainingAttempt,
  TrainingProgress,
  TrainingScenario,
  TrainingSessionResult,
  TrainingStats,
} from './types'

export const MAX_TRAINING_ATTEMPTS = 500

export function createEmptyProgress(): TrainingProgress {
  return {
    version: 1,
    attempts: [],
    sessionsCompleted: 0,
    lastSession: null,
    updatedAt: 0,
  }
}

export function createTrainingAttempt(
  scenario: TrainingScenario,
  evaluation: AnswerEvaluation,
  answeredAt: number,
): TrainingAttempt {
  return {
    scenarioId: scenario.id,
    category: scenario.category,
    position: scenario.position,
    chosenAction: evaluation.chosenAction,
    recommendedAction: evaluation.recommendedAction,
    grade: evaluation.grade,
    correct: evaluation.correct,
    answeredAt,
  }
}

export function recordAttempt(progress: TrainingProgress, attempt: TrainingAttempt): TrainingProgress {
  return {
    ...progress,
    attempts: [...progress.attempts, attempt].slice(-MAX_TRAINING_ATTEMPTS),
    updatedAt: attempt.answeredAt,
  }
}

export function summarizeAttempts(attempts: TrainingAttempt[]): TrainingStats {
  const attempted = attempts.length
  const correct = attempts.filter((attempt) => attempt.correct).length
  const reasonable = attempts.filter((attempt) => attempt.grade === 'acceptable').length
  return {
    attempted,
    correct,
    reasonable,
    poor: attempted - correct - reasonable,
    accuracy: attempted === 0 ? 0 : Math.round((correct / attempted) * 100),
  }
}

export function createSessionResult(
  attempts: TrainingAttempt[],
  startedAt: number,
  completedAt: number,
): TrainingSessionResult {
  return {
    ...summarizeAttempts(attempts),
    startedAt,
    completedAt,
  }
}

export function completeSession(
  progress: TrainingProgress,
  result: TrainingSessionResult,
): TrainingProgress {
  return {
    ...progress,
    sessionsCompleted: progress.sessionsCompleted + 1,
    lastSession: result,
    updatedAt: result.completedAt,
  }
}
