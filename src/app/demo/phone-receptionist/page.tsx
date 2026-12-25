'use client';

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import LanguageSwitcher from '@/components/LanguageSwitcher';
import DemoLeadCapture from '@/components/demo/DemoLeadCapture';
import { useDemoText } from '@/lib/site-text/use-demo-text';

// Demo call scenarios
const demoScenariosEn = [
  {
    id: 'new-quote',
    name: 'New Quote Request',
    icon: '💰',
    description: 'Customer calling about a water heater',
    transcript: [
      { speaker: 'ai', text: "Thank you for calling Blue Oak Plumbing! I'm Jenny, the automated assistant. How can I help you today?" },
      { speaker: 'customer', text: "Hi, my water heater isn't heating. What does it cost to fix?" },
      { speaker: 'ai', text: "I can help with that. Our standard water heater repair is $285, and the plumber confirms the price before starting. Let me gather a few details. What's your name?" },
      { speaker: 'customer', text: "It's Maria Santos." },
      { speaker: 'ai', text: "Thanks, Maria! And what's the best phone number to reach you?" },
      { speaker: 'customer', text: "555-234-5678" },
      { speaker: 'ai', text: "Perfect. What's the address of the property that needs service?" },
      { speaker: 'customer', text: "1234 Oak Street in Los Angeles" },
      { speaker: 'ai', text: "Got it: 1234 Oak Street, Los Angeles. We have openings tomorrow afternoon or Thursday morning. Which works better?" },
      { speaker: 'customer', text: "Thursday morning works for me." },
      { speaker: 'ai', text: "You're booked for Thursday at 9:00 AM. You'll receive a text confirmation shortly. Is there anything else I can help you with today?" },
      { speaker: 'customer', text: "No, that's all. Thanks!" },
      { speaker: 'ai', text: "Thank you for choosing Blue Oak Plumbing! We'll see you Thursday. Have a great day!" },
    ],
    leadCaptured: {
      name: 'Maria Santos',
      phone: '555-234-5678',
      address: '1234 Oak Street, Los Angeles',
      service: 'Water Heater Repair',
      notes: 'No hot water. Visit booked for Thursday 9 AM',
      estimatedValue: '$285',
    },
  },
  {
    id: 'emergency',
    name: 'After-Hours Emergency',
    icon: '🚨',
    description: 'Urgent plumbing call at 2 AM',
    transcript: [
      { speaker: 'ai', text: "Thank you for calling Blue Oak Plumbing. I'm Jenny, the automated assistant. Our office is closed right now, but I can help with emergencies. Is this urgent?" },
      { speaker: 'customer', text: "Yes! I have a burst pipe in my basement. There's water everywhere!" },
      { speaker: 'ai', text: "I understand this is an emergency. First, can you find your main water shut-off valve and turn it off to stop the flooding? It's usually near the water meter or where the main line enters your home." },
      { speaker: 'customer', text: "Okay, I found it. I'm turning it off now." },
      { speaker: 'ai', text: "Great, that should stop more water from coming in. Now let me get your information for the on-call plumber. What's your name?" },
      { speaker: 'customer', text: "Mike Rodriguez" },
      { speaker: 'ai', text: "And the address of the emergency?" },
      { speaker: 'customer', text: "789 Pine Lane" },
      { speaker: 'ai', text: "Got it. For after-hours emergencies, there's a $149 dispatch fee plus parts and labor. Should I alert the on-call plumber now?" },
      { speaker: 'customer', text: "Yes, please send someone!" },
      { speaker: 'ai', text: "I'm alerting the on-call plumber right now. They'll call you back to confirm they're on the way, so keep your phone handy. Is there anything else?" },
      { speaker: 'customer', text: "No, just please hurry!" },
      { speaker: 'ai', text: "Help is on the way, Mike. Stay safe!" },
    ],
    leadCaptured: {
      name: 'Mike Rodriguez',
      phone: 'Caller ID: 555-987-6543',
      address: '789 Pine Lane',
      service: 'Emergency - Burst Pipe',
      notes: 'After-hours emergency, on-call plumber alerted, $149 dispatch fee quoted',
      estimatedValue: '$149 + repair costs',
      priority: 'URGENT',
    },
  },
  {
    id: 'booking',
    name: 'Appointment Booking',
    icon: '📅',
    description: 'Customer scheduling an HVAC tune-up',
    transcript: [
      { speaker: 'ai', text: "Hello! Thanks for calling Summit Heating & Air. I'm Jenny, the automated assistant. How can I help you today?" },
      { speaker: 'customer', text: "I'd like to schedule my regular furnace tune-up." },
      { speaker: 'ai', text: "Of course! Can I get your name or the phone number on the account?" },
      { speaker: 'customer', text: "It's under Thompson, 555-456-7890." },
      { speaker: 'ai', text: "Perfect, I found your account at 456 Sunset Drive. You're on our twice-a-year tune-up plan. Would you like to schedule your winter visit?" },
      { speaker: 'customer', text: "Yes, and can you also check the filter? The airflow seemed weak last time." },
      { speaker: 'ai', text: "Absolutely, I'll add a filter check to your appointment. We have openings this Friday afternoon between 2 and 4 PM, or Monday morning. Which works better?" },
      { speaker: 'customer', text: "Friday afternoon is perfect." },
      { speaker: 'ai', text: "Great! You're booked for Friday between 2 and 4 PM. The technician will check the filter and do the standard tune-up. You'll get a reminder text Thursday evening. Anything else I can help with?" },
      { speaker: 'customer', text: "Nope, that's it. Thanks!" },
      { speaker: 'ai', text: "Thank you! See you Friday. Have a wonderful day!" },
    ],
    leadCaptured: {
      name: 'Thompson',
      phone: '555-456-7890',
      address: '456 Sunset Drive',
      service: 'HVAC Tune-Up + Filter Check',
      notes: 'Existing customer, scheduled Friday 2-4 PM, filter check requested',
      estimatedValue: 'Tune-up plan - $180/year',
      existingCustomer: true,
    },
  },
  {
    id: 'spanish',
    name: 'Llamada en Español',
    icon: '🌐',
    description: 'Jenny answers in the language the caller speaks',
    transcript: [
      { speaker: 'ai', text: "¡Gracias por llamar a Pinturas Sol! Soy Jenny, la asistente automatizada. ¿En qué le puedo ayudar hoy?" },
      { speaker: 'customer', text: "Hola, necesito que me pinten la sala." },
      { speaker: 'ai', text: "¡Con mucho gusto! ¿Me puede dar su nombre, por favor?" },
      { speaker: 'customer', text: "Sí, soy María González." },
      { speaker: 'ai', text: "Perfecto, María. ¿Y cuál es la dirección donde necesita el servicio?" },
      { speaker: 'customer', text: "Calle Primavera 482, en Fresno." },
      { speaker: 'ai', text: "Muy bien. Podemos ir a ver la sala y darle un presupuesto mañana por la mañana o el jueves por la tarde. ¿Cuál le conviene más?" },
      { speaker: 'customer', text: "Mañana en la mañana está bien." },
      { speaker: 'ai', text: "¡Listo, María! Su visita quedó agendada para mañana a las 9:00 AM. Le enviaré una confirmación por mensaje de texto. ¿Algo más en que le pueda ayudar?" },
      { speaker: 'customer', text: "No, eso es todo. ¡Muchas gracias!" },
      { speaker: 'ai', text: "¡Gracias a usted por llamar a Pinturas Sol! Nos vemos mañana. ¡Que tenga buen día!" },
    ],
    leadCaptured: {
      name: 'María González',
      phone: '555-823-4471',
      address: 'Calle Primavera 482, Fresno',
      service: 'Pintura interior (sala)',
      notes: 'Llamada en español. Visita agendada para mañana 9:00 AM',
      estimatedValue: 'Presupuesto por confirmar',
    },
  },
];

