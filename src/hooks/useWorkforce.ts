'use client';

import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import type { WorkerProfileRow, ClassificationGuardrailRow, ContractorInvoiceRow } from '@/types/database';
import type { WorkforceStats, WorkerClassification } from '@/types/workforce';
import { authedFetch } from '@/lib/authed-fetch';

interface WorkerProfileWithUser extends WorkerProfileRow {
  user?: {
    id: string;
    full_name: string;
    email: string;
    phone: string | null;
    role: string;
    is_active: boolean;
  };
}

export function useWorkforce() {
  const { company, dbUser } = useAuth();
  const [profiles, setProfiles] = useState<WorkerProfileWithUser[]>([]);
  const [guardrails, setGuardrails] = useState<ClassificationGuardrailRow[]>([]);
  const [contractorInvoices, setContractorInvoices] = useState<ContractorInvoiceRow[]>([]);
  const [stats, setStats] = useState<WorkforceStats>({
    totalWorkers: 0,
    w2Count: 0,
    contractorCount: 0,
    activeGuardrails: 0,
    violationCount: 0,
    warningCount: 0,
    missingW9Count: 0,
    expiredInsuranceCount: 0,
    reviewsDue: 0,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchWorkforceData = useCallback(async () => {
    if (!company?.id) return;

    setIsLoading(true);
    setError(null);

    try {
      // Fetch worker profiles with user info
      const { data: profilesData, error: profilesError } = await supabase
        .from('worker_profiles')
        .select(`
          *,
          user:users!worker_profiles_user_id_fkey(id, full_name, email, phone, role, is_active)
        `)
        .eq('company_id', company.id)
        .order('created_at', { ascending: false });

      if (profilesError) {
        // Table may not exist yet — show empty state
        const msg = profilesError.message || '';
        if (msg.includes('does not exist') || msg.includes('relation')) {
          setProfiles([]);
          setGuardrails([]);
          setContractorInvoices([]);
          return;
        }
        throw profilesError;
      }

      const workerProfiles = (profilesData || []) as WorkerProfileWithUser[];
      setProfiles(workerProfiles);

      // Fetch active guardrails
      const { data: guardrailsData, error: guardrailsError } = await supabase
        .from('classification_guardrails')
        .select('*')
        .eq('company_id', company.id)
        .eq('resolved', false)
        .order('detected_at', { ascending: false });
      if (guardrailsError) throw guardrailsError;

      setGuardrails((guardrailsData || []) as ClassificationGuardrailRow[]);

      // Fetch contractor invoices
      const { data: invoicesData } = await supabase
        .from('contractor_invoices')
        .select('*')
        .eq('company_id', company.id)
        .order('created_at', { ascending: false })
        .limit(50);

      setContractorInvoices((invoicesData || []) as ContractorInvoiceRow[]);

      // Calculate stats
      const now = new Date();
      const w2Workers = workerProfiles.filter(p => p.classification === 'w2_employee');
      const contractors = workerProfiles.filter(p => p.classification === '1099_contractor');
      const activeGuardrailsList = (guardrailsData || []) as ClassificationGuardrailRow[];

      setStats({
        totalWorkers: workerProfiles.length,
        w2Count: w2Workers.length,
        contractorCount: contractors.length,
        activeGuardrails: activeGuardrailsList.length,
        violationCount: activeGuardrailsList.filter(g => g.severity === 'violation').length,
        warningCount: activeGuardrailsList.filter(g => g.severity === 'warning').length,
        missingW9Count: contractors.filter(c => !c.w9_received).length,
        expiredInsuranceCount: contractors.filter(c =>
          c.insurance_expiry && new Date(c.insurance_expiry) < now
        ).length,
        reviewsDue: workerProfiles.filter(p =>
          p.next_review_date && new Date(p.next_review_date) <= now
        ).length,
      });
    } catch (err: unknown) {
      console.error('Error fetching workforce data:', err);
      const msg = err instanceof Error ? err.message : String(err);
      const isSchemaMissing =
        msg.includes('does not exist') ||
        msg.includes('relation') ||
        msg.includes('could not find');
      if (!isSchemaMissing) {
        setError('Failed to load workforce data');
      }
    } finally {
      setIsLoading(false);
    }
  }, [company?.id]);

  // Scan every 1099 contractor for misclassification risk. Runs on the server
  // (src/lib/guardrail-scan.ts) so the rules, the error checks and the
  // duplicate guard are the same as the weekly compliance cron's.
  const runGuardrailScan = useCallback(async (): Promise<{ scanned: number; newIssues: number }> => {
    const res = await authedFetch('/api/workforce/?action=scan');
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body?.error || 'Scan failed');
    return { scanned: body.scanned ?? 0, newIssues: body.newIssues ?? 0 };
  }, []);

  // Create or update a worker profile
  const saveWorkerProfile = useCallback(async (
    userId: string,
    classification: WorkerClassification,
    profileData: Record<string, unknown>
  ) => {
    if (!company?.id || !dbUser?.id) return { error: 'Not authenticated' };

    const sixMonthsFromNow = new Date();
    sixMonthsFromNow.setMonth(sixMonthsFromNow.getMonth() + 6);

    const payload = {
      user_id: userId,
      company_id: company.id,
      classification,
      classified_by: dbUser.id,
      classified_at: new Date().toISOString(),
      last_review_date: new Date().toISOString(),
      next_review_date: sixMonthsFromNow.toISOString(),
      ...profileData,
    };

    const { data: existing } = await supabase
      .from('worker_profiles')
      .select('id')
      .eq('user_id', userId)
      .eq('company_id', company.id)
      .single();

    if (existing) {
      const { error } = await supabase
        .from('worker_profiles')
        .update(payload)
        .eq('id', existing.id);
      if (error) return { error: error.message };
    } else {
      const { error } = await supabase
        .from('worker_profiles')
        .insert(payload);
      if (error) return { error: error.message };
    }

    await fetchWorkforceData();
    return { error: null };
  }, [company?.id, dbUser?.id, fetchWorkforceData]);

  // Resolve a guardrail alert
  const resolveGuardrail = useCallback(async (guardrailId: string, notes: string) => {
    if (!dbUser?.id) return;

    const { error } = await supabase
      .from('classification_guardrails')
      .update({
        resolved: true,
        resolved_at: new Date().toISOString(),
        resolved_by: dbUser.id,
        resolution_notes: notes,
      })
      .eq('id', guardrailId);

    if (!error) {
      setGuardrails(prev => prev.filter(g => g.id !== guardrailId));
      setStats(prev => ({
        ...prev,
        activeGuardrails: Math.max(0, prev.activeGuardrails - 1),
      }));
    }
  }, [dbUser?.id]);

  useEffect(() => {
    fetchWorkforceData();
  }, [fetchWorkforceData]);

  return {
    profiles,
    guardrails,
    contractorInvoices,
    stats,
    isLoading,
    error,
    saveWorkerProfile,
    runGuardrailScan,
    resolveGuardrail,
    refetch: fetchWorkforceData,
  };
}
