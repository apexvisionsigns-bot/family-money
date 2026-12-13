import { createClient } from '@supabase/supabase-js'

// The placeholders only keep the build from crashing if the env variables are missing;
// the real values come from the Vercel Environment Variables.
export const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://placeholder.supabase.co',
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'placeholder-anon-key'
)
