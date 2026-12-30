import { supabase } from '@/lib/supabase'

/**
 * What every sign-in page does right after the password (or Google): ask the
 * server whether the account is active and owes a text code. Anything but
 * 'done' or 'code' has already been signed out again.
 */
export type SecondStep =
  | { status: 'done' }
  | { status: 'code'; phoneLast4: string }
  | { status: 'account_inactive' | 'verify_error' | 'sms_error' }

const DEVICE_COOKIE = 'ttp_2fa_device'

async function post(path: string, body?: unknown): Promise<Response> {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session?.access_token) throw new Error('No session')
  return fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
    body: JSON.stringify(body ?? {}),
  })
}

/**
 * Until the second step the database shows this session nothing, so whatever
 * AuthContext loaded at sign-in is empty. A refresh makes it load again.
 */
async function reloadAccount(): Promise<void> {
  await supabase.auth.refreshSession()
}

export async function startSecondStep(): Promise<SecondStep> {
  const refuse = async (status: 'account_inactive' | 'verify_error' | 'sms_error'): Promise<SecondStep> => {
    await supabase.auth.signOut()
    return { status }
  }

  try {
    const deviceToken = document.cookie.match(new RegExp(`${DEVICE_COOKIE}=([^;]+)`))?.[1] ?? null
    const res = await post('/api/auth/2fa/check-device', { deviceToken })
    if (res.status === 403) return refuse('account_inactive')
    if (!res.ok) return refuse('verify_error')

    const { required, trusted } = await res.json()
    if (!required) return { status: 'done' }
    if (trusted) {
      await reloadAccount()
      return { status: 'done' }
    }

    const sent = await post('/api/auth/2fa/send-code')
    if (!sent.ok) return refuse('sms_error')
    return { status: 'code', phoneLast4: (await sent.json()).phoneLast4 }
  } catch {
    // Fail closed: no answer means no entry
    return refuse('verify_error')
  }
}

export async function resendCode(): Promise<boolean> {
  return (await post('/api/auth/2fa/send-code')).ok
}

/** Returns null when the code is right, otherwise the message to show. */
export async function submitCode(code: string, trustDevice: boolean): Promise<string | null> {
  const res = await post('/api/auth/2fa/verify-code', {
    code,
    trustDevice,
    deviceLabel: navigator.userAgent.substring(0, 100),
  })
  const data = await res.json()
  if (!res.ok) return data.error || 'verification_failed'
  if (data.deviceToken) {
    document.cookie = `${DEVICE_COOKIE}=${data.deviceToken};max-age=${90 * 24 * 60 * 60};path=/;samesite=strict;secure`
  }
  await reloadAccount()
  return null
}

/** True while the account still has the password we emailed it. */
export async function needsNewPassword(): Promise<boolean> {
  try {
    const { data: { session } } = await supabase.auth.getSession()
    if (!session?.access_token) return false
    const res = await fetch('/api/auth/check-needs-password', {
      headers: { Authorization: `Bearer ${session.access_token}` },
    })
    return res.ok && (await res.json()).needsPassword === true
  } catch {
    return false
  }
}
