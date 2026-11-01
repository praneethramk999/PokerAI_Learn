import type { HandRecord } from './types'
import { isHandRecord } from './validation'

export const HISTORY_STORAGE_KEY = 'pokerai.hand-history.v1'
export const MAX_HISTORY_HANDS = 100

export interface StorageLike {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

export function getDefaultStorage(): StorageLike | null {
  try {
    if (typeof globalThis === 'undefined') return null
    const storage = (globalThis as { localStorage?: StorageLike }).localStorage
    return storage ?? null
  } catch {
    return null
  }
}

export function loadHandHistory(
  storage: StorageLike | null = getDefaultStorage(),
  key: string = HISTORY_STORAGE_KEY,
): HandRecord[] {
  if (!storage) return []
  try {
    const raw = storage.getItem(key)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter(isHandRecord).slice(0, MAX_HISTORY_HANDS)
  } catch {
    return []
  }
}

export function saveHandHistory(
  hands: HandRecord[],
  storage: StorageLike | null = getDefaultStorage(),
  key: string = HISTORY_STORAGE_KEY,
): void {
  if (!storage) return
  try {
    storage.setItem(key, JSON.stringify(hands.slice(0, MAX_HISTORY_HANDS)))
  } catch {
    return
  }
}

export function clearHandHistory(
  storage: StorageLike | null = getDefaultStorage(),
  key: string = HISTORY_STORAGE_KEY,
): void {
  if (!storage) return
  try {
    storage.removeItem(key)
  } catch {
    return
  }
}
