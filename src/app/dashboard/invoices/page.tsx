'use client'

import { useEffect, useState, useCallback, Suspense } from 'react'
import { INVOICE_FILTERS, isInvoiceOverdue, matchesInvoiceFilter } from '@/lib/invoice-filters'
import { supabase } from '@/lib/supabase'
import { authedFetch } from '@/lib/authed-fetch'
import { computeInvoiceTotals } from '@/lib/totals'
import { resolveDefaultTaxRate, parseTaxRate } from '@/lib/sales-tax'
import { useRouter, useSearchParams } from 'next/navigation'
import { useAuth } from '@/contexts/AuthContext'

type PaymentTerms = 'due_on_receipt' | 'net_15' | 'net_30' | 'net_60'

const PAYMENT_TERMS_OPTIONS: { value: PaymentTerms; label: string; days: number }[] = [
  { value: 'due_on_receipt', label: 'Due on receipt', days: 0 },
  { value: 'net_15', label: 'Net 15', days: 15 },
  { value: 'net_30', label: 'Net 30', days: 30 },
  { value: 'net_60', label: 'Net 60', days: 60 },
]

interface InvoiceCustomer {
  id: string
  name: string
  email: string
  phone?: string
  address?: string
  city?: string
  state?: string
  zip?: string
  sms_consent?: boolean
  customer_type?: 'residential' | 'commercial' | null
  business_name?: string | null
  card_brand?: string | null
  card_last4?: string | null
}

interface Invoice {
  id: string
  invoice_number: string
  customer_id: string
  customer: InvoiceCustomer | null
  status: string
  subtotal: number
  tax_rate: number
  tax_amount: number
  total: number
  notes: string
  due_date: string
  paid_at: string | null
  sent_at: string | null
  created_at: string
  po_number?: string | null
  payment_terms?: PaymentTerms | null
  items?: { id: string; description: string; quantity: number; unit_price: number; total_price: number }[]
}

