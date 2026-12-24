'use client';

import { useEffect, useState } from 'react';
import { useAutopilotBriefing } from '@/hooks/useAutopilotBriefing';

function greeting(d = new Date()): string {
  const h = d.getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

const usd = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0,
});

// Each category gets its own accent so the breakdown reads at a glance.
const CATEGORY_ACCENT: Record<string, string> = {
  money: 'text-[#1FE3C4]',
  jobs: 'text-blue-400',
  growth: 'text-violet-400',
  compliance: 'text-amber-400',
};

/**
 * The daily autopilot briefing — the dashboard's lead. It makes Jenny's
 * otherwise-invisible autonomous work legible: what she handled today, and the
 * few things that still need the owner. On-brand dark card so the "AI brain"
 * stands apart from the lighter dashboard below it.
 */
export default function AutopilotBriefing() {
  const { briefing, isLoading, error } = useAutopilotBriefing();
  // Compute the greeting only after mount, so it uses the viewer's local time
  // (browser timezone) rather than the server's UTC clock during SSR.
  const [hello, setHello] = useState('');
  useEffect(() => setHello(greeting()), []);

  if (isLoading) {
    return (
      <div className="rounded-2xl bg-[#0A0C11] border border-white/10 p-5 sm:p-6 mb-6 h-28 animate-pulse" />
    );
  }

  // A failed briefing must never break the dashboard — just show nothing.
  if (error || !briefing) return null;

  const { totalCompleted: handled, needsYou, categories, isEmpty, moneyImpact } = briefing;
  const hasMoney = moneyImpact.collected > 0 || moneyImpact.booked > 0;

  return (
    <div className="rounded-2xl bg-gradient-to-br from-[#0A0C11] to-[#141922] border border-white/10 text-white p-5 sm:p-6 mb-6 shadow-sm">
      {/* Header */}
      <div className="flex items-center gap-2 mb-1.5">
        <span className="relative flex h-2.5 w-2.5">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#1FE3C4] opacity-60" />
          <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[#1FE3C4]" />
        </span>
        <span className="text-xs font-semibold tracking-wide uppercase text-[#1FE3C4]">Jenny · Autopilot</span>
      </div>

      <h2 className="text-xl sm:text-2xl font-bold leading-tight text-white">
        {hello ? <>{hello}.{' '}</> : null}
        {isEmpty ? (
          <>Jenny&rsquo;s on watch — <span className="text-white/75">nothing needed you today.</span></>
        ) : (
          <>
            Jenny handled <span className="text-[#1FE3C4]">{handled}</span>{' '}
            {handled === 1 ? 'thing' : 'things'} for you today.
          </>
        )}
      </h2>

      {/* Dollar impact — the number that makes the autonomy feel like money */}
      {hasMoney && (
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-white/80">
          {moneyImpact.collected > 0 && (
            <span>
              <span className="font-bold text-[#1FE3C4] tabular-nums">{usd.format(moneyImpact.collected)}</span>{' '}
              collected
            </span>
          )}
          {moneyImpact.booked > 0 && (
            <span>
              <span className="font-bold text-[#1FE3C4] tabular-nums">{usd.format(moneyImpact.booked)}</span>{' '}
              booked
            </span>
          )}
        </div>
      )}

      {/* Needs you — the owner's triage, led first */}
      {needsYou.length > 0 && (
        <div className="mt-4 rounded-xl bg-amber-400/10 border border-amber-400/25 p-3 sm:p-4">
          <div className="text-xs font-semibold uppercase tracking-wide text-amber-300 mb-2">
            {needsYou.length} {needsYou.length === 1 ? 'thing needs' : 'things need'} you
          </div>
          <ul className="space-y-1.5">
            {needsYou.slice(0, 5).map((n, i) => (
              <li key={i} className="flex items-start gap-2 text-sm">
                <span className="text-amber-300 mt-0.5" aria-hidden="true">•</span>
                <span className="text-white/90">
                  {n.title}
                  {n.targetName ? <span className="text-white/50"> · {n.targetName}</span> : null}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* What ran, by the four things an owner cares about */}
      {categories.length > 0 && (
        <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
          {categories.map((c) => (
            <div key={c.key} className="rounded-xl bg-white/5 border border-white/10 p-3">
              <div className={`text-lg font-bold tabular-nums ${CATEGORY_ACCENT[c.key] || 'text-white'}`}>
                {c.count}
                {c.awaiting > 0 ? <span className="text-amber-300 text-sm font-semibold"> +{c.awaiting}</span> : null}
              </div>
              <div className="text-xs text-white/60">{c.label}</div>
              {c.items[0] ? (
                <div className="text-[11px] text-white/40 mt-1 truncate">{c.items[0].title}</div>
              ) : null}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
