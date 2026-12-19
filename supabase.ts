import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim()
const supabaseKey = (
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ??
  import.meta.env.VITE_SUPABASE_ANON_KEY
)?.trim()

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseKey)

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl!, supabaseKey!, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null

export function requireSupabase() {
  if (!supabase) {
    throw new Error('Supabase sozlanmagan. .env.local fayliga loyiha URL va publishable/anon kalitini kiriting.')
  }
  return supabase
}

export function normalizeUsername(username: string) {
  const normalized = username.trim().toLowerCase()
  if (!/^[a-z0-9._-]{3,30}$/.test(normalized)) {
    throw new Error('Foydalanuvchi nomi 3–30 belgidan iborat bo‘lsin: lotin harflari, raqam, nuqta, _ yoki -.')
  }
  return normalized
}
