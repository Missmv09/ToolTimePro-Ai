'use client';

import { useState } from 'react';
import Link from 'next/link';
import { getEnabledStates } from '@/lib/state-compliance';
import {
  buildReviewChecklist,
  isVerificationStale,
  type StateOverride,
  type OverrideValue,
  type ReviewItem,
} from '@/lib/compliance-updates';
import { useComplianceOverrides } from '@/hooks/useComplianceOverrides';
import {
  ArrowLeft,
  ExternalLink,
  CheckCircle,
  AlertTriangle,
  ShieldCheck,
  Info,
  Loader2,
} from 'lucide-react';

function stringifyCurrent(v: OverrideValue): string {
  if (v === null || v === undefined) return '';
  return String(v);
}

export default function ComplianceReviewPage() {
  const states = getEnabledStates();
  const { byState, isLoading, saveOverride } = useComplianceOverrides();

  // Edited values keyed by `${stateCode}:${path}`.
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [savingState, setSavingState] = useState<string | null>(null);
  const [savedState, setSavedState] = useState<string | null>(null);
  const [errorByState, setErrorByState] = useState<Record<string, string>>({});

  const keyFor = (stateCode: string, path: string) => `${stateCode}:${path}`;

  const valueFor = (stateCode: string, item: ReviewItem): string => {
    const k = keyFor(stateCode, item.path);
    return k in edits ? edits[k] : stringifyCurrent(item.currentValue);
  };

  const setValue = (stateCode: string, path: string, value: string) => {
    setEdits((prev) => ({ ...prev, [keyFor(stateCode, path)]: value }));
    setSavedState(null);
  };

  const handleSave = async (stateCode: string, items: ReviewItem[]) => {
    setSavingState(stateCode);
    setErrorByState((prev) => ({ ...prev, [stateCode]: '' }));

    const override: StateOverride = {};
    for (const item of items) {
      const raw = valueFor(stateCode, item).trim();

      if (item.type === 'boolean') {
        override[item.path] = raw === 'true';
        continue;
      }

      if (raw === '') {
        if (item.nullable) {
          override[item.path] = null;
          continue;
        }
        setErrorByState((prev) => ({ ...prev, [stateCode]: `"${item.label}" is required.` }));
        setSavingState(null);
        return;
      }

      if (item.type === 'text') {
        override[item.path] = raw;
        continue;
      }

      // currency / number / multiplier
      const num = Number(raw);
      if (Number.isNaN(num)) {
        setErrorByState((prev) => ({ ...prev, [stateCode]: `"${item.label}" must be a number.` }));
        setSavingState(null);
        return;
      }
      override[item.path] = num;
    }

    const { error } = await saveOverride(stateCode, override);
    setSavingState(null);
    if (error) {
      setErrorByState((prev) => ({ ...prev, [stateCode]: error }));
      return;
    }
    setSavedState(stateCode);
    // Clear this state's edits so inputs fall back to the freshly-saved values.
    setEdits((prev) => {
      const next = { ...prev };
      for (const key of Object.keys(next)) {
        if (key.startsWith(`${stateCode}:`)) delete next[key];
      }
      return next;
    });
  };

  const renderInput = (stateCode: string, item: ReviewItem) => {
    const val = valueFor(stateCode, item);
    if (item.type === 'boolean') {
      return (
        <select
          value={val === 'true' ? 'true' : 'false'}
          onChange={(e) => setValue(stateCode, item.path, e.target.value)}
          className="input"
        >
          <option value="true">Yes</option>
          <option value="false">No</option>
        </select>
      );
    }
    const isNumeric = item.type === 'currency' || item.type === 'number' || item.type === 'multiplier';
    return (
      <input
        type={isNumeric ? 'number' : 'text'}
        step={item.type === 'multiplier' ? '0.1' : item.type === 'currency' ? '0.01' : undefined}
        value={val}
        onChange={(e) => setValue(stateCode, item.path, e.target.value)}
        placeholder={item.nullable ? '(leave blank if none)' : ''}
        className="input"
      />
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center gap-4">
        <Link
          href="/dashboard/workforce/compliance-rules"
          className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
        >
          <ArrowLeft className="w-5 h-5 text-gray-500" />
        </Link>
        <div className="flex-1">
          <h1 className="text-2xl font-bold text-navy-500">Review &amp; Verify Law Updates</h1>
          <p className="text-gray-500 text-sm">
            Confirm each state&apos;s rules against the official source. Verified values become the
            rules Task Iguana uses for your business.
          </p>
        </div>
      </div>

      {/* How it works */}
      <div className="bg-blue-50 border-2 border-blue-200 rounded-xl p-5">
        <div className="flex items-start gap-4">
          <Info className="w-6 h-6 text-blue-500 flex-shrink-0 mt-0.5" />
          <div>
            <h3 className="font-semibold text-blue-800">You&apos;re in control of what&apos;s official</h3>
            <p className="text-blue-700 text-sm mt-1">
              We flag each state&apos;s rules for re-verification every 6 months and pre-fill the
              values currently in effect. Open the <strong>official source</strong>, confirm or
              correct each value, and save. Your verified values override the defaults and the stale
              flag clears.
            </p>
            <p className="text-blue-600 text-xs mt-2">
              This is general information, not legal advice. For edge cases, confirm with an
              employment attorney.
            </p>
          </div>
        </div>
      </div>

      {isLoading ? (
        <div className="card flex items-center justify-center py-12 text-gray-400">
          <Loader2 className="w-5 h-5 animate-spin mr-2" /> Loading your verified rules…
        </div>
      ) : (
        <div className="space-y-4">
          {states.map((state) => {
            const existing = byState[state.stateCode];
            const stale = isVerificationStale(existing?.verifiedAt ?? state.lastUpdated);
            const items = buildReviewChecklist(state, existing?.overrides);
            const saving = savingState === state.stateCode;
            const saved = savedState === state.stateCode;
            const err = errorByState[state.stateCode];

            return (
              <div key={state.stateCode} className="card">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 bg-navy-gradient rounded-lg flex items-center justify-center text-white font-bold">
                      {state.stateCode}
                    </div>
                    <div>
                      <h3 className="font-semibold text-navy-500">{state.stateName}</h3>
                      <p className="text-xs text-gray-500">
                        {existing
                          ? `Verified by you ${new Date(existing.verifiedAt).toLocaleDateString()}`
                          : `Default last verified ${new Date(state.lastUpdated).toLocaleDateString()}`}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {stale ? (
                      <span className="flex items-center gap-1 text-xs font-medium text-yellow-700 bg-yellow-100 px-2 py-1 rounded-full">
                        <AlertTriangle className="w-3.5 h-3.5" /> Needs review
                      </span>
                    ) : (
                      <span className="flex items-center gap-1 text-xs font-medium text-green-700 bg-green-100 px-2 py-1 rounded-full">
                        <CheckCircle className="w-3.5 h-3.5" /> Verified
                      </span>
                    )}
                    <a
                      href={state.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-1 text-xs text-gold-600 hover:text-gold-700 font-medium"
                    >
                      Official source <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-4">
                  {items.map((item) => (
                    <div key={item.path}>
                      <label className="input-label">{item.label}</label>
                      {renderInput(state.stateCode, item)}
                      {item.hint && <p className="text-xs text-gray-400 mt-1">{item.hint}</p>}
                    </div>
                  ))}
                </div>

                {err && (
                  <p className="text-sm text-red-600 mt-4 flex items-center gap-1">
                    <AlertTriangle className="w-4 h-4" /> {err}
                  </p>
                )}

                <div className="flex items-center gap-3 mt-5">
                  <button
                    onClick={() => handleSave(state.stateCode, items)}
                    disabled={saving}
                    className="btn-primary inline-flex items-center gap-2"
                  >
                    {saving ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <ShieldCheck className="w-4 h-4" />
                    )}
                    {saving ? 'Saving…' : 'Save verified rules'}
                  </button>
                  {saved && (
                    <span className="text-sm text-green-600 flex items-center gap-1">
                      <CheckCircle className="w-4 h-4" /> Saved — {state.stateName} is now verified.
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
