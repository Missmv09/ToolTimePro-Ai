import { NextResponse } from 'next/server'
import { requireUser } from '@/lib/request-user'
import { checkTwoFactorCode, markSessionVerified, sendTwoFactorCode } from '@/lib/two-factor'

export const dynamic = 'force-dynamic'

const failed = () => NextResponse.json({ error: 'Internal error' }, { status: 500 })

// GET - Get 2FA settings for the current user
export async function GET(request: Request) {
  try {
    const auth = await requireUser(request)
    if (auth.error) return auth.error

    const { data } = await auth.db
      .from('users')
      .select('two_fa_enabled, two_fa_phone')
      .eq('id', auth.user.id)
      .maybeSingle()

    return NextResponse.json({ enabled: data?.two_fa_enabled || false, phone: data?.two_fa_phone || null })
  } catch (error) {
    console.error('2FA settings error:', error)
    return failed()
  }
}

/**
 * POST - Enable 2FA in two calls. { phone } texts a code to that number;
 * { phone, code } turns it on. Proving the phone first means a typo can never
 * lock someone out.
 */
export async function POST(request: Request) {
  try {
    const auth = await requireUser(request)
    if (auth.error) return auth.error
    const { db, user, token } = auth
    const { phone, code } = await request.json()

    if (!phone || typeof phone !== 'string' || phone.replace(/\D/g, '').length < 10) {
      return NextResponse.json({ error: 'Valid phone number required' }, { status: 400 })
    }

    const { data: account } = await db.from('users').select('two_fa_enabled').eq('id', user.id).maybeSingle()
    if (!account) {
      return NextResponse.json({ error: 'This account cannot use text codes' }, { status: 400 })
    }
    if (account.two_fa_enabled) {
      return NextResponse.json({ error: 'Turn off 2FA before changing the phone number' }, { status: 409 })
    }

    const failure = code
      ? await checkTwoFactorCode(db, user.id, phone, code)
      : await sendTwoFactorCode(db, user.id, phone)
    if (failure) return NextResponse.json({ error: failure.error }, { status: failure.status })
    if (!code) return NextResponse.json({ codeSent: true })

    // First, so that turning it on cannot shut out the session doing so
    if (!(await markSessionVerified(db, user.id, token))) return failed()

    const { error } = await db
      .from('users')
      .update({ two_fa_enabled: true, two_fa_phone: phone })
      .eq('id', user.id)
    if (error) {
      console.error('Failed to enable 2FA:', error)
      return NextResponse.json({ error: 'Failed to enable 2FA' }, { status: 500 })
    }
    return NextResponse.json({ success: true, enabled: true })
  } catch (error) {
    console.error('2FA settings error:', error)
    return failed()
  }
}

// DELETE - Disable 2FA with { code } from /api/auth/2fa/send-code
export async function DELETE(request: Request) {
  try {
    const auth = await requireUser(request)
    if (auth.error) return auth.error
    const { db, user } = auth
    const { code } = await request.json().catch(() => ({ code: null }))

    const { data: account } = await db
      .from('users')
      .select('two_fa_enabled, two_fa_phone')
      .eq('id', user.id)
      .maybeSingle()
    if (!account?.two_fa_enabled) return NextResponse.json({ success: true, enabled: false })

    const failure = await checkTwoFactorCode(db, user.id, account.two_fa_phone, code)
    if (failure) return NextResponse.json({ error: failure.error }, { status: failure.status })

    const { error } = await db
      .from('users')
      .update({ two_fa_enabled: false, two_fa_phone: null })
      .eq('id', user.id)
    if (error) {
      console.error('Failed to disable 2FA:', error)
      return NextResponse.json({ error: 'Failed to disable 2FA' }, { status: 500 })
    }

    for (const table of ['trusted_devices', 'two_fa_codes', 'two_fa_sessions']) {
      await db.from(table).delete().eq('user_id', user.id)
    }
    return NextResponse.json({ success: true, enabled: false })
  } catch (error) {
    console.error('2FA settings error:', error)
    return failed()
  }
}
