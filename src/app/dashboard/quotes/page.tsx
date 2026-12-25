'use client'

import { useEffect, useState, useCallback, useRef, Suspense } from 'react'
import { supabase } from '@/lib/supabase'
import { authedFetch } from '@/lib/authed-fetch'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { useAuth } from '@/contexts/AuthContext'
import { usePermissions } from '@/hooks/usePermissions'
import { QUOTE_FREQUENCIES, DEFAULT_QUOTE_FREQUENCY, frequencySuffix } from '@/lib/quote-frequency'
import { computeQuoteTotals } from '@/lib/totals'
import { resolveDefaultTaxRate } from '@/lib/sales-tax'
import { matchesQuoteFilter, computeQuoteFunnelStats, REMINDER_ATTRIBUTION_WINDOW_DAYS } from '@/lib/quote-status'
import { canSendQuoteDirectly } from '@/lib/quote-approval'
import type { AdminPermissions } from '@/lib/permissions'
import { usePriceBook } from '@/hooks/usePriceBook'
import { priceBookItemToLine } from '@/lib/price-book'
import { resolveCustomerLanguage } from '@/lib/languages'

interface QuoteItem {
  id: string
  description: string
  quantity: number
  unit_price: number
  total_price: number
}

interface Quote {
  id: string
  quote_number: string
  customer_id: string
  customer: { id: string; name: string; email: string; phone: string | null; sms_consent?: boolean } | null
  status: string
  subtotal: number
  tax_rate: number
  tax_amount: number
  total: number
  notes: string
  valid_until: string
  created_by: string | null
  sent_by: string | null
  created_at: string
  sent_at: string | null
  follow_up_date: string | null
  last_followed_up_at: string | null
  reminder_count?: number | null
  last_reminder_at?: string | null
  approved_at?: string | null
  deposit_required?: boolean
  deposit_amount?: number | null
  deposit_percentage?: number | null
  deposit_paid?: boolean
  items?: QuoteItem[]
  creator?: { full_name: string } | null
  sender?: { full_name: string } | null
}

// How far "Followed Up" pushes the next follow-up date.
const FOLLOW_UP_SNOOZE_DAYS = 3
const AUTO_FOLLOW_UP_NUDGE_KEY = 'quotes.autoFollowUpNudgeHiddenUntil'

function getFollowUpStatus(quote: Quote): 'overdue' | 'due_today' | 'upcoming' | 'auto_stale' | null {
  const now = new Date()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())

  // Check explicit follow-up date first
  if (quote.follow_up_date && ['sent', 'viewed'].includes(quote.status)) {
    const followUp = new Date(quote.follow_up_date + 'T00:00:00')
    if (followUp < today) return 'overdue'
    if (followUp.getTime() === today.getTime()) return 'due_today'
    const threeDaysOut = new Date(today)
    threeDaysOut.setDate(threeDaysOut.getDate() + 3)
    if (followUp <= threeDaysOut) return 'upcoming'
  }

  // Auto-detect stale sent/viewed quotes (sent 3+ days ago, no follow-up date set)
  if (['sent', 'viewed'].includes(quote.status) && !quote.follow_up_date) {
    const sentDate = quote.sent_at ? new Date(quote.sent_at) : new Date(quote.created_at)
    const daysSinceSent = Math.floor((now.getTime() - sentDate.getTime()) / (1000 * 60 * 60 * 24))
    if (daysSinceSent >= 3) return 'auto_stale'
  }

  return null
}

function Loading() {
  return (
    <div className="flex items-center justify-center min-h-screen">
      <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
    </div>
  )
}

