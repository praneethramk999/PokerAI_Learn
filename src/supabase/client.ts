import { createClient } from '@supabase/supabase-js'
import type { SupabaseClient } from '@supabase/supabase-js'
import { getSupabaseConfig } from './config'
import type { Database } from './database'

function createSupabaseClient(): SupabaseClient<Database> | null {
  const config = getSupabaseConfig()
  if (!config) return null

  try {
    return createClient<Database>(config.url, config.anonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  } catch {
    return null
  }
}

export const supabase = createSupabaseClient()
export const isSupabaseConfigured = supabase !== null
