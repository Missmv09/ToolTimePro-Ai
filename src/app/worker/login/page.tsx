'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import { useTranslations } from 'next-intl'
import Link from 'next/link'
import LanguageSwitcher from '@/components/LanguageSwitcher'
import TwoFactorStep from '@/components/auth/TwoFactorStep'
import { needsNewPassword, startSecondStep } from '@/lib/second-step'

export default function WorkerLoginPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  // Last digits of the phone a text code went to, once one is owed
  const [codePhone, setCodePhone] = useState<string | null>(null)
  const router = useRouter()
  const t = useTranslations('worker.login')

  // Workers and admins/owners can access worker app.
  // No router.refresh() after the push: see src/app/auth/login/page.tsx —
  // a refresh racing a push crashes React's commit with removeChild and
  // shows the error boundary instead of the timeclock.
  const enterApp = async () => {
    router.push((await needsNewPassword()) ? '/auth/set-password' : '/worker/timeclock')
  }

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError(null)

    try {
      const { data, error: authError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      })

      if (authError) {
        setError(authError.message.toLowerCase().includes('banned') ? t('accountInactive') : authError.message)
        setLoading(false)
        return
      }

      const step = await startSecondStep()
      if (step.status === 'code') {
        setCodePhone(step.phoneLast4)
        setLoading(false)
        return
      }
      if (step.status !== 'done') {
        const messages = {
          account_inactive: 'accountInactive',
          verify_error: 'verifyError',
          sms_error: 'smsError',
        } as const
        setError(t(messages[step.status]))
        setLoading(false)
        return
      }

      // Verify user exists in database
      const { data: userData } = await supabase
        .from('users')
        .select('role, company_id, full_name')
        .eq('id', data.user?.id)
        .single()

      if (!userData) {
        setError(t('accountNotFound'))
        await supabase.auth.signOut()
        setLoading(false)
        return
      }

      await enterApp()
    } catch (err) {
      const message = err instanceof Error ? err.message : 'An unexpected error occurred'
      if (message === 'Failed to fetch') {
        setError(t('connectionError'))
      } else {
        setError(message)
      }
      setLoading(false)
    }
  }

  if (codePhone !== null) {
    return <TwoFactorStep phoneLast4={codePhone} onVerified={enterApp} onCancel={() => setCodePhone(null)} />
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-blue-600 to-blue-800 flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-sm">
        {/* Logo */}
        <div className="text-center mb-8">
          <h1 className="text-3xl font-bold text-white">{t('title')}</h1>
          <p className="text-blue-200 mt-2">{t('subtitle')}</p>
        </div>

        {/* Language Switcher */}
        <div className="flex justify-center mb-4">
          <LanguageSwitcher />
        </div>

        {/* Login Card */}
        <div className="bg-white rounded-2xl shadow-xl p-6">
          <h2 className="text-xl font-semibold text-gray-900 text-center mb-6">
            {t('signIn')}
          </h2>

          <form onSubmit={handleLogin} className="space-y-4">
            {error && (
              <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">
                {error}
              </div>
            )}

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                {t('email')}
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-lg"
                placeholder={t('emailPlaceholder')}
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                {t('password')}
              </label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-lg"
                placeholder="••••••••"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-4 bg-blue-600 text-white text-lg font-semibold rounded-xl hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {loading ? t('signingIn') : t('signIn')}
            </button>

            <p className="text-center">
              <Link href="/auth/forgot-password" className="text-sm text-blue-600 hover:text-blue-700">
                {t('forgotPassword')}
              </Link>
            </p>
          </form>
        </div>

        <p className="text-center text-blue-200 text-sm mt-6">
          {t('needAccount')}
        </p>
      </div>
    </div>
  )
}
