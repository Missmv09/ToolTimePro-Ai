'use client'

import { Suspense, useState, useCallback } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { useAuth } from '@/contexts/AuthContext'
import { supabase } from '@/lib/supabase'
import { registerSession } from '@/hooks/useSessionGuard'
import { needsNewPassword, startSecondStep } from '@/lib/second-step'
import TwoFactorStep from '@/components/auth/TwoFactorStep'
import { useTranslations } from 'next-intl'
import LanguageSwitcher from '@/components/LanguageSwitcher'

function LoginContent() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  // Last digits of the phone a text code went to, once one is owed
  const [codePhone, setCodePhone] = useState<string | null>(null)

  const router = useRouter()
  const searchParams = useSearchParams()
  const [googleLoading, setGoogleLoading] = useState(false)
  const { authError, signIn, signInWithGoogle, isConfigured } = useAuth()
  const t = useTranslations('auth.login')

  // Check if user was kicked due to another login
  const sessionReplaced = searchParams.get('reason') === 'session_replaced'

  // Display either local error or auth context error
  const displayError = error || authError

  // Navigate to the correct destination after login
  const navigateAfterLogin = useCallback(async () => {
    // Determine the correct destination after login:
    //   needs_password -> /auth/set-password
    //   onboarding not done -> /onboarding
    //   otherwise -> /dashboard
    if (await needsNewPassword()) {
      router.push('/auth/set-password')
      return
    }

    // Check user role and onboarding status
    try {
      const { data: { user: authUser } } = await supabase.auth.getUser()
      if (authUser?.id) {
        const { data: userRow } = await supabase
          .from('users')
          .select('company_id, role')
          .eq('id', authUser.id)
          .single()

        if (userRow?.role === 'worker') {
          router.push('/worker')
          return
        }

        if (userRow?.company_id) {
          const { data: comp } = await supabase
            .from('companies')
            .select('onboarding_completed')
            .eq('id', userRow.company_id)
            .single()
          if (comp && !comp.onboarding_completed) {
            router.push('/onboarding')
            return
          }
        }
      }
    } catch {
      // If the check fails, fall through to dashboard
    }

    const redirectTo = searchParams.get('redirect')
    // Do NOT call router.refresh() after this push. The two navigations run as
    // concurrent transitions: the refresh re-renders the root layout from the
    // server for the CURRENT url (still the login page) while the push is
    // swapping in the destination. React then tries to unmount the login page's
    // DOM from a parent the refresh has already replaced and throws
    // "NotFoundError: Failed to execute 'removeChild' on 'Node'", which lands
    // the user on the "Something went wrong on our end" error boundary until
    // they reload. Nothing server-rendered depends on the auth state here
    // (auth is client-side via AuthContext; src/proxy.ts does not gate these
    // routes), so the refresh had nothing to refresh.
    router.push(redirectTo && redirectTo.startsWith('/') ? redirectTo : '/dashboard')
  }, [router, searchParams])

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError(null)

    try {
      // Trim: a trailing space from mobile autocomplete (or a pasted value)
      // reaches Supabase verbatim and comes back as "Invalid login credentials".
      const { error } = await signIn(email.trim(), password)

      if (error) {
        const message = error.message || 'An unexpected error occurred'
        const msgLower = message.toLowerCase()
        if (msgLower.includes('failed to fetch')) {
          setError('connection_error')
        } else if (msgLower.includes('temporarily unavailable') || msgLower.includes('rate limit') || msgLower.includes('too many requests')) {
          setError('too_many_attempts')
        } else if (msgLower.includes('invalid login credentials')) {
          setError('invalid_credentials')
        } else if (msgLower.includes('banned')) {
          setError('account_inactive')
        } else if (msgLower.includes('email not confirmed')) {
          setError('email_not_confirmed')
        } else {
          setError(message)
        }
        setLoading(false)
      } else {
        // Register this browser as the single active session
        await registerSession()

        const step = await startSecondStep()
        if (step.status === 'code') {
          setCodePhone(step.phoneLast4)
          setLoading(false)
          return
        }
        if (step.status !== 'done') {
          setError(step.status)
          setLoading(false)
          return
        }

        await navigateAfterLogin()
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'An unexpected error occurred'
      const msgLower = message.toLowerCase()
      if (msgLower.includes('failed to fetch')) {
        setError('connection_error')
      } else if (msgLower.includes('temporarily unavailable') || msgLower.includes('rate limit') || msgLower.includes('too many requests')) {
        setError('too_many_attempts')
      } else {
        setError(message)
      }
      setLoading(false)
    }
  }

  // Helper to render translated error messages
  const renderError = (err: string) => {
    switch (err) {
      case 'too_many_attempts':
        return t('tooManyAttempts')
      case 'invalid_credentials':
        return (
          <>
            {t('invalidCredentials')}{' '}
            <Link href="/auth/forgot-password" className="underline font-medium text-red-800 hover:text-red-900">
              {t('invalidCredentialsLink')}
            </Link>{' '}
            {t('invalidCredentialsEnd')}
          </>
        )
      case 'email_not_confirmed':
        return (
          <>
            {t('emailNotConfirmed')}{' '}
            <Link href="/auth/signup" className="underline font-medium text-red-800 hover:text-red-900">
              {t('emailNotConfirmedLink')}
            </Link>{' '}
            {t('emailNotConfirmedEnd')}
          </>
        )
      case 'connection_error':
        return t('connectionError')
      case 'verify_error':
        return t('verifyError')
      case 'sms_error':
        return t('smsError')
      case 'account_inactive':
        return t('accountInactive')
      default:
        return err
    }
  }

  if (codePhone !== null) {
    return <TwoFactorStep phoneLast4={codePhone} onVerified={navigateAfterLogin} onCancel={() => setCodePhone(null)} />
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-md w-full space-y-8">
        <div className="flex justify-end">
          <LanguageSwitcher />
        </div>
        <div>
          <h1 className="text-3xl font-bold text-center text-gray-900">{t('title')}</h1>
          <h2 className="mt-6 text-center text-2xl font-semibold text-gray-900">
            {t('heading')}
          </h2>
        </div>

        <form className="mt-8 space-y-6" onSubmit={handleLogin}>
          {sessionReplaced && !displayError && (
            <div className="bg-amber-50 border border-amber-200 text-amber-800 px-4 py-3 rounded-lg">
              {t('sessionReplaced')}
            </div>
          )}

          {!isConfigured && (
            <div className="bg-yellow-50 border border-yellow-200 text-yellow-800 px-4 py-3 rounded-lg">
              {t('authNotConfigured')}
            </div>
          )}

          {displayError && (
            <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg">
              {renderError(displayError)}
            </div>
          )}

          <div className="space-y-4">
            <div>
              <label htmlFor="email" className="block text-sm font-medium text-gray-700">
                {t('emailLabel')}
              </label>
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-[#1FE3C4] focus:border-[#1FE3C4]"
                placeholder="you@example.com"
              />
            </div>

            <div>
              <label htmlFor="password" className="block text-sm font-medium text-gray-700">
                {t('passwordLabel')}
              </label>
              <div className="relative mt-1">
                <input
                  id="password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="block w-full px-3 py-2 pr-10 border border-gray-300 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-[#1FE3C4] focus:border-[#1FE3C4]"
                  placeholder="••••••••"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute inset-y-0 right-0 flex items-center pr-3 text-gray-400 hover:text-gray-600"
                  aria-label={showPassword ? t('hidePassword') : t('showPassword')}
                >
                  {showPassword ? (
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
                      <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
                      <line x1="1" y1="1" x2="23" y2="23" />
                    </svg>
                  ) : (
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                      <circle cx="12" cy="12" r="3" />
                    </svg>
                  )}
                </button>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between">
            <div className="text-sm">
              <Link href="/auth/forgot-password" className="text-[#1FE3C4] hover:text-[#e6991a]">
                {t('forgotPassword')}
              </Link>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full flex justify-center py-3 px-4 border border-transparent rounded-lg shadow-sm text-sm font-medium text-[#0A0C11] font-bold bg-[#1FE3C4] hover:bg-[#e6991a] focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-[#1FE3C4] disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? t('signingIn') : t('signInButton')}
          </button>
        </form>

        <div className="relative my-6">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t border-gray-300" />
          </div>
          <div className="relative flex justify-center text-sm">
            <span className="px-2 bg-gray-50 text-gray-500">{t('orContinueWith')}</span>
          </div>
        </div>

        <button
          type="button"
          disabled={googleLoading}
          onClick={async () => {
            setGoogleLoading(true)
            setError(null)
            const { error: googleError } = await signInWithGoogle()
            if (googleError) {
              setError(googleError.message)
              setGoogleLoading(false)
            }
          }}
          className="w-full flex items-center justify-center gap-3 py-3 px-4 border border-gray-300 rounded-lg shadow-sm text-sm font-medium text-gray-700 bg-white hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-[#1FE3C4] disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <svg className="w-5 h-5" viewBox="0 0 24 24">
            <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4" />
            <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
            <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
            <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
          </svg>
          {googleLoading ? t('googleSigningIn') : t('googleSignIn')}
        </button>

        <p className="mt-4 text-center text-sm text-gray-600">
          {t('noAccount')}{' '}
          <Link href="/auth/signup" className="text-[#1FE3C4] hover:text-[#e6991a] font-medium">
            {t('signUpLink')}
          </Link>
        </p>
      </div>
    </div>
  )
}

export default function LoginPage() {
  const t = useTranslations('auth.login')
  return (
    <Suspense fallback={
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <div className="w-12 h-12 border-4 border-[#1FE3C4] border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-gray-600">{t('loading')}</p>
        </div>
      </div>
    }>
      <LoginContent />
    </Suspense>
  )
}
