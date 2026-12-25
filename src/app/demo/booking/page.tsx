'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import LanguageSwitcher from '@/components/LanguageSwitcher';
import DemoLeadCapture from '@/components/demo/DemoLeadCapture';
import { useDemoText } from '@/lib/site-text/use-demo-text';

// Demo services
const demoServicesEn = [
  {
    id: '1',
    name: 'Drain Cleaning',
    description: 'Clear a slow or blocked sink, tub, or main drain',
    default_price: 150,
    price_type: 'fixed',
    duration_minutes: 60,
  },
  {
    id: '2',
    name: 'Water Heater Repair',
    description: 'Diagnose and repair a tank or tankless water heater',
    default_price: 285,
    price_type: 'fixed',
    duration_minutes: 90,
  },
  {
    id: '3',
    name: 'Leak Repair',
    description: 'Find and fix a leaking pipe, valve, or fitting',
    default_price: 175,
    price_type: 'fixed',
    duration_minutes: 60,
  },
  {
    id: '4',
    name: 'General Plumbing',
    description: 'Faucets, toilets, disposals, and other small jobs',
    default_price: 125,
    price_type: 'hourly',
    duration_minutes: 90,
  },
];

interface DemoService {
  id: string;
  name: string;
  description: string;
  default_price: number;
  price_type: string;
  duration_minutes: number;
}

interface BookingData {
  service: DemoService | null;
  date: string;
  time: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  customerAddress: string;
  customerCity: string;
  customerState: string;
  customerZip: string;
  notes: string;
}

type BookingStep = 'service' | 'datetime' | 'info' | 'confirm' | 'success';

// Generate time slots (9 AM to 5 PM in 30-min increments)
function generateTimeSlots(): string[] {
  const slots: string[] = [];
  for (let hour = 9; hour < 17; hour++) {
    slots.push(`${hour.toString().padStart(2, '0')}:00`);
    slots.push(`${hour.toString().padStart(2, '0')}:30`);
  }
  return slots;
}

// Format time for display
function formatTime(time: string): string {
  const [hours, minutes] = time.split(':');
  const hour = parseInt(hours);
  const ampm = hour >= 12 ? 'PM' : 'AM';
  const displayHour = hour % 12 || 12;
  return `${displayHour}:${minutes} ${ampm}`;
}

