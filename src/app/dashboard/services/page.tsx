'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { fetchServiceTypical, type ServiceTypical } from '@/lib/crew-data'
import { formatMinutes } from '@/lib/step-times'

interface Service {
  id: string
  name: string
  description: string | null
  name_es?: string | null
  description_es?: string | null
  default_price: number | null
  duration_minutes: number
  is_active: boolean
  requires_license: boolean
  created_at: string
}

export default function ServicesPage() {
  const [services, setServices] = useState<Service[]>([])
  const [loading, setLoading] = useState(true)
  const [showModal, setShowModal] = useState(false)
  const [editingService, setEditingService] = useState<Service | null>(null)
  const [saving, setSaving] = useState(false)
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    name_es: '',
    description_es: '',
    price: '',
    duration_minutes: 60,
    is_active: true,
    requires_license: false,
  })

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
      fetchServices(companyId)
    } else {
      // No company_id yet, stop loading to avoid infinite loop
      setLoading(false)
    }
  }, [authLoading, user, companyId, router])

  const fetchServices = async (companyId: string) => {
    const { data, error } = await supabase
      .from('services')
      .select('*')
      .eq('company_id', companyId)
      .order('name')

    if (!error) {
      setServices(data || [])
    }
    setLoading(false)
  }

  const openModal = (service?: Service) => {
    if (service) {
      setEditingService(service)
      setFormData({
        name: service.name,
        description: service.description || '',
        name_es: service.name_es || '',
        description_es: service.description_es || '',
        price: service.default_price?.toString() || '',
        duration_minutes: service.duration_minutes || 60,
        is_active: service.is_active,
        requires_license: service.requires_license ?? false,
      })
    } else {
      setEditingService(null)
      setFormData({
        name: '',
        description: '',
        name_es: '',
        description_es: '',
        price: '',
        duration_minutes: 60,
        is_active: true,
        requires_license: false,
      })
    }
    setShowModal(true)
  }

  const closeModal = () => {
    setShowModal(false)
    setEditingService(null)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!companyId) return
    setSaving(true)

    const serviceData = {
      company_id: companyId,
      name: formData.name,
      description: formData.description || null,
      // Optional Spanish text; blank means "use the English name/description".
      // Only sent when filled in or already set, so saving still works before
      // the language migration is applied.
      ...(formData.name_es.trim() || editingService?.name_es ? { name_es: formData.name_es.trim() || null } : {}),
      ...(formData.description_es.trim() || editingService?.description_es
        ? { description_es: formData.description_es.trim() || null }
        : {}),
      default_price: formData.price ? parseFloat(formData.price) : null,
      duration_minutes: formData.duration_minutes,
      is_active: formData.is_active,
      requires_license: formData.requires_license,
    }

    if (editingService) {
      const { error } = await supabase
        .from('services')
        .update(serviceData)
        .eq('id', editingService.id)

      if (error) {
        alert('Error updating service: ' + error.message)
      }
    } else {
      const { error } = await supabase
        .from('services')
        .insert(serviceData)

      if (error) {
        alert('Error creating service: ' + error.message)
      }
    }

    setSaving(false)
    closeModal()
    fetchServices(companyId)
  }

  const toggleActive = async (service: Service) => {
    const { error } = await supabase
      .from('services')
      .update({ is_active: !service.is_active })
      .eq('id', service.id)

    if (!error && companyId) {
      fetchServices(companyId)
    }
  }

  const deleteService = async (service: Service) => {
    if (!confirm(`Delete "${service.name}"? This cannot be undone.`)) return

    const { error } = await supabase
      .from('services')
      .delete()
      .eq('id', service.id)

    if (error) {
      alert('Error deleting service: ' + error.message)
    } else if (companyId) {
      fetchServices(companyId)
    }
  }

  const formatDuration = (minutes: number) => {
    if (minutes < 60) return `${minutes} min`
    const hours = Math.floor(minutes / 60)
    const mins = minutes % 60
    return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    )
  }

  return (
    <div className="p-6 max-w-5xl mx-auto">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Services</h1>
          <p className="text-gray-500 mt-1">Manage the services customers can book online</p>
        </div>
        <button
          onClick={() => openModal()}
          className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 flex items-center gap-2"
        >
          <span>+</span> Add Service
        </button>
      </div>

      {/* Booking Link Reminder */}
      {companyId && (
        <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 mb-6">
          <p className="text-sm text-blue-800">
            <strong>Your booking page:</strong>{' '}
            <a
              href={`/book/${companyId}`}
              target="_blank"
              rel="noopener noreferrer"
              className="underline hover:text-blue-600"
            >
              {typeof window !== 'undefined' ? window.location.origin : ''}/book/{companyId}
            </a>
          </p>
          <p className="text-xs text-blue-600 mt-1">
            Only active services will appear on your booking page.
          </p>
        </div>
      )}

      {/* Services List */}
      {services.length === 0 ? (
        <div className="bg-white rounded-xl border p-12 text-center">
          <div className="text-4xl mb-4">🛠️</div>
          <h3 className="text-lg font-semibold text-gray-900 mb-2">No services yet</h3>
          <p className="text-gray-500 mb-4">Add your first service to start accepting online bookings.</p>
          <button
            onClick={() => openModal()}
            className="bg-blue-600 text-white px-6 py-2 rounded-lg hover:bg-blue-700"
          >
            Add Your First Service
          </button>
        </div>
      ) : (
        <div className="bg-white rounded-xl border overflow-hidden">
          <table className="w-full">
            <thead className="bg-gray-50 border-b">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Service
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Price
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Duration
                </th>
                <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Status
                </th>
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {services.map((service) => (
                <tr key={service.id} className={!service.is_active ? 'bg-gray-50' : 'hover:bg-gray-50'}>
                  <td className="px-6 py-4">
                    <div>
                      <p className={`font-medium ${service.is_active ? 'text-gray-900' : 'text-gray-400'}`}>
                        {service.name}
                      </p>
                      {service.requires_license && (
                        <span className="inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded-full text-xs font-medium bg-amber-100 text-amber-800">
                          🪪 License required
                        </span>
                      )}
                      {service.description && (
                        <p className="text-sm text-gray-500 truncate max-w-xs">
                          {service.description}
                        </p>
                      )}
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <span className={service.is_active ? 'text-gray-900' : 'text-gray-400'}>
                      {service.default_price ? `$${service.default_price.toFixed(2)}` : 'Quote'}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <span className={service.is_active ? 'text-gray-900' : 'text-gray-400'}>
                      {formatDuration(service.duration_minutes)}
                    </span>
                    {companyId && (
                      <ActualDuration
                        companyId={companyId}
                        service={service}
                        onUpdated={() => fetchServices(companyId)}
                      />
                    )}
                  </td>
                  <td className="px-6 py-4 text-center">
                    <button
                      onClick={() => toggleActive(service)}
                      className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-medium ${
                        service.is_active
                          ? 'bg-green-100 text-green-800 hover:bg-green-200'
                          : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                      }`}
                    >
                      {service.is_active ? '● Active' : '○ Inactive'}
                    </button>
                  </td>
                  <td className="px-6 py-4 text-right">
                    <div className="flex justify-end gap-2">
                      <button
                        onClick={() => openModal(service)}
                        className="text-blue-600 hover:text-blue-800 text-sm font-medium"
                      >
                        Edit
                      </button>
                      <button
                        onClick={() => deleteService(service)}
                        className="text-red-600 hover:text-red-800 text-sm font-medium"
                      >
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Stats */}
      {services.length > 0 && (
        <div className="grid grid-cols-3 gap-4 mt-6">
          <div className="bg-white rounded-xl border p-4">
            <p className="text-sm text-gray-500">Total Services</p>
            <p className="text-2xl font-bold text-gray-900">{services.length}</p>
          </div>
          <div className="bg-white rounded-xl border p-4">
            <p className="text-sm text-gray-500">Active</p>
            <p className="text-2xl font-bold text-green-600">
              {services.filter(s => s.is_active).length}
            </p>
          </div>
          <div className="bg-white rounded-xl border p-4">
            <p className="text-sm text-gray-500">Inactive</p>
            <p className="text-2xl font-bold text-gray-400">
              {services.filter(s => !s.is_active).length}
            </p>
          </div>
        </div>
      )}

      {/* Add/Edit Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl max-w-md w-full p-6">
            <h2 className="text-xl font-bold text-gray-900 mb-4">
              {editingService ? 'Edit Service' : 'Add New Service'}
            </h2>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Service Name *
                </label>
                <input
                  type="text"
                  required
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  placeholder="e.g., Pool Cleaning, Lawn Mowing"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Description
                </label>
                <textarea
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  rows={2}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  placeholder="What's included in this service?"
                />
              </div>

              <div className="rounded-lg border border-gray-200 p-3 space-y-3">
                <p className="text-xs text-gray-500">
                  Español (optional) — shown to Spanish-speaking customers. Leave blank to use the English text.
                </p>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Name in Spanish / Nombre en español</label>
                  <input
                    type="text"
                    lang="es"
                    value={formData.name_es}
                    onChange={(e) => setFormData({ ...formData, name_es: e.target.value })}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    placeholder="e.g. Corte de césped"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Description in Spanish / Descripción en español</label>
                  <textarea
                    lang="es"
                    value={formData.description_es}
                    onChange={(e) => setFormData({ ...formData, description_es: e.target.value })}
                    rows={2}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Price ($)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={formData.price}
                    onChange={(e) => setFormData({ ...formData, price: e.target.value })}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    placeholder="Leave empty for quote"
                  />
                  <p className="text-xs text-gray-500 mt-1">Leave empty for &quot;Get Quote&quot;</p>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Duration
                  </label>
                  <select
                    value={formData.duration_minutes}
                    onChange={(e) => setFormData({ ...formData, duration_minutes: parseInt(e.target.value) })}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  >
                    <option value={30}>30 minutes</option>
                    <option value={45}>45 minutes</option>
                    <option value={60}>1 hour</option>
                    <option value={90}>1.5 hours</option>
                    <option value={120}>2 hours</option>
                    <option value={180}>3 hours</option>
                    <option value={240}>4 hours</option>
                    <option value={480}>Full day (8h)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formData.is_active}
                    onChange={(e) => setFormData({ ...formData, is_active: e.target.checked })}
                    className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
                  />
                  <span className="text-sm text-gray-700">
                    Active (show on booking page)
                  </span>
                </label>
              </div>

              <div className="bg-amber-50 border border-amber-200 rounded-lg p-3">
                <label className="flex items-start gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formData.requires_license}
                    onChange={(e) => setFormData({ ...formData, requires_license: e.target.checked })}
                    className="w-4 h-4 mt-0.5 text-amber-600 border-gray-300 rounded focus:ring-amber-500"
                  />
                  <span className="text-sm text-gray-700">
                    <span className="font-medium">Requires a license / certification</span>
                    <span className="block text-xs text-gray-500 mt-0.5">
                      Only workers with a valid, non-expired certification for this service
                      can be assigned these jobs by the Route Optimizer.
                    </span>
                  </span>
                </label>
              </div>

              <div className="flex gap-3 pt-4">
                <button
                  type="button"
                  onClick={closeModal}
                  className="flex-1 px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
                >
                  {saving ? 'Saving...' : editingService ? 'Update Service' : 'Add Service'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}

// What this service really takes on site, from the crew's completed jobs.
function ActualDuration({ companyId, service, onUpdated }: {
  companyId: string
  service: Service
  onUpdated: () => void
}) {
  const [typical, setTypical] = useState<ServiceTypical | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let cancelled = false
    fetchServiceTypical(supabase, companyId, service.id)
      .then((t) => { if (!cancelled) setTypical(t) })
      .catch((err) => console.error('Failed to load actual duration:', err))
    return () => { cancelled = true }
  }, [companyId, service.id, service.duration_minutes])

  if (!typical || typical.medianMinutes === null) return null
  const actual = Math.round(typical.medianMinutes / 5) * 5
  const differs = Math.abs(actual - (service.duration_minutes || 0)) >= 10

  const useActual = async () => {
    setSaving(true)
    const { error } = await supabase.from('services').update({ duration_minutes: actual }).eq('id', service.id)
    setSaving(false)
    if (error) {
      alert('Could not update the service duration.')
      return
    }
    onUpdated()
  }

  return (
    <div className="text-xs text-gray-500 mt-0.5" title={`Median clock-in to clock-out over the last ${typical.samples} completed jobs`}>
      Actual: {formatMinutes(typical.medianMinutes)}
      {differs && (
        <button onClick={useActual} disabled={saving} className="ml-2 text-blue-600 hover:underline disabled:opacity-50">
          {saving ? 'Saving…' : 'Use this'}
        </button>
      )}
    </div>
  )
}
