'use client';

import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import {
  buildBriefing,
  dailyPeriod,
  type DigestLogRow,
  type AutopilotBriefing,
} from '@/lib/jenny-digest';

interface LogRow extends DigestLogRow {
  id: string;
}

interface UseAutopilotBriefingReturn {
  briefing: AutopilotBriefing | null;
  isLoading: boolean;
  error: string | null;
  refetch: () => Promise<void>;
}

const SELECT_COLS = 'id, action_type, title, status, created_at, target_name, amount';

/**
 * The data behind the daily autopilot briefing. Pulls two sets of Jenny's
 * action log and aggregates them with the shared buildBriefing():
 *   - everything from today (so the "handled N things today" count is live), and
 *   - every still-open pending action from the last 30 days (so a "needs you"
 *     item raised yesterday doesn't vanish at midnight).
 * The two sets overlap on today's pending rows, so they're de-duped by id.
 */
export function useAutopilotBriefing(): UseAutopilotBriefingReturn {
  const { company } = useAuth();
  const [briefing, setBriefing] = useState<AutopilotBriefing | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchBriefing = useCallback(async () => {
    if (!company?.id) {
      setBriefing(null);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const now = new Date();
      const todayStart = new Date(now);
      todayStart.setUTCHours(0, 0, 0, 0);
      const pendingSince = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

      const [todayRes, pendingRes] = await Promise.all([
        supabase
          .from('jenny_action_log')
          .select(SELECT_COLS)
          .eq('company_id', company.id)
          .gte('created_at', todayStart.toISOString())
          .order('created_at', { ascending: false }),
        supabase
          .from('jenny_action_log')
          .select(SELECT_COLS)
          .eq('company_id', company.id)
          .eq('status', 'pending')
          .gte('created_at', pendingSince.toISOString())
          .order('created_at', { ascending: false }),
      ]);

      if (todayRes.error) throw todayRes.error;
      if (pendingRes.error) throw pendingRes.error;

      const byId = new Map<string, LogRow>();
      for (const r of [...((todayRes.data as LogRow[]) || []), ...((pendingRes.data as LogRow[]) || [])]) {
        byId.set(r.id, r);
      }

      const { start, end } = dailyPeriod(now);
      setBriefing(buildBriefing([...byId.values()] as DigestLogRow[], start, end));
    } catch (err) {
      console.error('Error loading autopilot briefing:', err);
      setError('Failed to load your briefing');
    } finally {
      setIsLoading(false);
    }
  }, [company?.id]);

  useEffect(() => {
    fetchBriefing();
  }, [fetchBriefing]);

  return { briefing, isLoading, error, refetch: fetchBriefing };
}
