'use client';

import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import { authedFetch } from '@/lib/authed-fetch';
import { useAuth } from '@/contexts/AuthContext';
import type { Quote } from '@/types/database';

export interface QuoteWithDetails extends Quote {
  customer: {
    id: string;
    name: string;
    email: string | null;
    phone: string | null;
    sms_consent?: boolean;
  } | null;
  lead: {
    id: string;
    name: string;
    service_requested: string | null;
  } | null;
}

interface QuoteStats {
  total: number;
  draft: number;
  sent: number;
  viewed: number;
  approved: number;
  rejected: number;
  expired: number;
  totalValue: number;
  approvedValue: number;
  conversionRate: number;
}

interface UseQuotesReturn {
  quotes: QuoteWithDetails[];
  stats: QuoteStats;
  isLoading: boolean;
  error: string | null;
  refetch: () => Promise<void>;
  createQuote: (quote: Partial<Quote>) => Promise<{ data: Quote | null; error: Error | null }>;
  updateQuote: (id: string, updates: Partial<Quote>) => Promise<{ error: Error | null }>;
  deleteQuote: (id: string) => Promise<{ error: Error | null }>;
  sendQuote: (id: string) => Promise<{ error: Error | null }>;
}

export function useQuotes(): UseQuotesReturn {
  const { company } = useAuth();
  const [quotes, setQuotes] = useState<QuoteWithDetails[]>([]);
  const [stats, setStats] = useState<QuoteStats>({
    total: 0,
    draft: 0,
    sent: 0,
    viewed: 0,
    approved: 0,
    rejected: 0,
    expired: 0,
    totalValue: 0,
    approvedValue: 0,
    conversionRate: 0,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchQuotes = useCallback(async () => {
    if (!company?.id) return;

    setIsLoading(true);
    setError(null);

    try {
      const { data, error: fetchError } = await supabase
        .from('quotes')
        .select(`
          *,
          customer:customers(id, name, email, phone, sms_consent),
          lead:leads(id, name, service_requested)
        `)
        .eq('company_id', company.id)
        .order('created_at', { ascending: false });

      if (fetchError) {
        throw fetchError;
      }

      const quotesData = (data as unknown as QuoteWithDetails[]) || [];
      setQuotes(quotesData);

      // Calculate stats
      const approved = quotesData.filter((q) => q.status === 'approved');
      const rejected = quotesData.filter((q) => q.status === 'rejected');
      const decidedCount = approved.length + rejected.length;

      setStats({
        total: quotesData.length,
        draft: quotesData.filter((q) => q.status === 'draft').length,
        sent: quotesData.filter((q) => q.status === 'sent').length,
        viewed: quotesData.filter((q) => q.status === 'viewed').length,
        approved: approved.length,
        rejected: rejected.length,
        expired: quotesData.filter((q) => q.status === 'expired').length,
        totalValue: quotesData.reduce((sum, q) => sum + (q.total || 0), 0),
        approvedValue: approved.reduce((sum, q) => sum + (q.total || 0), 0),
        conversionRate: decidedCount > 0 ? Math.round((approved.length / decidedCount) * 100) : 0,
      });
    } catch (err) {
      console.error('Error fetching quotes:', err);
      setError('Failed to load quotes');
    } finally {
      setIsLoading(false);
    }
  }, [company?.id]);

  const createQuote = async (quoteData: Partial<Quote>) => {
    if (!company?.id) {
      return { data: null, error: new Error('No company found') };
    }

    try {
      const { data, error: insertError } = await supabase
        .from('quotes')
        .insert({
          ...quoteData,
          company_id: company.id,
          status: 'draft',
        })
        .select()
        .single();

      if (insertError) {
        return { data: null, error: insertError };
      }

      await fetchQuotes();
      return { data: data as Quote, error: null };
    } catch (err) {
      return { data: null, error: err as Error };
    }
  };

  const updateQuote = async (id: string, updates: Partial<Quote>) => {
    try {
      const { error: updateError } = await supabase
        .from('quotes')
        .update(updates)
        .eq('id', id);

      if (updateError) {
        return { error: updateError };
      }

      await fetchQuotes();
      return { error: null };
    } catch (err) {
      return { error: err as Error };
    }
  };

  const deleteQuote = async (id: string) => {
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData?.session?.access_token;

      if (!token) {
        return { error: new Error('Not authenticated. Please log in again.') };
      }

      const res = await fetch('/api/quote/delete', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ quoteId: id }),
      });

      const result = await res.json();

      if (!res.ok) {
        return { error: new Error(result.error || 'Failed to delete quote') };
      }

      await fetchQuotes();
      return { error: null };
    } catch (err) {
      return { error: err as Error };
    }
  };

  const sendQuote = async (id: string) => {
    try {
      const quote = quotes.find((q) => q.id === id);

      if (!quote?.customer_id) {
        return { error: new Error('Cannot send quote: No customer attached. Please select a customer first.') };
      }

      const { error: updateError } = await supabase
        .from('quotes')
        .update({
          status: 'sent',
          sent_at: new Date().toISOString(),
        })
        .eq('id', id);

      if (updateError) {
        return { error: updateError };
      }
      const quoteLink = `${window.location.origin}/quote/${id}`;

      // Send SMS notification if customer has phone number and has consented
      if (quote?.customer?.phone && quote?.customer?.sms_consent && company?.id) {
        try {
          await authedFetch('/api/sms', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              to: quote.customer.phone,
              template: 'quote_sent',
              data: {
                customerName: quote.customer.name || 'Customer',
                companyName: company.name || 'Our team',
                quoteLink,
              },
              companyId: company.id,
              customerId: quote.customer.id,
            }),
          });
        } catch {
          // SMS is optional - don't fail if it fails
          console.log('SMS notification skipped or failed for quote:', id);
        }
      }

      // Send email notification if customer has email
      if (quote?.customer?.email && company?.id) {
        try {
          await authedFetch('/api/quote/send', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              to: quote.customer.email,
              customerName: quote.customer.name || 'Customer',
              quoteNumber: quote.quote_number || `Q-${id.slice(0, 8)}`,
              total: quote.total || 0,
              quoteLink,
              companyName: company.name,
            }),
          });
        } catch {
          // Email is optional - don't fail if it fails
          console.log('Email notification skipped or failed for quote:', id);
        }
      }

      await fetchQuotes();
      return { error: null };
    } catch (err) {
      return { error: err as Error };
    }
  };

  useEffect(() => {
    fetchQuotes();
  }, [fetchQuotes]);

  // Set up real-time subscription
  useEffect(() => {
    if (!company?.id) return;

    const subscription = supabase
      .channel('quotes-changes')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'quotes',
          filter: `company_id=eq.${company.id}`,
        },
        () => {
          fetchQuotes();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(subscription);
    };
  }, [company?.id, fetchQuotes]);

  return {
    quotes,
    stats,
    isLoading,
    error,
    refetch: fetchQuotes,
    createQuote,
    updateQuote,
    deleteQuote,
    sendQuote,
  };
}
