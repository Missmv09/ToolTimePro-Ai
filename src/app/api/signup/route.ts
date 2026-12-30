import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { sendSignupConfirmationEmail } from '@/lib/email';
import { cleanSignupAttribution } from '@/lib/signup-attribution';

export const dynamic = 'force-dynamic';

function getSupabaseAdmin() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !supabaseServiceKey) {
    throw new Error('Supabase environment variables not configured');
  }

  return createClient(supabaseUrl, supabaseServiceKey);
}

export async function POST(request: Request) {
  try {
    const { email, fullName, companyName, attribution } = await request.json();

    if (!email || !fullName || !companyName) {
      return NextResponse.json(
        { error: 'Missing required fields: email, fullName, companyName' },
        { status: 400 }
      );
    }

    const supabaseAdmin = getSupabaseAdmin();
    const tempPassword = crypto.randomUUID() + 'Aa1!';

    // Step 0: Proactively check for an existing auth user with this email.
    // A previous failed signup may have left an orphaned auth user (auth row
    // exists but no matching users/companies rows). We must clean these up
    // before calling createUser, because Supabase will reject duplicates.
    const { data: listData } = await supabaseAdmin.auth.admin.listUsers();
    const existingAuthUser = listData?.users?.find(
      (u) => u.email?.toLowerCase() === email.toLowerCase()
    );

    if (existingAuthUser) {
      // Check if this auth user has confirmed their email — that means they
      // completed the full signup flow (account + email verified).  If NOT
      // confirmed, the previous attempt never finished (e.g. email send
      // failed) and we should clean up and let them retry.
      const emailConfirmed = !!existingAuthUser.email_confirmed_at;

      if (emailConfirmed) {
        // Genuine duplicate — they completed signup successfully before
        return NextResponse.json(
          { error: 'An account with this email already exists. Please sign in instead.' },
          { status: 409 }
        );
      }

      // Unconfirmed auth user — clean up the stale auth user, profile, and
      // company rows so we can start fresh.
      console.log(`Cleaning up unconfirmed auth user for ${email}`);
      await supabaseAdmin.auth.admin.deleteUser(existingAuthUser.id);
      await supabaseAdmin.from('users').delete().eq('id', existingAuthUser.id);
      await supabaseAdmin
        .from('companies')
        .delete()
        .ilike('email', email);
    }

    // Also clean up any orphaned company row even if there was no auth user
    // (edge case: auth user was already cleaned up but company row remains).
    if (!existingAuthUser) {
      await supabaseAdmin
        .from('companies')
        .delete()
        .ilike('email', email);
    }

    // Step 1: Create auth user via admin API — this does NOT send a default
    // Supabase confirmation email, so the user only receives our branded email.
    const { data: userData, error: createError } =
      await supabaseAdmin.auth.admin.createUser({
        email,
        password: tempPassword,
        email_confirm: false,
        user_metadata: {
          full_name: fullName,
          needs_password: true,
        },
        app_metadata: {
          needs_password: true,
        },
      });

    if (createError || !userData?.user) {
      console.error('Error creating user:', createError);
      return NextResponse.json(
        { error: createError?.message || 'Failed to create user' },
        { status: 500 }
      );
    }

    // Step 2: Create company + user profile atomically via database function.
    const { error: setupError } = await supabaseAdmin.rpc('handle_new_signup', {
      p_user_id: userData.user.id,
      p_email: email,
      p_full_name: fullName,
      p_company_name: companyName,
    });

    if (setupError) {
      console.error('Error setting up account:', setupError);
      // Clean up the auth user since company setup failed
      await supabaseAdmin.auth.admin.deleteUser(userData.user.id);
      return NextResponse.json(
        { error: `Account setup failed: ${setupError.message}` },
        { status: 500 }
      );
    }

    // Step 2b: Record how they arrived. Never fails the signup: an account
    // without a source is a reporting gap, an account that wasn't created is a
    // lost customer.
    const signupAttribution = cleanSignupAttribution(attribution, new Date().toISOString());
    if (signupAttribution) {
      const { data: profile, error: profileError } = await supabaseAdmin
        .from('users')
        .select('company_id')
        .eq('id', userData.user.id)
        .maybeSingle();
      if (profileError || !profile?.company_id) {
        console.error('Signup attribution skipped, no company found:', profileError?.message);
      } else {
        const { error: attributionError } = await supabaseAdmin
          .from('companies')
          .update({ signup_attribution: signupAttribution })
          .eq('id', profile.company_id)
          .is('signup_attribution', null);
        if (attributionError) {
          console.error('Error saving signup attribution:', attributionError.message);
        }
      }
    }

    // Step 3: Generate a confirmation link and send the branded email.
    const baseUrl =
      process.env.NEXT_PUBLIC_APP_URL ||
      request.headers.get('origin') ||
      'https://taskiguana.com';

    const { data: linkData, error: linkError } =
      await supabaseAdmin.auth.admin.generateLink({
        type: 'magiclink',
        email,
        options: {
          redirectTo: `${baseUrl}/auth/callback`,
        },
      });

    if (linkError || !linkData?.properties?.hashed_token) {
      console.error('Error generating confirmation link:', linkError);
      return NextResponse.json(
        { error: 'Account created but failed to generate confirmation link' },
        { status: 500 }
      );
    }

    // Re-affirm the needs_password flag after generateLink, because
    // generateLink({ type: 'magiclink' }) confirms the email as a side-effect
    // and may clear user_metadata in the process.
    await supabaseAdmin.auth.admin.updateUserById(userData.user.id, {
      user_metadata: { full_name: fullName, needs_password: true },
      app_metadata: { needs_password: true },
    });

    // Step 4: Send the branded confirmation email via Resend.
    // IMPORTANT: We use a direct URL with token_hash instead of the Supabase
    // action_link.  The action_link goes through Supabase's /auth/v1/verify
    // endpoint which redirects back with a PKCE `code` param.  Since the link
    // was generated server-side, the user's browser has no PKCE code_verifier,
    // so exchangeCodeForSession() would fail.  By passing the token_hash
    // directly, the callback page uses verifyOtp() which doesn't need PKCE.
    const confirmationUrl = `${baseUrl}/auth/callback?token_hash=${linkData.properties.hashed_token}&type=magiclink`;

    try {
      await sendSignupConfirmationEmail({
        to: email,
        name: fullName,
        companyName,
        confirmationUrl,
      });
    } catch (emailErr) {
      // Email failed — clean up the account so the user can retry
      console.error('Failed to send confirmation email, rolling back account:', emailErr);
      await supabaseAdmin.auth.admin.deleteUser(userData.user.id);
      const emailMessage = emailErr instanceof Error ? emailErr.message : 'Failed to send email';
      return NextResponse.json({ error: emailMessage }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      userId: userData.user.id,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    console.error('Signup API error:', message);
    const userMessage = message.includes('environment variables')
      ? 'Authentication service is temporarily unavailable. Please try again later or contact support.'
      : message;
    return NextResponse.json({ error: userMessage }, { status: 500 });
  }
}
