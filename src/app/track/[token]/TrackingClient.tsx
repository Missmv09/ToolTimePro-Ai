'use client'

import { useEffect, useRef, useState, useCallback } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { localeFor } from '@/lib/languages'
import type * as LeafletNS from 'leaflet'

interface TrackingInfo {
  companyName: string
  customerName: string | null
  techFirstName: string | null
  status: string
  statusLabel: string
  phase: 'scheduled' | 'enroute' | 'done'
  scheduledDate: string | null
  windowStart: string | null
  windowEnd: string | null
  destination: { lat: number; lng: number; city: string | null } | null
  techLocation: { lat: number; lng: number } | null
  progress: { done: number; total: number; current: string | null } | null
}

// Live map showing the destination and (when en route) the technician's
// current position. Re-renders markers whenever coordinates change.
function TrackMap({
  destination,
  techLocation,
}: {
  destination: { lat: number; lng: number } | null
  techLocation: { lat: number; lng: number } | null
}) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<LeafletNS.Map | null>(null)
  const layerRef = useRef<LeafletNS.LayerGroup | null>(null)

  useEffect(() => {
    if (!containerRef.current || (!destination && !techLocation)) return
    let mounted = true

    Promise.all([
      import('leaflet'),
      import('leaflet/dist/leaflet.css'),
    ]).then(([leaflet]) => {
      const L = leaflet.default
      if (!mounted || !containerRef.current) return

      if (!mapRef.current) {
        const center = techLocation || destination!
        mapRef.current = L.map(containerRef.current).setView([center.lat, center.lng], 13)
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
          attribution: '&copy; OpenStreetMap',
          maxZoom: 19,
        }).addTo(mapRef.current)
        layerRef.current = L.layerGroup().addTo(mapRef.current)
      }

      const layer = layerRef.current!
      layer.clearLayers()
      const bounds: [number, number][] = []

      const pin = (emoji: string, bg: string) =>
        L.divIcon({
          className: 'track-pin',
          html: `<div style="width:34px;height:34px;border-radius:50%;background:${bg};display:flex;align-items:center;justify-content:center;font-size:17px;border:3px solid white;box-shadow:0 2px 6px rgba(0,0,0,0.3)">${emoji}</div>`,
          iconSize: [34, 34],
          iconAnchor: [17, 17],
        })

      if (destination) {
        L.marker([destination.lat, destination.lng], { icon: pin('🏠', '#0A0C11') })
          .bindPopup('Service location')
          .addTo(layer)
        bounds.push([destination.lat, destination.lng])
      }
      if (techLocation) {
        L.marker([techLocation.lat, techLocation.lng], { icon: pin('🚐', '#22c55e') })
          .bindPopup('Your technician')
          .addTo(layer)
        bounds.push([techLocation.lat, techLocation.lng])
        if (destination) {
          L.polyline(
            [
              [techLocation.lat, techLocation.lng],
              [destination.lat, destination.lng],
            ],
            { color: '#22c55e', weight: 3, opacity: 0.7, dashArray: '8, 6' }
          ).addTo(layer)
        }
      }

      if (bounds.length === 1) {
        mapRef.current!.setView(bounds[0], 14)
      } else if (bounds.length > 1) {
        mapRef.current!.fitBounds(bounds, { padding: [40, 40], maxZoom: 15 })
      }
    })

    return () => {
      mounted = false
    }
  }, [destination, techLocation])

  useEffect(() => {
    return () => {
      if (mapRef.current) {
        mapRef.current.remove()
        mapRef.current = null
      }
    }
  }, [])

  return <div ref={containerRef} className="w-full h-56 rounded-xl overflow-hidden border border-gray-200 mt-4" style={{ zIndex: 0 }} />
}

