'use client';

import { useState, useEffect, useCallback } from 'react';
import { Phone, ChevronLeft, ChevronRight, AlertTriangle } from 'lucide-react';
import { supabase } from '@/lib/supabase';

interface UsageRow {
  companyId: string;
  companyName: string;
  plan: string | null;
  isTest: boolean;
  conversations: number;
  calls: number;
  textConversations: number;
  voiceTurns: number;
  textsIn: number;
  textsOut: number;
  aiReplies: number;
  estimatedCost: number;
}

interface UsageResponse {
  month: string;
  threshold: number;
  companies: UsageRow[];
}

const JENNY_PRO_PRICE = 49;

function currentMonth(): string {
  const d = new Date();
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

function shiftMonth(month: string, by: number): string {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + by, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

function monthLabel(month: string): string {
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export default function AdminJennyUsagePage() {
  const [month, setMonth] = useState(currentMonth());
  const [data, setData] = useState<UsageResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const res = await fetch(`/api/admin/jenny-usage/?month=${month}`, {
        headers: { Authorization: `Bearer ${session?.access_token || ''}` },
      });
      if (!res.ok) {
        setData(null);
        setError(res.status === 403 ? 'You do not have access to this page.' : 'Could not load Jenny usage.');
        return;
      }
      setData(await res.json());
    } catch (err) {
      console.error('Error fetching Jenny usage:', err);
      setData(null);
      setError('Could not load Jenny usage.');
    } finally {
      setLoading(false);
    }
  }, [month]);

  useEffect(() => {
    load();
  }, [load]);

  const rows = data?.companies || [];
  const threshold = data?.threshold ?? 0;
  const isCurrent = month === currentMonth();

  return (
    <div className="max-w-7xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <Phone size={24} /> Jenny Pro Usage
          </h1>
          <p className="text-gray-400 mt-1">
            Calls and text conversations Jenny handled per company, with a rough cost estimate.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setMonth(shiftMonth(month, -1))}
            aria-label="Previous month"
            className="p-2 bg-gray-800 border border-gray-700 rounded-lg text-gray-300 hover:text-white"
          >
            <ChevronLeft size={18} />
          </button>
          <span className="px-3 text-gray-200 font-medium min-w-[150px] text-center">{monthLabel(month)}</span>
          <button
            onClick={() => setMonth(shiftMonth(month, 1))}
            disabled={isCurrent}
            aria-label="Next month"
            className="p-2 bg-gray-800 border border-gray-700 rounded-lg text-gray-300 hover:text-white disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <ChevronRight size={18} />
          </button>
        </div>
      </div>

      {error && (
        <div className="mb-4 p-3 bg-red-500/10 border border-red-500/20 rounded-lg text-red-400 text-sm">{error}</div>
      )}

      <div className="bg-gray-800 rounded-xl border border-gray-700 overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-gray-400 border-b border-gray-700">
              <th className="px-4 py-3 font-medium">Company</th>
              <th className="px-4 py-3 font-medium text-right">Conversations</th>
              <th className="px-4 py-3 font-medium text-right">Calls</th>
              <th className="px-4 py-3 font-medium text-right">Text conversations</th>
              <th className="px-4 py-3 font-medium text-right">Texts in / out</th>
              <th className="px-4 py-3 font-medium text-right">AI replies</th>
              <th className="px-4 py-3 font-medium text-right">Est. cost</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-gray-500">Loading…</td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-gray-500">
                  {error ? 'Nothing to show.' : `No Jenny calls or texts in ${monthLabel(month)}.`}
                </td>
              </tr>
            ) : (
              rows.map((r) => {
                const over = threshold > 0 && r.conversations >= threshold;
                return (
                  <tr key={r.companyId} className="border-b border-gray-700/50 last:border-0">
                    <td className="px-4 py-3 text-gray-200">
                      <span className="font-medium">{r.companyName}</span>
                      {r.plan && <span className="ml-2 text-gray-500 capitalize">{r.plan.replace(/_/g, ' ')}</span>}
                      {r.isTest && (
                        <span className="ml-2 px-1.5 py-0.5 rounded bg-gray-700 text-gray-400 text-xs">test</span>
                      )}
                    </td>
                    <td className={`px-4 py-3 text-right font-semibold ${over ? 'text-orange-400' : 'text-white'}`}>
                      {over && <AlertTriangle size={14} className="inline mr-1 -mt-0.5" />}
                      {r.conversations}
                    </td>
                    <td className="px-4 py-3 text-right text-gray-300">{r.calls}</td>
                    <td className="px-4 py-3 text-right text-gray-300">{r.textConversations}</td>
                    <td className="px-4 py-3 text-right text-gray-300">{r.textsIn} / {r.textsOut}</td>
                    <td className="px-4 py-3 text-right text-gray-300">{r.aiReplies}</td>
                    <td
                      className={`px-4 py-3 text-right ${
                        r.estimatedCost >= JENNY_PRO_PRICE ? 'text-red-400 font-semibold' : 'text-gray-300'
                      }`}
                    >
                      ${r.estimatedCost.toFixed(2)}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <div className="mt-4 text-sm text-gray-500 space-y-1">
        <p>
          A conversation is one phone call Jenny answered, or one text exchange with no gap longer than 24 hours.
          {threshold > 0 && ` You are emailed when a company passes ${threshold} in a month.`}
        </p>
        <p>
          Estimated cost uses list prices for the phone number, speech recognition, texts and AI replies. It leaves
          out call minutes and reminder or review-request texts, so treat it as a floor and check it against your
          Twilio and AI provider invoices. Months are counted in UTC.
        </p>
      </div>
    </div>
  );
}