export default function InvoicesPage() {
  return (
    <Suspense fallback={<div className="flex items-center justify-center min-h-screen"><div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600" /></div>}>
      <InvoicesContent />
    </Suspense>
  )
}

function InvoicesContent() {
  const [invoices, setInvoices] = useState<Invoice[]>([])
  const [customers, setCustomers] = useState<InvoiceCustomer[]>([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState<string>('all')
  const [showModal, setShowModal] = useState(false)
  const [editingInvoice, setEditingInvoice] = useState<Invoice | null>(null)

  const router = useRouter()
  const searchParams = useSearchParams()
  const presetCustomerId = searchParams.get('customer')
  const shouldOpenNew = searchParams.get('new') === '1'
  const { user, dbUser, company, isLoading: authLoading } = useAuth()

  // Get company_id from AuthContext
  const companyId = dbUser?.company_id || null

  const fetchInvoices = useCallback(async (compId: string) => {
    // Fetch every invoice for the company; the status tabs are applied
    // client-side (see matchesInvoiceFilter) because the tab names describe
    // lifecycle stages, not literal DB status values — e.g. a "sent" invoice
    // becomes `viewed` once the customer opens it, and nothing ever writes
    // `overdue`, so filtering the query by `status = filter` left those tabs
    // empty.
    //
    // Newest column set first, then progressively older shapes so the list
    // still loads on a database that has not run a recent migration:
    //   054 (card on file) → 037 (commercial customers) → base.
    const selects = [
      'customer:customers(id, name, email, phone, address, city, state, zip, sms_consent, customer_type, business_name, card_brand, card_last4)',
      'customer:customers(id, name, email, phone, address, city, state, zip, sms_consent, customer_type, business_name)',
      'customer:customers(id, name, email, phone, address, city, state, zip, sms_consent)',
    ]
    const missingColumn = (msg?: string) =>
      !!msg && ['card_brand', 'card_last4', 'customer_type', 'business_name'].some((c) => msg.includes(c))

    let data: Invoice[] | null = null
    let error: { message?: string } | null = null
    for (const customerSelect of selects) {
      const result = await supabase
        .from('invoices')
        .select(`*, ${customerSelect}, items:invoice_items(*)`)
        .eq('company_id', compId)
        .order('created_at', { ascending: false })
      data = result.data as Invoice[] | null
      error = result.error
      if (!error || !missingColumn(error.message)) break
    }

    if (error) {
      console.error('Error fetching invoices:', error)
    } else {
      setInvoices(data || [])
    }
    setLoading(false)
  }, [])

  const fetchCustomers = useCallback(async (compId: string) => {
    const { data, error } = await supabase
      .from('customers')
      .select('id, name, email, phone, address, city, state, zip, customer_type, business_name')
      .eq('company_id', compId)
      .order('name')
    if (error?.message?.includes('customer_type') || error?.message?.includes('business_name')) {
      // Migration 037 not applied yet — fall back to the legacy column set
      const retry = await supabase
        .from('customers')
        .select('id, name, email, phone, address, city, state, zip')
        .eq('company_id', compId)
        .order('name')
      setCustomers(retry.data || [])
      return
    }
    setCustomers(data || [])
  }, [])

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
      fetchInvoices(companyId)
      fetchCustomers(companyId)
    } else {
      // No company_id yet, stop loading to avoid infinite loop
      setLoading(false)
    }
  }, [authLoading, user, companyId, router, fetchInvoices, fetchCustomers])

  // Auto-open the "New Invoice" modal when arriving from a customer card link
  useEffect(() => {
    if (shouldOpenNew && presetCustomerId && customers.length > 0 && !showModal) {
      setEditingInvoice(null)
      setShowModal(true)
    }
  }, [shouldOpenNew, presetCustomerId, customers.length, showModal])

  const updateInvoiceStatus = async (invoiceId: string, newStatus: string) => {
    try {
      const updates: { status: string; updated_at: string; paid_at?: string; amount_paid?: number } = {
        status: newStatus,
        updated_at: new Date().toISOString()
      }

      if (newStatus === 'paid') {
        updates.paid_at = new Date().toISOString()
        // Mark the invoice fully paid so balance (total - amount_paid) reads $0
        // everywhere (portal, invoice detail). Without this, a manually-paid
        // invoice kept amount_paid = 0 and still showed the full total owed.
        const inv = invoices.find(i => i.id === invoiceId)
        if (inv) updates.amount_paid = inv.total
      }

      const { error } = await supabase.from('invoices').update(updates).eq('id', invoiceId)
      if (error) {
        console.error('Error updating invoice status:', error)
        alert(`Failed to update invoice status: ${error.message}`)
        return
      }
      if (companyId) fetchInvoices(companyId)
    } catch (err) {
      console.error('Unexpected error updating invoice status:', err)
      alert('An unexpected error occurred while updating the invoice status.')
    }
  }

  const markAsPaid = async (invoice: Invoice) => {
    await updateInvoiceStatus(invoice.id, 'paid')

    // Record payment
    const { error: paymentError } = await supabase.from('payments').insert({
      company_id: companyId,
      invoice_id: invoice.id,
      customer_id: invoice.customer_id,
      amount: invoice.total,
      payment_method: 'manual',
      status: 'completed',
    })
    if (paymentError) console.error('Error recording payment:', paymentError.message)

    // Receipt + delayed review request, same pipeline as an online payment.
    // Fire-and-forget: a failed receipt must not undo "Mark Paid".
    try {
      const { data: sessionData } = await supabase.auth.getSession()
      const authToken = sessionData?.session?.access_token
      fetch('/api/invoice/receipt', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: JSON.stringify({ invoiceId: invoice.id, amount: invoice.total, paymentMethod: 'manual' }),
      }).catch((e) => console.warn('Receipt send failed:', e))
    } catch (e) {
      console.warn('Receipt send failed:', e)
    }

    // Update any booked leads for this customer to "won" now that payment is received
    if (invoice.customer_id && companyId) {
      await supabase
        .from('leads')
        .update({ status: 'won', updated_at: new Date().toISOString() })
        .eq('company_id', companyId)
        .eq('customer_id', invoice.customer_id)
        .eq('status', 'booked')
    }
  }

  const chargeCardOnFile = async (invoice: Invoice) => {
    const last4 = invoice.customer?.card_last4
    const balance = Math.max(0, (invoice.total || 0) - ((invoice as Invoice & { amount_paid?: number }).amount_paid || 0))
    if (!window.confirm(`Charge $${balance.toFixed(2)} to ${invoice.customer?.name || 'this customer'}'s card ending in ${last4}?`)) return

    try {
      const { data: sessionData } = await supabase.auth.getSession()
      const authToken = sessionData?.session?.access_token
      const res = await fetch('/api/invoice/charge-card', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: JSON.stringify({ invoiceId: invoice.id }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        alert(`Charge failed: ${data.error || `HTTP ${res.status}`}${data.declineCode ? ` (${data.declineCode})` : ''}`)
        return
      }
      alert(`Charged $${Number(data.amount || balance).toFixed(2)} to card ending in ${last4}. Receipt sent.`)
      if (companyId) fetchInvoices(companyId)
    } catch (e) {
      alert(`Charge failed: ${e instanceof Error ? e.message : 'network error'}`)
    }
  }

  const sendInvoice = async (invoice: Invoice) => {
    const email = invoice.customer?.email
    const phone = invoice.customer?.phone

    if (!email && !phone) {
      alert(`Cannot send invoice: no email or phone on file for ${invoice.customer?.name || 'this customer'}. Please add contact info in the customer record.`)
      return
    }

    try {
      const invoiceLink = `${window.location.origin}/invoice/${invoice.id}`
      const invoiceNumber = invoice.invoice_number || `INV-${invoice.id.slice(0, 8)}`
      let emailSent = false
      let smsSent = false
      let emailError: string | null = null
      let smsError: string | null = null

      // Get auth token for API call
      const { data: sessionData } = await supabase.auth.getSession()
      const authToken = sessionData?.session?.access_token

      // Send email if customer has email
      if (email) {
        try {
          const res = await fetch('/api/invoice/send', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
            },
            body: JSON.stringify({
              to: email,
              customerName: invoice.customer?.name || 'Customer',
              invoiceNumber,
              items: invoice.items,
              subtotal: invoice.subtotal,
              taxRate: invoice.tax_rate,
              taxAmount: invoice.tax_amount,
              total: invoice.total,
              dueDate: invoice.due_date,
              notes: invoice.notes,
              invoiceLink,
              companyName: company?.name,
            }),
          })
          if (res.ok) {
            emailSent = true
          } else {
            const d = await res.json().catch(() => ({}))
            emailError = d.error || `HTTP ${res.status}`
            console.error('Invoice email failed:', emailError)
          }
        } catch (e) {
          emailError = e instanceof Error ? e.message : 'network error'
          console.error('Invoice email failed:', emailError)
        }
      }

      // Send SMS if customer has phone and has consented
      if (phone && invoice.customer?.sms_consent) {
        try {
          const res = await authedFetch('/api/sms', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              to: phone,
              template: 'invoice_sent',
              data: {
                customerName: invoice.customer?.name || 'Customer',
                companyName: 'Our team',
                invoiceLink,
              },
              companyId,
              customerId: invoice.customer?.id,
            }),
          })
          if (res.ok) {
            smsSent = true
          } else {
            const d = await res.json().catch(() => ({}))
            smsError = d.error || `HTTP ${res.status}`
            console.error('Invoice SMS failed:', smsError)
          }
        } catch (e) {
          smsError = e instanceof Error ? e.message : 'network error'
          console.error('Invoice SMS failed:', smsError)
        }
      }

      const methods = [emailSent && 'email', smsSent && 'SMS'].filter(Boolean).join(' and ')

      // Collect channels that were attempted but failed, with their reason, so
      // the owner is never left thinking a silent failure was a success.
      const failures: string[] = []
      if (email && !emailSent) failures.push(`email${emailError ? ` (${emailError})` : ''}`)
      if (phone && invoice.customer?.sms_consent && !smsSent) failures.push(`SMS${smsError ? ` (${smsError})` : ''}`)

      if (emailSent || smsSent) {
        // Only mark the invoice as sent once delivery through a channel has
        // actually succeeded — otherwise the status would misrepresent reality
        // (Bug #26/#38: invoice shown as "sent" even though delivery failed).
        const { error: updateError } = await supabase
          .from('invoices')
          .update({
            status: 'sent',
            sent_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          })
          .eq('id', invoice.id)

        if (updateError) {
          console.error('Error updating invoice status:', updateError)
          alert(`Invoice ${invoiceNumber} was delivered via ${methods}, but its status could not be updated. Please refresh and verify.`)
        } else if (failures.length > 0) {
          // Partial delivery — report both what worked and what didn't, so a
          // silently-failed channel (e.g. email) is never mistaken for success.
          alert(`Invoice ${invoiceNumber} was sent via ${methods} to ${invoice.customer?.name}, but delivery FAILED for: ${failures.join(', ')}. Please verify the customer's contact details or try again.`)
        } else {
          alert(`Invoice ${invoiceNumber} sent successfully via ${methods} to ${invoice.customer?.name}.`)
        }
      } else {
        // No channel succeeded — leave the status unchanged rather than
        // falsely marking it "sent", and tell the owner delivery failed.
        const detail = failures.length > 0 ? ` Reason: ${failures.join(', ')}.` : ''
        alert(`Invoice ${invoiceNumber} could not be delivered — no email or SMS notification went out, so it was NOT marked as sent.${detail} Check the customer's contact info and try again.`)
      }

      if (companyId) fetchInvoices(companyId)
    } catch (err) {
      console.error('Error sending invoice:', err)
      alert('An unexpected error occurred while sending the invoice.')
    }
  }

  const sendReminder = async (invoice: Invoice) => {
    const phone = invoice.customer?.phone
    if (!phone) {
      alert(`Cannot send reminder: no phone number on file for ${invoice.customer?.name || 'this customer'}. Please add a phone number in the customer record.`)
      return
    }
    if (!invoice.customer?.sms_consent) {
      alert(`Cannot send reminder: ${invoice.customer?.name || 'this customer'} has not opted in to receive text messages. Update their consent in the customer record.`)
      return
    }

    try {
      const res = await authedFetch('/api/sms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to: phone,
          // Server-side template, so it goes out in the customer's language.
          template: 'invoice_reminder',
          data: {
            customerName: invoice.customer?.name,
            invoiceNumber: invoice.invoice_number || `INV-${invoice.id.slice(0, 8)}`,
            amount: invoice.total,
            dueDate: invoice.due_date || undefined,
          },
          companyId,
          customerId: invoice.customer?.id,
        }),
      })

      const data = await res.json()

      if (!res.ok) {
        alert(`Failed to send reminder: ${data.error || 'Unknown error'}`)
        return
      }

      alert(`Payment reminder sent successfully to ${invoice.customer?.name}.`)
    } catch (err) {
      console.error('Error sending reminder:', err)
      alert('An unexpected error occurred while sending the reminder.')
    }
  }

  const deleteInvoice = async (invoice: Invoice) => {
    if (!confirm(`Are you sure you want to delete invoice ${invoice.invoice_number || `INV-${invoice.id.slice(0, 8)}`}? This action cannot be undone.`)) {
      return
    }

    try {
      // Delete associated invoice items first
      const { error: itemsError } = await supabase
        .from('invoice_items')
        .delete()
        .eq('invoice_id', invoice.id)

      if (itemsError) {
        console.error('Error deleting invoice items:', itemsError)
        alert(`Failed to delete invoice items: ${itemsError.message}`)
        return
      }

      const { error } = await supabase
        .from('invoices')
        .delete()
        .eq('id', invoice.id)

      if (error) {
        console.error('Error deleting invoice:', error)
        alert(`Failed to delete invoice: ${error.message}`)
        return
      }

      if (companyId) fetchInvoices(companyId)
    } catch (err) {
      console.error('Unexpected error deleting invoice:', err)
      alert('An unexpected error occurred while deleting the invoice.')
    }
  }

  const statusColors: Record<string, string> = {
    draft: 'bg-gray-100 text-gray-700',
    sent: 'bg-blue-100 text-blue-700',
    viewed: 'bg-purple-100 text-purple-700',
    paid: 'bg-green-100 text-green-700',
    overdue: 'bg-red-100 text-red-700',
    cancelled: 'bg-gray-100 text-gray-500',
  }

  // Check for overdue invoices (shared with the Overdue tab filter)
  const isOverdue = (invoice: Invoice) => isInvoiceOverdue(invoice)

  const visibleInvoices = invoices.filter(i => matchesInvoiceFilter(i, filter))

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    )
  }

  const totalOutstanding = invoices
    .filter(i => ['sent', 'viewed', 'overdue'].includes(i.status) || isOverdue(i))
    .reduce((sum, i) => sum + i.total, 0)

  const totalOverdue = invoices
    .filter(i => isOverdue(i))
    .reduce((sum, i) => sum + i.total, 0)

  const totalPaidThisMonth = invoices
    .filter(i => i.status === 'paid' && i.paid_at && new Date(i.paid_at).getMonth() === new Date().getMonth())
    .reduce((sum, i) => sum + i.total, 0)

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Invoices</h1>
        <button
          onClick={() => {
            setEditingInvoice(null)
            setShowModal(true)
          }}
          className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700"
        >
          + New Invoice
        </button>
      </div>

      {/* Filters */}
      <div className="flex gap-2 mb-6 flex-wrap">
        {INVOICE_FILTERS.map((status) => (
          <button
            key={status}
            onClick={() => setFilter(status)}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
              filter === status
                ? 'bg-blue-600 text-white'
                : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
            }`}
          >
            {status.charAt(0).toUpperCase() + status.slice(1)}
          </button>
        ))}
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
        <div className="bg-white p-4 rounded-lg border">
          <p className="text-sm text-gray-500">Total Invoices</p>
          <p className="text-2xl font-bold">{invoices.length}</p>
        </div>
        <div className="bg-yellow-50 p-4 rounded-lg border border-yellow-200">
          <p className="text-sm text-yellow-600">Outstanding</p>
          <p className="text-2xl font-bold text-yellow-700">${totalOutstanding.toLocaleString()}</p>
        </div>
        <div className="bg-red-50 p-4 rounded-lg border border-red-200">
          <p className="text-sm text-red-600">Overdue</p>
          <p className="text-2xl font-bold text-red-700">${totalOverdue.toLocaleString()}</p>
        </div>
        <div className="bg-green-50 p-4 rounded-lg border border-green-200">
          <p className="text-sm text-green-600">Paid This Month</p>
          <p className="text-2xl font-bold text-green-700">${totalPaidThisMonth.toLocaleString()}</p>
        </div>
      </div>

      {/* Invoices Table */}
      <div className="bg-white rounded-xl shadow-sm border overflow-hidden">
        <table className="w-full">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Invoice #</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Customer</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Amount</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Status</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Due Date</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200">
            {visibleInvoices.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-6 py-16 text-center">
                  <span className="text-4xl block mb-4">💰</span>
                  {invoices.length === 0 ? (
                    <>
                      <h3 className="text-lg font-semibold text-gray-700 mb-1">No invoices yet</h3>
                      <p className="text-gray-500 max-w-sm mx-auto">
                        Send a customer an invoice and get paid online — no more chasing checks.
                      </p>
                    </>
                  ) : (
                    <>
                      <h3 className="text-lg font-semibold text-gray-700 mb-1">No {filter} invoices</h3>
                      <p className="text-gray-500 max-w-sm mx-auto">
                        None of your {invoices.length} invoices are {filter} right now. Try another tab.
                      </p>
                    </>
                  )}
                </td>
              </tr>
            ) : (
              visibleInvoices.map((invoice) => {
                const overdue = isOverdue(invoice)
                return (
                  <tr key={invoice.id} className={`hover:bg-gray-50 ${overdue ? 'bg-red-50' : ''}`}>
                    <td className="px-6 py-4">
                      <p className="font-medium text-gray-900">{invoice.invoice_number || `INV-${invoice.id.slice(0, 8)}`}</p>
                      <p className="text-sm text-gray-500">{new Date(invoice.created_at).toLocaleDateString()}</p>
                    </td>
                    <td className="px-6 py-4">
                      <p className="text-sm text-gray-900 flex items-center gap-2">
                        {invoice.customer?.customer_type === 'commercial' && invoice.customer?.business_name
                          ? invoice.customer.business_name
                          : invoice.customer?.name || '-'}
                        {invoice.customer?.customer_type === 'commercial' && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-purple-100 text-purple-700 font-medium">
                            Commercial
                          </span>
                        )}
                      </p>
                      {invoice.po_number && (
                        <p className="text-xs text-gray-500">PO #{invoice.po_number}</p>
                      )}
                      <p className="text-sm text-gray-500">{invoice.customer?.email}</p>
                    </td>
                    <td className="px-6 py-4">
                      <p className="font-medium text-gray-900">${invoice.total?.toLocaleString() || '0'}</p>
                    </td>
                    <td className="px-6 py-4">
                      <span className={`text-xs px-2 py-1 rounded-full ${
                        overdue ? 'bg-red-100 text-red-700' : statusColors[invoice.status] || 'bg-gray-100'
                      }`}>
                        {overdue ? 'Overdue' : invoice.status.charAt(0).toUpperCase() + invoice.status.slice(1)}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-500">
                      {invoice.due_date ? new Date(invoice.due_date + 'T00:00:00').toLocaleDateString() : '-'}
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex gap-2">
                        <button
                          onClick={() => {
                            setEditingInvoice(invoice)
                            setShowModal(true)
                          }}
                          className="text-blue-600 hover:text-blue-800 text-sm"
                        >
                          Edit
                        </button>
                        {invoice.status !== 'paid' && (
                          <>
                            {invoice.status === 'draft' && (
                              <button
                                onClick={() => sendInvoice(invoice)}
                                className="text-indigo-600 hover:text-indigo-800 text-sm"
                              >
                                Send
                              </button>
                            )}
                            <button
                              onClick={() => markAsPaid(invoice)}
                              className="text-green-600 hover:text-green-800 text-sm"
                            >
                              Mark Paid
                            </button>
                            {invoice.customer?.card_last4 && (
                              <button
                                onClick={() => chargeCardOnFile(invoice)}
                                className="text-emerald-700 hover:text-emerald-900 text-sm"
                                title={`Charge the card on file (${invoice.customer.card_brand || 'card'} •••• ${invoice.customer.card_last4})`}
                              >
                                Charge card ••••{invoice.customer.card_last4}
                              </button>
                            )}
                            {(invoice.status === 'sent' || overdue) && (
                              <>
                                <button
                                  onClick={() => sendReminder(invoice)}
                                  className="text-orange-600 hover:text-orange-800 text-sm"
                                >
                                  Remind
                                </button>
                                <button
                                  onClick={() => sendInvoice(invoice)}
                                  className="text-indigo-600 hover:text-indigo-800 text-sm"
                                >
                                  Resend
                                </button>
                              </>
                            )}
                          </>
                        )}
                        <button
                          onClick={() => deleteInvoice(invoice)}
                          className="text-red-600 hover:text-red-800 text-sm"
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Add/Edit Modal */}
      {showModal && (
        <InvoiceModal
          invoice={editingInvoice}
          companyId={companyId!}
          customers={customers}
          presetCustomerId={editingInvoice ? null : presetCustomerId}
          companyDefaultTaxRate={(company as unknown as Record<string, unknown> | null)?.default_tax_rate ?? null}
          onClose={() => {
            setShowModal(false)
            if (shouldOpenNew) router.replace('/dashboard/invoices')
          }}
          onSave={() => {
            setShowModal(false)
            if (shouldOpenNew) router.replace('/dashboard/invoices')
            if (companyId) fetchInvoices(companyId)
          }}
          onSaveAndSend={async (invoiceId: string) => {
            setShowModal(false)
            if (companyId) {
              await fetchInvoices(companyId)
              // Fetch the just-saved invoice with full customer/items data to send it
              let { data } = await supabase
                .from('invoices')
                .select('*, customer:customers(id, name, email, phone, address, city, state, zip, sms_consent, customer_type, business_name), items:invoice_items(*)')
                .eq('id', invoiceId)
                .single()
              if (!data) {
                const retry = await supabase
                  .from('invoices')
                  .select('*, customer:customers(id, name, email, phone, address, city, state, zip, sms_consent), items:invoice_items(*)')
                  .eq('id', invoiceId)
                  .single()
                data = retry.data
              }
              if (data) {
                await sendInvoice(data as Invoice)
              }
            }
          }}
        />
      )}
    </div>
  )
}

function InvoiceModal({ invoice, companyId, customers, presetCustomerId, companyDefaultTaxRate, onClose, onSave, onSaveAndSend }: {
  invoice: Invoice | null
  companyId: string
  customers: InvoiceCustomer[]
  presetCustomerId?: string | null
  companyDefaultTaxRate?: unknown
  onClose: () => void
  onSave: () => void
  onSaveAndSend?: (invoiceId: string) => void
}) {
  const presetCustomer = presetCustomerId ? customers.find(c => c.id === presetCustomerId) : undefined
  // Existing invoices keep their saved rate. New ones: company default →
  // customer-state estimate → 0 (shared logic in @/lib/sales-tax).
  const initialTaxRate =
    invoice?.tax_rate != null
      ? String(invoice.tax_rate)
      : String(resolveDefaultTaxRate({
          companyDefault: companyDefaultTaxRate,
          customerState: presetCustomer?.state,
          customerAddress: presetCustomer?.address,
        }).rate)
  const initialTerms: PaymentTerms | '' =
    (invoice?.payment_terms as PaymentTerms | undefined) ||
    (presetCustomer?.customer_type === 'commercial' ? 'net_30' : '')
  const initialDueDate =
    invoice?.due_date ||
    (initialTerms
      ? new Date(Date.now() + (PAYMENT_TERMS_OPTIONS.find(o => o.value === initialTerms)?.days ?? 30) * 24 * 60 * 60 * 1000).toISOString().split('T')[0]
      : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0])

  const [formData, setFormData] = useState<{
    customer_id: string
    notes: string
    due_date: string
    tax_rate: string
    po_number: string
    payment_terms: PaymentTerms | ''
  }>({
    customer_id: invoice?.customer_id || presetCustomerId || '',
    notes: invoice?.notes || '',
    due_date: initialDueDate,
    tax_rate: initialTaxRate,
    po_number: invoice?.po_number || '',
    payment_terms: initialTerms,
  })
  const [items, setItems] = useState<{ description: string; quantity: number; unit_price: number }[]>(
    invoice?.items?.map(i => ({ description: i.description, quantity: i.quantity, unit_price: i.unit_price })) ||
    [{ description: '', quantity: 1, unit_price: 0 }]
  )
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [customerError, setCustomerError] = useState<string | null>(null)
  const [sendAfterSave, setSendAfterSave] = useState(false)

  const selectedCustomer = customers.find(c => c.id === formData.customer_id) || null

  const dueDateFromTerms = (terms: PaymentTerms): string => {
    const opt = PAYMENT_TERMS_OPTIONS.find(o => o.value === terms)
    const days = opt?.days ?? 30
    return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString().split('T')[0]
  }

  const handleTermsChange = (terms: PaymentTerms | '') => {
    if (!terms) {
      setFormData({ ...formData, payment_terms: '' })
      return
    }
    setFormData({ ...formData, payment_terms: terms, due_date: dueDateFromTerms(terms) })
  }

  const addItem = () => setItems([...items, { description: '', quantity: 1, unit_price: 0 }])
  const removeItem = (index: number) => setItems(items.filter((_, i) => i !== index))
  const updateItem = (index: number, field: string, value: string | number) => {
    const newItems = [...items]
    newItems[index] = { ...newItems[index], [field]: value }
    setItems(newItems)
  }

  // Money math lives in @/lib/totals (single source of truth, unit-tested).
  const taxRate = parseFloat(formData.tax_rate) || 0
  const { subtotal, tax_amount: tax, total } = computeInvoiceTotals(items, taxRate)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaveError(null)

    // Validate customer is selected
    if (!formData.customer_id) {
      setCustomerError('Please select a customer')
      return
    }

    setSaving(true)

    try {
      const invoiceData = {
        company_id: companyId,
        customer_id: formData.customer_id,
        notes: formData.notes,
        due_date: formData.due_date,
        subtotal,
        tax_rate: taxRate,
        tax_amount: tax,
        total,
        status: invoice?.status || 'draft',
        updated_at: new Date().toISOString(),
        po_number: formData.po_number || null,
        payment_terms: formData.payment_terms || null,
      }

      const stripCommercialColumns = (payload: typeof invoiceData) => {
        const { po_number: _po, payment_terms: _pt, ...rest } = payload
        return rest
      }

      let invoiceId = invoice?.id

      if (invoice) {
        let { error: updateError } = await supabase.from('invoices').update(invoiceData).eq('id', invoice.id)
        if (updateError?.message?.includes('po_number') || updateError?.message?.includes('payment_terms')) {
          // Migration 037 not applied — retry without commercial columns
          const retry = await supabase.from('invoices').update(stripCommercialColumns(invoiceData)).eq('id', invoice.id)
          updateError = retry.error
        }
        if (updateError) {
          throw new Error(`Failed to update invoice: ${updateError.message}`)
        }
        const { error: deleteItemsError } = await supabase.from('invoice_items').delete().eq('invoice_id', invoice.id)
        if (deleteItemsError) {
          throw new Error(`Failed to update line items: ${deleteItemsError.message}`)
        }
      } else {
        let { data, error: insertError } = await supabase.from('invoices').insert(invoiceData).select().single()
        if (insertError?.message?.includes('po_number') || insertError?.message?.includes('payment_terms')) {
          const retry = await supabase.from('invoices').insert(stripCommercialColumns(invoiceData)).select().single()
          data = retry.data
          insertError = retry.error
        }
        if (insertError) {
          throw new Error(`Failed to create invoice: ${insertError.message}`)
        }
        invoiceId = data?.id
      }

      if (invoiceId && items.length > 0) {
        const invoiceItems = items.filter(i => i.description).map(item => ({
          invoice_id: invoiceId,
          description: item.description,
          quantity: item.quantity,
          unit_price: item.unit_price,
          total_price: item.quantity * item.unit_price,
        }))

        if (invoiceItems.length > 0) {
          const { error: itemsError } = await supabase.from('invoice_items').insert(invoiceItems)
          if (itemsError) {
            throw new Error(`Failed to save line items: ${itemsError.message}`)
          }
        }
      }

      if (sendAfterSave && invoiceId && onSaveAndSend) {
        onSaveAndSend(invoiceId)
      } else {
        onSave()
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'An unexpected error occurred while saving the invoice.'
      console.error('Error saving invoice:', err)
      setSaveError(message)
      setSendAfterSave(false)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-xl max-w-2xl w-full p-6 max-h-[90vh] overflow-y-auto">
        <h2 className="text-xl font-bold mb-4">{invoice ? 'Edit Invoice' : 'Create New Invoice'}</h2>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Customer *</label>
              <select
                value={formData.customer_id}
                onChange={(e) => {
                  const custId = e.target.value
                  const cust = customers.find(c => c.id === custId)
                  // Only re-estimate from the customer's state when the company
                  // has no default rate of its own; keep whatever is typed otherwise.
                  const resolved = resolveDefaultTaxRate({
                    companyDefault: companyDefaultTaxRate,
                    customerState: cust?.state,
                    customerAddress: cust?.address,
                  })
                  const autoTaxRate =
                    parseTaxRate(companyDefaultTaxRate) === null && resolved.source === 'state'
                      ? String(resolved.rate)
                      : formData.tax_rate
                  // Commercial customers default to Net 30 unless terms are already set
                  const shouldDefaultTerms = cust?.customer_type === 'commercial' && !formData.payment_terms
                  const nextTerms: PaymentTerms | '' = shouldDefaultTerms ? 'net_30' : formData.payment_terms
                  const nextDueDate = shouldDefaultTerms ? dueDateFromTerms('net_30') : formData.due_date
                  setFormData({
                    ...formData,
                    customer_id: custId,
                    tax_rate: autoTaxRate,
                    payment_terms: nextTerms,
                    due_date: nextDueDate,
                  })
                  setCustomerError(null)
                }}
                className={`w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 ${customerError ? 'border-red-500' : ''}`}
                required
              >
                <option value="">Select customer...</option>
                {customers.map((c) => {
                  const display = c.customer_type === 'commercial' && c.business_name
                    ? `${c.business_name} (${c.name})`
                    : c.name
                  return <option key={c.id} value={c.id}>{display}</option>
                })}
              </select>
              {customerError && <p className="text-red-500 text-xs mt-1">{customerError}</p>}
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Due Date</label>
              <input
                type="date"
                value={formData.due_date}
                onChange={(e) => setFormData({ ...formData, due_date: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          {/* Payment Terms + PO Number */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Payment Terms</label>
              <select
                value={formData.payment_terms}
                onChange={(e) => handleTermsChange(e.target.value as PaymentTerms | '')}
                className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500"
              >
                <option value="">— None (use due date) —</option>
                {PAYMENT_TERMS_OPTIONS.map(o => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                PO Number{selectedCustomer?.customer_type === 'commercial' && (
                  <span className="ml-1 text-xs text-gray-500 font-normal">(recommended for commercial)</span>
                )}
              </label>
              <input
                type="text"
                value={formData.po_number}
                onChange={(e) => setFormData({ ...formData, po_number: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500"
                placeholder="e.g. PO-12345"
              />
            </div>
          </div>

          {/* Customer Address */}
          {selectedCustomer && (selectedCustomer.address || selectedCustomer.city || selectedCustomer.state) && (
            <div className="bg-gray-50 rounded-lg p-3">
              <p className="text-xs font-medium text-gray-500 mb-1">
                {selectedCustomer.customer_type === 'commercial' && selectedCustomer.business_name
                  ? `Bill To: ${selectedCustomer.business_name}`
                  : 'Customer Address'}
              </p>
              <p className="text-sm text-gray-800">
                {[selectedCustomer.address, [selectedCustomer.city, selectedCustomer.state, selectedCustomer.zip].filter(Boolean).join(', ')].filter(Boolean).join(', ')}
              </p>
              {selectedCustomer.email && (
                <p className="text-sm text-gray-600">{selectedCustomer.email}</p>
              )}
              {selectedCustomer.phone && (
                <p className="text-sm text-gray-600">{selectedCustomer.phone}</p>
              )}
            </div>
          )}

          {/* Line Items */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Line Items</label>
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
                    ${(item.quantity * item.unit_price).toFixed(2)}
                  </span>
                  <button type="button" onClick={() => removeItem(index)} className="p-2 text-red-500">✕</button>
                </div>
              ))}
            </div>
            <button type="button" onClick={addItem} className="mt-2 text-sm text-blue-600 hover:text-blue-800">
              + Add line item
            </button>
          </div>

          {/* Totals */}
          <div className="border-t pt-4 space-y-2">
            <div className="flex justify-between text-sm">
              <span className="text-gray-600">Subtotal</span>
              <span>${subtotal.toFixed(2)}</span>
            </div>
            <div className="flex justify-between items-center text-sm">
              <div className="flex items-center gap-2">
                <span className="text-gray-600">Tax Rate</span>
                <input
                  type="number"
                  value={formData.tax_rate}
                  onChange={(e) => setFormData({ ...formData, tax_rate: e.target.value })}
                  className="w-16 px-2 py-1 border rounded text-sm text-right"
                  step="0.01"
                  min="0"
                  max="100"
                />
                <span className="text-gray-600">%</span>
              </div>
              <span>${tax.toFixed(2)}</span>
            </div>
            <div className="flex justify-between font-bold text-lg">
              <span>Total</span>
              <span>${total.toFixed(2)}</span>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Notes</label>
            <textarea
              value={formData.notes}
              onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
              rows={3}
              className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500"
              placeholder="Payment terms, thank you message..."
            />
          </div>

          {saveError && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-3">
              <p className="text-sm text-red-700">{saveError}</p>
            </div>
          )}

          <div className="flex gap-3 pt-4">
            <button type="button" onClick={onClose} className="flex-1 px-4 py-2 border rounded-lg hover:bg-gray-50">
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              onClick={() => setSendAfterSave(false)}
              className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
            >
              {saving && !sendAfterSave ? 'Saving...' : 'Save Invoice'}
            </button>
            {onSaveAndSend && (
              <button
                type="submit"
                disabled={saving}
                onClick={() => setSendAfterSave(true)}
                className="flex-1 px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-50"
              >
                {saving && sendAfterSave ? 'Sending...' : 'Send Invoice'}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  )
}
