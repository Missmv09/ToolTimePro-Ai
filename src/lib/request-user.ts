import { NextResponse } from 'next/server'
import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js'

type Signed = { db: SupabaseClient; user: User; token: string; error?: undefined }

/** The signed-in user and a service-role client, or the response to return. */
export async function requireUser(request: Request): Promise<Signed | { error: NextResponse }> {
  const token = request.headers.get('authorization')?.replace('Bearer ', '')
  if (!token) return { error: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) return { error: NextResponse.json({ error: 'Server config error' }, { status: 500 }) }

  const db = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } })
  const { data: { user }, error } = await db.auth.getUser(token)
  if (error || !user) return { error: NextResponse.json({ error: 'Invalid token' }, { status: 401 }) }
  return { db, user, token }
}