// A wall-clock "HH:MM[:SS]" in the customer's locale (9:30 AM / 9:30 a.m.).
function formatTime(value: string | null, intlLocale: string): string {
  if (!value) return ''
  const [h, m] = value.split(':')
  const d = new Date(Date.UTC(1970, 0, 1, parseInt(h, 10), parseInt(m || '0', 10)))
  return d.toLocaleTimeString(intlLocale, { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' })
}

// The status headline, translated here rather than taken from the API's
// English label.
function statusKey(info: TrackingInfo): string {
  if (info.phase === 'enroute') return info.progress ? 'workInProgress' : 'onTheWay'
  if (info.phase === 'done') return info.status === 'completed' ? 'completed' : 'cancelled'
  return 'scheduled'
}

export default function TrackingClient({ token }: { token: string }) {
  const t = useTranslations('misc.track')
  const intlLocale = localeFor(useLocale())
  const [info, setInfo] = useState<TrackingInfo | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/track/${token}`, { cache: 'no-store' })
      if (!res.ok) {
        setError(res.status === 404 ? t('linkUnavailable') : t('loadFailed'))
        setInfo(null)
      } else {
        setInfo(await res.json())
        setError(null)
      }
    } catch {
      setError(t('loadFailed'))
    } finally {
      setLoading(false)
    }
  }, [token, t])

  useEffect(() => {
    load()
    // Poll for live status changes (e.g., tech marks "on the way").
    const id = setInterval(load, 30000)
    return () => clearInterval(id)
  }, [load])

  const phaseColor =
    info?.phase === 'enroute' ? '#22c55e' : info?.phase === 'done' ? '#6b7280' : '#1FE3C4'

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-lg overflow-hidden">
        <div className="p-6 text-white" style={{ background: '#0A0C11' }}>
          <p className="text-sm opacity-80">{info?.companyName || t('serviceTracking')}</p>
          <h1 className="text-xl font-bold mt-1">{t('title')}</h1>
        </div>

        <div className="p-6">
          {loading ? (
            <div className="py-10 flex justify-center">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-gray-400" />
            </div>
          ) : error ? (
            <p className="text-center text-gray-500 py-8">{error}</p>
          ) : info ? (
            <>
              <div className="flex items-center gap-3 mb-5">
                <span
                  className="inline-flex items-center justify-center w-3 h-3 rounded-full"
                  style={{ background: phaseColor }}
                />
                <span className="text-lg font-semibold" style={{ color: phaseColor }}>
                  {t(`status.${statusKey(info)}`)}
                </span>
              </div>

              {info.phase === 'enroute' && info.progress && (
                <div className="mb-4">
                  <p className="text-gray-700">
                    {t.rich(info.progress.current ? 'onSiteWorking' : 'onSiteWrapping', {
                      tech: info.techFirstName || t('yourTechnician'),
                      current: info.progress.current || '',
                      b: (chunks) => <strong>{chunks}</strong>,
                    })}
                  </p>
                  <div className="mt-3 h-2 rounded-full bg-gray-200 overflow-hidden" aria-hidden>
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${Math.round((info.progress.done / info.progress.total) * 100)}%`, background: phaseColor }}
                    />
                  </div>
                  <p className="text-xs text-gray-500 mt-1">
                    {t('stepsDone', { done: info.progress.done, total: info.progress.total })}
                  </p>
                </div>
              )}
              {info.phase === 'enroute' && !info.progress && (
                <p className="text-gray-700 mb-4">
                  {t.rich(info.techLocation ? 'onTheWayMap' : 'onTheWayText', {
                    tech: info.techFirstName || t('yourTechnician'),
                    b: (chunks) => <strong>{chunks}</strong>,
                  })}
                </p>
              )}
              {info.phase === 'scheduled' && (
                <p className="text-gray-700 mb-4">
                  {t.rich(
                    info.windowStart && info.windowEnd ? 'scheduledWindow' : info.windowStart ? 'scheduledFrom' : 'scheduledPlain',
                    {
                      tech: info.techFirstName || t('yourTechnician'),
                      start: formatTime(info.windowStart, intlLocale),
                      end: formatTime(info.windowEnd, intlLocale),
                      b: (chunks) => <strong>{chunks}</strong>,
                    }
                  )}
                </p>
              )}
              {info.phase === 'done' && (
                <p className="text-gray-700 mb-4">
                  {info.status === 'completed'
                    ? t('completeThanks')
                    : t('cancelledText')}
                </p>
              )}

              {(info.destination || info.techLocation) && (
                <TrackMap destination={info.destination} techLocation={info.techLocation} />
              )}

              <p className="text-xs text-gray-400 text-center mt-6">
                {t('autoUpdates')}
              </p>
            </>
          ) : null}
        </div>
      </div>
    </div>
  )
}
