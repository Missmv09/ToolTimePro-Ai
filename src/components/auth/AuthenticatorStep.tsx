'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import { supabase } from '@/lib/supabase'

type Setup = { qr: string; secret: string; uri: string }

/**
 * Asks for the code from the person's authenticator app, or sets the app up
 * the first time. Supabase checks the code and upgrades the session (aal2),
 * which is what the server looks for.
 */
export default function AuthenticatorStep({ onDone, onCancel }: { onDone: () => void; onCancel: () => void }) {
  const t = useTranslations('auth.authenticator')
  const [factorId, setFactorId] = useState<string | null>(null)
  const [setup, setSetup] = useState<Setup | null>(null)
  const [code, setCode] = useState('')
  const [checking, setChecking] = useState(false)
  const [error, setError] = useState<'wrongCode' | 'unavailable' | null>(null)
  const started = useRef(false)

  const load = useCallback(async () => {
    setError(null)
    const { data: factors, error: listError } = await supabase.auth.mfa.listFactors()
    if (listError) return setError('unavailable')

    const verified = factors.totp[0]
    if (verified) return setFactorId(verified.id)

    // Clear a setup that was started and never confirmed
    for (const factor of factors.all) {
      if (factor.status === 'unverified') await supabase.auth.mfa.unenroll({ factorId: factor.id })
    }
    const { data, error: enrollError } = await supabase.auth.mfa.enroll({ factorType: 'totp', issuer: 'Task Iguana' })
    if (enrollError) {
      console.error('Authenticator setup failed:', enrollError)
      return setError('unavailable')
    }
    setSetup({ qr: data.totp.qr_code, secret: data.totp.secret, uri: data.totp.uri })
    setFactorId(data.id)
  }, [])

  useEffect(() => {
    // Once: a second run would replace the code on screen
    if (started.current) return
    started.current = true
    void load()
  }, [load])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!factorId) return
    setChecking(true)
    setError(null)
    const { error: verifyError } = await supabase.auth.mfa.challengeAndVerify({ factorId, code })
    setChecking(false)
    if (verifyError) {
      setCode('')
      return setError('wrongCode')
    }
    onDone()
  }

  return (
    <form onSubmit={handleSubmit} className="bg-white rounded-2xl p-8 max-w-md w-full space-y-5 text-gray-900">
      <h1 className="text-xl font-bold text-center">{t(setup ? 'setupTitle' : 'title')}</h1>

      {setup && (
        <div className="space-y-3 text-sm text-gray-600 text-center">
          <p>{t('setupHelp')}</p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={setup.qr} alt={t('setupTitle')} className="mx-auto w-48 h-48" />
          <a href={setup.uri} className="block text-blue-600 underline">{t('openApp')}</a>
          <p>
            {t('manualKey')}
            <code className="block mt-1 break-all select-all text-gray-900">{setup.secret}</code>
          </p>
        </div>
      )}

      {error && (
        <p role="alert" className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">
          {t(error)}
        </p>
      )}

      {factorId && (
        <label className="block text-sm font-medium text-gray-700">
          {t('enterCode')}
          <input
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            required
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            className="mt-1 block w-full px-3 py-3 border border-gray-300 rounded-lg text-center text-2xl tracking-widest"
          />
        </label>
      )}

      <div className="flex gap-3">
        <button type="button" onClick={onCancel} className="flex-1 py-3 border border-gray-300 rounded-lg">
          {t('cancel')}
        </button>
        {factorId ? (
          <button
            type="submit"
            disabled={checking || code.length !== 6}
            className="flex-1 py-3 rounded-lg font-bold bg-[#1FE3C4] text-[#0A0C11] disabled:opacity-50"
          >
            {checking ? t('checking') : t('confirm')}
          </button>
        ) : (
          error && (
            <button type="button" onClick={() => void load()} className="flex-1 py-3 rounded-lg font-bold bg-[#1FE3C4] text-[#0A0C11]">
              {t('tryAgain')}
            </button>
          )
        )}
      </div>
    </form>
  )
}
