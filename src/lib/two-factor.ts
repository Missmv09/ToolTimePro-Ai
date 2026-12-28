import crypto from 'crypto'
import type { SupabaseClient } from '@supabase/supabase-js'

/**
 * Text-message sign-in codes. Server only: every function takes the
 * service-role client, and the caller has already verified the token.
 */

const CODE_MINUTES = 10
const WINDOW_MINUTES = 15
const MAX_CODES_PER_WINDOW = 5
const MAX_ATTEMPTS_PER_CODE = 5

type Failure = { error: string; status: number }

/** Claims of a token that `auth.getUser(token)` has ALREADY accepted. */
export function tokenClaims(token: string): { session_id?: string; aal?: string } {
  try {
    return JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'))
  } catch {
    return {}
  }
}

/**
 * Records that this session has passed the text code. The database hides the
 * account's data from any other session while text codes are on.
 */
export async function markSessionVerified(db: SupabaseClient, userId: string, token: string): Promise<boolean> {
  const sessionId = tokenClaims(token).session_id
  if (!sessionId) return false
  const { error } = await db.from('two_fa_sessions').upsert({ session_id: sessionId, user_id: userId })
  if (error) console.error('Failed to record the verified session:', error)
  return !error
}

/** Texts a new code to `phone`. Returns null when it was sent. */
export async function sendTwoFactorCode(db: SupabaseClient, userId: string, phone: string): Promise<Failure | null> {
  const since = new Date(Date.now() - WINDOW_MINUTES * 60 * 1000).toISOString()
  const { count, error: countError } = await db
    .from('two_fa_codes')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .gte('created_at', since)
  if (countError) {
    console.error('Failed to count recent 2FA codes:', countError)
    return { error: 'Failed to generate code', status: 500 }
  }
  if ((count ?? 0) >= MAX_CODES_PER_WINDOW) {
    return { error: 'Too many codes requested. Please wait 15 minutes and try again.', status: 429 }
  }

  const accountSid = process.env.TWILIO_ACCOUNT_SID
  const authToken = process.env.TWILIO_AUTH_TOKEN
  const fromNumber = process.env.TWILIO_PHONE_NUMBER
  // Prefer shared A2P campaign SID; fall back to legacy 2FA-specific SID
  const messagingServiceSid = process.env.TWILIO_MESSAGING_SERVICE_SID || process.env.TWILIO_2FA_MESSAGING_SERVICE_SID
  if (!accountSid || !authToken || (!fromNumber && !messagingServiceSid)) {
    return { error: 'SMS service not configured', status: 500 }
  }

  // Only the newest code works
  await db.from('two_fa_codes').update({ used: true }).eq('user_id', userId).eq('used', false)

  const code = crypto.randomInt(100000, 1000000).toString()
  const { error: insertError } = await db.from('two_fa_codes').insert({
    user_id: userId,
    code,
    phone,
    expires_at: new Date(Date.now() + CODE_MINUTES * 60 * 1000).toISOString(),
  })
  if (insertError) {
    console.error('Failed to store 2FA code:', insertError)
    return { error: 'Failed to generate code', status: 500 }
  }

  // Format phone to E.164
  const digits = phone.replace(/\D/g, '')
  const to = digits.length === 10 ? `+1${digits}` : `+${digits}`
  const Twilio = (await import('twilio')).default
  await Twilio(accountSid, authToken).messages.create({
    body: `Your Task Iguana verification code is: ${code}. It expires in ${CODE_MINUTES} minutes. Reply STOP to opt out, HELP for help. Msg&Data rates may apply.`,
    to,
    ...(messagingServiceSid ? { messagingServiceSid } : { from: fromNumber! }),
  })
  return null
}

/**
 * Checks a code that was texted to `phone` and uses it up. Returns null when
 * it is right. Attempts are counted on the code itself, so the limit holds
 * across server instances.
 */
export async function checkTwoFactorCode(
  db: SupabaseClient, userId: string, phone: string, code: unknown
): Promise<Failure | null> {
  if (!code || typeof code !== 'string') return { error: 'Code is required', status: 400 }

  const { data: row } = await db
    .from('two_fa_codes')
    .select('id, code, phone, attempts')
    .eq('user_id', userId)
    .eq('used', false)
    .gte('expires_at', new Date().toISOString())
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (!row || row.phone !== phone) {
    return { error: 'Code expired or invalid. Please request a new code.', status: 400 }
  }

  if (row.code !== code.trim()) {
    const attempts = row.attempts + 1
    const left = MAX_ATTEMPTS_PER_CODE - attempts
    const { error } = await db.from('two_fa_codes').update({ attempts, used: left <= 0 }).eq('id', row.id)
    if (error) return { error: 'Verification failed', status: 500 }
    return left > 0
      ? { error: `Incorrect code. ${left} attempt${left !== 1 ? 's' : ''} remaining.`, status: 400 }
      : { error: 'Too many failed attempts. Please request a new code.', status: 429 }
  }

  const { error } = await db.from('two_fa_codes').update({ used: true }).eq('id', row.id)
  return error ? { error: 'Verification failed', status: 500 } : null
}