function QuotesContent() {
  const [quotes, setQuotes] = useState<Quote[]>([])
  const [customers, setCustomers] = useState<{ id: string; name: string; email: string; state?: string | null; address?: string | null }[]>([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState<string>('all')
  const [showModal, setShowModal] = useState(false)
  const [editingQuote, setEditingQuote] = useState<Quote | null>(null)
  const [showNewQuoteDropdown, setShowNewQuoteDropdown] = useState(false)
  const [sendingQuoteId, setSendingQuoteId] = useState<string | null>(null)
  const [deletingQuoteId, setDeletingQuoteId] = useState<string | null>(null)
  const [remindingQuoteId, setRemindingQuoteId] = useState<string | null>(null)
  // null = unknown (still loading, or the table is unavailable); never nudge on unknown.
  const [autoFollowUpEnabled, setAutoFollowUpEnabled] = useState<boolean | null>(null)
  const [nudgeDismissed, setNudgeDismissed] = useState(true)
  const [historyQuoteId, setHistoryQuoteId] = useState<string | null>(null)
  const [editHistory, setEditHistory] = useState<{ id: string; editor_name: string; change_summary: string; revision_number: number; changes: Record<string, { old: unknown; new: unknown }>; created_at: string }[]>([])
  const [loadingHistory, setLoadingHistory] = useState(false)

  const router = useRouter()
  const searchParams = useSearchParams()
  const customerFilter = searchParams.get('customer')
  const statusParam = searchParams.get('status')

  // Deep links such as the approval-request email's ?status=pending_approval
  // should open on that tab.
  useEffect(() => {
    if (statusParam) setFilter(statusParam)
  }, [statusParam])

  // The "let Jenny follow up" nudge stays hidden for two weeks once dismissed.
  useEffect(() => {
    try {
      const until = Number(localStorage.getItem(AUTO_FOLLOW_UP_NUDGE_KEY) || 0)
      setNudgeDismissed(until > Date.now())
    } catch {
      setNudgeDismissed(false)
    }
  }, [])

  const dismissAutoFollowUpNudge = () => {
    setNudgeDismissed(true)
    try {
      localStorage.setItem(AUTO_FOLLOW_UP_NUDGE_KEY, String(Date.now() + 14 * 24 * 60 * 60 * 1000))
    } catch {
      // Private mode or blocked storage: the nudge simply returns next visit.
    }
  }
  const { user, dbUser, company, isLoading: authLoading } = useAuth()

  // Get company_id from AuthContext
  const companyId = dbUser?.company_id || null

  const fetchQuotes = useCallback(async (compId: string) => {
    // Step 1: Fetch quotes with customer and items (no FK hints for creator/sender
    // since those have multiple FKs to users table and hint names may not match)
    let query = supabase
      .from('quotes')
      .select(`
        *,
        customer:customers(id, name, email, phone, sms_consent),
        items:quote_items(id, description, quantity, unit_price, total_price, sort_order)
      `)
      .eq('company_id', compId)
      .order('created_at', { ascending: false })

    // Tabs are applied client-side (see matchesQuoteFilter) so the stats cards
    // always reflect the whole company and the Sent tab can include quotes
    // that have since been accepted or declined.
    if (customerFilter) {
      query = query.eq('customer_id', customerFilter)
    }

    let { data, error } = await query

    // Fallback: if the join query fails, try without the items join
    if (error) {
      console.error('Error fetching quotes with joins:', error)
      let fallbackQuery = supabase
        .from('quotes')
        .select(`*, customer:customers(id, name, email, phone, sms_consent)`)
        .eq('company_id', compId)
        .order('created_at', { ascending: false })

      if (customerFilter) {
        fallbackQuery = fallbackQuery.eq('customer_id', customerFilter)
      }

      const fallback = await fallbackQuery
      if (!fallback.error) {
        data = (fallback.data || []).map((q: Record<string, unknown>) => ({ ...q, items: [] }))
        error = null
      }
    }

    if (error || !data) {
      console.error('Error fetching quotes:', error)
      setLoading(false)
      return
    }

    // Step 2: For quotes where the items join returned empty but total > 0,
    // fetch items separately (handles cases where join silently returns empty)
    const quotesNeedingItems = data.filter(
      (q: Record<string, unknown>) =>
        (!q.items || (q.items as unknown[]).length === 0) &&
        (Number(q.total) > 0 || Number(q.subtotal) > 0)
    )

    if (quotesNeedingItems.length > 0) {
      const quoteIds = quotesNeedingItems.map((q: Record<string, unknown>) => q.id as string)
      const { data: separateItems } = await supabase
        .from('quote_items')
        .select('*')
        .in('quote_id', quoteIds)
        .order('sort_order', { ascending: true })

      if (separateItems && separateItems.length > 0) {
        const itemsByQuote: Record<string, typeof separateItems> = {}
        for (const item of separateItems) {
          if (!itemsByQuote[item.quote_id]) itemsByQuote[item.quote_id] = []
          itemsByQuote[item.quote_id].push(item)
        }
        data = data.map((q: Record<string, unknown>) => ({
          ...q,
          items: (itemsByQuote[q.id as string] || q.items || []),
        }))
      }
    }

    // Step 3: Fetch creator/sender info separately (avoids FK hint issues)
    const creatorIds = [...new Set(data.filter((q: Record<string, unknown>) => q.created_by).map((q: Record<string, unknown>) => q.created_by as string))]
    const senderIds = [...new Set(data.filter((q: Record<string, unknown>) => q.sent_by).map((q: Record<string, unknown>) => q.sent_by as string))]
    const allUserIds = [...new Set([...creatorIds, ...senderIds])]

    let usersMap: Record<string, string> = {}
    if (allUserIds.length > 0) {
      const { data: usersData } = await supabase
        .from('users')
        .select('id, full_name')
        .in('id', allUserIds)
      if (usersData) {
        for (const u of usersData) {
          usersMap[u.id] = u.full_name
        }
      }
    }

    setQuotes(
      data.map((q: Record<string, unknown>) => ({
        ...q,
        creator: q.created_by && usersMap[q.created_by as string]
          ? { full_name: usersMap[q.created_by as string] }
          : null,
        sender: q.sent_by && usersMap[q.sent_by as string]
          ? { full_name: usersMap[q.sent_by as string] }
          : null,
      })) as Quote[]
    )
    setLoading(false)
  }, [customerFilter])

  // Is Jenny's automatic quote follow-up switched on for this company?
  const fetchAutoFollowUp = async (compId: string) => {
    const { data, error } = await supabase
      .from('jenny_action_configs')
      .select('enabled')
      .eq('company_id', compId)
      .eq('action_type', 'quote_follow_up')
      .maybeSingle()
    if (error) {
      setAutoFollowUpEnabled(null)
      return
    }
    setAutoFollowUpEnabled(data?.enabled === true)
  }

  const fetchCustomers = async (compId: string) => {
    const { data } = await supabase
      .from('customers')
      .select('id, name, email, state, address, preferred_language')
      .eq('company_id', compId)
      .order('name')
    setCustomers(data || [])
  }

  useEffect(() => {
    // Wait for auth to finish loading
    if (authLoading) return

    // Redirect if not authenticated
    if (!user) {
      router.push('/auth/login')
      return
    }

    // Fetch data once we have a company_id
    if (companyId) {
      fetchQuotes(companyId)
      fetchCustomers(companyId)
      fetchAutoFollowUp(companyId)
    } else {
      // No company_id yet, stop loading to avoid infinite loop
      setLoading(false)
    }
  }, [authLoading, user, companyId, router, fetchQuotes])

  useEffect(() => {
    if (companyId) {
      fetchQuotes(companyId)
    }
  }, [companyId, customerFilter, fetchQuotes])

  const updateQuoteStatus = async (quoteId: string, newStatus: string) => {
    const now = new Date().toISOString()
    const { error } = await supabase
      .from('quotes')
      // Stamp approved_at on a manual acceptance too, so reminder attribution
      // and reports see the same date the customer-facing approval sets.
      .update({ status: newStatus, updated_at: now, ...(newStatus === 'approved' ? { approved_at: now } : {}) })
      .eq('id', quoteId)

    if (error) {
      alert('Failed to update quote status: ' + error.message)
      return
    }

    if (companyId) fetchQuotes(companyId)
  }

  // Fetch a single quote by ID and send it (used by Save & Send)
  const fetchAndSendQuote = async (quoteId: string) => {
    if (!companyId) return

    const { data, error } = await supabase
      .from('quotes')
      .select(`*, customer:customers(id, name, email, phone, sms_consent), items:quote_items(*)`)
      .eq('id', quoteId)
      .single()

    if (error || !data) {
      alert('Quote saved but failed to send: Could not reload quote')
      if (companyId) fetchQuotes(companyId)
      return
    }

    await sendQuote(data as Quote)
  }

  const sendQuote = async (quote: Quote) => {
    if (!companyId) return

    if (!quote.customer_id || !quote.customer) {
      alert('Cannot send quote: No customer attached. Please edit the quote and select a customer first.')
      return
    }

    if (!quote.customer.email && !quote.customer.phone) {
      alert('Cannot send quote: Customer has no email or phone number. Please update the customer contact info first.')
      return
    }

    setSendingQuoteId(quote.id)

    // Update quote status to sent
    const { error } = await supabase
      .from('quotes')
      .update({ status: 'sent', sent_at: new Date().toISOString(), updated_at: new Date().toISOString(), ...(user ? { sent_by: user.id } : {}) })
      .eq('id', quote.id)

    if (error) {
      alert('Failed to send quote: ' + error.message)
      setSendingQuoteId(null)
      return
    }

    const quoteLink = `${window.location.origin}/quote/${quote.id}`

    const notifications: string[] = []

    // Send SMS if customer has phone and has consented
    if (quote.customer?.phone && quote.customer?.sms_consent) {
      try {
        const smsRes = await authedFetch('/api/sms', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            to: quote.customer.phone,
            template: 'quote_sent',
            data: {
              customerName: quote.customer.name || 'Customer',
              companyName: company?.name || 'Our team',
              quoteLink,
            },
            companyId: companyId,
            customerId: quote.customer.id,
          }),
        })
        if (smsRes.ok) {
          notifications.push('SMS sent')
        } else {
          const smsData = await smsRes.json().catch(() => ({}))
          console.error('SMS failed:', smsData)
          const smsError = smsData.details || smsData.error || 'check Twilio config'
          notifications.push('SMS failed: ' + smsError)
        }
      } catch (err) {
        console.error('SMS error:', err)
        notifications.push('SMS failed: network error')
      }
    } else if (quote.customer?.phone && !quote.customer?.sms_consent) {
      notifications.push('SMS skipped: customer has not consented to texts')
    }

    // Send email if customer has email
    if (quote.customer?.email) {
      try {
        const emailRes = await authedFetch('/api/quote/send', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            to: quote.customer.email,
            customerName: quote.customer.name || 'Customer',
            quoteNumber: quote.quote_number || `Q-${quote.id.slice(0, 8)}`,
            items: quote.items?.map(i => ({
              description: i.description,
              quantity: i.quantity,
              unit_price: i.unit_price,
              total: i.total_price,
            })),
            subtotal: quote.subtotal,
            taxRate: quote.tax_rate,
            taxAmount: quote.tax_amount,
            total: quote.total,
            validUntil: quote.valid_until,
            notes: quote.notes,
            quoteLink,
            companyName: company?.name,
          }),
        })
        if (emailRes.ok) {
          notifications.push('Email sent')
        } else {
          notifications.push('Email failed')
        }
      } catch {
        notifications.push('Email failed: network error')
      }
    }

    setSendingQuoteId(null)
    if (companyId) fetchQuotes(companyId)

    // Show notification summary
    if (notifications.length > 0) {
      alert('Quote sent!\n\n' + notifications.join('\n'))
    }
  }

  const convertToInvoice = async (quote: Quote) => {
    if (!companyId) return

    // Guard against duplicate conversion — a quote should map to a single
    // invoice. Without this, clicking "Invoice" again creates a second invoice
    // from the same quote.
    const { data: existingInvoices, error: existingError } = await supabase
      .from('invoices')
      .select('id, invoice_number')
      .eq('quote_id', quote.id)
      .order('created_at', { ascending: true })
      .limit(1)

    if (existingError) {
      console.error('Error checking for existing invoice:', existingError)
      alert('Could not verify whether this quote was already invoiced. Please try again.')
      return
    }

    const existingInvoice = existingInvoices?.[0]
    if (existingInvoice) {
      alert(`This quote has already been converted to invoice ${existingInvoice.invoice_number || existingInvoice.id.slice(0, 8)}. Open the Invoices page to view or send it.`)
      return
    }

    // Create invoice from quote
    const { data: invoice, error } = await supabase
      .from('invoices')
      .insert({
        company_id: companyId,
        customer_id: quote.customer_id,
        quote_id: quote.id,
        subtotal: quote.subtotal,
        tax_rate: quote.tax_rate,
        tax_amount: quote.tax_amount,
        total: quote.total,
        status: 'draft',
        notes: quote.notes,
        due_date: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0], // 30 days
      })
      .select()
      .single()

    if (error) {
      console.error('Error creating invoice:', error)
      alert('Error creating invoice')
      return
    }

    // Copy quote items to invoice items
    if (quote.items && quote.items.length > 0) {
      const invoiceItems = quote.items.map(item => ({
        invoice_id: invoice.id,
        description: item.description,
        quantity: item.quantity,
        unit_price: item.unit_price,
        total_price: item.total_price,
      }))

      const { error: itemsError } = await supabase.from('invoice_items').insert(invoiceItems)
      if (itemsError) {
        // An invoice with a total and no lines would reach the customer as "No items"
        console.error('Error copying quote items to invoice:', itemsError)
        await supabase.from('invoices').delete().eq('id', invoice.id)
        alert('Error creating invoice')
        return
      }
    }

    // Update quote status
    await supabase
      .from('quotes')
      .update({ status: 'approved', approved_at: new Date().toISOString(), updated_at: new Date().toISOString() })
      .eq('id', quote.id)

    fetchQuotes(companyId)
    alert('Invoice created! Go to Invoices to send it.')
  }

  const duplicateQuote = async (quote: Quote) => {
    if (!companyId) return

    const { data: newQuote, error } = await supabase
      .from('quotes')
      .insert({
        company_id: companyId,
        customer_id: quote.customer_id,
        subtotal: quote.subtotal,
        tax_rate: quote.tax_rate,
        tax_amount: quote.tax_amount,
        total: quote.total,
        notes: quote.notes,
        status: 'draft',
        valid_until: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
        ...(user ? { created_by: user.id } : {}),
      })
      .select()
      .single()

    if (error) {
      alert('Failed to duplicate quote: ' + error.message)
      return
    }

    if (newQuote && quote.items) {
      const newItems = quote.items.map(item => ({
        quote_id: newQuote.id,
        description: item.description,
        quantity: item.quantity,
        unit_price: item.unit_price,
        total_price: item.total_price,
      }))
      await supabase.from('quote_items').insert(newItems)
    }

    fetchQuotes(companyId)
  }

  const { can } = usePermissions()
  const isOwnerOrAdmin = can('quotes')

  // Quote approval workflow: determine if current user can send directly
  const approvalSettings = (company as Record<string, unknown> | null)?.quote_approval_settings as { required?: boolean; approver_ids?: string[] } | null
  const isOwner = dbUser?.role === 'owner'
  const isDesignatedApprover = approvalSettings?.approver_ids?.includes(user?.id || '') || false
  // Single source of truth — shared with the smart-quote builder and the
  // server-side gate in /api/quote/save — for whether this user may send a
  // quote straight to the customer, or must route it for owner approval.
  const canSendDirectly = canSendQuoteDirectly({
    role: dbUser?.role,
    userId: user?.id,
    adminPermissions: (dbUser as Record<string, unknown> | null)?.admin_permissions as AdminPermissions | null,
    approvalSettings,
  })
  // Can approve pending quotes
  const canApproveQuotes = isOwner || isDesignatedApprover

  const submitForApproval = async (quote: Quote) => {
    if (!companyId) return

    if (!quote.customer_id || !quote.customer) {
      alert('Cannot submit quote: No customer attached. Please edit the quote and select a customer first.')
      return
    }

    setSendingQuoteId(quote.id)

    const { error } = await supabase
      .from('quotes')
      .update({ status: 'pending_approval', updated_at: new Date().toISOString() })
      .eq('id', quote.id)

    if (error) {
      alert('Failed to submit quote for approval: ' + error.message)
      setSendingQuoteId(null)
      return
    }

    // Notify owner(s) via SMS and email
    const quoteNum = quote.quote_number || `Q-${quote.id.slice(0, 8)}`
    const dashboardLink = `${window.location.origin}/dashboard/quotes?status=pending_approval`
    try {
      const { data: owners } = await supabase
        .from('users')
        .select('phone, full_name, email')
        .eq('company_id', companyId)
        .in('role', ['owner', 'admin', 'worker_admin'])

      if (owners) {
        for (const owner of owners) {
          // Send SMS
          if (owner.phone) {
            await authedFetch('/api/sms', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                to: owner.phone,
                template: 'custom',
                data: {
                  message: `Quote ${quoteNum} for ${quote.customer?.name || 'a customer'} ($${quote.total?.toLocaleString()}) needs your approval. Open your dashboard to review.`,
                },
                companyId,
              }),
            })
          }
          // Send email
          if (owner.email) {
            await authedFetch('/api/quote/notify-approval', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                to: owner.email,
                ownerName: owner.full_name || 'Boss',
                quoteNumber: quoteNum,
                customerName: quote.customer?.name || 'Customer',
                total: quote.total,
                itemCount: quote.items?.length || 0,
                submittedBy: dbUser?.full_name,
                dashboardLink,
              }),
            })
          }
        }
      }
    } catch {
      console.log('Owner notification skipped or failed for quote:', quote.id)
    }

    setSendingQuoteId(null)
    if (companyId) fetchQuotes(companyId)
  }

  const approveAndSend = async (quote: Quote) => {
    if (!companyId) return
    // Use the existing sendQuote function which handles status update + notifications
    await sendQuote(quote)
  }

  const returnToDraft = async (quote: Quote) => {
    if (!companyId) return
    const { error } = await supabase
      .from('quotes')
      .update({ status: 'draft', updated_at: new Date().toISOString() })
      .eq('id', quote.id)

    if (error) {
      alert('Failed to return quote to draft: ' + error.message)
      return
    }
    if (companyId) fetchQuotes(companyId)
  }

  const deleteQuote = async (quote: Quote) => {
    if (!companyId) return
    const quoteLabel = quote.quote_number || `Q-${quote.id.slice(0, 8)}`
    if (!confirm(`Are you sure you want to delete quote ${quoteLabel}? This cannot be undone.`)) return

    setDeletingQuoteId(quote.id)

    try {
      const { data: sessionData } = await supabase.auth.getSession()
      const token = sessionData?.session?.access_token

      if (!token) {
        alert('Your session has expired. Please refresh the page and log in again.')
        setDeletingQuoteId(null)
        return
      }

      const res = await fetch('/api/quote/delete', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ quoteId: quote.id }),
      })

      const result = await res.json()

      if (!res.ok) {
        alert(result.error || 'Failed to delete quote')
        setDeletingQuoteId(null)
        return
      }

      if (companyId) fetchQuotes(companyId)
    } catch {
      alert('Failed to delete quote. Please try again.')
    }

    setDeletingQuoteId(null)
  }

  // Records that you reached out yourself (a call, a visit) and pushes the
  // next follow-up out so the amber flag clears instead of nagging again
  // tomorrow.
  const markAsFollowedUp = async (quote: Quote) => {
    if (!companyId) return
    const next = new Date()
    next.setDate(next.getDate() + FOLLOW_UP_SNOOZE_DAYS)
    const { error } = await supabase
      .from('quotes')
      .update({
        last_followed_up_at: new Date().toISOString(),
        follow_up_date: next.toISOString().slice(0, 10),
        updated_at: new Date().toISOString(),
      })
      .eq('id', quote.id)

    if (error) {
      alert('Failed to update follow-up status: ' + error.message)
      return
    }
    if (companyId) fetchQuotes(companyId)
  }

  // Sends the customer a check-in by text (opted-in only) and/or email with
  // the quote link. The server stamps the quote and logs it to the Jenny feed.
  const sendReminder = async (quote: Quote) => {
    if (!companyId) return
    const who = quote.customer?.name || 'this customer'
    const channels = [
      quote.customer?.phone && quote.customer?.sms_consent ? 'text' : null,
      quote.customer?.email ? 'email' : null,
    ].filter(Boolean)
    if (channels.length === 0) {
      alert(`Cannot send a reminder: ${who} has no email, and no phone number with text consent.`)
      return
    }
    const nth = (quote.reminder_count || 0) + 1
    if (!confirm(`Send reminder ${nth} to ${who} by ${channels.join(' and ')} now?`)) return

    setRemindingQuoteId(quote.id)
    try {
      const { data: sessionData } = await supabase.auth.getSession()
      const token = sessionData?.session?.access_token
      if (!token) {
        alert('Your session has expired. Please refresh the page and log in again.')
        return
      }
      const res = await fetch('/api/quote/remind', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ quoteId: quote.id }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        alert('Reminder not sent: ' + (data.error || 'unknown error'))
        return
      }
      const sent = [data.result?.sms === 'sent' ? 'text' : null, data.result?.email === 'sent' ? 'email' : null].filter(Boolean)
      const autoTip = autoFollowUpEnabled === false
        ? '\n\nTip: Jenny can send these for you automatically. Turn on Quote Follow-Up under Jenny Actions in the sidebar.'
        : ''
      alert(`Reminder sent to ${who} by ${sent.join(' and ')}.${data.result?.error ? `\n\nNote: ${data.result.error}` : ''}${autoTip}`)
      if (companyId) fetchQuotes(companyId)
    } finally {
      setRemindingQuoteId(null)
    }
  }

  const setFollowUpDate = async (quoteId: string, date: string | null) => {
    if (!companyId) return
    const { error } = await supabase
      .from('quotes')
      .update({ follow_up_date: date, updated_at: new Date().toISOString() })
      .eq('id', quoteId)

    if (error) {
      alert('Failed to set follow-up date: ' + error.message)
      return
    }
    if (companyId) fetchQuotes(companyId)
  }

  const viewEditHistory = async (quoteId: string) => {
    setHistoryQuoteId(quoteId)
    setLoadingHistory(true)
    try {
      const { data: sessionData } = await supabase.auth.getSession()
      const token = sessionData?.session?.access_token
      if (!token) return

      const res = await fetch(`/api/quote/edit-history?quoteId=${quoteId}`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      const data = await res.json()
      setEditHistory(data.history || [])
    } catch {
      console.error('Failed to load edit history')
    } finally {
      setLoadingHistory(false)
    }
  }

  const canDeleteQuote = (quote: Quote) => {
    // Approved quotes cannot be deleted by anyone
    if (quote.status === 'approved') return false
    // Owner/Admin can delete any non-approved quote
    if (isOwnerOrAdmin) return true
    // Workers can only delete their own draft or pending_approval quotes
    return ['draft', 'pending_approval'].includes(quote.status) && quote.created_by === user?.id
  }

  const statusColors: Record<string, string> = {
    draft: 'bg-gray-100 text-gray-700',
    pending_approval: 'bg-orange-100 text-orange-700',
    sent: 'bg-blue-100 text-blue-700',
    viewed: 'bg-purple-100 text-purple-700',
    approved: 'bg-green-100 text-green-700',
    rejected: 'bg-red-100 text-red-700',
    expired: 'bg-yellow-100 text-yellow-700',
  }

  const statusLabels: Record<string, string> = {
    draft: 'Draft',
    pending_approval: 'Pending Approval',
    sent: 'Sent',
    viewed: 'Viewed',
    approved: 'Accepted',
    rejected: 'Declined',
    expired: 'Expired',
  }

  if (loading) {
    return <Loading />
  }

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Quotes</h1>
        <div className="relative">
          <button
            onClick={() => setShowNewQuoteDropdown(!showNewQuoteDropdown)}
            className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 flex items-center gap-2"
          >
            + New Quote
            <svg className={`w-4 h-4 transition-transform ${showNewQuoteDropdown ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
            </svg>
          </button>
          {showNewQuoteDropdown && (
            <div className="absolute right-0 mt-2 w-72 bg-white rounded-xl shadow-lg border border-gray-200 z-50 overflow-hidden">
              <Link
                href="/dashboard/smart-quote"
                className="block px-4 py-3 hover:bg-blue-50 transition-colors border-b border-gray-100"
                onClick={() => setShowNewQuoteDropdown(false)}
              >
                <div className="flex items-center gap-3">
                  <span className="text-2xl">📝</span>
                  <div>
                    <div className="font-semibold text-gray-900">Smart Quote</div>
                    <div className="text-xs text-gray-500">AI-powered with voice, photo & tiered pricing</div>
                  </div>
                </div>
              </Link>
              <button
                onClick={() => {
                  setEditingQuote(null)
                  setShowModal(true)
                  setShowNewQuoteDropdown(false)
                }}
                className="block w-full text-left px-4 py-3 hover:bg-gray-50 transition-colors"
              >
                <div className="flex items-center gap-3">
                  <span className="text-2xl">⚡</span>
                  <div>
                    <div className="font-semibold text-gray-900">Quick Quote</div>
                    <div className="text-xs text-gray-500">Simple manual entry for fast quotes</div>
                  </div>
                </div>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="flex gap-2 mb-6 flex-wrap">
        {['all', 'needs_follow_up', 'draft', 'pending_approval', 'sent', 'viewed', 'approved', 'rejected'].map((status) => {
          const count = quotes.filter(q => matchesQuoteFilter(q, status, getFollowUpStatus(q) !== null)).length
          const needsFollowUpCount = status === 'needs_follow_up' ? count : 0
          const label = status === 'all' ? 'All' : status === 'needs_follow_up' ? 'Needs Follow-up' : statusLabels[status] || status
          return (
            <button
              key={status}
              onClick={() => setFilter(status)}
              title={status === 'sent' ? 'Every quote that has gone out to a customer, including ones since accepted or declined' : undefined}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                filter === status
                  ? status === 'needs_follow_up' ? 'bg-amber-600 text-white' : 'bg-blue-600 text-white'
                  : status === 'needs_follow_up' && needsFollowUpCount > 0
                    ? 'bg-amber-50 text-amber-700 border border-amber-300 hover:bg-amber-100'
                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              {label}{count > 0 && status !== 'all' ? ` (${count})` : ''}
            </button>
          )
        })}
      </div>

      {/* Follow-up Alert Banner */}
      {(() => {
        const followUpQuotes = quotes.filter(q => {
          const status = getFollowUpStatus(q)
          return status === 'overdue' || status === 'due_today'
        })
        if (followUpQuotes.length === 0) return null
        const overdueCount = followUpQuotes.filter(q => getFollowUpStatus(q) === 'overdue').length
        const dueTodayCount = followUpQuotes.filter(q => getFollowUpStatus(q) === 'due_today').length
        return (
          <div className="mb-6 bg-amber-50 border border-amber-300 rounded-xl p-4 flex items-start gap-3">
            <div className="text-amber-600 text-xl mt-0.5">&#9888;</div>
            <div className="flex-1">
              <h3 className="font-semibold text-amber-800">Quotes Need Follow-up</h3>
              <p className="text-sm text-amber-700 mt-1">
                {overdueCount > 0 && <span className="font-medium">{overdueCount} overdue</span>}
                {overdueCount > 0 && dueTodayCount > 0 && ' and '}
                {dueTodayCount > 0 && <span className="font-medium">{dueTodayCount} due today</span>}
                {' '}&mdash; follow up to close the deal!
              </p>
              <div className="flex gap-2 mt-2 flex-wrap">
                {followUpQuotes.slice(0, 5).map(q => (
                  <span key={q.id} className="inline-flex items-center gap-1 bg-white border border-amber-200 rounded-lg px-2 py-1 text-xs text-amber-800">
                    {q.quote_number || `Q-${q.id.slice(0, 8)}`} &middot; {q.customer?.name || 'Unknown'} &middot; ${q.total?.toLocaleString()}
                  </span>
                ))}
                {followUpQuotes.length > 5 && (
                  <span className="text-xs text-amber-600 py-1">+{followUpQuotes.length - 5} more</span>
                )}
              </div>
            </div>
            <button
              onClick={() => setFilter('needs_follow_up')}
              className="bg-amber-600 text-white px-3 py-1.5 rounded-lg text-sm hover:bg-amber-700 whitespace-nowrap"
            >
              View All
            </button>
          </div>
        )
      })()}

      {/* Nudge: automatic follow-up exists and is off, while quotes sit unanswered */}
      {autoFollowUpEnabled === false && !nudgeDismissed && quotes.some(q => getFollowUpStatus(q) !== null) && (
        <div className="mb-6 bg-blue-50 border border-blue-200 rounded-xl p-4 flex items-start gap-3">
          <div className="text-blue-600 text-xl mt-0.5">&#10024;</div>
          <div className="flex-1">
            <h3 className="font-semibold text-blue-900">Jenny can send these reminders for you</h3>
            <p className="text-sm text-blue-800 mt-1">
              Turn on Quote Follow-Up and Jenny will text or email customers about unanswered quotes after a few days, then stop after two tries. You keep the Send Reminder button for anything you want to handle yourself.
            </p>
          </div>
          <div className="flex items-center gap-2 whitespace-nowrap">
            <Link
              href="/dashboard/jenny-actions?action=quote_follow_up"
              className="bg-blue-600 text-white px-3 py-1.5 rounded-lg text-sm hover:bg-blue-700"
            >
              Set it up
            </Link>
            <button
              onClick={dismissAutoFollowUpNudge}
              className="text-sm text-blue-700 hover:text-blue-900 px-2 py-1.5"
              title="Hide for two weeks"
            >
              Not now
            </button>
          </div>
        </div>
      )}

      {/* Stats — sent vs. outcome, always across the whole company regardless of the active tab */}
      {(() => {
        const stats = computeQuoteFunnelStats(quotes)
        return (
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4 mb-6">
        <div className="bg-white p-4 rounded-lg border">
          <p className="text-sm text-gray-500">Total Quotes</p>
          <p className="text-2xl font-bold">{stats.total}</p>
        </div>
        <div className="bg-blue-50 p-4 rounded-lg border border-blue-200">
          <p className="text-sm text-blue-600">Sent</p>
          <p className="text-2xl font-bold text-blue-700">{stats.sentCount}</p>
          <p className="text-xs text-blue-600 mt-1">
            {stats.awaitingCount} awaiting response · ${stats.awaitingAmount.toLocaleString()}
          </p>
        </div>
        <div className="bg-green-50 p-4 rounded-lg border border-green-200">
          <p className="text-sm text-green-600">Accepted</p>
          <p className="text-2xl font-bold text-green-700">{stats.acceptedCount}</p>
          <p className="text-xs text-green-600 mt-1">${stats.acceptedAmount.toLocaleString()}</p>
        </div>
        <div className="bg-red-50 p-4 rounded-lg border border-red-200">
          <p className="text-sm text-red-600">Declined</p>
          <p className="text-2xl font-bold text-red-700">{stats.declinedCount}</p>
          <p className="text-xs text-red-600 mt-1">${stats.declinedAmount.toLocaleString()}</p>
        </div>
        <div className="bg-gray-50 p-4 rounded-lg border">
          <p className="text-sm text-gray-500">Conversion Rate</p>
          <p className="text-2xl font-bold">{stats.conversionRate}%</p>
          <p className="text-xs text-gray-500 mt-1">{stats.acceptedCount} of {stats.sentCount} sent</p>
        </div>
        <div
          className="bg-emerald-50 p-4 rounded-lg border border-emerald-200"
          title={`Quotes accepted within ${REMINDER_ATTRIBUTION_WINDOW_DAYS} days of a reminder, whether you sent it or Jenny did`}
        >
          <p className="text-sm text-emerald-700">Won After Reminder</p>
          <p className="text-2xl font-bold text-emerald-800">${stats.recoveredAmount.toLocaleString()}</p>
          <p className="text-xs text-emerald-700 mt-1">
            {stats.recoveredCount} of {stats.remindedCount} reminded
          </p>
        </div>
      </div>
        )
      })()}

      {/* Quotes Table */}
      {(() => {
        const displayQuotes = quotes.filter(q => matchesQuoteFilter(q, filter, getFollowUpStatus(q) !== null))
        const filterLabel = filter === 'all' ? '' : filter === 'needs_follow_up' ? 'Needs Follow-up' : statusLabels[filter] || filter
        return (
      <div className="bg-white rounded-xl shadow-sm border overflow-x-auto">
        <table className="w-full">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Quote #</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Customer</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Amount</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Status</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Created By</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Follow-up</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200">
            {displayQuotes.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-6 py-16 text-center">
                  <span className="text-4xl block mb-4">{filter === 'needs_follow_up' ? '👍' : '📝'}</span>
                  <h3 className="text-lg font-semibold text-gray-700 mb-1">
                    {filter === 'needs_follow_up' ? 'All caught up!' : quotes.length > 0 ? `No ${filterLabel.toLowerCase()} quotes` : 'No quotes yet'}
                  </h3>
                  <p className="text-gray-500 max-w-sm mx-auto">
                    {filter === 'needs_follow_up'
                      ? 'No quotes need follow-up right now — nice work!'
                      : quotes.length > 0
                        ? 'Nothing matches this tab yet. Pick another tab or choose All to see every quote.'
                        : 'Send a customer a professional estimate — they can approve it right from their phone.'}
                  </p>
                </td>
              </tr>
            ) : (
              displayQuotes.map((quote) => {
                const followUpStatus = getFollowUpStatus(quote)
                const rowHighlight = followUpStatus === 'overdue' ? 'bg-red-50' : followUpStatus === 'due_today' ? 'bg-amber-50' : ''
                return (
                <tr key={quote.id} className={`hover:bg-gray-50 ${rowHighlight}`}>
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-2">
                      <div>
                        <p className="font-medium text-gray-900">{quote.quote_number || `Q-${quote.id.slice(0, 8)}`}</p>
                        <p className="text-sm text-gray-500">{new Date(quote.created_at).toLocaleDateString()}</p>
                      </div>
                      {followUpStatus === 'overdue' && (
                        <span className="inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium bg-red-100 text-red-700">Overdue</span>
                      )}
                      {followUpStatus === 'due_today' && (
                        <span className="inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium bg-amber-100 text-amber-700">Today</span>
                      )}
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <p className="text-sm text-gray-900">{quote.customer?.name || '-'}</p>
                    <p className="text-sm text-gray-500">{quote.customer?.email}</p>
                  </td>
                  <td className="px-6 py-4">
                    <p className="font-medium text-gray-900">${quote.total?.toLocaleString() || '0'}</p>
                    <p className="text-sm text-gray-500">{quote.items?.length || 0} items</p>
                  </td>
                  <td className="px-6 py-4">
                    <select
                      value={quote.status}
                      onChange={(e) => updateQuoteStatus(quote.id, e.target.value)}
                      className={`text-xs px-2 py-1 rounded-full border-0 ${statusColors[quote.status] || 'bg-gray-100'}`}
                    >
                      <option value="draft">Draft</option>
                      <option value="pending_approval">Pending Approval</option>
                      <option value="sent">Sent</option>
                      <option value="viewed">Viewed</option>
                      <option value="approved">Accepted</option>
                      <option value="rejected">Declined</option>
                      <option value="expired">Expired</option>
                    </select>
                  </td>
                  <td className="px-6 py-4">
                    <p className="text-sm text-gray-900">{quote.creator?.full_name || '-'}</p>
                    {quote.sender && quote.sender.full_name !== quote.creator?.full_name && (
                      <p className="text-xs text-gray-500">Sent by: {quote.sender.full_name}</p>
                    )}
                  </td>
                  <td className="px-6 py-4">
                    {['sent', 'viewed'].includes(quote.status) ? (
                      <div>
                        <input
                          type="date"
                          value={quote.follow_up_date || ''}
                          onChange={(e) => setFollowUpDate(quote.id, e.target.value || null)}
                          className={`text-xs px-2 py-1 border rounded w-32 ${
                            followUpStatus === 'overdue' ? 'border-red-300 bg-red-50 text-red-700' :
                            followUpStatus === 'due_today' ? 'border-amber-300 bg-amber-50 text-amber-700' :
                            'border-gray-200'
                          }`}
                        />
                        {followUpStatus === 'auto_stale' && !quote.follow_up_date && (
                          <p className="text-xs text-amber-600 mt-1">
                            Sent {Math.floor((Date.now() - new Date(quote.sent_at || quote.created_at).getTime()) / (1000 * 60 * 60 * 24))}d ago
                          </p>
                        )}
                        {quote.last_reminder_at ? (
                          <p className="text-xs text-gray-400 mt-1">
                            Reminder {quote.reminder_count || 1} sent {new Date(quote.last_reminder_at).toLocaleDateString()}
                          </p>
                        ) : quote.last_followed_up_at ? (
                          <p className="text-xs text-gray-400 mt-1">
                            Last: {new Date(quote.last_followed_up_at).toLocaleDateString()}
                          </p>
                        ) : null}
                      </div>
                    ) : (
                      <span className="text-xs text-gray-400">-</span>
                    )}
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex gap-2 flex-wrap">
                      {/* Draft: Send directly if allowed, otherwise submit for approval */}
                      {quote.status === 'draft' && canSendDirectly && (
                        <button
                          onClick={() => sendQuote(quote)}
                          disabled={sendingQuoteId === quote.id}
                          className="text-green-600 hover:text-green-800 text-sm font-medium disabled:opacity-50"
                        >
                          {sendingQuoteId === quote.id ? 'Sending...' : 'Send'}
                        </button>
                      )}
                      {quote.status === 'draft' && !canSendDirectly && (
                        <button
                          onClick={() => submitForApproval(quote)}
                          disabled={sendingQuoteId === quote.id}
                          className="text-orange-600 hover:text-orange-800 text-sm font-medium disabled:opacity-50"
                        >
                          {sendingQuoteId === quote.id ? 'Submitting...' : 'Submit for Approval'}
                        </button>
                      )}
                      {/* Pending Approval: Approvers can approve & send, or return to draft */}
                      {quote.status === 'pending_approval' && canApproveQuotes && (
                        <>
                          <button
                            onClick={() => approveAndSend(quote)}
                            disabled={sendingQuoteId === quote.id}
                            className="text-green-600 hover:text-green-800 text-sm font-medium disabled:opacity-50"
                          >
                            {sendingQuoteId === quote.id ? 'Sending...' : 'Approve & Send'}
                          </button>
                          <button
                            onClick={() => returnToDraft(quote)}
                            className="text-orange-600 hover:text-orange-800 text-sm"
                          >
                            Return to Draft
                          </button>
                        </>
                      )}
                      {/* Edit available until customer accepts */}
                      {!['approved', 'rejected'].includes(quote.status) && (
                        <button
                          onClick={() => {
                            setEditingQuote(quote)
                            setShowModal(true)
                          }}
                          className="text-blue-600 hover:text-blue-800 text-sm"
                        >
                          Edit
                        </button>
                      )}
                      <button
                        onClick={() => duplicateQuote(quote)}
                        className="text-gray-600 hover:text-gray-800 text-sm"
                      >
                        Copy
                      </button>
                      {quote.status === 'approved' && (
                        <>
                          <button
                            onClick={() => {
                              const params = new URLSearchParams({
                                fromQuote: quote.id,
                                customer: quote.customer_id,
                              })
                              router.push(`/dashboard/jobs?${params.toString()}`)
                            }}
                            className="text-blue-600 hover:text-blue-800 text-sm font-medium"
                          >
                            Schedule Job
                          </button>
                          <button
                            onClick={() => convertToInvoice(quote)}
                            className="text-green-600 hover:text-green-800 text-sm"
                          >
                            Invoice
                          </button>
                        </>
                      )}
                      {['sent', 'viewed'].includes(quote.status) && (
                        <button
                          onClick={() => sendReminder(quote)}
                          disabled={remindingQuoteId === quote.id}
                          title="Text and/or email the customer a friendly check-in with the quote link"
                          className="text-blue-600 hover:text-blue-800 text-sm font-medium disabled:opacity-50"
                        >
                          {remindingQuoteId === quote.id ? 'Sending...' : 'Send Reminder'}
                        </button>
                      )}
                      {['sent', 'viewed'].includes(quote.status) && followUpStatus && (
                        <button
                          onClick={() => markAsFollowedUp(quote)}
                          title="You reached out yourself (call, visit). Clears the follow-up flag for a few days."
                          className="text-amber-600 hover:text-amber-800 text-sm font-medium"
                        >
                          Followed Up
                        </button>
                      )}
                      <Link
                        href={`/quote/${quote.id}?preview=1`}
                        title="Preview what your customer sees. Opening it here does not mark the quote as viewed."
                        className="text-purple-600 hover:text-purple-800 text-sm"
                        target="_blank"
                      >
                        View
                      </Link>
                      {['sent', 'viewed', 'approved', 'rejected'].includes(quote.status) && (
                        <button
                          onClick={() => viewEditHistory(quote.id)}
                          className="text-gray-500 hover:text-gray-700 text-sm"
                        >
                          History
                        </button>
                      )}
                      {canDeleteQuote(quote) && (
                        <button
                          onClick={() => deleteQuote(quote)}
                          disabled={deletingQuoteId === quote.id}
                          className="text-red-600 hover:text-red-800 text-sm font-medium disabled:opacity-50"
                        >
                          {deletingQuoteId === quote.id ? 'Deleting...' : 'Delete'}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>
        )
      })()}

      {/* Edit History Modal */}
      {historyQuoteId && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl max-w-lg w-full p-6 max-h-[80vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-lg font-bold text-gray-900">Edit History</h2>
              <button
                onClick={() => { setHistoryQuoteId(null); setEditHistory([]) }}
                className="text-gray-400 hover:text-gray-600 text-xl"
              >
                &times;
              </button>
            </div>
            {loadingHistory ? (
              <div className="flex items-center justify-center py-8">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
              </div>
            ) : editHistory.length === 0 ? (
              <div className="text-center py-8 text-gray-500">
                <p className="text-2xl mb-2">&#128221;</p>
                <p>No edits recorded for this quote.</p>
                <p className="text-sm mt-1">Edits are tracked once a quote has been sent.</p>
              </div>
            ) : (
              <div className="space-y-4">
                {editHistory.map((entry) => (
                  <div key={entry.id} className="border border-gray-200 rounded-lg p-4">
                    <div className="flex justify-between items-start mb-2">
                      <div>
                        <span className="inline-block px-2 py-0.5 bg-blue-100 text-blue-700 rounded text-xs font-medium mr-2">
                          Rev. {entry.revision_number}
                        </span>
                        <span className="text-sm font-medium text-gray-900">
                          {entry.editor_name}
                        </span>
                      </div>
                      <span className="text-xs text-gray-500">
                        {new Date(entry.created_at).toLocaleString()}
                      </span>
                    </div>
                    <p className="text-sm text-gray-700 mb-2">{entry.change_summary}</p>
                    {/* Detailed changes */}
                    {entry.changes && Object.keys(entry.changes).length > 0 && (
                      <div className="mt-2 space-y-1">
                        {Object.entries(entry.changes).map(([field, diff]) => {
                          if (field === 'line_items') {
                            const oldItems = diff.old as { description: string; quantity: number; unit_price: number }[]
                            const newItems = diff.new as { description: string; quantity: number; unit_price: number }[]
                            return (
                              <div key={field} className="text-xs bg-gray-50 rounded p-2">
                                <span className="font-medium text-gray-600">Line Items:</span>
                                <div className="mt-1 grid grid-cols-2 gap-2">
                                  <div>
                                    <span className="text-red-600 font-medium">Before ({oldItems.length}):</span>
                                    <ul className="list-disc list-inside">
                                      {oldItems.map((item, i) => (
                                        <li key={i} className="text-gray-600 truncate">
                                          {item.description} &times;{item.quantity} @ ${Number(item.unit_price).toFixed(2)}
                                        </li>
                                      ))}
                                    </ul>
                                  </div>
                                  <div>
                                    <span className="text-green-600 font-medium">After ({newItems.length}):</span>
                                    <ul className="list-disc list-inside">
                                      {newItems.map((item, i) => (
                                        <li key={i} className="text-gray-600 truncate">
                                          {item.description} &times;{item.quantity} @ ${Number(item.unit_price).toFixed(2)}
                                        </li>
                                      ))}
                                    </ul>
                                  </div>
                                </div>
                              </div>
                            )
                          }
                          const label = field.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase())
                          return (
                            <div key={field} className="text-xs flex items-center gap-2 bg-gray-50 rounded px-2 py-1">
                              <span className="font-medium text-gray-600">{label}:</span>
                              <span className="text-red-600 line-through">{String(diff.old ?? 'none')}</span>
                              <span className="text-gray-400">&rarr;</span>
                              <span className="text-green-600">{String(diff.new ?? 'none')}</span>
                            </div>
                          )
                        })}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Add/Edit Modal */}
      {showModal && (
        <QuoteModal
          key={editingQuote?.id || 'new'}
          quote={editingQuote}
          companyId={companyId!}
          userId={user?.id || null}
          customers={customers}
          defaultQuoteTerms={(company as unknown as Record<string, unknown>)?.default_quote_terms as string || ''}
          companyDefaultTaxRate={(company as unknown as Record<string, unknown>)?.default_tax_rate ?? null}
          isOwnerOrAdmin={isOwnerOrAdmin}
          onClose={() => {
            setShowModal(false)
            setEditingQuote(null)
          }}
          onSave={() => {
            setShowModal(false)
            setEditingQuote(null)
            if (customerFilter) {
              router.replace('/dashboard/quotes')
            } else if (companyId) {
              fetchQuotes(companyId)
            }
          }}
          onSaveAndSend={async (quoteId: string) => {
            setShowModal(false)
            setEditingQuote(null)
            await fetchAndSendQuote(quoteId)
            if (customerFilter) {
              router.replace('/dashboard/quotes')
            } else if (companyId) {
              fetchQuotes(companyId)
            }
          }}
        />
      )}
    </div>
  )
}

function QuoteModal({ quote, companyId, userId, customers, defaultQuoteTerms, companyDefaultTaxRate, isOwnerOrAdmin, onClose, onSave, onSaveAndSend }: {
  quote: Quote | null
  companyId: string
  userId: string | null
  customers: { id: string; name: string; email: string; state?: string | null; address?: string | null; preferred_language?: string | null }[]
  defaultQuoteTerms: string
  companyDefaultTaxRate: unknown
  isOwnerOrAdmin: boolean
  onClose: () => void
  onSave: () => void
  onSaveAndSend: (quoteId: string) => void
}) {
  const [formData, setFormData] = useState({
    customer_id: quote?.customer_id || '',
    notes: quote?.notes || '',
    terms: (quote as unknown as Record<string, unknown>)?.terms as string || defaultQuoteTerms || '',
    valid_until: quote?.valid_until || new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    frequency: (quote as unknown as Record<string, unknown>)?.frequency as string || DEFAULT_QUOTE_FREQUENCY,
  })
  const [isNewCustomer, setIsNewCustomer] = useState(false)
  const [newCustomerInfo, setNewCustomerInfo] = useState({
    name: '',
    email: '',
    phone: '',
  })
  const [items, setItems] = useState<{ description: string; quantity: number; unit_price: number }[]>(
    [{ description: '', quantity: 1, unit_price: 0 }]
  )
  const { items: priceBookItems } = usePriceBook()
  const { company } = useAuth()
  // Add a line straight from the company's price book.
  const addPriceBookItem = (priceBookItemId: string) => {
    const pbItem = priceBookItems.find((i) => i.id === priceBookItemId)
    if (!pbItem) return
    // Name the line in the selected customer's language (Spanish name when set).
    const selected = customers.find((c) => c.id === formData.customer_id)
    const line = priceBookItemToLine(pbItem, 1, resolveCustomerLanguage(selected, company))
    setItems((prev) => {
      // Replace a single blank starter row, otherwise append.
      const onlyBlank = prev.length === 1 && !prev[0].description && !prev[0].unit_price
      const next = { description: line.description, quantity: line.quantity, unit_price: line.price }
      return onlyBlank ? [next] : [...prev, next]
    })
  }
  // Tax rate (percent). Existing quotes keep what was saved; new quotes start
  // from the company default, then a customer-state estimate, then 0.
  const initialCustomer = quote?.customer_id ? customers.find(c => c.id === quote.customer_id) : undefined
  const [taxRate, setTaxRate] = useState<string>(() =>
    quote?.tax_rate != null
      ? String(quote.tax_rate)
      : String(resolveDefaultTaxRate({
          companyDefault: companyDefaultTaxRate,
          customerState: initialCustomer?.state,
          customerAddress: initialCustomer?.address,
        }).rate)
  )
  // When a new quote's customer changes and the company has no default rate,
  // re-estimate from that customer's state.
  const applyCustomerTaxDefault = (customerId: string) => {
    if (quote) return
    const cust = customers.find(c => c.id === customerId)
    const resolved = resolveDefaultTaxRate({
      companyDefault: companyDefaultTaxRate,
      customerState: cust?.state,
      customerAddress: cust?.address,
    })
    setTaxRate(String(resolved.rate))
  }
  const [depositRequired, setDepositRequired] = useState(quote?.deposit_required || false)
  const [depositType, setDepositType] = useState<'fixed' | 'percentage'>(
    quote?.deposit_percentage ? 'percentage' : 'fixed'
  )
  const [depositValue, setDepositValue] = useState(
    quote?.deposit_percentage ? String(quote.deposit_percentage) : quote?.deposit_amount ? String(quote.deposit_amount) : ''
  )
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const sendAfterSaveRef = useRef(false)
  const [loadingItems, setLoadingItems] = useState(false)

  // Always fetch items directly from the database when editing an existing quote.
  // This is more reliable than depending on joined data which can fail silently.
  useEffect(() => {
    if (quote?.id) {
      // First try using the already-joined items if available
      if (quote.items && quote.items.length > 0) {
        setItems(quote.items.map(i => ({
          description: i.description || '',
          quantity: Number(i.quantity) || 1,
          unit_price: Number(i.unit_price) || 0,
        })))
        return
      }

      // Otherwise fetch items directly from quote_items table
      setLoadingItems(true)
      supabase
        .from('quote_items')
        .select('*')
        .eq('quote_id', quote.id)
        .order('sort_order', { ascending: true })
        .then(({ data, error }) => {
          if (error) {
            console.error('Error fetching quote items:', error)
          }
          if (data && data.length > 0) {
            setItems(data.map(i => ({
              description: i.description || '',
              quantity: Number(i.quantity) || 1,
              unit_price: Number(i.unit_price) || 0,
            })))
          }
          setLoadingItems(false)
        })
    }
  }, [quote?.id]) // Only depend on quote ID, not on quote.items reference

  const addItem = () => {
    setItems([...items, { description: '', quantity: 1, unit_price: 0 }])
  }

  const removeItem = (index: number) => {
    setItems(items.filter((_, i) => i !== index))
  }

  const updateItem = (index: number, field: string, value: string | number) => {
    const newItems = [...items]
    newItems[index] = { ...newItems[index], [field]: value }
    setItems(newItems)
  }

  // Money math lives in @/lib/totals (single source of truth, unit-tested).
  const taxRateNumber = Number(taxRate) || 0
  const { subtotal, tax_amount, total } = computeQuoteTotals(items, taxRateNumber)

  // Map low-level/server errors to a safe, actionable message. Never surface
  // raw database internals (e.g. "permission denied for table quotes") to the
  // user — those are for the logs, not the UI (Bug #23).
  const friendlySaveError = (raw?: string): string => {
    const msg = (raw || '').toLowerCase()
    if (msg.includes('permission denied') || msg.includes('row-level security') || msg.includes('rls')) {
      return "We couldn't save this quote due to a permissions issue on the server. Your work is still here — please try again, and contact support if it keeps happening."
    }
    if (msg.includes('session') || msg.includes('jwt') || msg.includes('token') || msg.includes('unauthorized')) {
      return 'Your session has expired. Please refresh the page and log in again.'
    }
    if (msg.includes('network') || msg.includes('fetch')) {
      return 'Network error while saving the quote. Check your connection and try again.'
    }
    return "We couldn't save this quote. Your work is still here — please try again, and contact support if it keeps happening."
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaveError(null)

    // Validation
    const errors: string[] = []

    if (!isNewCustomer && !formData.customer_id) {
      errors.push('Please select a customer.')
    }

    if (isNewCustomer && !newCustomerInfo.name.trim()) {
      errors.push('Please enter a name for the new customer.')
    }

    const hasValidItems = items.some(item => item.description.trim() !== '')
    if (!hasValidItems) {
      errors.push('Please add at least one line item with a description.')
    }

    if (errors.length > 0) {
      setSaveError(errors.join(' '))
      sendAfterSaveRef.current = false
      return
    }

    setSaving(true)

    // Refresh session to ensure auth token is still valid
    const { data: sessionData, error: sessionError } = await supabase.auth.getSession()
    if (sessionError || !sessionData.session) {
      setSaveError('Your session has expired. Please refresh the page and log in again.')
      setSaving(false)
      return
    }

    const token = sessionData.session.access_token

    // If creating a quote for a new customer, create the customer first
    let customerId = formData.customer_id || null
    if (isNewCustomer && newCustomerInfo.name) {
      // Check if a customer with this phone or email already exists
      let existingCustomer = null

      if (newCustomerInfo.phone) {
        const { data } = await supabase
          .from('customers')
          .select('id')
          .eq('company_id', companyId)
          .eq('phone', newCustomerInfo.phone)
          .single()
        existingCustomer = data
      }

      if (!existingCustomer && newCustomerInfo.email) {
        const { data } = await supabase
          .from('customers')
          .select('id')
          .eq('company_id', companyId)
          .eq('email', newCustomerInfo.email)
          .single()
        existingCustomer = data
      }

      if (existingCustomer) {
        customerId = existingCustomer.id
      } else {
        const { data: newCust, error: custError } = await supabase
          .from('customers')
          .insert({
            company_id: companyId,
            name: newCustomerInfo.name,
            email: newCustomerInfo.email || null,
            phone: newCustomerInfo.phone || null,
          })
          .select()
          .single()

        if (custError) {
          console.error('Error creating customer for quote:', custError)
          setSaveError(friendlySaveError(custError.message))
          setSaving(false)
          return
        }
        customerId = newCust.id
      }
    }

    const quoteData: Record<string, unknown> = {
      company_id: companyId,
      customer_id: customerId,
      notes: formData.notes,
      terms: formData.terms,
      valid_until: formData.valid_until,
      frequency: formData.frequency,
      subtotal: Number(subtotal) || 0,
      tax_rate: taxRateNumber,
      tax_amount: Number(tax_amount) || 0,
      total: Number(total) || 0,
      status: quote?.status || 'draft',
    }
    // Only include deposit fields if deposit is required (columns may not exist in DB yet)
    if (depositRequired) {
      quoteData.deposit_required = true
      quoteData.deposit_amount = depositType === 'fixed' ? Number(depositValue) || null : null
      quoteData.deposit_percentage = depositType === 'percentage' ? Number(depositValue) || null : null
    }
    if (!quote && userId) {
      quoteData.created_by = userId
    }

    let quoteId = quote?.id

    if (quote) {
      // Capture old data before updating for audit trail
      const oldData = {
        subtotal: quote.subtotal,
        tax_rate: quote.tax_rate,
        tax_amount: quote.tax_amount,
        total: quote.total,
        notes: quote.notes,
        valid_until: quote.valid_until,
        frequency: (quote as unknown as Record<string, unknown>).frequency,
        customer_id: quote.customer_id,
        deposit_required: quote.deposit_required,
        deposit_amount: quote.deposit_amount,
        deposit_percentage: quote.deposit_percentage,
      }

      // Update existing quote. Some deployments may be behind on migrations
      // (e.g. the `frequency` or deposit columns). Mirror the create path
      // (/api/quote/save): if the failure is a missing column, strip the
      // optional fields and retry so the core edit still saves.
      let updateError = (await supabase.from('quotes').update(quoteData).eq('id', quote.id)).error
      if (
        updateError &&
        (updateError.code === '42703' || /frequency|terms|deposit_/.test(updateError.message || ''))
      ) {
        const retryData = { ...quoteData }
        delete retryData.frequency
        delete retryData.terms
        delete retryData.deposit_required
        delete retryData.deposit_amount
        delete retryData.deposit_percentage
        updateError = (await supabase.from('quotes').update(retryData).eq('id', quote.id)).error
      }
      if (updateError) {
        console.error('Error updating quote:', updateError)
        setSaveError(friendlySaveError(updateError.message))
        setSaving(false)
        return
      }

      // Log the edit if the quote has been sent (audit trail)
      if (['sent', 'viewed', 'approved', 'rejected'].includes(quote.status)) {
        try {
          // Gather old items from what was loaded into the form
          const oldItems = quote.items?.map(i => ({
            description: i.description,
            quantity: i.quantity,
            unit_price: i.unit_price,
          })) || []

          const newItems = items.filter(i => i.description).map(i => ({
            description: i.description,
            quantity: Number(i.quantity),
            unit_price: Number(i.unit_price),
          }))

          await fetch('/api/quote/edit-history', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              quoteId: quote.id,
              oldData,
              newData: {
                subtotal: Number(subtotal) || 0,
                tax_rate: taxRateNumber,
                tax_amount: Number(tax_amount) || 0,
                total: Number(total) || 0,
                notes: formData.notes,
                valid_until: formData.valid_until,
                frequency: formData.frequency,
                customer_id: customerId,
                deposit_required: depositRequired,
                deposit_amount: depositType === 'fixed' ? Number(depositValue) || null : null,
                deposit_percentage: depositType === 'percentage' ? Number(depositValue) || null : null,
              },
              oldItems,
              newItems,
            }),
          })
        } catch {
          // Audit logging is best-effort, don't block the save
          console.log('Quote edit audit log skipped')
        }
      }
    } else {
      // Create new quote via server-side API (bypasses RLS issues)
      const quoteItems = items.filter(i => i.description).map((item, index) => ({
        description: item.description,
        quantity: Number(item.quantity) || 1,
        unit_price: Number(item.unit_price) || 0,
        total_price: Number(item.quantity * item.unit_price) || 0,
        sort_order: index,
      }))

      const res = await fetch('/api/quote/save', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ quoteData, items: quoteItems }),
      })

      const result = await res.json()

      if (!res.ok) {
        console.error('Error creating quote:', result.error)
        setSaveError(friendlySaveError(result.error))
        setSaving(false)
        return
      }

      if (result.itemsError) {
        console.error('Quote created but items failed to save:', result.itemsError)
        setSaveError('The quote was created, but its line items could not be saved. Please open the quote and re-add the items.')
      }

      setSaving(false)
      if (sendAfterSaveRef.current && result.quote?.id) {
        sendAfterSaveRef.current = false
        onSaveAndSend(result.quote.id)
      } else {
        sendAfterSaveRef.current = false
        onSave()
      }
      return
    }

    // For existing quotes, save items via server-side API (bypasses RLS)
    if (quoteId) {
      const quoteItems = items.filter(i => i.description).map((item, index) => ({
        description: item.description,
        quantity: Number(item.quantity) || 1,
        unit_price: Number(item.unit_price) || 0,
        total_price: Number(item.quantity * item.unit_price) || 0,
        sort_order: index,
      }))

      const res = await fetch('/api/quote/save-items', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ quoteId, items: quoteItems }),
      })

      const result = await res.json()

      if (!res.ok) {
        console.error('Quote updated but items failed to save:', result.error)
        setSaveError('The quote was saved, but its line items could not be updated. Please try again.')
      }
    }

    setSaving(false)
    if (sendAfterSaveRef.current && quoteId) {
      sendAfterSaveRef.current = false
      onSaveAndSend(quoteId)
    } else {
      sendAfterSaveRef.current = false
      onSave()
    }
  }

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-xl max-w-2xl w-full p-6 max-h-[90vh] overflow-y-auto">
        <h2 className="text-xl font-bold mb-4">{quote ? 'Edit Quote' : 'Create New Quote'}</h2>

        {saveError && (
          <div
            role="alert"
            className="mb-4 rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800"
          >
            {saveError}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Customer</label>
              <select
                value={isNewCustomer ? '__new__' : formData.customer_id}
                onChange={(e) => {
                  if (e.target.value === '__new__') {
                    setIsNewCustomer(true)
                    setFormData({ ...formData, customer_id: '' })
                  } else {
                    setIsNewCustomer(false)
                    setFormData({ ...formData, customer_id: e.target.value })
                    applyCustomerTaxDefault(e.target.value)
                  }
                }}
                className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500"
              >
                <option value="">Select customer...</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
                <option value="__new__">+ New Customer</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Valid Until</label>
              <input
                type="date"
                value={formData.valid_until}
                onChange={(e) => setFormData({ ...formData, valid_until: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          {/* Service frequency */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Service Frequency</label>
            <select
              value={formData.frequency}
              onChange={(e) => setFormData({ ...formData, frequency: e.target.value })}
              className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500"
            >
              {QUOTE_FREQUENCIES.map((f) => (
                <option key={f.value} value={f.value}>{f.label}</option>
              ))}
            </select>
            <p className="text-xs text-gray-500 mt-1">
              How often this service repeats. Shown on the quote — one-time is a single job.
            </p>
          </div>

          {/* Deposit */}
          <div className="border rounded-lg p-4 bg-gray-50">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={depositRequired}
                onChange={(e) => setDepositRequired(e.target.checked)}
                className="h-4 w-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
              />
              <span className="text-sm font-medium text-gray-700">Require deposit before scheduling</span>
            </label>
            {depositRequired && (
              <div className="mt-3 flex gap-3 items-end">
                <div className="flex-1">
                  <label className="block text-xs font-medium text-gray-600 mb-1">Deposit Amount</label>
                  <div className="flex">
                    <select
                      value={depositType}
                      onChange={(e) => setDepositType(e.target.value as 'fixed' | 'percentage')}
                      className="px-2 py-2 border border-r-0 rounded-l-lg bg-white text-sm focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="fixed">$</option>
                      <option value="percentage">%</option>
                    </select>
                    <input
                      type="number"
                      min="0"
                      step={depositType === 'percentage' ? '1' : '0.01'}
                      max={depositType === 'percentage' ? '100' : undefined}
                      value={depositValue}
                      onChange={(e) => setDepositValue(e.target.value)}
                      placeholder={depositType === 'percentage' ? '50' : '100.00'}
                      className="flex-1 px-3 py-2 border rounded-r-lg text-sm focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                </div>
                {depositType === 'percentage' && Number(depositValue) > 0 && Number(total) > 0 && (
                  <p className="text-sm text-gray-500 pb-2">
                    = ${((Number(depositValue) / 100) * Number(total)).toFixed(2)}
                  </p>
                )}
              </div>
            )}
          </div>

          {/* New Customer Fields */}
          {isNewCustomer && (
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 space-y-3">
              <p className="text-sm font-medium text-blue-800">New Customer Info</p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">
                    Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={newCustomerInfo.name}
                    onChange={(e) => setNewCustomerInfo({ ...newCustomerInfo, name: e.target.value })}
                    placeholder="John Smith"
                    className="w-full px-3 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Phone</label>
                  <input
                    type="tel"
                    value={newCustomerInfo.phone}
                    onChange={(e) => setNewCustomerInfo({ ...newCustomerInfo, phone: e.target.value })}
                    placeholder="(555) 123-4567"
                    className="w-full px-3 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Email</label>
                  <input
                    type="email"
                    value={newCustomerInfo.email}
                    onChange={(e) => setNewCustomerInfo({ ...newCustomerInfo, email: e.target.value })}
                    placeholder="john@email.com"
                    className="w-full px-3 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>
              <p className="text-xs text-blue-600">This person will be added to your customer list automatically.</p>
            </div>
          )}

          {/* Line Items */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Line Items</label>
            {loadingItems && (
              <p className="text-sm text-gray-500 mb-2">Loading line items...</p>
            )}
            <div className="space-y-2">
              {items.map((item, index) => (
                <div key={index} className="flex gap-2 items-start">
                  <input
                    type="text"
                    placeholder="Description"
                    value={item.description}
                    onChange={(e) => updateItem(index, 'description', e.target.value)}
                    className="flex-1 px-3 py-2 border rounded-lg text-sm"
                  />
                  <input
                    type="number"
                    placeholder="Qty"
                    value={item.quantity}
                    onChange={(e) => updateItem(index, 'quantity', Number(e.target.value))}
                    className="w-20 px-3 py-2 border rounded-lg text-sm"
                    min="1"
                  />
                  <input
                    type="number"
                    placeholder="Price"
                    value={item.unit_price}
                    onChange={(e) => updateItem(index, 'unit_price', Number(e.target.value))}
                    className="w-28 px-3 py-2 border rounded-lg text-sm"
                    step="0.01"
                  />
                  <span className="w-24 py-2 text-sm text-right font-medium">
                    ${(Number(item.quantity) * Number(item.unit_price)).toFixed(2)}
                  </span>
                  <button
                    type="button"
                    onClick={() => removeItem(index)}
                    className="p-2 text-red-500 hover:text-red-700"
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={addItem}
                className="text-sm text-blue-600 hover:text-blue-800"
              >
                + Add line item
              </button>
              {priceBookItems.length > 0 && (
                <select
                  value=""
                  onChange={(e) => {
                    if (e.target.value) addPriceBookItem(e.target.value)
                    e.target.value = ''
                  }}
                  className="text-sm border border-gray-300 rounded-lg px-2 py-1"
                  aria-label="Add from price book"
                >
                  <option value="">+ Add from price book…</option>
                  {priceBookItems.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name} — ${item.default_price}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          {/* Totals */}
          <div className="border-t pt-4 space-y-2">
            <div className="flex justify-between text-sm">
              <span className="text-gray-600">Subtotal</span>
              <span>${subtotal.toFixed(2)}</span>
            </div>
            <div className="flex justify-between items-center text-sm">
              <label className="text-gray-600 flex items-center gap-2">
                Tax
                <input
                  type="number"
                  value={taxRate}
                  onChange={(e) => setTaxRate(e.target.value)}
                  min="0"
                  max="20"
                  step="0.01"
                  aria-label="Tax rate percent"
                  className="w-20 px-2 py-1 border rounded text-right text-sm focus:ring-2 focus:ring-blue-500"
                />
                <span className="text-gray-400">%</span>
              </label>
              <span>${tax_amount.toFixed(2)}</span>
            </div>
            <div className="flex justify-between font-bold text-lg">
              <span>Total</span>
              <span>
                ${total.toFixed(2)}
                {frequencySuffix(formData.frequency) && (
                  <span className="text-sm font-normal text-gray-500 ml-1">{frequencySuffix(formData.frequency)}</span>
                )}
              </span>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Notes</label>
            <textarea
              value={formData.notes}
              onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
              rows={2}
              className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500"
              placeholder="Special conditions, internal notes..."
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Terms & Conditions
              {defaultQuoteTerms && !formData.terms && (
                <button
                  type="button"
                  onClick={() => setFormData({ ...formData, terms: defaultQuoteTerms })}
                  className="ml-2 text-xs text-blue-600 hover:text-blue-800"
                >
                  Load defaults
                </button>
              )}
            </label>
            <textarea
              value={formData.terms}
              onChange={(e) => setFormData({ ...formData, terms: e.target.value })}
              rows={3}
              className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500"
              placeholder="Payment terms, warranty info, cancellation policy..."
            />
          </div>

          <div className="flex gap-3 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 px-4 py-2 border rounded-lg hover:bg-gray-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save Quote'}
            </button>
            {isOwnerOrAdmin && (
              <button
                type="button"
                disabled={saving}
                onClick={() => {
                  sendAfterSaveRef.current = true
                  const form = document.querySelector('form')
                  if (form) form.requestSubmit()
                }}
                className="flex-1 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50"
              >
                {saving && sendAfterSaveRef.current ? 'Sending...' : 'Save & Send'}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  )
}

export default function QuotesPage() {
  return (
    <Suspense fallback={<Loading />}>
      <QuotesContent />
    </Suspense>
  )
}