// Stats for the feature section - icons only, labels come from translations
const statIcons = ['🌙', '📞', '⚡', '📈'];
const statValues = ['24/7', '100%', '< 1s', '3x'];
const featureIcons = ['🎯', '🗣️', '📝', '📅', '🚨', '🌐'];

export default function PhoneReceptionistDemo() {
  const t = useTranslations('demo.phoneReceptionist');
  const tx = useDemoText();
  const demoScenarios = tx(demoScenariosEn);
  const [selectedScenario, setSelectedScenario] = useState(demoScenarios[0]);
  const [currentMessageIndex, setCurrentMessageIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [showLeadCard, setShowLeadCard] = useState(false);
  const [callDuration, setCallDuration] = useState(0);
  const transcriptRef = useRef<HTMLDivElement>(null);

  // Auto-play transcript
  useEffect(() => {
    if (isPlaying && currentMessageIndex < selectedScenario.transcript.length) {
      const timer = setTimeout(() => {
        setCurrentMessageIndex(prev => prev + 1);
        setCallDuration(prev => prev + 3);
      }, 2500);
      return () => clearTimeout(timer);
    } else if (currentMessageIndex >= selectedScenario.transcript.length && isPlaying) {
      setIsPlaying(false);
      setShowLeadCard(true);
    }
  }, [isPlaying, currentMessageIndex, selectedScenario]);

  // Auto-scroll transcript
  useEffect(() => {
    if (transcriptRef.current) {
      transcriptRef.current.scrollTop = transcriptRef.current.scrollHeight;
    }
  }, [currentMessageIndex]);

  const handleScenarioChange = (scenario: typeof demoScenarios[0]) => {
    setSelectedScenario(scenario);
    setCurrentMessageIndex(0);
    setIsPlaying(false);
    setShowLeadCard(false);
    setCallDuration(0);
  };

  const handlePlayPause = () => {
    if (currentMessageIndex >= selectedScenario.transcript.length) {
      // Reset and play
      setCurrentMessageIndex(0);
      setShowLeadCard(false);
      setCallDuration(0);
    }
    setIsPlaying(!isPlaying);
  };

  const formatDuration = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Demo Banner */}
      <div className="bg-gradient-to-r from-[#1FE3C4] to-[#e6991a] text-[#0A0C11] py-3 px-4 text-center font-semibold">
        <span className="mr-2">📞</span>
        {t('demoBanner')} —
        <Link href="/auth/signup?plan=pro" className="underline ml-1 font-bold text-[#0A0C11] hover:text-[#0A0C11]">
          {t('getProPlan')}
        </Link>
        {' '}{t('forJennyPro')}
      </div>

      {/* Header */}
      <header className="bg-[#0A0C11] text-white py-8 px-4">
        <div className="max-w-6xl mx-auto">
          <div className="flex items-center justify-between mb-4">
            <Link href="/" className="text-white/90 hover:text-white text-sm inline-flex items-center gap-1">
              {t('backToHome')}
            </Link>
            <LanguageSwitcher />
          </div>
          <div className="flex items-center gap-4 mt-4">
            <div className="w-16 h-16 bg-gradient-to-br from-[#1FE3C4] to-[#e6991a] rounded-2xl flex items-center justify-center text-3xl">
              📞
            </div>
            <div>
              <h1 className="text-3xl font-extrabold drop-shadow-lg text-white">{t('title')}</h1>
              <p className="text-white/90 mt-1">{t('subtitle')}</p>
            </div>
            <span className="ml-auto bg-[#1FE3C4] text-[#0A0C11] px-4 py-1.5 rounded-full text-sm font-bold">
              {t('proFeature')}
            </span>
          </div>
        </div>
      </header>

      <div className="max-w-6xl mx-auto px-4 py-12">
        {/* Stats Bar */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-12">
          {statValues.map((value, index) => (
            <div key={index} className="bg-white rounded-xl p-6 text-center shadow-sm border border-gray-100">
              <div className="text-2xl mb-2">{statIcons[index]}</div>
              <div className="text-3xl font-bold text-[#0A0C11]">{value}</div>
              <div className="text-sm text-gray-500 mt-1">{t(`stats.${index}`)}</div>
            </div>
          ))}
        </div>

        {/* Demo Section */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 mb-16">
          {/* Phone Simulator */}
          <div>
            <h2 className="text-xl font-bold text-[#0A0C11] mb-4">{t('tryDemoCall')}</h2>

            {/* Scenario Selector */}
            <div className="flex gap-2 mb-6 overflow-x-auto pb-2">
              {demoScenarios.map((scenario) => (
                <button
                  key={scenario.id}
                  onClick={() => handleScenarioChange(scenario)}
                  className={`flex items-center gap-2 px-4 py-2.5 rounded-lg font-medium text-sm whitespace-nowrap transition-all ${
                    selectedScenario.id === scenario.id
                      ? 'bg-[#0A0C11] text-white'
                      : 'bg-white text-gray-600 border border-gray-200 hover:border-[#1FE3C4]'
                  }`}
                >
                  <span>{scenario.icon}</span>
                  {scenario.name}
                </button>
              ))}
            </div>

            {/* Phone Mockup */}
            <div className="bg-[#0A0C11] rounded-[40px] p-4 max-w-[360px] mx-auto shadow-2xl">
              <div className="bg-white rounded-[28px] overflow-hidden">
                {/* Phone Status Bar */}
                <div className="bg-gray-900 text-white px-6 py-2 flex justify-between items-center text-xs">
                  <span>9:41</span>
                  <div className="flex items-center gap-1">
                    <span>📶</span>
                    <span>🔋</span>
                  </div>
                </div>

                {/* Call Screen */}
                <div className="bg-gradient-to-b from-[#2d2d44] to-[#0A0C11] text-white p-6 text-center">
                  <div className="w-20 h-20 bg-white/10 rounded-full mx-auto mb-4 flex items-center justify-center text-4xl">
                    {selectedScenario.icon}
                  </div>
                  <h3 className="text-xl font-semibold text-white">{selectedScenario.name}</h3>
                  <p className="text-white/50 text-sm mt-1">{selectedScenario.description}</p>

                  {/* Call Duration */}
                  <div className="mt-4 text-2xl font-mono text-[#00c853]">
                    {isPlaying || callDuration > 0 ? formatDuration(callDuration) : '--:--'}
                  </div>
                  {isPlaying && (
                    <div className="flex items-center justify-center gap-1 mt-2">
                      <span className="w-1.5 h-1.5 bg-[#00c853] rounded-full animate-pulse"></span>
                      <span className="text-xs text-[#00c853]">{t('callInProgress')}</span>
                    </div>
                  )}
                </div>

                {/* Transcript Area */}
                <div
                  ref={transcriptRef}
                  className="h-64 overflow-y-auto p-4 bg-gray-50"
                >
                  {currentMessageIndex === 0 && !isPlaying ? (
                    <div className="text-center text-gray-400 mt-16">
                      <p className="text-4xl mb-2">👆</p>
                      <p>{t('pressPlay')}</p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {selectedScenario.transcript.slice(0, currentMessageIndex).map((message, index) => (
                        <div
                          key={index}
                          className={`flex ${message.speaker === 'ai' ? 'justify-start' : 'justify-end'}`}
                        >
                          <div className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm ${
                            message.speaker === 'ai'
                              ? 'bg-[#0A0C11] text-white rounded-bl-none'
                              : 'bg-[#1FE3C4] text-[#0A0C11] rounded-br-none'
                          }`}>
                            <div className="text-[10px] font-semibold mb-1 opacity-70">
                              {message.speaker === 'ai' ? '🤖 Jenny Pro' : tx('👤 Customer')}
                            </div>
                            {message.text}
                          </div>
                        </div>
                      ))}
                      {isPlaying && currentMessageIndex < selectedScenario.transcript.length && (
                        <div className="flex justify-start">
                          <div className="bg-gray-200 rounded-2xl px-4 py-2.5 rounded-bl-none">
                            <div className="flex gap-1">
                              <span className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '0ms' }}></span>
                              <span className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '150ms' }}></span>
                              <span className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '300ms' }}></span>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Call Controls */}
                <div className="p-4 bg-white border-t border-gray-100 flex justify-center gap-6">
                  <button
                    onClick={handlePlayPause}
                    className={`w-16 h-16 rounded-full flex items-center justify-center text-2xl transition-all ${
                      isPlaying
                        ? 'bg-red-500 hover:bg-red-600'
                        : 'bg-[#00c853] hover:bg-[#00a844]'
                    } text-white shadow-lg`}
                  >
                    {isPlaying ? '⏸' : '▶️'}
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Lead Card Preview */}
          <div>
            <h2 className="text-xl font-bold text-[#0A0C11] mb-4">{t('leadCapturedInstantly')}</h2>
            <p className="text-gray-600 mb-6">
              {t('leadCapturedDesc')}
            </p>

            <div className={`bg-white rounded-2xl shadow-lg border-2 transition-all duration-500 ${
              showLeadCard ? 'border-[#00c853] scale-100 opacity-100' : 'border-gray-200 scale-95 opacity-50'
            }`}>
              {/* Card Header */}
              <div className="bg-gradient-to-r from-[#0A0C11] to-[#2d2d44] text-white p-4 rounded-t-2xl flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <span className="text-2xl">{selectedScenario.icon}</span>
                  <div>
                    <h3 className="font-bold text-white">{t('newLeadCaptured')}</h3>
                    <p className="text-white/60 text-sm">{t('viaJennyPro')}</p>
                  </div>
                </div>
                {selectedScenario.leadCaptured.priority && (
                  <span className="bg-red-500 text-white text-xs font-bold px-3 py-1 rounded-full animate-pulse">
                    {selectedScenario.leadCaptured.priority}
                  </span>
                )}
                {selectedScenario.leadCaptured.existingCustomer && (
                  <span className="bg-blue-500 text-white text-xs font-bold px-3 py-1 rounded-full">
                    {t('existingCustomer')}
                  </span>
                )}
              </div>

              {/* Card Body */}
              <div className="p-6">
                <div className="space-y-4">
                  <div className="flex items-start gap-3">
                    <span className="text-xl">👤</span>
                    <div>
                      <p className="text-xs text-gray-500 uppercase tracking-wide">{t('name')}</p>
                      <p className="font-semibold text-[#0A0C11]">{selectedScenario.leadCaptured.name}</p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <span className="text-xl">📞</span>
                    <div>
                      <p className="text-xs text-gray-500 uppercase tracking-wide">{t('phone')}</p>
                      <p className="font-semibold text-[#0A0C11]">{selectedScenario.leadCaptured.phone}</p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <span className="text-xl">📍</span>
                    <div>
                      <p className="text-xs text-gray-500 uppercase tracking-wide">{t('address')}</p>
                      <p className="font-semibold text-[#0A0C11]">{selectedScenario.leadCaptured.address}</p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <span className="text-xl">🔧</span>
                    <div>
                      <p className="text-xs text-gray-500 uppercase tracking-wide">{t('serviceRequested')}</p>
                      <p className="font-semibold text-[#0A0C11]">{selectedScenario.leadCaptured.service}</p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <span className="text-xl">💰</span>
                    <div>
                      <p className="text-xs text-gray-500 uppercase tracking-wide">{t('estimatedValue')}</p>
                      <p className="font-semibold text-[#00c853]">{selectedScenario.leadCaptured.estimatedValue}</p>
                    </div>
                  </div>

                  <div className="bg-gray-50 rounded-lg p-3">
                    <p className="text-xs text-gray-500 uppercase tracking-wide mb-1">{tx('📝 Notes')}</p>
                    <p className="text-sm text-gray-700">{selectedScenario.leadCaptured.notes}</p>
                  </div>
                </div>

                {/* Actions */}
                <div className="flex gap-3 mt-6">
                  <button className="flex-1 bg-[#0A0C11] text-white py-3 rounded-lg font-semibold hover:bg-[#2d2d44] transition-colors">
                    📞 {t('callBack')}
                  </button>
                  <button className="flex-1 bg-[#1FE3C4] text-[#0A0C11] py-3 rounded-lg font-semibold hover:bg-[#e6991a] transition-colors">
                    📝 {t('createQuote')}
                  </button>
                </div>
              </div>
            </div>

            {!showLeadCard && (
              <p className="text-center text-gray-400 mt-4 text-sm">
                {t('playDemoToSee')}
              </p>
            )}
          </div>
        </div>

        {/* Features Grid */}
        <div className="mb-16">
          <div className="text-center mb-10">
            <span className="inline-block bg-[#fef3d6] px-4 py-2 rounded-full text-sm font-bold text-[#0A0C11] mb-4">
              {t('whyChooseJenny')}
            </span>
            <h2 className="text-3xl font-bold text-[#0A0C11]">{t('everyCallHandled')}</h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {featureIcons.map((icon, index) => (
              <div key={index} className="bg-white rounded-xl p-6 border border-gray-100 hover:border-[#1FE3C4] hover:shadow-lg transition-all">
                <div className="w-12 h-12 bg-[#fef3d6] rounded-xl flex items-center justify-center text-2xl mb-4">
                  {icon}
                </div>
                <h3 className="text-lg font-bold text-[#0A0C11] mb-2">{t(`features.${index}.title`)}</h3>
                <p className="text-gray-600 text-sm leading-relaxed">{t(`features.${index}.description`)}</p>
              </div>
            ))}
          </div>
        </div>

        <DemoLeadCapture featureName="Jenny Pro Phone Demo" source="phone_receptionist_demo" />

        {/* CTA Section */}
        <div className="bg-gradient-to-r from-[#0A0C11] to-[#2d2d44] rounded-2xl p-10 text-center text-white">
          <h2 className="text-3xl font-bold mb-4 text-white">{t('ctaTitle')}</h2>
          <p className="text-white/70 mb-8 max-w-xl mx-auto">
            {t('ctaDescription')}
          </p>
          <div className="flex flex-wrap justify-center gap-4">
            <Link
              href="/auth/signup?plan=pro"
              className="bg-[#1FE3C4] text-[#0A0C11] px-8 py-4 rounded-xl font-bold text-lg hover:bg-[#e6991a] transition-colors no-underline"
            >
              {t('getJennyPro')}
            </Link>
            <a
              href="mailto:support@taskiguana.com?subject=Task%20Iguana%20demo%20call"
              className="border-2 border-white text-white px-8 py-4 rounded-xl font-bold hover:bg-white/10 transition-colors no-underline"
            >
              {t('scheduleDemoCall')}
            </a>
          </div>
          <p className="text-white/50 text-sm mt-4">{t('ctaFootnote')}</p>
        </div>
      </div>
    </div>
  );
}
