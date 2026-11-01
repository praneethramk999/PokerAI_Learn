import type { SupabaseClient } from '@supabase/supabase-js'
import { createEmptyProgress } from '../training/scoring'
import { parseTrainingProgress } from '../training/storage'
import type { TrainingProgress } from '../training'
import type { Database } from '../supabase/database'
import { mergeTrainingProgress } from './merge'

const TRAINING_TABLE = 'training_progress'

export async function fetchTrainingProgressFromCloud(
  client: SupabaseClient<Database>,
  userId: string,
): Promise<TrainingProgress | null> {
  const { data, error } = await client
    .from(TRAINING_TABLE)
    .select('progress')
    .eq('user_id', userId)
    .maybeSingle()

  if (error) throw new Error(error.message)
  return data ? parseTrainingProgress(data.progress) : null
}

export async function saveTrainingProgressToCloud(
  client: SupabaseClient<Database>,
  userId: string,
  progress: TrainingProgress,
): Promise<void> {
  const { error } = await client.from(TRAINING_TABLE).upsert(
    {
      user_id: userId,
      progress,
      client_updated_at: progress.updatedAt,
    },
    { onConflict: 'user_id' },
  )

  if (error) throw new Error(error.message)
}

export async function syncTrainingProgress(
  client: SupabaseClient<Database>,
  userId: string,
  localProgress: TrainingProgress,
): Promise<TrainingProgress> {
  const cloudProgress = (await fetchTrainingProgressFromCloud(client, userId)) ?? createEmptyProgress()
  const merged = mergeTrainingProgress(localProgress, cloudProgress)
  await saveTrainingProgressToCloud(client, userId, merged)
  return merged
}

export async function clearTrainingProgressFromCloud(
  client: SupabaseClient<Database>,
  userId: string,
): Promise<void> {
  const { error } = await client.from(TRAINING_TABLE).delete().eq('user_id', userId)
  if (error) throw new Error(error.message)
}
