import { createClient } from '@supabase/supabase-js';
import { tokenClaims } from '@/lib/two-factor';

/**
 * Creates a Supabase admin client using the service role key.
 * This bypasses RLS and can query across all companies.
 * Only use in server-side API routes.
 */
export function getAdminClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !supabaseServiceKey) {
    throw new Error('Missing Supabase environment variables for admin client');
  }

  return createClient(supabaseUrl, supabaseServiceKey);
}

/**
 * Checks if an email is a platform admin.
 * First checks the PLATFORM_ADMIN_EMAILS env var (comma-separated),
 * then falls back to the platform_admins database table.
 */
export async function isPlatformAdmin(email: string): Promise<boolean> {
  // Quick check: env var list (for bootstrapping before DB is set up)
  // Check both server-side and public env vars
  const envAdmins = process.env.PLATFORM_ADMIN_EMAILS || process.env.NEXT_PUBLIC_PLATFORM_ADMIN_EMAILS || '';
  if (envAdmins) {
    const adminEmails = envAdmins.split(',').map((e) => e.trim().toLowerCase());
    if (adminEmails.includes(email.toLowerCase())) {
      return true;
    }
  }

  // Database check
  try {
    const admin = getAdminClient();
    const { data, error } = await admin
      .from('platform_admins')
      .select('id')
      .eq('email', email.toLowerCase())
      .single();

    if (error || !data) return false;
    return true;
  } catch {
    return false;
  }
}

/**
 * Is the caller a platform admin, and has this session passed the
 * authenticator code? Supabase puts that in the token as `aal2`.
 * Only /api/admin/verify should use this: it is how the admin area knows to
 * ask for the code. Everything else goes through verifyPlatformAdmin.
 */
export async function checkPlatformAdmin(
  request: Request
): Promise<{ email: string; userId: string; secondStep: boolean } | null> {
  const authHeader = request.headers.get('authorization');
  if (!authHeader?.startsWith('Bearer ')) return null;

  const token = authHeader.replace('Bearer ', '');

  try {
    const admin = getAdminClient();
    const { data: { user }, error } = await admin.auth.getUser(token);

    if (error || !user?.email) return null;

    const isAdmin = await isPlatformAdmin(user.email);
    if (!isAdmin) return null;

    return { email: user.email, userId: user.id, secondStep: tokenClaims(token).aal === 'aal2' };
  } catch {
    return null;
  }
}

/**
 * The platform admin making this request, or null when they are not one or
 * have not entered their authenticator code.
 */
export async function verifyPlatformAdmin(request: Request): Promise<{ email: string; userId: string } | null> {
  const admin = await checkPlatformAdmin(request);
  return admin?.secondStep ? { email: admin.email, userId: admin.userId } : null;
}
