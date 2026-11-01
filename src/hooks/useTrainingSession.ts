import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useAuth } from '../auth'
import {
  clearTrainingProgressFromCloud,
  getUserStorageKey,
  mergeTrainingProgress,
  saveTrainingProgressToCloud,
  syncTrainingProgress,
} from '../cloud'
import type { CloudSyncStatus } from '../cloud'
import { supabase } from '../supabase'
import {
  clearTrainingProgress,
  completeSession,
  createEmptyProgress,
  createSessionResult,
  createTrainingAttempt,
  evaluateAnswer,
  loadTrainingProgress,
  recordAttempt,
  saveTrainingProgress,
  summarizeAttempts,
  TRAINING_SCENARIOS,
  TRAINING_STORAGE_KEY,
} from '../training'
import type {
  AnswerEvaluation,
  TrainingAction,
  TrainingAttempt,
  TrainingProgress,
} from '../training'

interface TrainingSessionState {
  index: number
  feedback: AnswerEvaluation | null
  attempts: TrainingAttempt[]
  startedAt: number
  completed: boolean
}

interface TrainingState {
  progress: TrainingProgress
  session: TrainingSessionState
}

export function useTrainingSession() {
  const { user } = useAuth()
  const userId = user?.id ?? null
  const [training, setTraining] = useState<TrainingState>(() => ({
    progress: loadTrainingProgress(),
    session: createSessionState(Date.now()),
  }))
  const [syncStatus, setSyncStatus] = useState<CloudSyncStatus>({ state: 'guest', message: null })
  const [syncVersion, setSyncVersion] = useState(0)
  const [cloudUserId, setCloudUserId] = useState<string | null>(null)
  const [progressScope, setProgressScope] = useState(TRAINING_STORAGE_KEY)
  const progressRef = useRef(training.progress)
  const cloudQueueRef = useRef<Promise<void>>(Promise.resolve())
  const enqueueCloud = useCallback(<T,>(operation: () => Promise<T>): Promise<T> => {
    const result = cloudQueueRef.current.then(operation, operation)
    cloudQueueRef.current = result.then(
      () => undefined,
      () => undefined,
    )
    return result
  }, [])
  const desiredProgressScope = userId
    ? getUserStorageKey(TRAINING_STORAGE_KEY, userId)
    : TRAINING_STORAGE_KEY

  useEffect(() => {
    progressRef.current = training.progress
  }, [training.progress])

  useEffect(() => {
    if (progressScope !== desiredProgressScope) return
    saveTrainingProgress(training.progress, undefined, progressScope)
  }, [training.progress, progressScope, desiredProgressScope])

  useEffect(() => {
    let cancelled = false
    const sync = async () => {
      const desiredKey = userId
        ? getUserStorageKey(TRAINING_STORAGE_KEY, userId)
        : TRAINING_STORAGE_KEY

      if (!userId || !supabase) {
        const guestProgress = loadTrainingProgress()
        if (cancelled) return
        setTraining(() => ({
          progress: guestProgress,
          session: createSessionState(Date.now()),
        }))
        setProgressScope(TRAINING_STORAGE_KEY)
        setCloudUserId(null)
        setSyncStatus({ state: 'guest', message: null })
        return
      }

      const client = supabase
      setCloudUserId(null)
      setSyncStatus({ state: 'syncing', message: null })

      try {
        const guestProgress = loadTrainingProgress()
        const cachedProgress = loadTrainingProgress(undefined, desiredKey)
        const localProgress = mergeTrainingProgress(
          mergeTrainingProgress(guestProgress, cachedProgress),
          progressRef.current,
        )
        const cloudProgress = await enqueueCloud(() => syncTrainingProgress(client, userId, localProgress))
        if (cancelled) return

        const merged = mergeTrainingProgress(cloudProgress, progressRef.current)
        saveTrainingProgress(merged, undefined, desiredKey)
        setTraining(() => ({
          progress: merged,
          session: createSessionState(Date.now()),
        }))
        setProgressScope(desiredKey)
        setCloudUserId(userId)
        setSyncStatus({ state: 'synced', message: null })
      } catch (err) {
        if (cancelled) return

        const guestProgress = loadTrainingProgress()
        const cachedProgress = loadTrainingProgress(undefined, desiredKey)
        const merged = mergeTrainingProgress(
          mergeTrainingProgress(guestProgress, cachedProgress),
          progressRef.current,
        )
        saveTrainingProgress(merged, undefined, desiredKey)
        setTraining(() => ({
          progress: merged,
          session: createSessionState(Date.now()),
        }))
        setProgressScope(desiredKey)
        setCloudUserId(null)
        setSyncStatus({ state: 'error', message: toErrorMessage(err) })
      }
    }

    void sync()

    return () => {
      cancelled = true
    }
  }, [enqueueCloud, userId, syncVersion])

  useEffect(() => {
    if (!userId || !supabase || cloudUserId !== userId) return

    const client = supabase
    let cancelled = false

    void enqueueCloud(() => saveTrainingProgressToCloud(client, userId, training.progress))
      .then(() => {
        if (!cancelled) setSyncStatus({ state: 'synced', message: null })
      })
      .catch((err: unknown) => {
        if (!cancelled) setSyncStatus({ state: 'error', message: toErrorMessage(err) })
      })

    return () => {
      cancelled = true
    }
  }, [enqueueCloud, training.progress, userId, cloudUserId])

  const scenario = TRAINING_SCENARIOS[training.session.index] ?? null
  const sessionStats = useMemo(() => summarizeAttempts(training.session.attempts), [training.session.attempts])
  const progressStats = useMemo(() => summarizeAttempts(training.progress.attempts), [training.progress.attempts])
  const isLastScenario = training.session.index >= TRAINING_SCENARIOS.length - 1

  const answer = useCallback((action: TrainingAction) => {
    const answeredAt = Date.now()
    setTraining((current) => {
      if (current.session.completed || current.session.feedback) return current
      const currentScenario = TRAINING_SCENARIOS[current.session.index]
      if (!currentScenario) return current

      const evaluation = evaluateAnswer(currentScenario, action)
      const attempt = createTrainingAttempt(currentScenario, evaluation, answeredAt)
      return {
        progress: recordAttempt(current.progress, attempt),
        session: {
          ...current.session,
          feedback: evaluation,
          attempts: [...current.session.attempts, attempt],
        },
      }
    })
  }, [])

  const next = useCallback(() => {
    const completedAt = Date.now()
    setTraining((current) => {
      if (!current.session.feedback || current.session.completed) return current

      if (current.session.index >= TRAINING_SCENARIOS.length - 1) {
        const result = createSessionResult(current.session.attempts, current.session.startedAt, completedAt)
        return {
          progress: completeSession(current.progress, result),
          session: { ...current.session, completed: true },
        }
      }

      return {
        progress: current.progress,
        session: { ...current.session, index: current.session.index + 1, feedback: null },
      }
    })
  }, [])

  const restart = useCallback(() => {
    const startedAt = Date.now()
    setTraining((current) => ({
      progress: current.progress,
      session: createSessionState(startedAt),
    }))
  }, [])

  const resetProgress = useCallback(() => {
    if (syncStatus.state === 'syncing') return

    const startedAt = Date.now()
    setTraining(() => ({
      progress: createEmptyProgress(),
      session: createSessionState(startedAt),
    }))

    if (userId) {
      clearTrainingProgress(undefined, getUserStorageKey(TRAINING_STORAGE_KEY, userId))
      if (supabase) {
        const client = supabase
        setSyncStatus({ state: 'syncing', message: null })
        void enqueueCloud(() => clearTrainingProgressFromCloud(client, userId))
          .then(() => setSyncStatus({ state: 'synced', message: null }))
          .catch((err: unknown) => setSyncStatus({ state: 'error', message: toErrorMessage(err) }))
      }
      return
    }

    clearTrainingProgress()
  }, [enqueueCloud, syncStatus.state, userId])

  const retrySync = useCallback(() => setSyncVersion((version) => version + 1), [])

  return {
    scenario,
    feedback: training.session.feedback,
    completed: training.session.completed,
    sessionIndex: training.session.index,
    totalScenarios: TRAINING_SCENARIOS.length,
    isLastScenario,
    sessionStats,
    progressStats,
    sessionsCompleted: training.progress.sessionsCompleted,
    syncStatus,
    answer,
    next,
    restart,
    resetProgress,
    retrySync,
  }
}

function createSessionState(startedAt: number): TrainingSessionState {
  return {
    index: 0,
    feedback: null,
    attempts: [],
    startedAt,
    completed: false,
  }
}

function toErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message
  return 'Cloud sync failed. Your data is still saved in this browser.'
}
