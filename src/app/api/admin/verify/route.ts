import { NextResponse } from 'next/server';
import { checkPlatformAdmin } from '@/lib/platform-admin';

export const dynamic = 'force-dynamic';

/**
 * GET /api/admin/verify
 * Whether the current user is a platform admin, and whether they still owe
 * their authenticator code (secondStep: false).
 */
export async function GET(request: Request) {
  try {
    const admin = await checkPlatformAdmin(request);

    if (!admin) {
      return NextResponse.json({ isAdmin: false }, { status: 403 });
    }

    return NextResponse.json({ isAdmin: true, email: admin.email, secondStep: admin.secondStep });
  } catch (error) {
    console.error('Admin verify error:', error);
    return NextResponse.json({ error: 'Failed to verify admin status' }, { status: 500 });
  }
}
