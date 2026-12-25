'use client';

/** People who left their details on the public website, newest first. */

import { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { describeSource, type WebsiteLead } from '@/lib/website-leads';

export default function AdminLeadsPage() {
  const [leads, setLeads] = useState<WebsiteLead[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await supabase.auth.getSession();
      const res = await fetch('/api/admin/leads', {
        headers: { Authorization: `Bearer ${data.session?.access_token || ''}` },
      });
      if (!res.ok) throw new Error(`Leads API returned ${res.status}`);
      setLeads((await res.json()).leads || []);
    } catch {
      setError('Could not load the leads. Please try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="max-w-5xl mx-auto">
      <div className="flex items-start justify-between gap-4 mb-8">
        <div>
          <h1 className="text-2xl font-bold text-white">Website Leads</h1>
          <p className="text-gray-400 mt-1">People who left their details on taskiguana.com, newest first</p>
        </div>
        <button
          onClick={load}
          className="inline-flex items-center gap-2 text-sm text-gray-400 hover:text-gray-200"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {error && (
        <div role="alert" className="bg-red-500/10 border border-red-500/20 rounded-xl p-4 text-red-400 mb-6">
          {error}
        </div>
      )}

      {!loading && !error && leads.length === 0 && (
        <p className="bg-gray-800 rounded-xl border border-gray-700 p-8 text-center text-gray-400">
          No leads yet. Anyone who fills in a form on the website will show up here.
        </p>
      )}

      <ul className="space-y-3">
        {leads.map((lead) => (
          <li key={lead.id} className="bg-gray-800 rounded-xl border border-gray-700 p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-semibold text-white">
                {lead.name || lead.email || 'No name given'}
                {lead.company && <span className="text-gray-400 font-normal"> · {lead.company}</span>}
              </h2>
              <time dateTime={lead.lastSeen} className="text-sm text-gray-400">
                {new Date(lead.lastSeen).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })}
              </time>
            </div>

            <div className="flex flex-wrap gap-x-4 gap-y-1 mt-1 text-sm">
              {lead.email && (
                <a href={`mailto:${lead.email}`} className="text-orange-400 hover:text-orange-300 break-all">
                  {lead.email}
                </a>
              )}
              {lead.phone && (
                <a href={`tel:${lead.phone}`} className="text-orange-400 hover:text-orange-300">
                  {lead.phone}
                </a>
              )}
            </div>

            <dl className="grid sm:grid-cols-3 gap-3 mt-4 text-sm">
              <Fact label="Asked from" value={describeSource(lead)} detail={lead.page} />
              <Fact
                label="Came from"
                value={lead.cameFrom}
                detail={lead.landingPage && `First page: ${lead.landingPage}`}
              />
              <Fact label="Trade" value={lead.trade?.replace(/-/g, ' ') || 'Not given'} />
            </dl>

            <div className="flex flex-wrap gap-2 mt-4 text-xs">
              {lead.language === 'es' && <Tag>Wrote in Spanish</Tag>}
              {lead.wantsTips && <Tag>OK to send tips</Tag>}
              {lead.timesInTouch > 1 && <Tag>In touch {lead.timesInTouch} times</Tag>}
              {lead.signedUp && <Tag>Signed up</Tag>}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Fact({ label, value, detail }: { label: string; value: string; detail?: string | null }) {
  return (
    <div className="min-w-0">
      <dt className="text-gray-500">{label}</dt>
      <dd className="text-gray-200 first-letter:uppercase">{value}</dd>
      {detail && <dd className="text-gray-400 break-all">{detail}</dd>}
    </div>
  );
}

function Tag({ children }: { children: React.ReactNode }) {
  return <span className="px-2 py-1 rounded-full bg-gray-700 text-gray-300">{children}</span>;
}
