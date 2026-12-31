'use client';

import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { sanitizeOverride, type StateOverride } from '@/lib/compliance-updates';

export interface ComplianceOverrideRecord {
  stateCode: string;
  overrides: StateOverride;
  verifiedAt: string;
  verifiedBy: string | null;
  notes: string | null;
}

/**
 * Loads and saves the company's owner-verified compliance overrides. Writes go
 * through company-scoped RLS, so a company only ever reads or changes its own.
 */
export function useComplianceOverrides() {
  const { company, dbUser } = useAuth();
  const [byState, setByState] = useState<Record<string, ComplianceOverrideRecord>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!company?.id) {
      setByState({});
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    const { data, error: loadError } = await supabase
      .from('company_compliance_overrides')
      .select('state_code, overrides, verified_at, verified_by, notes')
      .eq('company_id', company.id);

    if (loadError) {
      setError(loadError.message);
      setIsLoading(false);
      return;
    }

    const map: Record<string, ComplianceOverrideRecord> = {};
    for (const row of data || []) {
      map[row.state_code] = {
        stateCode: row.state_code,
        overrides: (row.overrides || {}) as StateOverride,
        verifiedAt: row.verified_at,
        verifiedBy: row.verified_by,
        notes: row.notes,
      };
    }
    setByState(map);
    setError(null);
    setIsLoading(false);
  }, [company?.id]);

  useEffect(() => {
    load();
  }, [load]);

  const saveOverride = useCallback(
    async (stateCode: string, overrides: StateOverride, notes?: string) => {
      if (!company?.id) return { error: 'Not authenticated' };

      const payload = {
        company_id: company.id,
        state_code: stateCode,
        overrides: sanitizeOverride(overrides),
        verified_at: new Date().toISOString(),
        verified_by: dbUser?.id ?? null,
        notes: notes ?? null,
        updated_at: new Date().toISOString(),
      };

      // supabase-js resolves with { error } instead of throwing, so a
      // constraint violation would vanish silently if we didn't check it.
      const { error: saveError } = await supabase
        .from('company_compliance_overrides')
        .upsert(payload, { onConflict: 'company_id,state_code' });

      if (saveError) {
        setError(saveError.message);
        return { error: saveError.message };
      }

      await load();
      return { error: null };
    },
    [company?.id, dbUser?.id, load],
  );

  return { byState, isLoading, error, saveOverride, reload: load };
}
