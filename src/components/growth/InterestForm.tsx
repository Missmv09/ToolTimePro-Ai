'use client';

/**
 * "Contact me" form for the public pages.
 *
 * Saves to growth_leads through /api/growth/lead, the same place the free tools
 * save to, so every website lead lands in one list (/admin/leads). Nothing is
 * emailed to the visitor: these sources have no tool result to send, and
 * buildToolResultEmail returns null for them.
 *
 * The tips checkbox starts unticked and is separate from the request itself,
 * for the reason given in LeadCaptureForm.
 */

import { useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { CheckCircle, Loader2 } from 'lucide-react';
import { GROWTH_EVENTS, readAttribution, trackEvent } from '@/lib/analytics';
import type { LeadSource } from '@/lib/growth-leads';

interface InterestFormProps {
  /** Which kind of page the form is on. */
  source: LeadSource;
  /** Which page exactly, e.g. a competitor or trade slug. */
  sourceDetail?: string;
  /** Known from the page (a trade page). Leaves the trade question out. */
  trade?: string;
  /** Set on a comparison page, to name the product they use today. */
  competitorName?: string;
}

const TRADE_OPTIONS = [
  { value: 'plumbing', labelKey: 'tradePlumbing' },
  { value: 'electrical', labelKey: 'tradeElectrical' },
  { value: 'hvac', labelKey: 'tradeHvac' },
  { value: 'painting', labelKey: 'tradePainting' },
  { value: 'other', labelKey: 'tradeOther' },
] as const;

const FIELD =
  'w-full px-4 py-3 rounded-lg bg-[#0A0C11] border border-white/20 text-white focus:outline-none focus:ring-2 focus:ring-[#1FE3C4] focus:border-transparent';
const LABEL = 'block text-sm font-medium text-white/80 mb-1.5';

type Status = 'idle' | 'submitting' | 'success' | 'error';

export default function InterestForm({ source, sourceDetail, trade, competitorName }: InterestFormProps) {
  const t = useTranslations('interest');
  const locale = useLocale();
  const id = useId();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [chosenTrade, setChosenTrade] = useState('');
  const [consent, setConsent] = useState(false);
  const [honeypot, setHoneypot] = useState('');
  const [status, setStatus] = useState<Status>('idle');
  const [errorMessage, setErrorMessage] = useState('');

  // Fire the impression once per mount (same as LeadCaptureForm).
  const impressionTracked = useRef(false);
  useEffect(() => {
    if (impressionTracked.current) return;
    impressionTracked.current = true;
    trackEvent(GROWTH_EVENTS.LEAD_FORM_VIEWED, { source, source_detail: sourceDetail ?? null });
  }, [source, sourceDetail]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (status === 'submitting') return;

    setStatus('submitting');
    setErrorMessage('');

    try {
      const response = await fetch('/api/growth/lead', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          email,
          phone,
          trade: trade || chosenTrade,
          source,
          sourceDetail: sourceDetail ?? null,
          marketingConsent: consent,
          language: locale,
          website: honeypot,
          ...readAttribution(),
        }),
      });

      if (!response.ok) {
        // The API answers in English, so show our own words here.
        setErrorMessage(response.status === 400 ? t('errorEmail') : t('errorGeneric'));
        setStatus('error');
        return;
      }

      trackEvent(GROWTH_EVENTS.LEAD_CAPTURED, {
        source,
        source_detail: sourceDetail ?? null,
        marketing_consent: consent,
      });
      setStatus('success');
    } catch {
      setErrorMessage(t('errorGeneric'));
      setStatus('error');
    }
  };

  return (
    <section id="contact-me" className="py-16 px-4 bg-[#12151C]">
      <div className="max-w-2xl mx-auto bg-[#0e1524] rounded-2xl border border-white/10 p-6 sm:p-8">
        {status === 'success' ? (
          <div className="flex items-start gap-3" role="status">
            <CheckCircle className="w-6 h-6 text-[#1FE3C4] flex-shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-white">{t('successTitle')}</p>
              <p className="text-white/70 mt-1">{t('successText')}</p>
            </div>
          </div>
        ) : (
          <>
            <h2 className="text-2xl font-bold text-white mb-2">
              {competitorName ? t('headlineCompare', { name: competitorName }) : t('headline')}
            </h2>
            <p className="text-white/70 mb-6">{t('description')}</p>

            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Honeypot: hidden from people, irresistible to scripted spam. */}
              <div className="hidden" aria-hidden="true">
                <label htmlFor={`${id}-website`}>Website</label>
                <input
                  id={`${id}-website`}
                  name="website"
                  type="text"
                  tabIndex={-1}
                  autoComplete="off"
                  value={honeypot}
                  onChange={(e) => setHoneypot(e.target.value)}
                />
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor={`${id}-name`} className={LABEL}>{t('name')}</label>
                  <input
                    id={`${id}-name`}
                    name="name"
                    type="text"
                    required
                    maxLength={200}
                    autoComplete="name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className={FIELD}
                  />
                </div>
                <div>
                  <label htmlFor={`${id}-email`} className={LABEL}>{t('email')}</label>
                  <input
                    id={`${id}-email`}
                    name="email"
                    type="email"
                    required
                    maxLength={254}
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className={FIELD}
                  />
                </div>
                <div>
                  <label htmlFor={`${id}-phone`} className={LABEL}>{t('phone')}</label>
                  <input
                    id={`${id}-phone`}
                    name="phone"
                    type="tel"
                    maxLength={40}
                    autoComplete="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className={FIELD}
                  />
                </div>
                {!trade && (
                  <div>
                    <label htmlFor={`${id}-trade`} className={LABEL}>{t('trade')}</label>
                    <select
                      id={`${id}-trade`}
                      name="trade"
                      required
                      value={chosenTrade}
                      onChange={(e) => setChosenTrade(e.target.value)}
                      className={FIELD}
                    >
                      <option value="">{t('tradeChoose')}</option>
                      {TRADE_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>{t(option.labelKey)}</option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <label className="flex items-start gap-2 text-sm text-white/70 cursor-pointer">
                <input
                  type="checkbox"
                  name="consent"
                  checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                  className="mt-1 rounded border-white/30"
                />
                <span>{t('consentLabel')}</span>
              </label>

              {status === 'error' && errorMessage && (
                <p className="text-sm text-red-300" role="alert">{errorMessage}</p>
              )}

              <button
                type="submit"
                disabled={status === 'submitting'}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-[#2E9BFF] hover:bg-[#1E7FE0] text-white font-semibold py-3 px-8 rounded-lg transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {status === 'submitting' && <Loader2 className="w-4 h-4 animate-spin" />}
                {status === 'submitting' ? t('sending') : t('submit')}
              </button>

              <p className="text-xs text-white/50">
                {t('privacyNote')}{' '}
                <Link href="/privacy" className="underline text-white/70 hover:text-white">{t('privacyLink')}</Link>
              </p>
            </form>
          </>
        )}
      </div>
    </section>
  );
}
