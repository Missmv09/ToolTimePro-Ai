'use client'

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import LanguageSwitcher from '@/components/LanguageSwitcher'
import { supabase } from '@/lib/supabase'
import { resendCode, submitCode } from '@/lib/second-step'

/** The text-code screen, shown by every sign-in page once a code was sent. */
export default function TwoFactorStep({ phoneLast4, onVerified, onCancel }: {
  phoneLast4: string
  onVerified: () => void | Promise<void>
  onCancel: () => void
}) {
  const t = useTranslations('auth.login')
  const [code, setCode] = useState('')
  const [trustDevice, setTrustDevice] = useState(true)
  const [verifying, setVerifying] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault()
    setVerifying(true)
    setError(null)
    try {
      const failure = await submitCode(code, trustDevice)
      if (failure) {
        setError(failure === 'verification_failed' ? t('twoFa.verificationFailed') : failure)
        setVerifying(false)
        return
      }
      await onVerified()
    } catch {
      setError(t('twoFa.verificationFailed'))
      setVerifying(false)
    }
  }

  const handleResend = async () => {
    setError(null)
    const sent = await resendCode().catch(() => false)
    if (!sent) setError(t('twoFa.resendFailed'))
  }

  const handleCancel = async () => {
    await supabase.auth.signOut()
    onCancel()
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
            {t('twoFa.title')}
          </h2>
          <p className="mt-2 text-center text-sm text-gray-600">
            {t('twoFa.description', { phoneLast4: phoneLast4 || '****' })}
          </p>
        </div>

        <form className="mt-8 space-y-6" onSubmit={handleVerify}>
          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg">
              {error}
            </div>
          )}

          <div>
            <label htmlFor="twofa-code" className="block text-sm font-medium text-gray-700">
              {t('twoFa.codeLabel')}
            </label>
            <input
              id="twofa-code"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              required
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              className="mt-1 block w-full px-3 py-3 border border-gray-300 rounded-lg shadow-sm text-center text-2xl tracking-widest focus:outline-none focus:ring-2 focus:ring-[#1FE3C4] focus:border-[#1FE3C4]"
              placeholder="000000"
              autoFocus
            />
          </div>

          <div className="flex items-center">
            <input
              id="trust-device"
              type="checkbox"
              checked={trustDevice}
              onChange={(e) => setTrustDevice(e.target.checked)}
              className="h-4 w-4 text-[#1FE3C4] border-gray-300 rounded focus:ring-[#1FE3C4]"
            />
            <label htmlFor="trust-device" className="ml-2 block text-sm text-gray-700">
              {t('twoFa.trustDevice')}
            </label>
          </div>

          <button
            type="submit"
            disabled={verifying || code.length !== 6}
            className="w-full flex justify-center py-3 px-4 border border-transparent rounded-lg shadow-sm text-sm font-medium text-[#0A0C11] font-bold bg-[#1FE3C4] hover:bg-[#e6991a] focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-[#1FE3C4] disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {verifying ? t('twoFa.verifying') : t('twoFa.verifyButton')}
          </button>

          <div className="flex items-center justify-between text-sm">
            <button
              type="button"
              onClick={handleResend}
              className="text-[#1FE3C4] hover:text-[#e6991a]"
            >
              {t('twoFa.resendCode')}
            </button>
            <button
              type="button"
              onClick={handleCancel}
              className="text-gray-500 hover:text-gray-700"
            >
              {t('twoFa.cancel')}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
