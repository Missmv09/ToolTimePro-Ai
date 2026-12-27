import { NextResponse } from 'next/server'
import { requireUser } from '@/lib/request-user'
import { sendTwoFactorCode } from '@/lib/two-factor'

export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  try {
    const auth = await requireUser(request)
    if (auth.error) return auth.error
    const { db, user } = auth

    const { data: account } = await db
      .from('users')
      .select('two_fa_enabled, two_fa_phone')
      .eq('id', user.id)
      .maybeSingle()

    if (!account?.two_fa_enabled || !account.two_fa_phone) {
      return NextResponse.json({ error: '2FA not configured' }, { status: 400 })
    }

    const failure = await sendTwoFactorCode(db, user.id, account.two_fa_phone)
    if (failure) return NextResponse.json({ error: failure.error }, { status: failure.status })

    return NextResponse.json({ sent: true, phoneLast4: account.two_fa_phone.slice(-4) })
  } catch (err) {
    console.error('2FA send-code error:', err)
    return NextResponse.json({ error: 'Failed to send code' }, { status: 500 })
  }
}
