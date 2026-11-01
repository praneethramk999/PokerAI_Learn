import type { SupabaseClient } from '@supabase/supabase-js'
import { MAX_HISTORY_HANDS } from '../history'
import type { HandRecord } from '../history'
import { isHandRecord } from '../history/validation'
import type { Database } from '../supabase/database'
import { mergeHandHistory } from './merge'

const HANDS_TABLE = 'hand_history'

export async function fetchHandHistoryFromCloud(
  client: SupabaseClient<Database>,
  userId: string,
): Promise<HandRecord[]> {
  const { data, error } = await client
    .from(HANDS_TABLE)
    .select('record')
    .eq('user_id', userId)
    .order('completed_at', { ascending: false })
    .limit(MAX_HISTORY_HANDS)

  if (error) throw new Error(error.message)
  return (data ?? []).map((row) => row.record).filter(isHandRecord)
}

export async function saveHandHistoryToCloud(
  client: SupabaseClient<Database>,
  userId: string,
  hands: HandRecord[],
): Promise<void> {
  if (hands.length === 0) return

  const rows = hands.map((hand) => ({
    user_id: userId,
    hand_id: hand.id,
    record: hand,
    completed_at: hand.completedAt,
  }))

  const { error } = await client.from(HANDS_TABLE).upsert(rows, {
    onConflict: 'user_id,hand_id',
    ignoreDuplicates: true,
  })

  if (error) throw new Error(error.message)
}

export async function syncHandHistory(
  client: SupabaseClient<Database>,
  userId: string,
  localHands: HandRecord[],
): Promise<HandRecord[]> {
  const cloudHands = await fetchHandHistoryFromCloud(client, userId)
  const merged = mergeHandHistory(localHands, cloudHands)
  await saveHandHistoryToCloud(client, userId, localHands)
  return merged
}

export async function clearHandHistoryFromCloud(
  client: SupabaseClient<Database>,
  userId: string,
): Promise<void> {
  const { error } = await client.from(HANDS_TABLE).delete().eq('user_id', userId)
  if (error) throw new Error(error.message)
}