// Format date for display
function formatDate(dateStr: string, locale: string): string {
  const date = new Date(dateStr + 'T00:00:00');
  return date.toLocaleDateString(locale, {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

// Get next 14 days
function getAvailableDates(): string[] {
  const dates: string[] = [];
  const today = new Date();
  for (let i = 1; i <= 14; i++) {
    const date = new Date(today);
    date.setDate(today.getDate() + i);
    // Skip Sundays
    if (date.getDay() !== 0) {
      dates.push(date.toISOString().split('T')[0]);
    }
  }
  return dates;
}

// Simulated booked slots for demo
const demoBookedSlots = new Set(['10:00', '14:30']);

export default function DemoBookingPage() {
  const t = useTranslations('demo.booking');
  const tx = useDemoText();
  const locale = useLocale();
  const demoServices = tx(demoServicesEn);
  const [step, setStep] = useState<BookingStep>('service');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [booking, setBooking] = useState<BookingData>({
    service: null,
    date: '',
    time: '',
    customerName: '',
    customerEmail: '',
    customerPhone: '',
    customerAddress: '',
    customerCity: '',
    customerState: '',
    customerZip: '',
    notes: '',
  });

  const timeSlots = generateTimeSlots();
  const availableDates = getAvailableDates();

  // Handle service selection
  const selectService = (service: DemoService) => {
    setBooking((prev) => ({ ...prev, service }));
    setStep('datetime');
  };

  // Handle date selection
  const selectDate = (date: string) => {
    setBooking((prev) => ({ ...prev, date, time: '' }));
  };

  // Handle time selection
  const selectTime = (time: string) => {
    setBooking((prev) => ({ ...prev, time }));
    setStep('info');
  };

  // Handle form submission
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStep('confirm');
  };

  // Confirm booking (demo - just shows success)
  const confirmBooking = async () => {
    setIsSubmitting(true);
    // Simulate API call
    await new Promise((resolve) => setTimeout(resolve, 1500));
    setIsSubmitting(false);
    setStep('success');
  };

  return (
    <main className="min-h-screen bg-[#fafafa]">
      {/* Demo Banner */}
      <div className="bg-[#0A0C11] text-white py-3 px-4 text-center">
        <p className="text-sm">
          <span className="bg-[#1FE3C4] text-[#0A0C11] px-2 py-0.5 rounded font-bold mr-2">
            DEMO
          </span>
          {t('bannerText')}{' '}
          <Link href="/auth/signup" className="text-[#1FE3C4] underline">
            {t('bannerSignUp')}
          </Link>{' '}
          {t('bannerSuffix')}
        </p>
      </div>

      {/* Header */}
      <header className="bg-white border-b border-gray-200">
        <div className="max-w-3xl mx-auto px-4 py-4">
          <div className="flex items-center justify-between mb-3">
            <Link href="/" className="text-[#5c5c70] hover:text-[#0A0C11] text-sm inline-flex items-center gap-1">
              ← {t('backToHome')}
            </Link>
            <LanguageSwitcher />
          </div>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-[#00c853] rounded-lg flex items-center justify-center text-xl text-white font-bold">
              BO
            </div>
            <div>
              <h1 className="font-bold text-[#0A0C11]">Blue Oak Plumbing</h1>
              <p className="text-sm text-[#5c5c70]">{t('onlineBooking')}</p>
            </div>
          </div>
        </div>
      </header>

      {/* Progress Steps */}
      {step !== 'success' && (
        <div className="bg-white border-b border-gray-200">
          <div className="max-w-3xl mx-auto px-4 py-4">
            <div className="flex items-center justify-between">
              {[
                { key: 'service', label: t('stepService') },
                { key: 'datetime', label: t('stepDateTime') },
                { key: 'info', label: t('stepYourInfo') },
                { key: 'confirm', label: t('stepConfirm') },
              ].map((s, index) => {
                const steps: BookingStep[] = ['service', 'datetime', 'info', 'confirm'];
                const currentIndex = steps.indexOf(step);
                const stepIndex = steps.indexOf(s.key as BookingStep);
                const isActive = stepIndex === currentIndex;
                const isCompleted = stepIndex < currentIndex;

                return (
                  <div key={s.key} className="flex items-center">
                    <div
                      className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold ${
                        isCompleted
                          ? 'bg-[#00c853] text-white'
                          : isActive
                            ? 'bg-[#1FE3C4] text-[#0A0C11]'
                            : 'bg-gray-200 text-gray-500'
                      }`}
                    >
                      {isCompleted ? '✓' : index + 1}
                    </div>
                    <span
                      className={`ml-2 text-sm font-medium hidden sm:inline ${
                        isActive ? 'text-[#0A0C11]' : 'text-gray-500'
                      }`}
                    >
                      {s.label}
                    </span>
                    {index < 3 && (
                      <div
                        className={`w-8 sm:w-16 md:w-24 h-0.5 mx-2 ${
                          isCompleted ? 'bg-[#00c853]' : 'bg-gray-200'
                        }`}
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="max-w-3xl mx-auto px-4 py-8">
        {/* Step 1: Select Service */}
        {step === 'service' && (
          <div>
            <h2 className="text-2xl font-bold text-[#0A0C11] mb-2">{t('selectService')}</h2>
            <p className="text-[#5c5c70] mb-6">{t('selectServiceDesc')}</p>

            <div className="grid gap-4">
              {demoServices.map((service) => (
                <button
                  key={service.id}
                  data-testid="booking-service"
                  onClick={() => selectService(service)}
                  className="w-full text-left bg-white rounded-xl border-2 border-gray-200 p-6 hover:border-[#1FE3C4] hover:shadow-md transition-all group"
                >
                  <div className="flex justify-between items-start">
                    <div>
                      <h3 className="font-bold text-[#0A0C11] text-lg mb-1 group-hover:text-[#1FE3C4]">
                        {service.name}
                      </h3>
                      <p className="text-[#5c5c70] text-sm mb-2">{service.description}</p>
                      <div className="flex items-center gap-4 text-sm text-[#8e8e9f]">
                        <span>⏱ {service.duration_minutes} {t('min')}</span>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-xl font-bold text-[#0A0C11]">
                        ${service.default_price}
                        {service.price_type === 'hourly' && (
                          <span className="text-sm font-normal text-[#5c5c70]">{t('perHour')}</span>
                        )}
                      </div>
                      <span className="text-[#1FE3C4] font-medium text-sm">{t('select')} →</span>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Step 2: Select Date & Time */}
        {step === 'datetime' && (
          <div>
            <button
              onClick={() => setStep('service')}
              className="flex items-center gap-1 text-[#5c5c70] hover:text-[#0A0C11] mb-4 text-sm"
            >
              ← {t('backToServices')}
            </button>

            <h2 className="text-2xl font-bold text-[#0A0C11] mb-2">{t('selectDateTime')}</h2>
            <p className="text-[#5c5c70] mb-6">
              {t('scheduleYour')} {booking.service?.name}.
            </p>

            {/* Date Selection */}
            <div className="mb-8">
              <h3 className="font-bold text-[#0A0C11] mb-3">{t('availableDates')}</h3>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {availableDates.map((date) => {
                  const d = new Date(date + 'T00:00:00');
                  const dayName = d.toLocaleDateString(locale, { weekday: 'short' });
                  const dayNum = d.getDate();
                  const month = d.toLocaleDateString(locale, { month: 'short' });
                  const isSelected = booking.date === date;

                  return (
                    <button
                      key={date}
                      data-testid="booking-date"
                      onClick={() => selectDate(date)}
                      className={`p-4 rounded-xl border-2 text-center transition-all ${
                        isSelected
                          ? 'border-[#1FE3C4] bg-[#fef3d6]'
                          : 'border-gray-200 bg-white hover:border-[#1FE3C4]'
                      }`}
                    >
                      <div className="text-sm text-[#5c5c70]">{dayName}</div>
                      <div className="text-2xl font-bold text-[#0A0C11]">{dayNum}</div>
                      <div className="text-sm text-[#5c5c70]">{month}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Time Selection */}
            {booking.date && (
              <div>
                <h3 className="font-bold text-[#0A0C11] mb-3">{t('availableTimes')}</h3>
                <div className="grid grid-cols-3 md:grid-cols-4 gap-3">
                  {timeSlots.map((time) => {
                    const isBooked = demoBookedSlots.has(time);
                    const isSelected = booking.time === time;

                    return (
                      <button
                        key={time}
                        data-testid="booking-time"
                        data-booked={isBooked ? 'true' : 'false'}
                        onClick={() => !isBooked && selectTime(time)}
                        disabled={isBooked}
                        className={`p-3 rounded-xl border-2 text-center font-medium transition-all ${
                          isBooked
                            ? 'border-gray-100 bg-gray-50 text-gray-400 cursor-not-allowed'
                            : isSelected
                              ? 'border-[#1FE3C4] bg-[#fef3d6] text-[#0A0C11]'
                              : 'border-gray-200 bg-white hover:border-[#1FE3C4] text-[#0A0C11]'
                        }`}
                      >
                        {formatTime(time)}
                        {isBooked && <span className="block text-xs">{t('booked')}</span>}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Step 3: Customer Information */}
        {step === 'info' && (
          <div>
            <button
              onClick={() => setStep('datetime')}
              className="flex items-center gap-1 text-[#5c5c70] hover:text-[#0A0C11] mb-4 text-sm"
            >
              ← {t('backToDateTime')}
            </button>

            <h2 className="text-2xl font-bold text-[#0A0C11] mb-2">{t('yourInformation')}</h2>
            <p className="text-[#5c5c70] mb-6">{t('tellUsReach')}</p>

            <form onSubmit={handleSubmit} className="bg-white rounded-xl border border-gray-200 p-6">
              <div className="grid gap-4">
                <div>
                  <label className="block text-sm font-medium text-[#0A0C11] mb-1">
                    {t('fullName')} *
                  </label>
                  <input
                    type="text"
                    required
                    value={booking.customerName}
                    onChange={(e) =>
                      setBooking((prev) => ({ ...prev, customerName: e.target.value }))
                    }
                    className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-[#1FE3C4] focus:border-[#1FE3C4] outline-none transition-all"
                    placeholder="John Smith"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-[#0A0C11] mb-1">
                      {t('emailAddress')} *
                    </label>
                    <input
                      type="email"
                      required
                      value={booking.customerEmail}
                      onChange={(e) =>
                        setBooking((prev) => ({ ...prev, customerEmail: e.target.value }))
                      }
                      className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-[#1FE3C4] focus:border-[#1FE3C4] outline-none transition-all"
                      placeholder="john@example.com"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-[#0A0C11] mb-1">
                      {t('phoneNumber')} *
                    </label>
                    <input
                      type="tel"
                      required
                      value={booking.customerPhone}
                      onChange={(e) =>
                        setBooking((prev) => ({ ...prev, customerPhone: e.target.value }))
                      }
                      className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-[#1FE3C4] focus:border-[#1FE3C4] outline-none transition-all"
                      placeholder="(555) 123-4567"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-[#0A0C11] mb-1">
                    {t('serviceAddress')} *
                  </label>
                  <input
                    type="text"
                    required
                    value={booking.customerAddress}
                    onChange={(e) =>
                      setBooking((prev) => ({ ...prev, customerAddress: e.target.value }))
                    }
                    className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-[#1FE3C4] focus:border-[#1FE3C4] outline-none transition-all"
                    placeholder="123 Main Street"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-[#0A0C11] mb-1">{t('city')} *</label>
                    <input
                      type="text"
                      required
                      value={booking.customerCity}
                      onChange={(e) =>
                        setBooking((prev) => ({ ...prev, customerCity: e.target.value }))
                      }
                      className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-[#1FE3C4] focus:border-[#1FE3C4] outline-none transition-all"
                      placeholder="Los Angeles"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-[#0A0C11] mb-1">{t('state')} *</label>
                    <input
                      type="text"
                      required
                      value={booking.customerState}
                      onChange={(e) =>
                        setBooking((prev) => ({ ...prev, customerState: e.target.value }))
                      }
                      className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-[#1FE3C4] focus:border-[#1FE3C4] outline-none transition-all"
                      placeholder="CA"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-[#0A0C11] mb-1">
                      {t('zipCode')} *
                    </label>
                    <input
                      type="text"
                      required
                      value={booking.customerZip}
                      onChange={(e) =>
                        setBooking((prev) => ({ ...prev, customerZip: e.target.value }))
                      }
                      className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-[#1FE3C4] focus:border-[#1FE3C4] outline-none transition-all"
                      placeholder="90001"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-[#0A0C11] mb-1">
                    {t('additionalNotes')}
                  </label>
                  <textarea
                    value={booking.notes}
                    onChange={(e) => setBooking((prev) => ({ ...prev, notes: e.target.value }))}
                    rows={3}
                    className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-[#1FE3C4] focus:border-[#1FE3C4] outline-none transition-all resize-none"
                    placeholder={t('notesPlaceholder')}
                  />
                </div>
              </div>

              <button
                type="submit"
                data-testid="booking-review"
                className="w-full mt-6 py-4 bg-[#1FE3C4] text-[#0A0C11] rounded-xl font-bold text-lg hover:bg-[#e6991a] transition-colors"
              >
                {t('reviewBooking')}
              </button>
            </form>
          </div>
        )}

        {/* Step 4: Confirm Booking */}
        {step === 'confirm' && (
          <div>
            <button
              onClick={() => setStep('info')}
              className="flex items-center gap-1 text-[#5c5c70] hover:text-[#0A0C11] mb-4 text-sm"
            >
              ← {t('backToYourInfo')}
            </button>

            <h2 className="text-2xl font-bold text-[#0A0C11] mb-2">{t('confirmYourBooking')}</h2>
            <p className="text-[#5c5c70] mb-6">{t('reviewDetails')}</p>

            <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
              {/* Service Details */}
              <div className="p-6 border-b border-gray-200">
                <h3 className="text-sm font-medium text-[#5c5c70] mb-2">{t('serviceLabel')}</h3>
                <div className="flex justify-between items-center">
                  <div>
                    <p className="font-bold text-[#0A0C11] text-lg">{booking.service?.name}</p>
                    <p className="text-sm text-[#5c5c70]">
                      {booking.service?.duration_minutes} {t('minutes')}
                    </p>
                  </div>
                  {booking.service?.default_price && (
                    <p className="text-xl font-bold text-[#0A0C11]">
                      ${booking.service.default_price}
                    </p>
                  )}
                </div>
              </div>

              {/* Date & Time */}
              <div className="p-6 border-b border-gray-200">
                <h3 className="text-sm font-medium text-[#5c5c70] mb-2">{t('dateTimeLabel')}</h3>
                <p className="font-bold text-[#0A0C11]">{formatDate(booking.date, locale)}</p>
                <p className="text-[#5c5c70]">{formatTime(booking.time)}</p>
              </div>

              {/* Customer Info */}
              <div className="p-6 border-b border-gray-200">
                <h3 className="text-sm font-medium text-[#5c5c70] mb-2">{t('contactInfo')}</h3>
                <p className="font-bold text-[#0A0C11]">{booking.customerName}</p>
                <p className="text-[#5c5c70]">{booking.customerEmail}</p>
                <p className="text-[#5c5c70]">{booking.customerPhone}</p>
              </div>

              {/* Address */}
              <div className="p-6 border-b border-gray-200">
                <h3 className="text-sm font-medium text-[#5c5c70] mb-2">{t('serviceAddressLabel')}</h3>
                <p className="text-[#0A0C11]">{booking.customerAddress}</p>
                <p className="text-[#5c5c70]">
                  {booking.customerCity}, {booking.customerState} {booking.customerZip}
                </p>
              </div>

              {/* Notes */}
              {booking.notes && (
                <div className="p-6 border-b border-gray-200">
                  <h3 className="text-sm font-medium text-[#5c5c70] mb-2">{t('notesLabel')}</h3>
                  <p className="text-[#0A0C11]">{booking.notes}</p>
                </div>
              )}

              {/* Actions */}
              <div className="p-6 bg-gray-50">
                <button
                  onClick={confirmBooking}
                  disabled={isSubmitting}
                  data-testid="booking-confirm"
                  className="w-full py-4 bg-[#00c853] text-white rounded-xl font-bold text-lg hover:bg-[#00a844] transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                >
                  {isSubmitting ? (
                    <>
                      <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      {t('confirming')}
                    </>
                  ) : (
                    <>{t('confirmBooking')}</>
                  )}
                </button>
                <p className="text-center text-sm text-[#5c5c70] mt-3">
                  {t('confirmationEmailNote')} {booking.customerEmail}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Step 5: Success */}
        {step === 'success' && (
          <div className="text-center py-12" data-testid="booking-success">
            <div className="w-20 h-20 bg-[#e8f5e9] rounded-full flex items-center justify-center mx-auto mb-6">
              <span className="text-4xl">✓</span>
            </div>
            <h2 className="text-2xl font-bold text-[#0A0C11] mb-2">{t('bookingConfirmed')}</h2>
            <p className="text-[#5c5c70] mb-8 max-w-md mx-auto">
              {t('appointmentScheduled')}{' '}
              <strong>{booking.customerEmail}</strong>.
            </p>

            <div className="bg-white rounded-xl border border-gray-200 p-6 max-w-md mx-auto mb-8">
              <div className="text-left">
                <div className="mb-4">
                  <p className="text-sm text-[#5c5c70]">{t('serviceSuccess')}</p>
                  <p className="font-bold text-[#0A0C11]">{booking.service?.name}</p>
                </div>
                <div className="mb-4">
                  <p className="text-sm text-[#5c5c70]">{t('dateTimeSuccess')}</p>
                  <p className="font-bold text-[#0A0C11]">
                    {formatDate(booking.date, locale)} {t('at')} {formatTime(booking.time)}
                  </p>
                </div>
                <div>
                  <p className="text-sm text-[#5c5c70]">{t('locationSuccess')}</p>
                  <p className="font-bold text-[#0A0C11]">{booking.customerAddress}</p>
                  <p className="text-[#5c5c70]">
                    {booking.customerCity}, {booking.customerState} {booking.customerZip}
                  </p>
                </div>
              </div>
            </div>

            <DemoLeadCapture featureName="Online Booking" source="booking_demo" />

            {/* Demo CTA */}
            <div className="bg-[#fef3d6] rounded-xl p-6 max-w-md mx-auto">
              <h3 className="font-bold text-[#0A0C11] mb-2">{t('wantThisForBusiness')}</h3>
              <p className="text-sm text-[#5c5c70] mb-4">
                {t('wantThisDesc')}
              </p>
              <Link
                href="/auth/signup"
                className="inline-flex items-center gap-2 px-6 py-3 bg-[#0A0C11] text-white rounded-xl font-medium hover:bg-[#2d2d44] transition-colors no-underline"
              >
                {t('getStartedFree')} →
              </Link>
            </div>
          </div>
        )}
      </div>

      {/* Footer */}
      <footer className="border-t border-gray-200 py-6 mt-auto">
        <div className="max-w-3xl mx-auto px-4 text-center">
          <p className="text-sm text-[#5c5c70]">
            {t('poweredBy')}{' '}
            <Link href="/" className="text-[#1FE3C4] font-medium no-underline hover:underline">
              Task Iguana
            </Link>
          </p>
        </div>
      </footer>
    </main>
  );
}
