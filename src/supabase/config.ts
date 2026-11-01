export interface SupabaseConfig {
  url: string
  anonKey: string
}

export interface SupabaseEnv {
  VITE_SUPABASE_URL?: string
  VITE_SUPABASE_ANON_KEY?: string
}

export const SUPABASE_CONFIG_ERROR =
  'Cloud accounts are not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to your environment.'

export function getSupabaseConfig(env: SupabaseEnv = import.meta.env): SupabaseConfig | null {
  const url = env.VITE_SUPABASE_URL?.trim()
  const anonKey = env.VITE_SUPABASE_ANON_KEY?.trim()
  if (!url || !anonKey || !isHttpUrl(url)) return null
  return { url, anonKey }
}

function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' || url.protocol === 'http:'
  } catch {
    return false
  }
}
