'use client';

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { FileText } from 'lucide-react';
import { authedFetch } from '@/lib/authed-fetch';
import {
  COMPLIANCE_TERMS_CHECKBOX,
  COMPLIANCE_TERMS_INTRO,
  COMPLIANCE_TERMS_IS_DRAFT,
  COMPLIANCE_TERMS_SECTIONS,
  COMPLIANCE_TERMS_TITLE,
  COMPLIANCE_TERMS_VERSION,
} from '@/lib/compliance-terms';

type Status = 'checking' | 'needed' | 'accepted' | 'error';

/**
 * Clickwrap in front of the compliance screens. Owners and admins must accept
 * the current Compliance Features Terms once per version before the screens
 * render. The acceptance is recorded server-side.
 */
export default function ComplianceTermsPrompt({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>('checking');
  const [agreed, setAgreed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const check = useCallback(async () => {
    setStatus('checking');
    try {
      const res = await authedFetch('/api/compliance/terms/');
      if (!res.ok) throw new Error(String(res.status));
      const data = await res.json();
      setStatus(data.accepted && data.version === COMPLIANCE_TERMS_VERSION ? 'accepted' : 'needed');
    } catch {
      setStatus('error');
    }
  }, []);

  useEffect(() => {
    check();
  }, [check]);

  const accept = async () => {
    if (!agreed || submitting) return;
    setSubmitting(true);
    setMessage(null);
    try {
      const res = await authedFetch('/api/compliance/terms/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ version: COMPLIANCE_TERMS_VERSION, agreed: true }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMessage(data.error || 'Could not record your acceptance. Please try again.');
        return;
      }
      setStatus('accepted');
    } catch {
      setMessage('Could not record your acceptance. Please check your connection and try again.');
    } finally {
      setSubmitting(false);
    }
  };

  if (status === 'accepted') return <>{children}</>;

  if (status === 'checking') {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
      </div>
    );
  }

  if (status === 'error') {
    return (
      <div className="max-w-lg mx-auto mt-20 text-center" data-testid="compliance-terms-error">
        <p className="text-gray-700 mb-4">We couldn&apos;t load the Compliance Features Terms.</p>
        <button onClick={check} className="btn-primary">Try again</button>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto mt-8 mb-12 px-4" data-testid="compliance-terms">
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm">
        <div className="flex items-center gap-3 p-6 border-b border-gray-100">
          <FileText className="w-6 h-6 text-blue-600" aria-hidden="true" />
          <div>
            <h1 className="text-xl font-bold text-gray-900">{COMPLIANCE_TERMS_TITLE}</h1>
            <p className="text-sm text-gray-500">
              Please read and accept before using the compliance features.
              {COMPLIANCE_TERMS_IS_DRAFT ? ' (Draft pending legal review.)' : ''}
            </p>
          </div>
        </div>

        <div className="p-6 max-h-[55vh] overflow-y-auto space-y-4 text-sm text-gray-700" tabIndex={0}>
          <p>{COMPLIANCE_TERMS_INTRO}</p>
          {COMPLIANCE_TERMS_SECTIONS.map((section) => (
            <section key={section.title}>
              <h2 className="font-semibold text-gray-900 mb-1">{section.title}</h2>
              {section.body.map((para, i) => (
                <p key={i} className="mb-2">{para}</p>
              ))}
            </section>
          ))}
          <p className="text-xs text-gray-400">Version {COMPLIANCE_TERMS_VERSION}</p>
        </div>

        <div className="p-6 border-t border-gray-100 space-y-4">
          <label className="flex items-start gap-3 text-sm text-gray-800 cursor-pointer">
            <input
              type="checkbox"
              checked={agreed}
              onChange={(e) => setAgreed(e.target.checked)}
              className="mt-0.5 h-4 w-4"
              data-testid="compliance-terms-checkbox"
            />
            <span>{COMPLIANCE_TERMS_CHECKBOX}</span>
          </label>
          {message && <p className="text-sm text-red-600" role="alert">{message}</p>}
          <button
            onClick={accept}
            disabled={!agreed || submitting}
            className="btn-primary disabled:opacity-50 disabled:cursor-not-allowed"
            data-testid="compliance-terms-accept"
          >
            {submitting ? 'Saving…' : 'Accept and continue'}
          </button>
        </div>
      </div>
    </div>
  );
}
