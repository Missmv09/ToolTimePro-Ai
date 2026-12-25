'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import AddressAutocomplete from '@/components/AddressAutocomplete'
import CustomerLanguageSelect from '@/components/customers/CustomerLanguageSelect'
import { defaultLanguageForCompany, resolveCustomerLanguage } from '@/lib/languages'

type CustomerType = 'residential' | 'commercial'

interface Customer {
  id: string
  name: string
  email: string
  phone: string
  address: string
  city: string
  state: string
  zip: string
  notes: string
  source: string
  sms_consent: boolean
  sms_consent_date: string | null
  preferred_language?: string | null
  customer_type?: CustomerType | null
  business_name?: string | null
  created_at: string
  jobs?: { id: string; status: string }[]
  invoices?: { id: string; status: string; total: number }[]
  quotes?: { id: string; status: string }[]
}

export default function CustomersPage() {
  const [customers, setCustomers] = useState<Customer[]>([])
  const [loading, setLoading] = useState(true)
  const [searchTerm, setSearchTerm] = useState('')
  const [typeFilter, setTypeFilter] = useState<'all' | CustomerType>('all')
  const [showModal, setShowModal] = useState(false)
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null)

  const router = useRouter()
  const { user, dbUser, isLoading: authLoading } = useAuth()

  // Get company_id from AuthContext
  const companyId = dbUser?.company_id || null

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
      fetchCustomers(companyId)
    } else {
      // No company_id yet, stop loading to avoid infinite loop
      setLoading(false)
    }
  }, [authLoading, user, companyId, router])

  const fetchCustomers = async (companyId: string) => {
    const { data, error } = await supabase
      .from('customers')
      .select(`
        *,
        jobs:jobs(id, status),
        invoices:invoices(id, status, total),
        quotes:quotes(id, status)
      `)
      .eq('company_id', companyId)
      .order('name')

    if (error) {
      console.error('Error fetching customers:', error)
    } else {
      setCustomers(data || [])
    }
    setLoading(false)
  }

  const filteredCustomers = customers.filter(c => {
    const matchesSearch =
      c.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      c.business_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      c.email?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      c.phone?.includes(searchTerm)
    if (!matchesSearch) return false
    if (typeFilter === 'all') return true
    const t = c.customer_type || 'residential'
    return t === typeFilter
  })

  const commercialCount = customers.filter(c => c.customer_type === 'commercial').length

  const deleteCustomer = async (id: string) => {
    if (!confirm('Are you sure you want to delete this customer?')) return

    try {
      const { error } = await supabase.from('customers').delete().eq('id', id)
      if (error) {
        alert('Error deleting customer: ' + error.message)
        return
      }
      if (companyId) fetchCustomers(companyId)
    } catch (err) {
      alert('Failed to delete customer. Please try again.')
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    )
  }

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <div className="flex flex-wrap justify-between items-center gap-3 mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Customers</h1>
        <div className="flex flex-wrap gap-3">
          <Link
            href="/dashboard/import-customers"
            className="border border-blue-600 text-blue-600 px-4 py-2 rounded-lg hover:bg-blue-50"
          >
            Import from CRM
          </Link>
          <button
            onClick={() => {
              setEditingCustomer(null)
              setShowModal(true)
            }}
            className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700"
          >
            + Add Customer
          </button>
        </div>
      </div>

      {/* Search + Type Filter */}
      <div className="mb-6 flex flex-col md:flex-row md:items-center gap-3">
        <input
          type="text"
          placeholder="Search customers by name, business, email, or phone..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="w-full md:w-96 px-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500"
        />
        <div className="flex flex-wrap gap-2">
          {([
            { key: 'all', label: 'All' },
            { key: 'residential', label: 'Residential' },
            { key: 'commercial', label: 'Commercial' },
          ] as const).map(({ key, label }) => (
            <button
              key={key}
              onClick={() => setTypeFilter(key)}
              className={`px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                typeFilter === key
                  ? 'bg-blue-600 text-white'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
        <div className="bg-white p-4 rounded-lg border">
          <p className="text-sm text-gray-500">Total Customers</p>
          <p className="text-2xl font-bold">{customers.length}</p>
          {commercialCount > 0 && (
            <p className="text-xs text-gray-500 mt-1">{commercialCount} commercial</p>
          )}
        </div>
        <div className="bg-white p-4 rounded-lg border">
          <p className="text-sm text-gray-500">Active Jobs</p>
          <p className="text-2xl font-bold">
            {customers.reduce((sum, c) => sum + (c.jobs?.filter(j => j.status === 'scheduled' || j.status === 'in_progress').length || 0), 0)}
          </p>
        </div>
        <div className="bg-white p-4 rounded-lg border">
          <p className="text-sm text-gray-500">Unpaid Invoices</p>
          <p className="text-2xl font-bold">
            {customers.reduce((sum, c) => sum + (c.invoices?.filter(i => i.status !== 'paid').length || 0), 0)}
          </p>
        </div>
        <div className="bg-white p-4 rounded-lg border">
          <p className="text-sm text-gray-500">Total Revenue</p>
          <p className="text-2xl font-bold">
            ${customers.reduce((sum, c) => sum + (c.invoices?.filter(i => i.status === 'paid').reduce((s, i) => s + i.total, 0) || 0), 0).toLocaleString()}
          </p>
        </div>
      </div>

      {/* Customers Grid */}
      {filteredCustomers.length === 0 ? (
        <div className="bg-white rounded-xl border p-12 text-center">
          <span className="text-4xl block mb-4">👤</span>
          <h3 className="text-lg font-semibold text-gray-700 mb-1">No customers yet</h3>
          <p className="text-gray-500 mb-4 max-w-sm mx-auto">
            Add your first customer — just a name and phone number is enough to get started.
          </p>
          <button
            onClick={() => { setEditingCustomer(null); setShowModal(true) }}
            className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 transition-colors"
          >
            + Add Your First Customer
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredCustomers.map((customer) => (
            <div key={customer.id} className="bg-white rounded-xl border p-6 hover:shadow-md transition-shadow">
              <div className="flex justify-between items-start mb-4">
                <div className="min-w-0">
                  {customer.customer_type === 'commercial' && (
                    <span className="inline-block mb-1 text-xs px-2 py-0.5 rounded-full bg-purple-100 text-purple-700 font-medium">
                      Commercial
                    </span>
                  )}
                  <Link href={`/dashboard/customers/${customer.id}`} className="block font-semibold text-gray-900 hover:text-blue-600 truncate">
                    {customer.customer_type === 'commercial' && customer.business_name
                      ? customer.business_name
                      : customer.name}
                  </Link>
                  {customer.customer_type === 'commercial' && customer.business_name && (
                    <p className="text-xs text-gray-500 truncate">Contact: {customer.name}</p>
                  )}
                  <p className="text-sm text-gray-500 truncate">{customer.email}</p>
                </div>
                <div className="flex gap-1">
                  <button
                    onClick={() => {
                      setEditingCustomer(customer)
                      setShowModal(true)
                    }}
                    className="p-2 text-gray-400 hover:text-blue-600"
                  >
                    Edit
                  </button>
                  <button
                    onClick={() => deleteCustomer(customer.id)}
                    className="p-2 text-gray-400 hover:text-red-600"
                  >
                    Delete
                  </button>
                </div>
              </div>

              {customer.phone && (
                <p className="text-sm text-gray-600 mb-2">Phone: {customer.phone}</p>
              )}

              {customer.address && (
                <p className="text-sm text-gray-600 mb-4">
                  {customer.address}, {customer.city} {customer.state} {customer.zip}
                </p>
              )}

              <div className="flex gap-4 text-sm border-t pt-4">
                <div>
                  <span className="text-gray-500">Jobs: </span>
                  <span className="font-medium">{customer.jobs?.length || 0}</span>
                </div>
                <div>
                  <span className="text-gray-500">Invoices: </span>
                  <span className="font-medium">{customer.invoices?.length || 0}</span>
                </div>
                <div>
                  <span className="text-gray-500">Quotes: </span>
                  <span className="font-medium">{customer.quotes?.length || 0}</span>
                </div>
              </div>

              <div className="flex gap-2 mt-4">
                <Link
                  href={`/dashboard/jobs?customer=${customer.id}`}
                  className="flex-1 text-center py-2 text-sm bg-gray-100 rounded-lg hover:bg-gray-200"
                >
                  View Jobs
                </Link>
                <Link
                  href={`/dashboard/quotes?customer=${customer.id}`}
                  className="flex-1 text-center py-2 text-sm bg-blue-100 text-blue-700 rounded-lg hover:bg-blue-200"
                >
                  New Quote
                </Link>
                <Link
                  href={`/dashboard/invoices?customer=${customer.id}&new=1`}
                  className="flex-1 text-center py-2 text-sm bg-green-100 text-green-700 rounded-lg hover:bg-green-200"
                >
                  New Invoice
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add/Edit Modal */}
      {showModal && (
        <CustomerModal
          customer={editingCustomer}
          companyId={companyId!}
          onClose={() => setShowModal(false)}
          onSave={() => {
            setShowModal(false)
            if (companyId) fetchCustomers(companyId)
          }}
        />
      )}
    </div>
  )
}

// Validation helpers
const formatPhoneNumber = (value: string): string => {
  const digits = value.replace(/\D/g, '')
  if (digits.length === 0) return ''
  if (digits.length <= 3) return `(${digits}`
  if (digits.length <= 6) return `(${digits.slice(0, 3)}) ${digits.slice(3)}`
  return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6, 10)}`
}

const isValidEmail = (email: string): boolean => {
  if (!email) return true // Empty is valid (optional field)
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
  return emailRegex.test(email)
}

const isValidPhone = (phone: string): boolean => {
  if (!phone) return true // Empty is valid (optional field)
  const digits = phone.replace(/\D/g, '')
  return digits.length === 10
}

function CustomerModal({ customer, companyId, onClose, onSave }: {
  customer: Customer | null
  companyId: string
  onClose: () => void
  onSave: () => void
}) {
  const { company } = useAuth()
  // New customers start in the company's language (Settings), else English.
  // An existing customer with no language yet shows what they currently get.
  const [formData, setFormData] = useState({
    preferred_language: customer
      ? resolveCustomerLanguage(customer, company)
      : defaultLanguageForCompany(company),
    customer_type: (customer?.customer_type as CustomerType) || 'residential',
    business_name: customer?.business_name || '',
    name: customer?.name || '',
    email: customer?.email || '',
    phone: customer?.phone || '',
    address: customer?.address || '',
    city: customer?.city || '',
    state: customer?.state || '',
    zip: customer?.zip || '',
    notes: customer?.notes || '',
    sms_consent: customer?.sms_consent || false,
  })
  const [saving, setSaving] = useState(false)
  const [languageTouched, setLanguageTouched] = useState(false)
  const [errors, setErrors] = useState<{ email?: string; phone?: string }>({})

  const handlePhoneChange = (value: string) => {
    const formatted = formatPhoneNumber(value)
    setFormData({ ...formData, phone: formatted })
    if (formatted && !isValidPhone(formatted)) {
      setErrors({ ...errors, phone: 'Please enter a valid 10-digit phone number' })
    } else {
      setErrors({ ...errors, phone: undefined })
    }
  }

  const handleEmailChange = (value: string) => {
    setFormData({ ...formData, email: value })
    if (value && !isValidEmail(value)) {
      setErrors({ ...errors, email: 'Please enter a valid email address' })
    } else {
      setErrors({ ...errors, email: undefined })
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    // Validate before submitting
    const newErrors: { email?: string; phone?: string } = {}
    if (formData.email && !isValidEmail(formData.email)) {
      newErrors.email = 'Please enter a valid email address'
    }
    if (formData.phone && !isValidPhone(formData.phone)) {
      newErrors.phone = 'Please enter a valid 10-digit phone number'
    }

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors)
      return
    }

    setSaving(true)

    // Track consent date when sms_consent changes
    const consentChanged = customer ? formData.sms_consent !== customer.sms_consent : formData.sms_consent
    // Editing a customer whose language was never set (e.g. one Jenny or the
    // booking page created) keeps it unset unless the dropdown was changed, so
    // Jenny can still learn it from their texts.
    const { preferred_language, ...rest } = formData
    const keepLanguageUnset = !!customer && !customer.preferred_language && !languageTouched
    const data = {
      ...rest,
      ...(keepLanguageUnset ? {} : { preferred_language }),
      company_id: companyId,
      ...(consentChanged ? { sms_consent_date: new Date().toISOString() } : {}),
    }

    try {
      const saveData = async (payload: typeof data) => {
        if (customer) {
          return await supabase.from('customers').update(payload).eq('id', customer.id)
        } else {
          return await supabase.from('customers').insert(payload)
        }
      }

      let { error } = await saveData(data)

      // The language column is required: unlike the optional columns below,
      // saving without it would silently send this customer the wrong language.
      if (error?.message?.includes('preferred_language')) {
        alert('Customer language is not available yet: the database migration for it has not been applied.')
        setSaving(false)
        return
      }

      // Retry without customer_type/business_name if migration 037 not applied yet
      if (error?.message?.includes('customer_type') || error?.message?.includes('business_name')) {
        const stripped = Object.fromEntries(
          Object.entries(data).filter(([k]) => k !== 'customer_type' && k !== 'business_name')
        )
        const retry = await saveData(stripped as typeof data)
        error = retry.error
      }

      // Retry without sms_consent_date if column doesn't exist yet
      if (error?.message?.includes('sms_consent_date')) {
        const { sms_consent_date: _, ...dataWithoutConsentDate } = data as typeof data & { sms_consent_date?: string }
        const retry = await saveData(dataWithoutConsentDate)
        error = retry.error
      }

      // Retry without sms_consent if column doesn't exist yet
      if (error?.message?.includes('sms_consent')) {
        const stripped = Object.fromEntries(
          Object.entries(data).filter(([k]) => k !== 'sms_consent' && k !== 'sms_consent_date')
        )
        const retry = await saveData(stripped as typeof data)
        error = retry.error
      }

      if (error) {
        alert((customer ? 'Error updating' : 'Error creating') + ' customer: ' + error.message)
        setSaving(false)
        return
      }
    } catch (err) {
      alert('An unexpected error occurred. Please try again.')
      setSaving(false)
      return
    }

    setSaving(false)
    onSave()
  }

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-xl max-w-lg w-full p-6 max-h-[90vh] overflow-y-auto">
        <h2 className="text-xl font-bold mb-4">{customer ? 'Edit Customer' : 'Add New Customer'}</h2>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Customer Type */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Customer Type</label>
            <div className="grid grid-cols-2 gap-2">
              {(['residential', 'commercial'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setFormData({ ...formData, customer_type: t })}
                  className={`px-3 py-2 rounded-lg border text-sm font-medium transition-colors ${
                    formData.customer_type === t
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
                  }`}
                >
                  {t === 'residential' ? 'Residential' : 'Commercial'}
                </button>
              ))}
            </div>
          </div>

          {/* Business Name (commercial only) */}
          {formData.customer_type === 'commercial' && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Business Name *</label>
              <input
                type="text"
                required
                value={formData.business_name}
                onChange={(e) => setFormData({ ...formData, business_name: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500"
                placeholder="Acme Corp"
              />
              <p className="text-xs text-gray-500 mt-1">Shown on invoices and quotes as the bill-to entity.</p>
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              {formData.customer_type === 'commercial' ? 'Primary Contact Name *' : 'Name *'}
            </label>
            <input
              type="text"
              required
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500"
              placeholder={formData.customer_type === 'commercial' ? 'Jane Smith (on-site contact)' : ''}
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
              <input
                type="email"
                value={formData.email}
                onChange={(e) => handleEmailChange(e.target.value)}
                className={`w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 ${errors.email ? 'border-red-500' : ''}`}
                placeholder="email@example.com"
              />
              {errors.email && <p className="text-red-500 text-xs mt-1">{errors.email}</p>}
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Phone</label>
              <input
                type="tel"
                value={formData.phone}
                onChange={(e) => handlePhoneChange(e.target.value)}
                className={`w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 ${errors.phone ? 'border-red-500' : ''}`}
                placeholder="(555) 123-4567"
              />
              {errors.phone && <p className="text-red-500 text-xs mt-1">{errors.phone}</p>}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Street Address</label>
            <AddressAutocomplete
              value={formData.address}
              onChange={(v) => setFormData({ ...formData, address: v })}
              onSelect={(s) =>
                setFormData((prev) => ({
                  ...prev,
                  address: s.address || prev.address,
                  city: s.city || prev.city,
                  state: s.state || prev.state,
                  zip: s.zip || prev.zip,
                }))
              }
              className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500"
              placeholder="123 Main St"
            />
          </div>

          <div className="grid grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">City</label>
              <input
                type="text"
                value={formData.city}
                onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">State</label>
              <input
                type="text"
                value={formData.state}
                onChange={(e) => setFormData({ ...formData, state: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500"
                placeholder="e.g. CA"
                maxLength={2}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">ZIP</label>
              <input
                type="text"
                value={formData.zip}
                onChange={(e) => setFormData({ ...formData, zip: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500"
                placeholder="12345"
              />
            </div>
          </div>

          <CustomerLanguageSelect
            value={formData.preferred_language}
            onChange={(code) => {
              setLanguageTouched(true)
              setFormData({ ...formData, preferred_language: code })
            }}
          />

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Notes</label>
            <textarea
              value={formData.notes}
              onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
              rows={3}
              className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {/* SMS Consent */}
          <div className="border rounded-lg p-4 bg-gray-50">
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={formData.sms_consent}
                onChange={(e) => setFormData({ ...formData, sms_consent: e.target.checked })}
                className="mt-1 h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
              />
              <div>
                <span className="text-sm font-medium text-gray-700">Customer agrees to receive text messages</span>
                <p className="text-xs text-gray-500 mt-1">
                  Required for sending SMS notifications (quotes, invoices, appointment reminders). The customer can opt out at any time by replying STOP.
                </p>
                {customer?.sms_consent_date && (
                  <p className="text-xs text-gray-400 mt-1">
                    Consent {customer.sms_consent ? 'given' : 'revoked'}: {new Date(customer.sms_consent_date).toLocaleDateString()}
                  </p>
                )}
              </div>
            </label>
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
              {saving ? 'Saving...' : 'Save Customer'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
