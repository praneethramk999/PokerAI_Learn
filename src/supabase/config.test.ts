import { describe, expect, it } from 'vitest'
import { getSupabaseConfig } from './config'

describe('supabase configuration', () => {
  it('reads and trims both Vite environment variables', () => {
    expect(
      getSupabaseConfig({
        VITE_SUPABASE_URL: ' https://example.supabase.co ',
        VITE_SUPABASE_ANON_KEY: ' public-anon-key ',
      }),
    ).toEqual({
      url: 'https://example.supabase.co',
      anonKey: 'public-anon-key',
    })
  })

  it('stays disabled when credentials are missing or incomplete', () => {
    expect(getSupabaseConfig({})).toBeNull()
    expect(getSupabaseConfig({ VITE_SUPABASE_URL: 'https://example.supabase.co' })).toBeNull()
    expect(getSupabaseConfig({ VITE_SUPABASE_ANON_KEY: 'public-anon-key' })).toBeNull()
  })

  it('rejects malformed project URLs', () => {
    expect(
      getSupabaseConfig({
        VITE_SUPABASE_URL: 'not-a-url',
        VITE_SUPABASE_ANON_KEY: 'public-anon-key',
      }),
    ).toBeNull()
  })
})
