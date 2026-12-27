import { NextResponse } from 'next/server'
import { requireUser } from '@/lib/request-user'
import { markSessionVerified } from '@/lib/two-factor'

export const dynamic = 'force-dynamic'

/**
 * POST - Called right after every sign-in (owner, worker, Google). Says whether
 * the account is active and whether this device still owes a text code.
 */
export async function POST(request: Request) {
  try {
    const auth = await requireUser(request)
    if (auth.error) return auth.error
    const { db, user, token } = auth

    // No row is normal for a brand-new Google user or a platform admin.
    const { data: account, error: accountError } = await db
      .from('users')
      .select('is_active, two_fa_enabled')
      .eq('id', user.id)
      .maybeSingle()
    if (accountError) throw accountError

    if (account?.is_active === false) {
      return NextResponse.json({ error: 'account_inactive' }, { status: 403 })
    }

    if (account?.two_fa_enabled) {
      const { deviceToken } = await request.json()
      const { data: device } = deviceToken
        ? await db
            .from('trusted_devices')
            .select('id')
            .eq('user_id', user.id)
            .eq('device_token', deviceToken)
            .maybeSingle()
        : { data: null }

      if (!device) return NextResponse.json({ required: true, trusted: false })

      await db.from('trusted_devices').update({ last_used_at: new Date().toISOString() }).eq('id', device.id)
      if (!(await markSessionVerified(db, user.id, token))) {
        return NextResponse.json({ error: 'Device check failed' }, { status: 500 })
      }
    }

    // Clears "Pending Activation" on the team page
    await db.from('users').update({ last_login_at: new Date().toISOString() }).eq('id', user.id)
    return NextResponse.json({ required: !!account?.two_fa_enabled, trusted: !!account?.two_fa_enabled })
  } catch (err) {
    console.error('2FA check-device error:', err)
    // Fail closed — require 2FA if check fails to prevent bypass
    return NextResponse.json({ error: 'Device check failed' }, { status: 500 })
  }
}
