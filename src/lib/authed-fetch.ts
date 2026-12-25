import { supabase } from '@/lib/supabase';

/**
 * fetch() for our own API routes that need a signed-in team member. Adds the
 * current session's token; without a session the request still goes out and
 * the route answers 401.
 */
export async function authedFetch(input: string, init: RequestInit = {}): Promise<Response> {
  let token: string | undefined;
  try {
    const { data } = await supabase.auth.getSession();
    token = data?.session?.access_token;
  } catch {
    // No session available: let the route decide.
  }
  if (!token) return fetch(input, init);
  return fetch(input, {
    ...init,
    headers: { ...(init.headers as Record<string, string> | undefined), Authorization: `Bearer ${token}` },
  });
}
