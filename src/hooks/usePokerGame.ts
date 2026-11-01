import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useAuth } from '../auth'
import {
  clearHandHistoryFromCloud,
  getUserStorageKey,
  mergeHandHistory,
  saveHandHistoryToCloud,
  syncHandHistory,
} from '../cloud'
import type { CloudSyncStatus } from '../cloud'
import {
  applyAction,
  createGame,
  getLegalActions,
  isBotToAct,
  startNewHand,
  stepBot,
} from '../engine'
import type { BettingAction, GameState } from '../engine'
import {
  buildHandRecord,
  clearHandHistory,
  HISTORY_STORAGE_KEY,
  loadHandHistory,
  MAX_HISTORY_HANDS,
  saveHandHistory,
} from '../history'
import type { HandRecord } from '../history'
import { supabase } from '../supabase'

interface PokerSession {
  state: GameState
  history: HandRecord[]
}

export function usePokerGame() {
  const { user } = useAuth()
  const userId = user?.id ?? null
  const [session, setSession] = useState<PokerSession>(() => ({
    state: createGame(),
    history: loadHandHistory(),
  }))
  const [error, setError] = useState<string | null>(null)
  const [syncStatus, setSyncStatus] = useState<CloudSyncStatus>({ state: 'guest', message: null })
  const [syncVersion, setSyncVersion] = useState(0)
  const [cloudUserId, setCloudUserId] = useState<string | null>(null)
  const [historyScope, setHistoryScope] = useState(HISTORY_STORAGE_KEY)
  const historyRef = useRef(session.history)
  const cloudQueueRef = useRef<Promise<void>>(Promise.resolve())
  const enqueueCloud = useCallback(<T,>(operation: () => Promise<T>): Promise<T> => {
    const result = cloudQueueRef.current.then(operation, operation)
    cloudQueueRef.current = result.then(
      () => undefined,
      () => undefined,
    )
    return result
  }, [])

  const { state, history } = session
  const legal = useMemo(() => getLegalActions(state), [state])
  const actor = state.actionIndex === null ? null : (state.players[state.actionIndex] ?? null)
  const humanTurn = Boolean(actor?.isHuman && state.street !== 'complete')
  const desiredHistoryScope = userId ? getUserStorageKey(HISTORY_STORAGE_KEY, userId) : HISTORY_STORAGE_KEY

  useEffect(() => {
    historyRef.current = history
  }, [history])

  useEffect(() => {
    if (!isBotToAct(state)) return
    const timer = window.setTimeout(() => {
      setSession((current) => {
        if (!isBotToAct(current.state)) return current
        try {
          return commitState(current, stepBot(current.state))
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Bot action failed')
          return current
        }
      })
    }, 550)
    return () => window.clearTimeout(timer)
  }, [state])

  useEffect(() => {
    if (historyScope !== desiredHistoryScope) return
    saveHandHistory(history, undefined, historyScope)
  }, [history, historyScope, desiredHistoryScope])

  useEffect(() => {
    let cancelled = false
    const sync = async () => {
      const desiredKey = userId ? getUserStorageKey(HISTORY_STORAGE_KEY, userId) : HISTORY_STORAGE_KEY

      if (!userId || !supabase) {
        const guestHistory = loadHandHistory()
        if (cancelled) return
        setSession((current) => ({ ...current, history: guestHistory }))
        setHistoryScope(HISTORY_STORAGE_KEY)
        setCloudUserId(null)
        setSyncStatus({ state: 'guest', message: null })
        return
      }

      const client = supabase
      setCloudUserId(null)
      setSyncStatus({ state: 'syncing', message: null })

      try {
        const guestHistory = loadHandHistory()
        const cachedHistory = loadHandHistory(undefined, desiredKey)
        const localHistory = mergeHandHistory(
          mergeHandHistory(guestHistory, cachedHistory),
          historyRef.current,
        )
        const cloudHistory = await enqueueCloud(() => syncHandHistory(client, userId, localHistory))
        if (cancelled) return

        const merged = mergeHandHistory(cloudHistory, historyRef.current)
        saveHandHistory(merged, undefined, desiredKey)
        setSession((current) => ({ ...current, history: merged }))
        setHistoryScope(desiredKey)
        setCloudUserId(userId)
        setSyncStatus({ state: 'synced', message: null })
      } catch (err) {
        if (cancelled) return

        const guestHistory = loadHandHistory()
        const cachedHistory = loadHandHistory(undefined, desiredKey)
        const merged = mergeHandHistory(
          mergeHandHistory(guestHistory, cachedHistory),
          historyRef.current,
        )
        saveHandHistory(merged, undefined, desiredKey)
        setSession((current) => ({ ...current, history: merged }))
        setHistoryScope(desiredKey)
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

    void enqueueCloud(() => saveHandHistoryToCloud(client, userId, history))
      .then(() => {
        if (!cancelled) setSyncStatus({ state: 'synced', message: null })
      })
      .catch((err: unknown) => {
        if (!cancelled) setSyncStatus({ state: 'error', message: toErrorMessage(err) })
      })

    return () => {
      cancelled = true
    }
  }, [enqueueCloud, history, userId, cloudUserId])

  const act = useCallback((action: BettingAction) => {
    setError(null)
    setSession((current) => {
      try {
        return commitState(current, applyAction(current.state, action))
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Illegal action')
        return current
      }
    })
  }, [])

  const nextHand = useCallback(() => {
    setError(null)
    setSession((current) => ({ ...current, state: startNewHand(current.state) }))
  }, [])

  const clearHistory = useCallback(() => {
    if (syncStatus.state === 'syncing') return

    setSession((current) => ({ ...current, history: [] }))

    if (userId && supabase) {
      const client = supabase
      clearHandHistory(undefined, getUserStorageKey(HISTORY_STORAGE_KEY, userId))
      setSyncStatus({ state: 'syncing', message: null })
      void enqueueCloud(() => clearHandHistoryFromCloud(client, userId))
        .then(() => setSyncStatus({ state: 'synced', message: null }))
        .catch((err: unknown) => setSyncStatus({ state: 'error', message: toErrorMessage(err) }))
      return
    }

    clearHandHistory()
  }, [enqueueCloud, syncStatus.state, userId])

  const retrySync = useCallback(() => setSyncVersion((version) => version + 1), [])

  return {
    state,
    legal,
    humanTurn,
    history,
    error,
    syncStatus,
    act,
    nextHand,
    clearHistory,
    retrySync,
  }
}

function commitState(session: PokerSession, nextState: GameState): PokerSession {
  if (nextState.street !== 'complete' || !nextState.result) {
    return { ...session, state: nextState }
  }

  const record = buildHandRecord(nextState)
  if (!record) return { ...session, state: nextState }
  if (session.history.some((hand) => hand.id === record.id)) {
    return { ...session, state: nextState }
  }

  return {
    state: nextState,
    history: [record, ...session.history].slice(0, MAX_HISTORY_HANDS),
  }
}

function toErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message
  return 'Cloud sync failed. Your data is still saved in this browser.'
}
