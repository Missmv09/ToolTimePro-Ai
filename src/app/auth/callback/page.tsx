'use client'

import { Suspense, useEffect, useState, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import { useTranslations } from 'next-intl'
import { registerSession } from '@/hooks/useSessionGuard'
import { startSecondStep } from '@/lib/second-step'
import TwoFactorStep from '@/components/auth/TwoFactorStep'

function AuthCallbackContent() {
  const router = useRouter()
  const [status, setStatus] = useState<'confirming' | 'redirecting' | 'code' | 'error'>('confirming')
  const [errorMessage, setErrorMessage] = useState('')
  const handled = useRef(false)
  const [codePhone, setCodePhone] = useState('')
  // Resolves once the text code has been entered
  const codeEntered = useRef<() => void>(() => {})
  const t = useTranslations('auth.login')
  const translate = useRef(t)
  translate.current = t

  // Single sequential flow — no race conditions, no competing useEffects,
  // no reliance on client-side JWT metadata (which Supabase may clear).
  // Every decision uses server-side checks only.
  useEffect(() => {
    if (handled.current) return
    handled.current = true

    const handleCallback = async () => {
      try {
        const url = new URL(window.location.href)
        const code = url.searchParams.get('code')
        const tokenHash = url.searchParams.get('token_hash')
        const type = url.searchParams.get('type')

        // Step 1: Exchange the auth code / token for a Supabase session.
        // Prefer token_hash (direct OTP verification, no PKCE needed) over
        // code (PKCE exchange that requires a code_verifier in localStorage).
        let exchangeError: string | null = null
        if (tokenHash && type) {
          const { error } = await supabase.auth.verifyOtp({
            token_hash: tokenHash,
            type: type as 'signup' | 'magiclink' | 'recovery' | 'email',
          })
          if (error) {
            console.error('Error verifying OTP:', error)
            exchangeError = error.message
          }
        } else if (code) {
          const { error } = await supabase.auth.exchangeCodeForSession(code)
          if (error) {
            console.error('Error exchanging code for session:', error)
            exchangeError = error.message
          }
        }

        // Step 2: Wait for the session to appear.
        let session = null
        for (let i = 0; i < 20; i++) {
          const { data } = await supabase.auth.getSession()
          if (data.session) {
            session = data.session
            break
          }
          await new Promise((r) => setTimeout(r, 250))
        }

        if (!session?.access_token) {
          // Show a user-friendly error instead of silently redirecting to login
          const reason = exchangeError || 'Your verification link may have expired.'
          setErrorMessage(reason)
          setStatus('error')
          return
        }

        // Register this as the active session (single-session enforcement)
        await registerSession()

        // Google and email links owe the text code just like a password does
        const step = await startSecondStep()
        if (step.status === 'code') {
          setCodePhone(step.phoneLast4)
          setStatus('code')
          await new Promise<void>((resolve) => { codeEntered.current = resolve })
        } else if (step.status !== 'done') {
          const messages = {
            account_inactive: 'accountInactive',
            verify_error: 'verifyError',
            sms_error: 'smsError',
          } as const
          setErrorMessage(translate.current(messages[step.status]))
          setStatus('error')
          return
        }

        // Step 3: Server-side password check — reads app_metadata directly
        // from the database via admin API.  This is the ONLY reliable check;
        // the client-side JWT may not contain our needs_password flag.
        //
        // WITH RETRIES and FAIL-CLOSED. The auth API can be cold right after a
        // deploy, and a single transient failure here used to fall straight
        // through into the app — leaving a brand-new user with a temp password
        // they never set, and locked out on their next login. So retry, and
        // only skip the set-password step when the server POSITIVELY confirms a
        // password is already set. On "needs password" OR any uncertainty, send
        // them to /auth/set-password rather than into the dashboard.
        setStatus('redirecting')
        let confirmedHasPassword = false
        for (let attempt = 0; attempt < 3; attempt++) {
          try {
            const res = await fetch('/api/auth/check-needs-password', {
              headers: { Authorization: `Bearer ${session.access_token}` },
            })
            if (res.ok) {
              const { needsPassword } = await res.json()
              if (needsPassword) {
                router.replace('/auth/set-password')
                return
              }
              confirmedHasPassword = true
              break
            }
          } catch {
            // transient (cold function / network) — fall through to retry
          }
          await new Promise((r) => setTimeout(r, 400 * (attempt + 1)))
        }
        if (!confirmedHasPassword) {
          // Never confirmed a password is set — fail closed to set-password
          // instead of dropping the user into the app without one.
          router.replace('/auth/set-password')
          return
        }

        // Step 4: Check onboarding status directly from the database.
        const { data: userData } = await supabase.auth.getUser()
        const userId = userData?.user?.id
        if (userId) {
          const { data: userRow } = await supabase
            .from('users')
            .select('company_id, role')
            .eq('id', userId)
            .single()

          // OAuth users (Google sign-in) won't have a users/companies row yet.
          // Provision them now so onboarding has a company to work with.
          if (!userRow) {
            const meta = userData.user?.user_metadata || {}
            const fullName = meta.full_name || meta.name || meta.email?.split('@')[0] || 'User'
            const email = userData.user?.email || ''
            const companyName = `${fullName}'s Company`

            await supabase.rpc('handle_new_signup', {
              p_user_id: userId,
              p_email: email,
              p_full_name: fullName,
              p_company_name: companyName,
            })

            router.replace('/onboarding')
            return
          }

          if (userRow?.role === 'worker') {
            router.replace('/worker')
            return
          }

          if (userRow?.company_id) {
            const { data: comp } = await supabase
              .from('companies')
              .select('onboarding_completed')
              .eq('id', userRow.company_id)
              .single()
            if (comp?.onboarding_completed) {
              router.replace('/dashboard')
            } else {
              router.replace('/onboarding')
            }
            return
          }
        }

        router.replace('/onboarding')
      } catch (err) {
        console.error('Auth callback error:', err)
        setErrorMessage('Something went wrong verifying your account.')
        setStatus('error')
      }
    }

    handleCallback()
  }, [router])

  if (status === 'code') {
    return (
      <TwoFactorStep
        phoneLast4={codePhone}
        onVerified={() => codeEntered.current()}
        onCancel={() => router.replace('/auth/login')}
      />
    )
  }

  if (status === 'error') {
    return (
      <div className="text-center max-w-md">
        <div className="w-12 h-12 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-6">
          <svg className="w-6 h-6 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          </svg>
        </div>
        <h2 className="text-xl font-semibold text-gray-900 mb-2">Verification Failed</h2>
        <p className="text-gray-500 mb-6">{errorMessage || 'Your link may have expired or already been used.'}</p>
        <div className="space-y-3">
          <a href="/auth/signup" className="block w-full px-4 py-2 bg-[#1FE3C4] text-[#0A0C11] font-bold rounded-lg hover:bg-[#e6991a] transition-colors">
            Sign Up Again
          </a>
          <a href="/auth/login" className="block w-full px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-colors">
            Go to Login
          </a>
        </div>
      </div>
    )
  }

  return (
    <div className="text-center">
      <div className="w-12 h-12 border-4 border-[#1FE3C4]/30 border-t-[#1FE3C4] rounded-full animate-spin mx-auto mb-6" />
      {status === 'confirming' ? (
        <>
          <h2 className="text-xl font-semibold text-gray-900 mb-2">Confirming your email...</h2>
          <p className="text-gray-500">Just a moment while we verify your account.</p>
        </>
      ) : (
        <>
          <h2 className="text-xl font-semibold text-gray-900 mb-2">Email confirmed!</h2>
          <p className="text-gray-500">Setting up your account...</p>
        </>
      )}
    </div>
  )
}

export default function AuthCallbackPage() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50">
      <Suspense fallback={
        <div className="text-center">
          <div className="w-12 h-12 border-4 border-[#1FE3C4]/30 border-t-[#1FE3C4] rounded-full animate-spin mx-auto mb-6" />
          <h2 className="text-xl font-semibold text-gray-900 mb-2">Confirming your email...</h2>
          <p className="text-gray-500">Just a moment while we verify your account.</p>
        </div>
      }>
        <AuthCallbackContent />
      </Suspense>
    </div>
  )
}
