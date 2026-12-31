'use client';

import { useState, useRef, useEffect, useCallback, useMemo, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowLeft,
  MapPin,
  Phone,
  Navigation,
  CheckCircle,
  Circle,
  Camera,
  X,
  Play,
  Square,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useWorkerAuth } from '@/contexts/WorkerAuthContext';
import { useTranslations } from 'next-intl';
import {
  loadOrCreateJobChecklist,
  setChecklistItemCompleted,
  recordChecklistItemLocation,
  formatChecklistTime,
} from '@/lib/job-checklist';

interface ChecklistItem {
  id: string;
  text: string;
  completed: boolean;
  required: boolean;
  completedAt: string | null;
}

interface Photo {
  id: string;
  url: string;
  timestamp: Date;
}

interface Customer {
  id: string;
  name: string;
  phone: string | null;
}

interface Job {
  id: string;
  title: string;
  address: string | null;
  city: string | null;
  state: string | null;
  zip: string | null;
  notes: string | null;
  status: string;
  customer: Customer | Customer[] | null;
}

interface TimeEntry {
  id: string;
  clock_in: string;
  clock_out: string | null;
}

interface WorkerData {
  id: string;
  company_id: string;
}

// Default checklist template - uses translation keys, actual text set in component
const getDefaultChecklistKeys = (): { id: string; key: string; required: boolean }[] => {
  return [
    { id: '1', key: 'checklistArrival', required: true },
    { id: '2', key: 'checklistReview', required: true },
    { id: '3', key: 'checklistPrimary', required: true },
    { id: '4', key: 'checklistQuality', required: true },
    { id: '5', key: 'checklistCleanup', required: true },
    { id: '6', key: 'checklistPhotos', required: true },
    { id: '7', key: 'checklistSignoff', required: false },
  ];
};

function JobDetailContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const jobId = searchParams.get('id');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { worker: authWorker, company, isLoading: authLoading, isAuthenticated } = useWorkerAuth();
  const t = useTranslations('worker.job');

  // Derive worker data from auth context (memoized to prevent infinite re-fetch loop)
  const worker: WorkerData | null = useMemo(
    () => authWorker ? { id: authWorker.id, company_id: authWorker.company_id || '' } : null,
    [authWorker?.id, authWorker?.company_id]
  );

  const [job, setJob] = useState<Job | null>(null);
  const [activeTimeEntry, setActiveTimeEntry] = useState<TimeEntry | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [checklist, setChecklist] = useState<ChecklistItem[]>([]);
  // False when job_checklists couldn't be used: checks then live in memory
  // only, as they did before the table was wired up.
  const [checklistSaved, setChecklistSaved] = useState(false);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [elapsedTime, setElapsedTime] = useState(0);
  const [showCompleteModal, setShowCompleteModal] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [onMyWaySent, setOnMyWaySent] = useState(false);
  const [sendingOnMyWay, setSendingOnMyWay] = useState(false);

  // Helper to get customer data from potentially array result
  const getCustomer = (customer: Job['customer']): Customer | null => {
    if (!customer) return null;
    if (Array.isArray(customer)) return customer[0] || null;
    return customer;
  };

  // Redirect to login if not authenticated
  useEffect(() => {
    if (!authLoading && !isAuthenticated) {
      router.push('/worker/login');
    }
  }, [authLoading, isAuthenticated, router]);

  // Fetch job details
  const fetchJob = useCallback(async () => {
    if (!jobId || !worker?.company_id) {
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      // Fetch job with customer details
      const { data: jobData, error: jobError } = await supabase
        .from('jobs')
        .select(`
          *,
          customer:customers(id, name, phone)
        `)
        .eq('id', jobId)
        .eq('company_id', worker.company_id)
        .single();

      if (jobError) throw jobError;

      setJob(jobData as Job);
      const template = getDefaultChecklistKeys().map(item => ({
        text: t(item.key),
        required: item.required,
      }));
      try {
        const saved = await loadOrCreateJobChecklist(supabase, jobId, template);
        setChecklist(saved.map(({ id, text, required, completed, completedAt }) => ({
          id, text, required, completed, completedAt,
        })));
        setChecklistSaved(true);
      } catch (checklistErr) {
        console.error('Checklist not saved, using local checklist:', checklistErr);
        setChecklist(getDefaultChecklistKeys().map((item, i) => ({
          id: item.id,
          text: template[i].text,
          completed: false,
          required: item.required,
          completedAt: null,
        })));
        setChecklistSaved(false);
      }

      // Check for active time entry
      const { data: timeEntry } = await supabase
        .from('time_entries')
        .select('*')
        .eq('job_id', jobId)
        .eq('user_id', worker.id)
        .is('clock_out', null)
        .single();

      if (timeEntry) {
        setActiveTimeEntry(timeEntry as TimeEntry);
      }
    } catch (err) {
      console.error('Error fetching job:', err);
      setError('Failed to load job details');
    } finally {
      setIsLoading(false);
    }
  }, [jobId, worker?.company_id, worker?.id]);

  useEffect(() => {
    fetchJob();
  }, [fetchJob]);

  // Timer effect
  useEffect(() => {
    let interval: ReturnType<typeof setInterval>;
    if (activeTimeEntry) {
      const updateElapsed = () => {
        const clockIn = new Date(activeTimeEntry.clock_in).getTime();
        setElapsedTime(Math.floor((Date.now() - clockIn) / 1000));
      };
      updateElapsed();
      interval = setInterval(updateElapsed, 1000);
    }
    return () => clearInterval(interval);
  }, [activeTimeEntry]);

  // While the job is en route / in progress, post the tech's GPS every 30s so
  // the customer's tracking page shows a live "on the way" pin. This starts as
  // soon as the tech taps "On my way" (which sets status to in_progress),
  // before they clock in on-site.
  useEffect(() => {
    if (!jobId || job?.status !== 'in_progress') return
    if (typeof navigator === 'undefined' || !navigator.geolocation) return

    let cancelled = false
    const postLocation = () => {
      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          if (cancelled) return
          try {
            const { data: { session } } = await supabase.auth.getSession()
            if (!session?.access_token) return
            await fetch('/api/track/location', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
              body: JSON.stringify({ jobId, lat: pos.coords.latitude, lng: pos.coords.longitude }),
            })
          } catch {
            // Non-fatal — tracking is best-effort.
          }
        },
        () => {},
        { enableHighAccuracy: true, timeout: 8000, maximumAge: 15000 }
      )
    }

    postLocation()
    const interval = setInterval(postLocation, 30000)
    return () => {
      cancelled = true
      clearInterval(interval)
    }
  }, [jobId, job?.status]);

  const formatTime = (seconds: number) => {
    const hrs = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;
    return `${hrs.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const handleClockIn = async () => {
    if (!worker?.id || !worker?.company_id || !jobId) return;

    setIsSubmitting(true);
    try {
      // Get current location
      let location = null;
      if (navigator.geolocation) {
        try {
          const position = await new Promise<GeolocationPosition>((resolve, reject) => {
            navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 5000 });
          });
          location = {
            lat: position.coords.latitude,
            lng: position.coords.longitude,
            accuracy: position.coords.accuracy,
            timestamp: new Date().toISOString(),
          };
        } catch {
          console.log('Could not get location');
        }
      }

      // Create time entry
      const { data: timeEntry, error: insertError } = await supabase
        .from('time_entries')
        .insert({
          company_id: worker.company_id,
          user_id: worker.id,
          job_id: jobId,
          clock_in: new Date().toISOString(),
          clock_in_location: location,
          status: 'active',
          break_minutes: 0,
        })
        .select()
        .single();

      if (insertError) throw insertError;

      setActiveTimeEntry(timeEntry as TimeEntry);

      // Update job status to in_progress
      const { error: statusError } = await supabase
        .from('jobs')
        .update({ status: 'in_progress' })
        .eq('id', jobId);
      if (statusError) {
        console.error('Failed to update job status:', statusError.message);
      }

      // Text the customer an "on the way" tracking link (best effort) — unless
      // the tech already sent it via the "On my way" button before arriving.
      if (!onMyWaySent) {
        try {
          const { data: { session } } = await supabase.auth.getSession();
          if (session?.access_token) {
            fetch('/api/track/send', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${session.access_token}`,
              },
              body: JSON.stringify({ jobId }),
            }).catch(() => {});
          }
        } catch {
          // Non-fatal — clock-in already succeeded.
        }
      }

    } catch (err) {
      console.error('Error clocking in:', err);
      alert('Failed to clock in. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Tech taps this when leaving for the job (before arriving on-site). It marks
  // the job en route — which turns on the customer's live tracking page — and
  // texts them the tracking link. Clock-in later won't re-send the text.
  const handleOnMyWay = async () => {
    if (!jobId) return;

    setSendingOnMyWay(true);
    try {
      // Mark the job in_progress so the customer's tracking page goes live and
      // the GPS effect starts posting the tech's location.
      const { error: statusError } = await supabase
        .from('jobs')
        .update({ status: 'in_progress' })
        .eq('id', jobId);
      if (statusError) {
        console.error('Failed to update job status:', statusError.message);
      } else {
        setJob((prev) => (prev ? { ...prev, status: 'in_progress' } : prev));
      }

      // Text the customer the live tracking link.
      const { data: { session } } = await supabase.auth.getSession();
      if (session?.access_token) {
        const res = await fetch('/api/track/send', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${session.access_token}`,
          },
          body: JSON.stringify({ jobId }),
        });
        if (res.ok) {
          setOnMyWaySent(true);
        } else {
          const data = await res.json().catch(() => ({}));
          alert(data.error || 'Could not text the customer. Please try again.');
        }
      }
    } catch (err) {
      console.error('Error sending on-my-way text:', err);
      alert('Could not text the customer. Please try again.');
    } finally {
      setSendingOnMyWay(false);
    }
  };

  const handleClockOut = () => {
    const requiredComplete = checklist.filter((item) => item.required).every((item) => item.completed);
    const hasPhotos = photos.length > 0;

    if (!requiredComplete || !hasPhotos) {
      setShowCompleteModal(true);
      return;
    }

    completeJob();
  };

  const completeJob = async () => {
    if (!activeTimeEntry || !jobId) return;

    setIsSubmitting(true);
    try {
      // Get current location
      let location = null;
      if (navigator.geolocation) {
        try {
          const position = await new Promise<GeolocationPosition>((resolve, reject) => {
            navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 5000 });
          });
          location = {
            lat: position.coords.latitude,
            lng: position.coords.longitude,
            accuracy: position.coords.accuracy,
            timestamp: new Date().toISOString(),
          };
        } catch {
          console.log('Could not get location');
        }
      }

      // Clock out on the server: it closes any open break, stores worked hours
      // net of unpaid meal time, and raises meal/rest/overtime alerts.
      // 409 means another tap/device already closed this shift — carry on.
      const { data: { session } } = await supabase.auth.getSession();
      const res = await fetch('/api/timeclock/clock-out/', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {}),
        },
        body: JSON.stringify({ timeEntryId: activeTimeEntry.id, location }),
      });
      if (!res.ok && res.status !== 409) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || `Clock-out failed (HTTP ${res.status})`);
      }

      // Save job photos to database
      if (photos.length > 0 && worker) {
        const photoRecords = photos.map((photo) => ({
          job_id: jobId,
          user_id: worker.id,
          photo_url: photo.url,
          photo_type: 'after' as const,
          caption: null,
        }));
        const { error: photoError } = await supabase
          .from('job_photos')
          .insert(photoRecords);
        if (photoError) {
          console.error('Failed to save photos:', photoError.message);
        }
      }

      // Update job status to completed
      const { error: jobError } = await supabase
        .from('jobs')
        .update({ status: 'completed' })
        .eq('id', jobId);
      if (jobError) {
        console.error('Failed to update job status:', jobError.message);
      }

      setShowCompleteModal(false);
      router.push('/worker/job');
    } catch (err) {
      console.error('Error completing job:', err);
      alert('Failed to complete job. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Where the worker was when they checked the item, so the office can see the
  // check happened on site. Best effort and after the save: a slow or denied
  // GPS fix must never hold up the tap.
  const stampChecklistLocation = (id: string) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        recordChecklistItemLocation(supabase, id, {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracyM: Number.isFinite(pos.coords.accuracy) ? pos.coords.accuracy : null,
        });
      },
      () => { /* permission denied or no fix: the check stands without a location */ },
      { timeout: 15000, maximumAge: 60000 }
    );
  };

  const toggleChecklist = async (id: string) => {
    const item = checklist.find((i) => i.id === id);
    if (!item) return;
    const completed = !item.completed;
    const previous = { completed: item.completed, completedAt: item.completedAt };

    // Optimistic: the stamp shows immediately; the server value replaces it.
    const optimisticAt = completed ? new Date().toISOString() : null;
    setChecklist((prev) =>
      prev.map((i) => (i.id === id ? { ...i, completed, completedAt: optimisticAt } : i))
    );

    if (!checklistSaved || !worker) return;

    try {
      const { completedAt } = await setChecklistItemCompleted(supabase, id, completed, worker.id);
      setChecklist((prev) => prev.map((i) => (i.id === id ? { ...i, completedAt } : i)));
      if (completed) stampChecklistLocation(id);
    } catch (err) {
      console.error('Failed to save checklist item:', err);
      setChecklist((prev) => prev.map((i) => (i.id === id ? { ...i, ...previous } : i)));
      alert(t('checklistSaveFailed'));
    }
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;

    Array.from(files).forEach((file) => {
      const reader = new FileReader();
      reader.onload = (event) => {
        const newPhoto: Photo = {
          id: Date.now().toString() + Math.random(),
          url: event.target?.result as string,
          timestamp: new Date(),
        };
        setPhotos((prev) => [...prev, newPhoto]);
      };
      reader.readAsDataURL(file);
    });
  };

  const removePhoto = (id: string) => {
    setPhotos((prev) => prev.filter((p) => p.id !== id));
  };

  if (isLoading || authLoading || !worker) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
      </div>
    );
  }

  if (error || !job) {
    return (
      <div className="p-4 flex flex-col items-center justify-center py-12">
        <AlertCircle className="w-12 h-12 text-red-500 mb-4" />
        <h2 className="text-lg font-semibold text-gray-900 mb-2">
          {error || t('jobNotFound')}
        </h2>
        <Link href="/worker/job" className="mt-4 px-4 py-2 bg-gray-200 rounded-lg">
          {t('backToJobs')}
        </Link>
      </div>
    );
  }

  const customer = getCustomer(job.customer);
  const completedCount = checklist.filter((item) => item.completed).length;
  const requiredComplete = checklist.filter((item) => item.required).every((item) => item.completed);
  const isClockedIn = !!activeTimeEntry;
  const fullAddress = [job.address, job.city, job.state, job.zip].filter(Boolean).join(', ');

  return (
    <div className="pb-6">
      {/* Header */}
      <div className="bg-blue-600 text-white p-4">
        <div className="flex items-center gap-3 mb-4">
          <Link href="/worker/job" className="p-2 -ml-2 hover:bg-white/10 rounded-lg">
            <ArrowLeft size={20} />
          </Link>
          <div className="flex-1">
            <h1 className="font-bold">{customer?.name || t('customer')}</h1>
            <p className="text-sm text-white/70">{job.title}</p>
          </div>
        </div>

        {/* Clock Timer */}
        <div className="bg-white/10 rounded-xl p-4">
          {isClockedIn ? (
            <div className="text-center">
              <p className="text-sm text-white/70 mb-1">{t('timeOnJob')}</p>
              <p className="text-3xl font-mono font-bold text-yellow-400">{formatTime(elapsedTime)}</p>
              <p className="text-xs text-white/50 mt-1">
                {t('startedAt')} {new Date(activeTimeEntry!.clock_in).toLocaleTimeString()}
              </p>
            </div>
          ) : (
            <div className="text-center">
              <p className="text-sm text-white/70 mb-1">{t('readyToStart')}</p>
              <p className="text-lg font-medium">{t('tapToClockIn')}</p>
            </div>
          )}
        </div>
      </div>

      {/* Clock In/Out Button */}
      <div className="p-4 -mt-4 space-y-3">
        {!isClockedIn ? (
          <>
            {/* On my way — notify the customer and start live tracking before arriving */}
            <button
              onClick={handleOnMyWay}
              disabled={sendingOnMyWay || isSubmitting || !customer?.phone}
              className={`w-full py-3 font-semibold rounded-xl flex items-center justify-center gap-2 shadow transition-colors disabled:opacity-50 ${
                onMyWaySent
                  ? 'bg-blue-50 text-blue-700 border border-blue-300'
                  : 'bg-blue-600 hover:bg-blue-700 text-white'
              }`}
            >
              {sendingOnMyWay ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : (
                <>
                  <Navigation size={20} />
                  {onMyWaySent ? t('onMyWaySent') : t('onMyWay')}
                </>
              )}
            </button>
            {!customer?.phone && (
              <p className="text-xs text-center text-gray-400">{t('onMyWayNoPhone')}</p>
            )}

            <button
              onClick={handleClockIn}
              disabled={isSubmitting}
              className="w-full py-4 bg-green-500 hover:bg-green-600 text-white font-bold rounded-xl flex items-center justify-center gap-2 shadow-lg transition-colors disabled:opacity-50"
            >
              {isSubmitting ? (
                <Loader2 className="w-6 h-6 animate-spin" />
              ) : (
                <>
                  <Play size={24} />
                  {t('clockIn')}
                </>
              )}
            </button>
          </>
        ) : (
          <button
            onClick={handleClockOut}
            disabled={isSubmitting}
            className="w-full py-4 bg-red-500 hover:bg-red-600 text-white font-bold rounded-xl flex items-center justify-center gap-2 shadow-lg transition-colors disabled:opacity-50"
          >
            {isSubmitting ? (
              <Loader2 className="w-6 h-6 animate-spin" />
            ) : (
              <>
                <Square size={24} />
                {t('clockOutComplete')}
              </>
            )}
          </button>
        )}
      </div>

      <div className="px-4 space-y-4">
        {/* Location & Contact */}
        <div className="bg-white rounded-xl shadow-sm p-4">
          <div className="flex items-start gap-3 mb-4">
            <MapPin className="w-5 h-5 text-yellow-500 flex-shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="text-sm text-gray-500">{t('address')}</p>
              <p className="font-medium text-gray-900">{fullAddress || t('noAddress')}</p>
            </div>
            {fullAddress && (
              <a
                href={`https://maps.google.com/?q=${encodeURIComponent(fullAddress)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="p-2 bg-blue-600 text-white rounded-lg"
              >
                <Navigation size={18} />
              </a>
            )}
          </div>

          {customer?.phone && (
            <div className="flex items-center gap-3 pt-3 border-t border-gray-100">
              <Phone className="w-5 h-5 text-yellow-500" />
              <div className="flex-1">
                <p className="text-sm text-gray-500">{t('customerPhone')}</p>
                <p className="font-medium text-gray-900">{customer.phone}</p>
              </div>
              <a href={`tel:${customer.phone}`} className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm">
                {t('call')}
              </a>
            </div>
          )}
        </div>

        {/* Notes */}
        {job.notes && (
          <div className="bg-yellow-50 border border-yellow-200 rounded-xl p-4">
            <div className="flex items-start gap-2">
              <AlertCircle className="w-5 h-5 text-yellow-600 flex-shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-medium text-yellow-800">{t('jobNotes')}</p>
                <p className="text-sm text-yellow-700 mt-1">{job.notes}</p>
              </div>
            </div>
          </div>
        )}

        {/* Checklist */}
        <div className="bg-white rounded-xl shadow-sm p-4">
          <div className="flex items-center justify-between mb-1">
            <h2 className="font-semibold text-gray-900">{t('jobChecklist')}</h2>
            <span className="px-2 py-1 bg-yellow-100 text-yellow-800 rounded-full text-sm">
              {completedCount}/{checklist.length}
            </span>
          </div>
          <p className="text-sm text-gray-600 mb-4">{t('checklistInstructions')}</p>

          <div className="space-y-2">
            {checklist.map((item) => (
              <button
                key={item.id}
                onClick={() => toggleChecklist(item.id)}
                className={`w-full p-3 rounded-lg flex items-center gap-3 text-left transition-colors ${
                  item.completed ? 'bg-green-50' : 'bg-gray-50 hover:bg-gray-100'
                }`}
              >
                {item.completed ? (
                  <CheckCircle className="w-5 h-5 text-green-500 flex-shrink-0" />
                ) : (
                  <Circle className="w-5 h-5 text-gray-400 flex-shrink-0" />
                )}
                <span
                  className={`flex-1 ${
                    item.completed ? 'text-green-700 line-through' : 'text-gray-900'
                  }`}
                >
                  {item.text}
                  {item.required && !item.completed && (
                    <span className="text-red-500 ml-1">*</span>
                  )}
                </span>
                {item.completed && item.completedAt && (
                  <span className="text-xs text-green-700 whitespace-nowrap flex-shrink-0">
                    {formatChecklistTime(item.completedAt, company?.timezone)}
                  </span>
                )}
              </button>
            ))}
          </div>

          <p className="text-xs text-gray-500 mt-3">{t('requiredBeforeComplete')}</p>
          {!checklistSaved && checklist.length > 0 && (
            <p className="text-xs text-amber-700 mt-1">{t('checklistNotSaved')}</p>
          )}
        </div>

        {/* Photo Upload */}
        <div className="bg-white rounded-xl shadow-sm p-4">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold text-gray-900">{t('jobPhotos')}</h2>
            <span className="px-2 py-1 bg-blue-100 text-blue-800 rounded-full text-sm">{photos.length} {t('photos')}</span>
          </div>

          {photos.length > 0 && (
            <div className="grid grid-cols-3 gap-2 mb-4">
              {photos.map((photo) => (
                <div key={photo.id} className="relative aspect-square">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={photo.url}
                    alt="Job photo"
                    className="w-full h-full object-cover rounded-lg"
                  />
                  <button
                    onClick={() => removePhoto(photo.id)}
                    className="absolute top-1 right-1 w-6 h-6 bg-red-500 text-white rounded-full flex items-center justify-center"
                  >
                    <X size={14} />
                  </button>
                </div>
              ))}
            </div>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            capture="environment"
            onChange={handlePhotoUpload}
            className="hidden"
          />
          <button
            onClick={() => fileInputRef.current?.click()}
            className="w-full py-4 border-2 border-dashed border-gray-300 rounded-xl flex flex-col items-center justify-center gap-2 text-gray-500 hover:border-yellow-500 hover:text-yellow-600 transition-colors"
          >
            <Camera size={24} />
            <span className="text-sm font-medium">{t('takePhotoOrUpload')}</span>
          </button>
        </div>
      </div>

      {/* Complete Modal */}
      {showCompleteModal && (
        <div className="fixed inset-0 bg-black/50 flex items-end z-50">
          <div className="bg-white w-full rounded-t-2xl p-6">
            <h3 className="text-lg font-bold text-gray-900 mb-4">{t('cannotCompleteYet')}</h3>

            {!requiredComplete && (
              <div className="flex items-start gap-3 p-3 bg-red-50 rounded-lg mb-3">
                <AlertCircle className="w-5 h-5 text-red-500 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="font-medium text-red-700">{t('incompleteChecklist')}</p>
                  <p className="text-sm text-red-600">
                    {t('completeAllRequired')}
                  </p>
                </div>
              </div>
            )}

            {photos.length === 0 && (
              <div className="flex items-start gap-3 p-3 bg-red-50 rounded-lg mb-3">
                <Camera className="w-5 h-5 text-red-500 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="font-medium text-red-700">{t('noPhotos')}</p>
                  <p className="text-sm text-red-600">{t('uploadAtLeastOne')}</p>
                </div>
              </div>
            )}

            <div className="flex gap-3 mt-6">
              <button
                onClick={() => setShowCompleteModal(false)}
                className="flex-1 px-4 py-3 border border-gray-300 rounded-xl font-medium"
              >
                {t('goBack')}
              </button>
              <button
                onClick={completeJob}
                disabled={isSubmitting}
                className="flex-1 px-4 py-3 bg-gray-800 text-white rounded-xl font-medium disabled:opacity-50"
              >
                {isSubmitting ? (
                  <Loader2 className="w-5 h-5 animate-spin mx-auto" />
                ) : (
                  t('completeAnyway')
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function JobDetailPage() {
  return (
    <Suspense fallback={
      <div className="flex items-center justify-center py-12">
        <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
      </div>
    }>
      <JobPageRouter />
    </Suspense>
  );
}

// The "Jobs" tab links here without an id. With an id we show the job detail;
// without one, show the worker's list of assigned jobs (previously this fell
// through to the detail view's "Job not found" empty state — Bug #67).
function JobPageRouter() {
  const searchParams = useSearchParams();
  const jobId = searchParams.get('id');
  return jobId ? <JobDetailContent /> : <JobsListContent />;
}

interface AssignedJob {
  id: string;
  title: string | null;
  status: string;
  scheduled_date: string | null;
  scheduled_time_start: string | null;
  customer: { name: string | null } | { name: string | null }[] | null;
}

function JobsListContent() {
  const { worker, isLoading: authLoading, isAuthenticated } = useWorkerAuth();
  const router = useRouter();
  const t = useTranslations('worker.job');
  const tHome = useTranslations('worker.home');
  const [jobs, setJobs] = useState<AssignedJob[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (!authLoading && !isAuthenticated) router.push('/worker/login');
  }, [authLoading, isAuthenticated, router]);

  useEffect(() => {
    const load = async () => {
      if (!worker?.id || !worker?.company_id) {
        if (!authLoading) setIsLoading(false);
        return;
      }
      try {
        const { data: assignments } = await supabase
          .from('job_assignments')
          .select('job_id')
          .eq('user_id', worker.id);
        const jobIds = (assignments || []).map((a) => a.job_id).filter(Boolean);
        if (jobIds.length === 0) {
          setJobs([]);
          setIsLoading(false);
          return;
        }
        const { data } = await supabase
          .from('jobs')
          .select('id, title, status, scheduled_date, scheduled_time_start, customer:customers(name)')
          .in('id', jobIds)
          .eq('company_id', worker.company_id)
          .in('status', ['scheduled', 'in_progress'])
          .order('scheduled_date', { ascending: true });
        setJobs((data as unknown as AssignedJob[]) || []);
      } catch (err) {
        console.error('Error loading assigned jobs:', err);
      } finally {
        setIsLoading(false);
      }
    };
    load();
  }, [worker?.id, worker?.company_id, authLoading]);

  const customerName = (c: AssignedJob['customer']) => {
    const name = Array.isArray(c) ? c[0]?.name : c?.name;
    return name || tHome('unknownCustomer');
  };
  const fmtTime = (t0: string | null) => {
    if (!t0) return '';
    const [h, m] = t0.split(':');
    const hr = parseInt(h, 10);
    const ampm = hr >= 12 ? 'PM' : 'AM';
    return `${hr % 12 || 12}:${m} ${ampm}`;
  };

  if (isLoading || authLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
      </div>
    );
  }

  return (
    <div className="max-w-md mx-auto p-4">
      <h1 className="text-xl font-bold text-gray-900 mb-4">{t('myJobs')}</h1>
      {jobs.length === 0 ? (
        <div className="bg-white rounded-2xl shadow-sm p-8 text-center">
          <div className="text-4xl mb-3">📋</div>
          <p className="font-semibold text-gray-800">{t('noJobsAssigned')}</p>
          <p className="text-sm text-gray-500 mt-1">{t('noJobsAssignedHint')}</p>
        </div>
      ) : (
        <div className="space-y-3">
          {jobs.map((job) => (
            <Link
              key={job.id}
              href={`/worker/job?id=${job.id}`}
              className="block bg-white rounded-2xl shadow-sm p-4 hover:shadow-md transition-shadow"
            >
              <div className="flex items-center justify-between">
                <p className="font-semibold text-gray-900">{customerName(job.customer)}</p>
                {job.status === 'in_progress' && (
                  <span className="text-xs px-2 py-0.5 rounded-full bg-green-100 text-green-700">
                    {tHome('statusInProgress')}
                  </span>
                )}
              </div>
              {job.title && <p className="text-sm text-gray-600 mt-0.5">{job.title}</p>}
              <p className="text-sm text-gray-500 mt-1">
                {job.scheduled_date || ''}{job.scheduled_time_start ? ` · ${fmtTime(job.scheduled_time_start)}` : ''}
              </p>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
