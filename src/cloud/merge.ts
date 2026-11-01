import { MAX_HISTORY_HANDS } from '../history'
import type { HandRecord } from '../history'
import { MAX_TRAINING_ATTEMPTS } from '../training'
import type {
  TrainingAttempt,
  TrainingProgress,
  TrainingSessionResult,
} from '../training'

export function mergeHandHistory(local: HandRecord[], cloud: HandRecord[]): HandRecord[] {
  const byId = new Map<string, HandRecord>()

  for (const hand of local) byId.set(hand.id, hand)
  for (const hand of cloud) byId.set(hand.id, hand)

  return Array.from(byId.values())
    .sort((left, right) => right.completedAt - left.completedAt || left.id.localeCompare(right.id))
    .slice(0, MAX_HISTORY_HANDS)
}

export function mergeTrainingProgress(
  local: TrainingProgress,
  cloud: TrainingProgress,
): TrainingProgress {
  const byKey = new Map<string, TrainingAttempt>()

  for (const attempt of local.attempts) byKey.set(getTrainingAttemptKey(attempt), attempt)
  for (const attempt of cloud.attempts) byKey.set(getTrainingAttemptKey(attempt), attempt)

  return {
    version: 1,
    attempts: Array.from(byKey.values())
      .sort((left, right) => left.answeredAt - right.answeredAt)
      .slice(-MAX_TRAINING_ATTEMPTS),
    sessionsCompleted: Math.max(local.sessionsCompleted, cloud.sessionsCompleted),
    lastSession: pickLastSession(local.lastSession, cloud.lastSession),
    updatedAt: Math.max(local.updatedAt, cloud.updatedAt),
  }
}

export function getTrainingAttemptKey(attempt: TrainingAttempt): string {
  return [attempt.scenarioId, attempt.answeredAt, attempt.chosenAction, attempt.grade].join('|')
}

function pickLastSession(
  local: TrainingSessionResult | null,
  cloud: TrainingSessionResult | null,
): TrainingSessionResult | null {
  if (!local) return cloud
  if (!cloud) return local
  return cloud.completedAt >= local.completedAt ? cloud : local
}
