import { NextResponse } from 'next/server'
import crypto from 'crypto'
import { requireUser } from '@/lib/request-user'
import { checkTwoFactorCode, markSessionVerified } from '@/lib/two-factor'

export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  try {
    const auth = await requireUser(request)
    if (auth.error) return auth.error
    const { db, user, token } = auth
    const { code, trustDevice, deviceLabel } = await request.json()

    const { data: account } = await db
      .from('users')
      .select('two_fa_enabled, two_fa_phone')
      .eq('id', user.id)
      .maybeSingle()
    if (!account?.two_fa_enabled || !account.two_fa_phone) {
      return NextResponse.json({ error: '2FA not configured' }, { status: 400 })
    }

    const failure = await checkTwoFactorCode(db, user.id, account.two_fa_phone, code)
    if (failure) return NextResponse.json({ error: failure.error }, { status: failure.status })

    if (!(await markSessionVerified(db, user.id, token))) {
      return NextResponse.json({ error: 'Verification failed' }, { status: 500 })
    }
    await db.from('users').update({ last_login_at: new Date().toISOString() }).eq('id', user.id)

    let deviceToken: string | undefined
    if (trustDevice) {
      deviceToken = crypto.randomUUID()
      const { error: deviceError } = await db.from('trusted_devices').insert({
        user_id: user.id,
        device_token: deviceToken,
        device_label: deviceLabel || 'Unknown device',
      })
      // Don't fail the verification over this
      if (deviceError) console.error('Failed to save trusted device:', deviceError)
    }

    return NextResponse.json({ verified: true, deviceToken })
  } catch (err) {
    console.error('2FA verify-code error:', err)
    return NextResponse.json({ error: 'Verification failed' }, { status: 500 })
  }
}
