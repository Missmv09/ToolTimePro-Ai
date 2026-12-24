'use client'

import { useEffect, useState, useRef } from 'react'
import { formatTime12 } from '@/lib/dates'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { supabase, isSupabaseConfigured } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import QuickBooksConnect from '@/components/settings/QuickBooksConnect'
import GettingStartedChecklist from '@/components/dashboard/GettingStartedChecklist'
import OverdueJobsAlert from '@/components/dashboard/OverdueJobsAlert'
import AutopilotBriefing from '@/components/dashboard/AutopilotBriefing'
import dynamic from 'next/dynamic'

const RevenueChart = dynamic(() => import('@/components/dashboard/RevenueChart'), { ssr: false })

const DASHBOARD_TIMEOUT_MS = 10000

interface DashboardStats {
  todayJobs: number
  newLeads: number
  pendingQuotes: number
  unpaidInvoices: number
  monthRevenue: number
}

interface RecentLead {
  id: string
  name: string
  email: string
  phone: string
  service_requested: string
  status: string
  created_at: string
}

interface TodayJob {
  id: string
  title: string
  scheduled_time_start: string
  status: string
  customer: { name: string } | { name: string }[] | null
}

export default function DashboardPage() {
  const [stats, setStats] = useState<DashboardStats>({
    todayJobs: 0,
    newLeads: 0,
    pendingQuotes: 0,
    unpaidInvoices: 0,
    monthRevenue: 0,
  })
  const [recentLeads, setRecentLeads] = useState<RecentLead[]>([])
  const [todayJobs, setTodayJobs] = useState<TodayJob[]>([])
  const [loading, setLoading] = useState(true)
  const [companyId, setCompanyId] = useState<string | null>(null)
  const [qboConnected, setQboConnected] = useState(false)
  const [qboConnectionInfo, setQboConnectionInfo] = useState<{
    lastSyncAt: string | null
    syncStatus: string
  } | null>(null)
  const router = useRouter()
  const { user, dbUser, company, isLoading: authLoading, isConfigured } = useAuth()
  const mountedRef = useRef(true)

  useEffect(() => {
    const fetchDashboardDataLocal = async (companyId: string) => {
      const today = new Date().toISOString().split('T')[0]
      const startOfMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString()

      // Fetch all stats in parallel
      const [
        todayJobsResult,
        newLeadsResult,
        pendingQuotesResult,
        unpaidInvoicesResult,
        revenueResult,
        recentLeadsResult,
        todayJobsListResult,
      ] = await Promise.all([
        // Today's jobs count
        supabase
          .from('jobs')
          .select('*', { count: 'exact', head: true })
          .eq('company_id', companyId)
          .eq('scheduled_date', today),

        // New leads count
        supabase
          .from('leads')
          .select('*', { count: 'exact', head: true })
          .eq('company_id', companyId)
          .eq('status', 'new'),

        // Pending quotes count
        supabase
          .from('quotes')
          .select('*', { count: 'exact', head: true })
          .eq('company_id', companyId)
          .eq('status', 'sent'),

        // Unpaid invoices count
        supabase
          .from('invoices')
          .select('*', { count: 'exact', head: true })
          .eq('company_id', companyId)
          .in('status', ['sent', 'overdue']),

        // Month revenue
        supabase
          .from('invoices')
          .select('total')
          .eq('company_id', companyId)
          .eq('status', 'paid')
          .gte('paid_at', startOfMonth),

        // Recent leads (last 5)
        supabase
          .from('leads')
          .select('*')
          .eq('company_id', companyId)
          .order('created_at', { ascending: false })
          .limit(5),

        // Today's jobs list
        supabase
          .from('jobs')
          .select('id, title, scheduled_time_start, status, customer:customers(name)')
          .eq('company_id', companyId)
          .eq('scheduled_date', today)
          .order('scheduled_time_start'),
      ])

      // Calculate month revenue
      const monthRevenue = revenueResult.data?.reduce((sum, inv) => sum + (inv.total || 0), 0) || 0

      setStats({
        todayJobs: todayJobsResult.count || 0,
        newLeads: newLeadsResult.count || 0,
        pendingQuotes: pendingQuotesResult.count || 0,
        unpaidInvoices: unpaidInvoicesResult.count || 0,
        monthRevenue,
      })

      if (mountedRef.current) {
        setRecentLeads(recentLeadsResult.data || [])
        setTodayJobs(todayJobsListResult.data || [])
        setLoading(false)
      }
    }

    mountedRef.current = true

    // Set timeout to prevent infinite loading
    const timeoutId = setTimeout(() => {
      if (mountedRef.current && loading) {
        console.warn('Dashboard loading timeout reached')
        setLoading(false)
      }
    }, DASHBOARD_TIMEOUT_MS)

    // Wait for auth to finish loading
    if (authLoading) {
      return () => {
        mountedRef.current = false
        clearTimeout(timeoutId)
      }
    }

    // If no user after auth loading (including when Supabase isn't configured),
    // always redirect to login — never show dashboard without authentication
    if (!user) {
      router.push('/auth/login')
      clearTimeout(timeoutId)
      return
    }

    // Use company_id from AuthContext's dbUser if available
    const userCompanyId = dbUser?.company_id

    if (userCompanyId) {
      setCompanyId(userCompanyId)
      fetchDashboardDataLocal(userCompanyId).catch((error) => {
        console.error('Error fetching dashboard data:', error)
        if (mountedRef.current) {
          setLoading(false)
        }
      })
    } else {
      // Fallback: fetch company_id from database
      const fetchCompanyId = async () => {
        try {
          const { data: userData } = await supabase
            .from('users')
            .select('company_id')
            .eq('id', user.id)
            .single()

          if (mountedRef.current && userData?.company_id) {
            setCompanyId(userData.company_id)
            await fetchDashboardDataLocal(userData.company_id)
          } else if (mountedRef.current) {
            setLoading(false)
          }
        } catch (error) {
          console.error('Error fetching company:', error)
          if (mountedRef.current) {
            setLoading(false)
          }
        }
      }
      fetchCompanyId()
    }

    return () => {
      mountedRef.current = false
      clearTimeout(timeoutId)
    }
  }, [router, user, dbUser, authLoading, isConfigured, loading])

  // Check for QBO connection status
  useEffect(() => {
    const checkQboConnection = async () => {
      if (!companyId || !isSupabaseConfigured) return

      try {
        const { data, error } = await supabase
          .from('qbo_connections')
          .select('last_sync_at, sync_status')
          .eq('company_id', companyId)
          .single()

        if (data && !error) {
          setQboConnected(true)
          setQboConnectionInfo({
            lastSyncAt: data.last_sync_at,
            syncStatus: data.sync_status,
          })
        }
      } catch {
        // No connection found, that's fine
      }
    }

    checkQboConnection()
  }, [companyId])

  const handleQboDisconnect = async () => {
    if (!confirm('Are you sure you want to disconnect QuickBooks?')) return

    try {
      const response = await fetch('/api/quickbooks/disconnect', {
        method: 'POST',
      })

      if (response.ok) {
        setQboConnected(false)
        setQboConnectionInfo(null)
      }
    } catch {
      console.error('Failed to disconnect QuickBooks')
    }
  }

  if (loading || authLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    )
  }

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto">
      <h1 className="text-2xl font-bold text-gray-900 mb-4 sm:mb-6">Dashboard</h1>

      {/* Daily autopilot briefing — leads the dashboard: what Jenny did + what needs you */}
      <AutopilotBriefing />

      {/* Getting Started Checklist */}
      <GettingStartedChecklist />

      {/* Overdue Jobs Alert */}
      <OverdueJobsAlert />

      {/* Stats Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-6 mb-6 sm:mb-8">
        <StatCard
          title="Today's Jobs"
          value={stats.todayJobs}
          icon="📋"
          href="/dashboard/jobs"
          color="blue"
        />
        <StatCard
          title="New Leads"
          value={stats.newLeads}
          icon="👥"
          href="/dashboard/leads"
          color="green"
        />
        <StatCard
          title="Pending Quotes"
          value={stats.pendingQuotes}
          icon="📝"
          href="/dashboard/quotes"
          color="yellow"
        />
        <StatCard
          title="Unpaid Invoices"
          value={stats.unpaidInvoices}
          icon="💰"
          href="/dashboard/invoices"
          color="red"
        />
      </div>

      {/* Quick Actions */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-6 sm:mb-8">
        <Link href="/dashboard/dispatch">
          <div className="bg-gradient-to-br from-[#0A0C11] to-[#2d2d44] rounded-xl p-3 sm:p-5 text-white hover:shadow-lg transition-shadow">
            <div className="flex items-center gap-2 sm:gap-3 mb-1 sm:mb-2">
              <span className="text-xl sm:text-2xl">📡</span>
              <h3 className="font-bold text-sm sm:text-base">Dispatch Board</h3>
            </div>
            <p className="text-white/60 text-xs sm:text-sm hidden sm:block">Track crews, assign jobs, manage live operations</p>
          </div>
        </Link>
        <Link href="/dashboard/schedule">
          <div className="bg-gradient-to-br from-blue-500 to-blue-600 rounded-xl p-3 sm:p-5 text-white hover:shadow-lg transition-shadow">
            <div className="flex items-center gap-2 sm:gap-3 mb-1 sm:mb-2">
              <span className="text-xl sm:text-2xl">📅</span>
              <h3 className="font-bold text-sm sm:text-base">Schedule</h3>
            </div>
            <p className="text-white/60 text-xs sm:text-sm hidden sm:block">Day and week calendar view of all jobs</p>
          </div>
        </Link>
        <Link href="/dashboard/route-optimizer">
          <div className="bg-gradient-to-br from-[#1FE3C4] to-[#e6991a] rounded-xl p-3 sm:p-5 text-[#0A0C11] hover:shadow-lg transition-shadow">
            <div className="flex items-center gap-2 sm:gap-3 mb-1 sm:mb-2">
              <span className="text-xl sm:text-2xl">🗺️</span>
              <h3 className="font-bold text-sm sm:text-base">Route Optimizer</h3>
            </div>
            <p className="text-[#0A0C11]/60 text-xs sm:text-sm hidden sm:block">Optimize routes, save gas and drive time</p>
          </div>
        </Link>
        <Link href="/dashboard/booking">
          <div className="bg-gradient-to-br from-green-500 to-green-600 rounded-xl p-3 sm:p-5 text-white hover:shadow-lg transition-shadow">
            <div className="flex items-center gap-2 sm:gap-3 mb-1 sm:mb-2">
              <span className="text-xl sm:text-2xl">📆</span>
              <h3 className="font-bold text-sm sm:text-base">Online Booking</h3>
            </div>
            <p className="text-white/60 text-xs sm:text-sm hidden sm:block">Manage appointments and booking calendar</p>
          </div>
        </Link>
      </div>

      {/* Customer Portal Pro Upsell — show for non-Elite users who don't have it */}
      {company && company.plan !== 'elite' && !company.is_beta_tester &&
       !(company.addons as string[] || []).includes('customer_portal_pro') &&
       !(company.addons as string[] || []).includes('portal_pro') && (
        <div className="bg-gradient-to-r from-indigo-600 to-purple-600 rounded-xl p-4 sm:p-6 text-white mb-6 sm:mb-8">
          <div className="flex items-center justify-between">
            <div className="flex-1">
              <div className="flex items-center gap-2 mb-1">
                <span className="text-2xl">👤</span>
                <h3 className="text-lg font-bold">Customer Portal Pro</h3>
                <span className="text-xs bg-white/20 px-2 py-0.5 rounded-full font-medium">NEW</span>
              </div>
              <p className="text-white/80 text-sm mb-3">
                Give your customers a branded portal with live job tracker, before/after photos, messaging, document vault, and service history.
              </p>
              <div className="flex items-center gap-4">
                <Link
                  href="/pricing#addons"
                  className="inline-flex items-center px-4 py-2 bg-white text-indigo-700 font-semibold rounded-lg hover:bg-indigo-50 transition-colors text-sm"
                >
                  Add for $24/mo
                </Link>
                <span className="text-white/60 text-xs">or included free with Elite</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Revenue Trend Chart */}
      {companyId && <RevenueChart companyId={companyId} />}

      {/* Two Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
        {/* Today's Schedule */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-4 sm:p-6">
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-lg font-semibold text-gray-900">Today&apos;s Schedule</h2>
            <Link href="/dashboard/schedule" className="text-blue-600 hover:text-blue-700 text-sm">
              View all →
            </Link>
          </div>

          {todayJobs.length === 0 ? (
            <p className="text-gray-500 text-center py-8">No jobs scheduled for today</p>
          ) : (
            <div className="space-y-3">
              {todayJobs.map((job) => (
                <div key={job.id} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                  <div>
                    <p className="font-medium text-gray-900">{job.title}</p>
                    <p className="text-sm text-gray-500">
                      {job.customer
                        ? (Array.isArray(job.customer) ? job.customer[0]?.name : job.customer.name) || 'No customer'
                        : 'No customer'}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-medium text-gray-900">
                      {formatTime12(job.scheduled_time_start) || 'TBD'}
                    </p>
                    <span className={`text-xs px-2 py-1 rounded-full ${
                      job.status === 'completed' ? 'bg-green-100 text-green-700' :
                      job.status === 'in_progress' ? 'bg-blue-100 text-blue-700' :
                      'bg-gray-100 text-gray-700'
                    }`}>
                      {job.status}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent Leads */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-4 sm:p-6">
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-lg font-semibold text-gray-900">Recent Leads</h2>
            <Link href="/dashboard/leads" className="text-blue-600 hover:text-blue-700 text-sm">
              View all →
            </Link>
          </div>

          {recentLeads.length === 0 ? (
            <p className="text-gray-500 text-center py-8">No leads yet</p>
          ) : (
            <div className="space-y-3">
              {recentLeads.map((lead) => (
                <div key={lead.id} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                  <div>
                    <p className="font-medium text-gray-900">{lead.name}</p>
                    <p className="text-sm text-gray-500">{lead.service_requested || 'General inquiry'}</p>
                  </div>
                  <div className="text-right">
                    <span className={`text-xs px-2 py-1 rounded-full ${
                      lead.status === 'new' ? 'bg-green-100 text-green-700' :
                      lead.status === 'contacted' ? 'bg-blue-100 text-blue-700' :
                      lead.status === 'quoted' ? 'bg-yellow-100 text-yellow-700' :
                      lead.status === 'booked' ? 'bg-indigo-100 text-indigo-700' :
                      lead.status === 'won' ? 'bg-purple-100 text-purple-700' :
                      'bg-gray-100 text-gray-700'
                    }`}>
                      {lead.status}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* QuickBooks Integration Card */}
      <div className="mt-8">
        <div className="flex justify-between items-center mb-4">
          <h2 className="text-lg font-semibold text-gray-900">QuickBooks Integration</h2>
          <Link href="/dashboard/settings?tab=integrations" className="text-blue-600 hover:text-blue-700 text-sm">
            All integrations →
          </Link>
        </div>
        <QuickBooksConnect
          isConnected={qboConnected}
          lastSyncAt={qboConnectionInfo?.lastSyncAt}
          syncStatus={qboConnectionInfo?.syncStatus}
          onDisconnect={handleQboDisconnect}
        />
      </div>
    </div>
  )
}

function StatCard({ title, value, icon, href, color }: {
  title: string
  value: number
  icon: string
  href: string
  color: 'blue' | 'green' | 'yellow' | 'red'
}) {
  const colors = {
    blue: 'bg-blue-50 text-blue-600',
    green: 'bg-green-50 text-green-600',
    yellow: 'bg-yellow-50 text-yellow-600',
    red: 'bg-red-50 text-red-600',
  }

  return (
    <Link href={href}>
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-4 sm:p-6 hover:shadow-md transition-shadow">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs sm:text-sm text-gray-500">{title}</p>
            <p className="text-2xl sm:text-3xl font-bold text-gray-900">{value}</p>
          </div>
          <div className={`w-10 h-10 sm:w-12 sm:h-12 rounded-full ${colors[color]} flex items-center justify-center text-xl sm:text-2xl`}>
            {icon}
          </div>
        </div>
      </div>
    </Link>
  )
}
