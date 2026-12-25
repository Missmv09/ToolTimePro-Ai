'use client';

import { useState, useRef, useEffect } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { supabase } from '@/lib/supabase';
import { authedFetch } from '@/lib/authed-fetch';
import { useAuth } from '@/contexts/AuthContext';
import { QUOTE_FREQUENCIES, DEFAULT_QUOTE_FREQUENCY, frequencySuffix } from '@/lib/quote-frequency';
import type { Locale } from '@/i18n/config';
import { detectStateFromAddress, resolveDefaultTaxRate, parseTaxRate } from '@/lib/sales-tax';
import { DISCOUNT_TYPES, calcDiscountAmount, type DiscountType } from '@/lib/quote-discount';
import { usePriceBook } from '@/hooks/usePriceBook';
import { priceBookItemToLine } from '@/lib/price-book';
import { resolveCustomerLanguage } from '@/lib/languages';

// Types
interface LineItem {
  id: string;
  description: string;
  quantity: number;
  unit: 'each' | 'hour' | 'sqft' | 'linear_ft' | 'cubic_yard';
  price: number;
  total: number;
  aiSuggestion?: { min: number; max: number };
  aiReason?: string;
}

interface Customer {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  state: string | null;
  sms_consent?: boolean;
  preferred_language?: string | null;
}

interface QuoteOption {
  name: string;
  description: string;
  items: LineItem[];
  total: number;
}

interface AiUpsell {
  name: string;
  description: string;
  price: number;
  value?: string;
}

interface AiTier {
  name: string;
  description: string;
  services: string[];
  multiplier: number;
  extras?: string[];
}

interface AiTiers {
  good: AiTier;
  better: AiTier;
  best: AiTier;
}

// Quick add services — `key` maps to tools.smartQuote.lineItems.quickAdd.* for the label
const quickAddServices = [
  { icon: '🌿', key: 'lawnCare', price: 45, unit: 'each' as const },
  { icon: '🌳', key: 'treeTrim', price: 120, unit: 'each' as const },
  { icon: '🧹', key: 'cleanup', price: 65, unit: 'each' as const },
  { icon: '🔧', key: 'repair', price: 85, unit: 'hour' as const },
  { icon: '🏊', key: 'poolService', price: 95, unit: 'each' as const },
  { icon: '🪟', key: 'windowClean', price: 8, unit: 'each' as const },
  { icon: '🎨', key: 'painting', price: 3, unit: 'sqft' as const },
  { icon: '💡', key: 'electrical', price: 95, unit: 'hour' as const },
];

const LINE_ITEM_UNITS: LineItem['unit'][] = ['each', 'hour', 'sqft', 'linear_ft', 'cubic_yard'];

export default function SmartQuotingPage() {
  const router = useRouter();
  const t = useTranslations('tools.smartQuote');
  // The page language comes from the site-wide NEXT_LOCALE cookie (see
  // src/i18n/request.ts). The EN/ES toggle below writes that cookie and
  // reloads, exactly like the shared LanguageSwitcher, so every translated
  // string on the page (and the voice-recognition locale) follows it.
  const locale = useLocale();
  const language: Locale = locale === 'es' ? 'es' : 'en';
  const { user, dbUser, company, isLoading: authLoading } = useAuth();

  // Company and auth state - get from AuthContext
  const companyId = dbUser?.company_id || null;
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [isLoadingCustomers, setIsLoadingCustomers] = useState(true);

  // Quote mode state - added 'describe' for AI description input
  const [quoteMode, setQuoteMode] = useState<'manual' | 'voice' | 'photo' | 'describe'>('manual');

  // Voice recording state
  const [isRecording, setIsRecording] = useState(false);
  const [voiceTranscript, setVoiceTranscript] = useState('');
  const [isProcessingVoice, setIsProcessingVoice] = useState(false);

  // Photo state
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [isAnalyzingPhoto, setIsAnalyzingPhoto] = useState(false);
  const [photoAnalysis, setPhotoAnalysis] = useState<{ propertySize?: string; condition?: string; challenges?: string[] } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // AI Description mode state
  const [jobDescription, setJobDescription] = useState('');
  const [isProcessingDescription, setIsProcessingDescription] = useState(false);

  // AI Upsells state
  const [aiUpsells, setAiUpsells] = useState<AiUpsell[]>([]);
  const [showUpsells, setShowUpsells] = useState(false);

  // AI Tiers state
  const [aiTiers, setAiTiers] = useState<AiTiers | null>(null);
  const [isGeneratingTiers, setIsGeneratingTiers] = useState(false);

  // AI warnings/notes
  const [aiNotes, setAiNotes] = useState<string>('');
  const [aiWarnings, setAiWarnings] = useState<string[]>([]);

  // Customer state
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [customerSearch, setCustomerSearch] = useState('');
  const [showCustomerDropdown, setShowCustomerDropdown] = useState(false);
  const [showNewCustomerForm, setShowNewCustomerForm] = useState(false);
  const [isSavingCustomer, setIsSavingCustomer] = useState(false);
  const [customerFormErrors, setCustomerFormErrors] = useState<{ email?: string; phone?: string }>({});
  const [newCustomer, setNewCustomer] = useState({
    name: '',
    phone: '',
    email: '',
    address: '',
    city: '',
    state: '',
    zip: '',
    notes: '',
    sms_consent: false,
  });

  const switchLanguage = (next: Locale) => {
    if (next === language) return;
    document.cookie = `NEXT_LOCALE=${next};path=/;max-age=31536000`;
    window.location.reload();
  };

  // Line items state
  const [lineItems, setLineItems] = useState<LineItem[]>([]);
  const { items: priceBookItems } = usePriceBook();
  const [showAiSuggestion, setShowAiSuggestion] = useState<string | null>(null);

  // Good/Better/Best options
  const [showMultipleOptions, setShowMultipleOptions] = useState(false);
  const [quoteOptions, setQuoteOptions] = useState<QuoteOption[]>([
    { name: t('tiers.good'), description: t('tiers.goodDesc'), items: [], total: 0 },
    { name: t('tiers.better'), description: t('tiers.betterDesc'), items: [], total: 0 },
    { name: t('tiers.best'), description: t('tiers.bestDesc'), items: [], total: 0 },
  ]);

  // Quote details
  // Tax rate (percent): company default → customer-state estimate → 0.
  // Never a hardcoded California rate.
  const companyDefaultTaxRate = parseTaxRate((company as unknown as Record<string, unknown> | null)?.default_tax_rate);
  const [taxRate, setTaxRate] = useState<number>(() => companyDefaultTaxRate ?? 0);
  const [taxRateTouched, setTaxRateTouched] = useState(false);
  useEffect(() => {
    // Company loads after first render; adopt its default until the user edits.
    if (companyDefaultTaxRate !== null && !taxRateTouched) setTaxRate(companyDefaultTaxRate);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companyDefaultTaxRate]);
  // When the company has no default, estimate from the customer's state.
  const applyStateTax = (state: string | null | undefined) => {
    if (companyDefaultTaxRate !== null || taxRateTouched) return;
    const resolved = resolveDefaultTaxRate({ customerState: state });
    if (resolved.source === 'state') setTaxRate(resolved.rate);
  };
  const [discount, setDiscount] = useState(0);
  const [discountType, setDiscountType] = useState<DiscountType>('fixed');
  const [notes, setNotes] = useState('');
  const [validDays, setValidDays] = useState(30);
  const [frequency, setFrequency] = useState<string>(DEFAULT_QUOTE_FREQUENCY);

  // Calculate totals
  const subtotal = lineItems.reduce((sum, item) => sum + item.total, 0);
  const taxAmount = subtotal * (taxRate / 100);
  const discountAmount = calcDiscountAmount(subtotal, discount, discountType);
  const grandTotal = subtotal + taxAmount - discountAmount;

  // Generate unique ID
  const generateId = () => Math.random().toString(36).substring(2, 9);

  // Fetch customers once we have company_id from AuthContext
  useEffect(() => {
    // Wait for auth to finish loading
    if (authLoading) return;

    // Redirect if not authenticated
    if (!user) {
      router.push('/auth/login');
      return;
    }

    // Fetch customers once we have a company_id
    if (companyId) {
      const fetchCustomers = async () => {
        const { data: customersData } = await supabase
          .from('customers')
          .select('id, name, phone, email, address, state, sms_consent, preferred_language')
          .eq('company_id', companyId)
          .order('name');

        setCustomers(customersData || []);
        setIsLoadingCustomers(false);
      };
      fetchCustomers();
    } else {
      // No company_id yet, stop loading to avoid infinite loop
      setIsLoadingCustomers(false);
    }
  }, [authLoading, user, companyId, router]);

  // Voice quote functions
  const startVoiceRecording = () => {
    if (!('webkitSpeechRecognition' in window) && !('SpeechRecognition' in window)) {
      alert(t('voice.unsupported'));
      return;
    }

    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    const recognition = new SpeechRecognition();

    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = language === 'es' ? 'es-ES' : 'en-US';

    recognition.onstart = () => {
      setIsRecording(true);
      setVoiceTranscript('');
    };

    recognition.onresult = (event: any) => {
      let transcript = '';
      for (let i = 0; i < event.results.length; i++) {
        transcript += event.results[i][0].transcript;
      }
      setVoiceTranscript(transcript);
    };

    recognition.onerror = (event: any) => {
      console.error('Speech recognition error:', event.error);
      setIsRecording(false);
    };

    recognition.onend = () => {
      setIsRecording(false);
    };

    // Stop any lingering recognition from a previous attempt, then start.
    // recognition.start() throws if one is already running, which would leave
    // the UI stuck on "Recording…".
    try {
      if ((window as any).currentRecognition) {
        try { (window as any).currentRecognition.stop(); } catch { /* ignore */ }
      }
      recognition.start();
      (window as any).currentRecognition = recognition;
    } catch (err) {
      console.error('Could not start voice recognition:', err);
      setIsRecording(false);
      alert(t('voice.micError'));
    }
  };

  const stopVoiceRecording = () => {
    if ((window as any).currentRecognition) {
      (window as any).currentRecognition.stop();
    }
    setIsRecording(false);

    if (voiceTranscript) {
      processVoiceToLineItems(voiceTranscript);
    }
  };

  // Process voice transcript with real AI
  const processVoiceToLineItems = async (transcript: string) => {
    setIsProcessingVoice(true);

    // Guard against a hung AI request: abort after 30s so the "AI is parsing…"
    // spinner can never get stuck forever (it falls back to a manual item).
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 30000);

    try {
      const response = await fetch('/api/ai-quote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jobDescription: transcript,
          inputType: 'voice',
          businessType: company?.industry || '',
          customerAddress: newCustomer.address || '',
          generateTiers: false,
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error('AI service error');
      }

      const data = await response.json();

      // Convert AI services to line items
      const newItems: LineItem[] = (data.services || []).map((service: any) => ({
        id: generateId(),
        description: service.description || service.name,
        quantity: service.quantity || 1,
        unit: service.unit || 'each',
        price: service.price || 0,
        total: (service.quantity || 1) * (service.price || 0),
        aiSuggestion: service.marketRange || null,
        aiReason: service.reason || '',
      }));

      if (newItems.length > 0) {
        setLineItems(prev => [...prev, ...newItems]);
      }

      // Store upsells
      if (data.upsells && data.upsells.length > 0) {
        setAiUpsells(data.upsells);
        setShowUpsells(true);
      }

      // Store AI notes and warnings
      if (data.notes) setAiNotes(data.notes);
      if (data.warnings) setAiWarnings(data.warnings);

    } catch (error) {
      console.error('Error processing voice with AI:', error);
      // Fallback: add the transcript as a manual item
      setLineItems(prev => [...prev, {
        id: generateId(),
        description: transcript.slice(0, 100),
        quantity: 1,
        unit: 'each',
        price: 0,
        total: 0,
      }]);
    } finally {
      clearTimeout(timeoutId);
      setIsProcessingVoice(false);
      setQuoteMode('manual');
    }
  };

  // Process job description with AI
  const processDescriptionWithAI = async () => {
    if (!jobDescription.trim()) return;

    setIsProcessingDescription(true);

    try {
      const response = await fetch('/api/ai-quote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jobDescription: jobDescription,
          inputType: 'text',
          businessType: company?.industry || '',
          customerAddress: newCustomer.address || '',
          generateTiers: showMultipleOptions,
        }),
      });

      if (!response.ok) {
        throw new Error('AI service error');
      }

      const data = await response.json();

      // Convert AI services to line items
      const newItems: LineItem[] = (data.services || []).map((service: any) => ({
        id: generateId(),
        description: service.description || service.name,
        quantity: service.quantity || 1,
        unit: service.unit || 'each',
        price: service.price || 0,
        total: (service.quantity || 1) * (service.price || 0),
        aiSuggestion: service.marketRange || null,
        aiReason: service.reason || '',
      }));

      if (newItems.length > 0) {
        setLineItems(prev => [...prev, ...newItems]);
      }

      // Store upsells
      if (data.upsells && data.upsells.length > 0) {
        setAiUpsells(data.upsells);
        setShowUpsells(true);
      }

      // Store tiers if generated
      if (data.tiers) {
        setAiTiers(data.tiers);
      }

      // Store AI notes and warnings
      if (data.notes) setAiNotes(data.notes);
      if (data.warnings) setAiWarnings(data.warnings);

      setJobDescription('');
      setQuoteMode('manual');

    } catch (error) {
      console.error('Error processing description with AI:', error);
    } finally {
      setIsProcessingDescription(false);
    }
  };

  // Photo quote functions
  const handlePhotoCapture = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        const base64 = reader.result as string;
        setPhotoPreview(base64);
        analyzePhotoWithAI(base64);
      };
      reader.readAsDataURL(file);
    }
  };

  // Real AI photo analysis using OpenAI Vision
  const analyzePhotoWithAI = async (imageBase64: string) => {
    setIsAnalyzingPhoto(true);
    setPhotoAnalysis(null);

    try {
      const response = await fetch('/api/ai-photo-analysis', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: imageBase64,
          businessType: company?.industry || '',
        }),
      });

      if (!response.ok) {
        throw new Error('AI vision service error');
      }

      const data = await response.json();

      // Store analysis details
      if (data.analysis) {
        setPhotoAnalysis(data.analysis);
      }

      // Convert AI services to line items
      const newItems: LineItem[] = (data.services || []).map((service: any) => ({
        id: generateId(),
        description: service.description || service.name,
        quantity: service.quantity || 1,
        unit: service.unit || 'each',
        price: service.price || 0,
        total: (service.quantity || 1) * (service.price || 0),
        aiSuggestion: service.marketRange || null,
        aiReason: service.reason || '',
      }));

      if (newItems.length > 0) {
        setLineItems(prev => [...prev, ...newItems]);
      }

      // Store upsells
      if (data.upsells && data.upsells.length > 0) {
        setAiUpsells(data.upsells);
        setShowUpsells(true);
      }

      // Store AI notes
      if (data.notes) setAiNotes(data.notes);

    } catch (error) {
      console.error('Error analyzing photo with AI:', error);
      // Show error to user
      setAiWarnings([t('photo.failed')]);
    } finally {
      setIsAnalyzingPhoto(false);
      setQuoteMode('manual');
    }
  };

  // Line item functions
  const addLineItem = (service?: typeof quickAddServices[0]) => {
    const newItem: LineItem = {
      id: generateId(),
      description: service ? t(`lineItems.quickAdd.${service.key}`) : '',
      quantity: 1,
      unit: service?.unit || 'each',
      price: service?.price || 0,
      total: service?.price || 0,
    };
    setLineItems(prev => [...prev, newItem]);
  };

  // Add a line straight from the company's price book.
  const addPriceBookItem = (priceBookItemId: string) => {
    const pbItem = priceBookItems.find((i) => i.id === priceBookItemId);
    if (!pbItem) return;
    // Name the line in the selected customer's language (Spanish name when set).
    const line = priceBookItemToLine(pbItem, 1, resolveCustomerLanguage(selectedCustomer, company));
    setLineItems(prev => [...prev, { id: generateId(), ...line }]);
  };

  const updateLineItem = (id: string, updates: Partial<LineItem>) => {
    setLineItems(prev => prev.map(item => {
      if (item.id === id) {
        const updated = { ...item, ...updates };
        updated.total = updated.quantity * updated.price;
        return updated;
      }
      return item;
    }));
  };

  const removeLineItem = (id: string) => {
    setLineItems(prev => prev.filter(item => item.id !== id));
  };

  // Get AI price suggestion for a specific item
  const getAiSuggestion = async (item: LineItem) => {
    setShowAiSuggestion(item.id);

    try {
      const response = await fetch('/api/ai-quote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jobDescription: `Price check for: ${item.description}, quantity: ${item.quantity} ${item.unit}`,
          inputType: 'text',
          businessType: company?.industry || '',
        }),
      });

      if (response.ok) {
        const data = await response.json();
        if (data.services && data.services.length > 0) {
          const suggestion = data.services[0];
          updateLineItem(item.id, {
            aiSuggestion: suggestion.marketRange || { min: suggestion.price * 0.85, max: suggestion.price * 1.15 },
            aiReason: suggestion.reason || '',
          });
        }
      }
    } catch (error) {
      console.error('Error getting AI suggestion:', error);
      // Fallback suggestion
      updateLineItem(item.id, { aiSuggestion: { min: item.price * 0.8, max: item.price * 1.3 } });
    }
  };

  // Generate AI-powered Good/Better/Best tiers
  const generateAiTiers = async () => {
    if (lineItems.length === 0) return;

    setIsGeneratingTiers(true);

    try {
      // Build description from current line items
      const itemsDescription = lineItems.map(item =>
        `${item.description} (${item.quantity} ${item.unit} @ $${item.price})`
      ).join(', ');

      const response = await fetch('/api/ai-quote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jobDescription: `Generate pricing tiers for these services: ${itemsDescription}`,
          inputType: 'text',
          businessType: company?.industry || '',
          customerAddress: newCustomer.address || '',
          generateTiers: true,
          existingItems: lineItems.map(i => ({ name: i.description, price: i.price })),
        }),
      });

      if (response.ok) {
        const data = await response.json();
        if (data.tiers) {
          setAiTiers(data.tiers);
        }
        if (data.upsells && data.upsells.length > 0) {
          setAiUpsells(prev => [...prev, ...data.upsells.filter(
            (u: AiUpsell) => !prev.some(p => p.name === u.name)
          )]);
          setShowUpsells(true);
        }
      }
    } catch (error) {
      console.error('Error generating AI tiers:', error);
    } finally {
      setIsGeneratingTiers(false);
    }
  };

  // Add upsell to line items
  const addUpsellToQuote = (upsell: AiUpsell) => {
    const newItem: LineItem = {
      id: generateId(),
      description: upsell.name,
      quantity: 1,
      unit: 'each',
      price: upsell.price,
      total: upsell.price,
      aiReason: upsell.description,
    };
    setLineItems(prev => [...prev, newItem]);
    // Remove from upsells
    setAiUpsells(prev => prev.filter(u => u.name !== upsell.name));
  };

  // Customer search filter - use real customers from Supabase
  const filteredCustomers = customers.filter(c =>
    c.name.toLowerCase().includes(customerSearch.toLowerCase()) ||
    (c.phone && c.phone.includes(customerSearch)) ||
    (c.email && c.email.toLowerCase().includes(customerSearch.toLowerCase()))
  );

  // Phone formatting & validation helpers
  const formatPhoneNumber = (value: string): string => {
    const digits = value.replace(/\D/g, '');
    if (digits.length === 0) return '';
    if (digits.length <= 3) return `(${digits}`;
    if (digits.length <= 6) return `(${digits.slice(0, 3)}) ${digits.slice(3)}`;
    return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6, 10)}`;
  };

  const isValidEmail = (email: string): boolean => {
    if (!email) return true;
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  };

  const isValidPhone = (phone: string): boolean => {
    if (!phone) return true;
    return phone.replace(/\D/g, '').length === 10;
  };

  const handleNewCustomerPhone = (value: string) => {
    const formatted = formatPhoneNumber(value);
    setNewCustomer(prev => ({ ...prev, phone: formatted }));
    if (formatted && !isValidPhone(formatted)) {
      setCustomerFormErrors(prev => ({ ...prev, phone: t('customer.invalidPhone') }));
    } else {
      setCustomerFormErrors(prev => ({ ...prev, phone: undefined }));
    }
  };

  const handleNewCustomerEmail = (value: string) => {
    setNewCustomer(prev => ({ ...prev, email: value }));
    if (value && !isValidEmail(value)) {
      setCustomerFormErrors(prev => ({ ...prev, email: t('customer.invalidEmail') }));
    } else {
      setCustomerFormErrors(prev => ({ ...prev, email: undefined }));
    }
  };

  // Save new customer inline and select them for the quote
  const saveNewCustomerInline = async () => {
    if (!companyId || !newCustomer.name.trim()) return;

    // Validate
    const errors: { email?: string; phone?: string } = {};
    if (newCustomer.email && !isValidEmail(newCustomer.email)) {
      errors.email = t('customer.invalidEmail');
    }
    if (newCustomer.phone && !isValidPhone(newCustomer.phone)) {
      errors.phone = t('customer.invalidPhone');
    }
    if (Object.keys(errors).length > 0) {
      setCustomerFormErrors(errors);
      return;
    }

    setIsSavingCustomer(true);

    try {
      // Check for duplicates by phone or email
      let existingCustomer = null;
      if (newCustomer.phone) {
        const { data } = await supabase
          .from('customers')
          .select('id, name, phone, email, address, state, sms_consent')
          .eq('company_id', companyId)
          .eq('phone', newCustomer.phone)
          .single();
        existingCustomer = data;
      }
      if (!existingCustomer && newCustomer.email) {
        const { data } = await supabase
          .from('customers')
          .select('id, name, phone, email, address, state, sms_consent')
          .eq('company_id', companyId)
          .eq('email', newCustomer.email)
          .single();
        existingCustomer = data;
      }

      if (existingCustomer) {
        // Customer already exists — select them
        setSelectedCustomer(existingCustomer as Customer);
        setShowNewCustomerForm(false);
        setIsSavingCustomer(false);
        return;
      }

      // Build full address for storage
      const fullAddress = [newCustomer.address, newCustomer.city, newCustomer.state, newCustomer.zip]
        .filter(Boolean)
        .join(', ');

      const insertData: Record<string, unknown> = {
        company_id: companyId,
        name: newCustomer.name.trim(),
        phone: newCustomer.phone || null,
        email: newCustomer.email || null,
        address: fullAddress || null,
        city: newCustomer.city || null,
        state: newCustomer.state.toUpperCase() || null,
        zip: newCustomer.zip || null,
        notes: newCustomer.notes || null,
        sms_consent: false,
      };

      const { data: created, error } = await supabase
        .from('customers')
        .insert(insertData)
        .select('id, name, phone, email, address, state, sms_consent')
        .single();

      if (error) {
        // Retry without sms_consent_date if column doesn't exist
        if (error.message?.includes('sms_consent_date')) {
          delete insertData.sms_consent_date;
          const retry = await supabase
            .from('customers')
            .insert(insertData)
            .select('id, name, phone, email, address, state, sms_consent')
            .single();
          if (retry.error) {
            alert(t('customer.createError', { message: retry.error.message }));
            setIsSavingCustomer(false);
            return;
          }
          setSelectedCustomer(retry.data as Customer);
        } else {
          alert(t('customer.createError', { message: error.message }));
          setIsSavingCustomer(false);
          return;
        }
      } else {
        setSelectedCustomer(created as Customer);
      }

      // Add to local customers list so they appear in search
      if (created) {
        setCustomers(prev => [...prev, created as Customer]);
      }

      // Auto-set tax rate from state
      applyStateTax(newCustomer.state);

      setShowNewCustomerForm(false);
    } catch (err) {
      alert(t('customer.unexpectedError'));
    }

    setIsSavingCustomer(false);
  };

  // Clear selected customer
  const clearSelectedCustomer = () => {
    setSelectedCustomer(null);
    setNewCustomer({ name: '', phone: '', email: '', address: '', city: '', state: '', zip: '', notes: '', sms_consent: false });
    setCustomerFormErrors({});
    setShowNewCustomerForm(false);
  };

  // Send quote
  const [sendMethod, setSendMethod] = useState<'sms' | 'email' | 'both'>('email');
  const [isSending, setIsSending] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [quoteSent, setQuoteSent] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Save quote to Supabase (as draft)
  const saveQuote = async (asDraft: boolean = true) => {
    if (!companyId) {
      setSaveError(t('errors.loginToSave'));
      return null;
    }

    setIsSaving(true);
    setSaveError(null);

    try {
      // Refresh session to ensure auth token is still valid
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      if (sessionError || !sessionData.session) {
        setSaveError(t('errors.sessionExpired'));
        setIsSaving(false);
        return null;
      }

      // First, find or create customer
      let customerId: string | null = selectedCustomer?.id || null;

      if (!customerId && newCustomer.name) {
        // Check if customer already exists by phone or email
        let existingCustomer = null;

        if (newCustomer.phone) {
          const { data } = await supabase
            .from('customers')
            .select('id')
            .eq('company_id', companyId)
            .eq('phone', newCustomer.phone)
            .single();
          existingCustomer = data;
        }

        if (!existingCustomer && newCustomer.email) {
          const { data } = await supabase
            .from('customers')
            .select('id')
            .eq('company_id', companyId)
            .eq('email', newCustomer.email)
            .single();
          existingCustomer = data;
        }

        if (existingCustomer) {
          customerId = existingCustomer.id;
        } else {
          // Create new customer
          const { data: newCustomerData, error: customerError } = await supabase
            .from('customers')
            .insert({
              company_id: companyId,
              name: newCustomer.name,
              phone: newCustomer.phone || null,
              email: newCustomer.email || null,
              address: newCustomer.address || null,
            })
            .select()
            .single();

          if (customerError) {
            console.error('Error creating customer:', customerError);
            setSaveError(t('errors.createCustomer', { message: customerError.message }));
            setIsSaving(false);
            return null;
          }
          customerId = newCustomerData.id;
        }
      }

      // Calculate valid_until date
      const validUntil = new Date();
      validUntil.setDate(validUntil.getDate() + validDays);

      // Use dbUser.id for created_by (verified to exist in users table)
      const createdById = dbUser?.id || null;

      // Build quote insert data
      const quoteInsertData: Record<string, unknown> = {
        company_id: companyId,
        customer_id: customerId,
        subtotal: Number(subtotal) || 0,
        tax_rate: Number(taxRate) || 0,
        tax_amount: Number(taxAmount) || 0,
        discount_amount: Number(discountAmount) || 0,
        total: Number(grandTotal) || 0,
        notes: notes,
        status: asDraft ? 'draft' : 'sent',
        frequency: frequency,
        valid_until: validUntil.toISOString().split('T')[0],
        sent_at: asDraft ? null : new Date().toISOString(),
        created_by: createdById,
      };
      if (!asDraft && createdById) {
        quoteInsertData.sent_by = createdById;
      }

      // Build quote items
      const quoteItems = lineItems
        .filter(item => item.description)
        .map((item, index) => ({
          description: item.description,
          quantity: Number(item.quantity) || 1,
          unit_price: Number(item.price) || 0,
          total_price: Number(item.total) || 0,
          sort_order: index,
        }));

      // Save quote + items via server-side API (bypasses RLS issues on quote_items)
      const token = sessionData.session.access_token;
      const res = await fetch('/api/quote/save', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          quoteData: quoteInsertData,
          items: quoteItems.length > 0 ? quoteItems : [],
        }),
      });

      const result = await res.json();

      if (!res.ok) {
        setSaveError(result.error || t('errors.createQuote'));
        setIsSaving(false);
        return null;
      }

      if (result.itemsError) {
        setSaveError(t('errors.itemsFailed', { message: result.itemsError }));
        setIsSaving(false);
        return result.quote;
      }

      setIsSaving(false);
      return result.quote;
    } catch (err) {
      console.error('Error saving quote:', err);
      const message = err instanceof Error ? err.message : t('errors.unknown');
      setSaveError(t('errors.saveFailed', { message }));
      setIsSaving(false);
      return null;
    }
  };

  // Save as draft and redirect to dashboard
  const saveDraft = async () => {
    const quote = await saveQuote(true);
    if (quote) {
      router.push('/dashboard/quotes');
    }
  };

  // Notify the company's owner(s)/approvers that a quote is waiting for their
  // review. Mirrors the dashboard's submit-for-approval notification. Best
  // effort: a failed notification must never crash the save.
  const notifyOwnersOfPendingQuote = async (
    quote: { id: string; quote_number?: string | null; total?: number | null },
    customerName: string,
  ) => {
    if (!companyId) return;
    const quoteNum = quote.quote_number || `Q-${quote.id.slice(0, 8)}`;
    const dashboardLink = `${window.location.origin}/dashboard/quotes?status=pending_approval`;
    const itemCount = lineItems.filter((i) => i.description).length;
    const quoteTotal = quote.total || 0;
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData?.session?.access_token;
      const { data: owners } = await supabase
        .from('users')
        .select('phone, full_name, email')
        .eq('company_id', companyId)
        .in('role', ['owner', 'admin', 'worker_admin']);
      for (const owner of owners || []) {
        if (owner.phone) {
          await authedFetch('/api/sms', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              to: owner.phone,
              template: 'custom',
              data: {
                message: `Quote ${quoteNum} for ${customerName || 'a customer'} ($${quoteTotal.toLocaleString()}) needs your approval. Open your dashboard to review.`,
              },
              companyId,
            }),
          });
        }
        if (owner.email) {
          await fetch('/api/quote/notify-approval', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...(token ? { Authorization: `Bearer ${token}` } : {}),
            },
            body: JSON.stringify({
              to: owner.email,
              ownerName: owner.full_name || 'Boss',
              quoteNumber: quoteNum,
              customerName: customerName || 'Customer',
              total: quoteTotal,
              itemCount,
              submittedBy: dbUser?.full_name,
              dashboardLink,
            }),
          });
        }
      }
    } catch {
      // best-effort; never block on a notification failure
    }
  };

  // Send quote (save and mark as sent)
  const sendQuote = async () => {
    setIsSending(true);
    const quote = await saveQuote(false);

    if (quote) {
      const customerName = selectedCustomer?.name || newCustomer.name;
      const customerPhone = selectedCustomer?.phone || newCustomer.phone;
      const customerEmail = selectedCustomer?.email || newCustomer.email;
      const quoteLink = `${window.location.origin}/quote/${quote.id}`;

      // The server holds a quote at 'pending_approval' when the sender is not
      // allowed to send it directly (e.g. a worker, or an admin at a company
      // that requires approval). The customer must NOT be contacted — route it
      // to the owner(s) for review instead.
      if (quote.status === 'pending_approval') {
        await notifyOwnersOfPendingQuote(quote, customerName);
        setIsSending(false);
        alert(
          'This quote needs owner approval before it can go to the customer. ' +
            'Your manager has been notified to review it — you can see it under ' +
            '"Pending Approval" in Quotes.',
        );
        router.push('/dashboard/quotes?status=pending_approval');
        return;
      }

      const sendErrors: string[] = [];

      // Send SMS notification (only if customer has previously opted in)
      const hasConsent = selectedCustomer?.sms_consent;
      const effectiveSendMethod = hasConsent ? sendMethod : 'email';
      if (customerPhone && hasConsent && (effectiveSendMethod === 'sms' || effectiveSendMethod === 'both')) {
        try {
          const smsRes = await authedFetch('/api/sms', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              to: customerPhone,
              template: 'quote_sent',
              data: {
                customerName: customerName || 'Customer',
                companyName: company?.name || 'Our team',
                quoteLink,
              },
              companyId: companyId,
              customerId: selectedCustomer?.id,
            }),
          });
          if (!smsRes.ok) {
            const smsResult = await smsRes.json().catch(() => ({}));
            sendErrors.push(t('errors.smsFailed', { message: smsResult.error || t('errors.unknown') }));
          }
        } catch {
          sendErrors.push(t('errors.smsFailed', { message: t('errors.networkError') }));
        }
      }

      // Send email notification
      if (customerEmail && (effectiveSendMethod === 'email' || effectiveSendMethod === 'both')) {
        try {
          const emailRes = await authedFetch('/api/quote/send', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              to: customerEmail,
              customerName: customerName || 'Customer',
              quoteNumber: quote.quote_number || `Q-${quote.id.slice(0, 8)}`,
              items: lineItems.filter(i => i.description).map(i => ({
                description: i.description,
                quantity: i.quantity,
                unit_price: i.price,
                total: i.total,
              })),
              subtotal,
              taxRate,
              taxAmount,
              discountAmount,
              total: grandTotal,
              validUntil: new Date(Date.now() + validDays * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
              notes,
              quoteLink,
              companyName: company?.name,
            }),
          });
          if (!emailRes.ok) {
            const emailResult = await emailRes.json().catch(() => ({}));
            sendErrors.push(t('errors.emailFailed', { message: emailResult.error || t('errors.unknown') }));
          }
        } catch {
          sendErrors.push(t('errors.emailFailed', { message: t('errors.networkError') }));
        }
      }

      if (sendErrors.length > 0) {
        setSaveError(t('errors.deliveryIssues', { message: sendErrors.join('. ') }));
      }

      setIsSending(false);
      setQuoteSent(true);

      // Redirect to dashboard after a brief delay (longer if there were errors)
      setTimeout(() => {
        router.push('/dashboard/quotes');
      }, sendErrors.length > 0 ? 4000 : 1500);
    } else {
      setIsSending(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-gradient-to-r from-navy-500 to-navy-600 text-white">
        <div className="max-w-6xl mx-auto px-4 py-8">
          <Link href="/dashboard/quotes" className="text-white/70 hover:text-white text-sm mb-4 inline-block">
            {t('backToQuotes')}
          </Link>
          <div className="flex items-center gap-3 mb-2">
            <span className="text-4xl">📝</span>
            <h1 className="text-3xl font-bold">{t('title')}</h1>
          </div>
          <p className="text-white/80">{t('subtitle')}</p>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4 py-8">
        {/* Quote Mode Selection */}
        <div className="bg-white rounded-xl shadow-sm p-6 mb-6">
          <h2 className="text-lg font-semibold text-navy-500 mb-4">{t('modeQuestion')}</h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {/* AI Describe */}
            <button
              onClick={() => setQuoteMode('describe')}
              className={`p-6 rounded-xl border-2 transition-all text-center ${
                quoteMode === 'describe'
                  ? 'border-gold-500 bg-gold-50'
                  : 'border-gray-200 hover:border-gray-300'
              }`}
            >
              <div className="text-4xl mb-2">🤖</div>
              <div className="font-semibold text-navy-500">{t('modes.describe')}</div>
              <div className="text-sm text-gray-500 mt-1">{t('modes.describeSub')}</div>
            </button>

            {/* Voice Quote */}
            <button
              onClick={() => setQuoteMode('voice')}
              className={`p-6 rounded-xl border-2 transition-all text-center ${
                quoteMode === 'voice'
                  ? 'border-gold-500 bg-gold-50'
                  : 'border-gray-200 hover:border-gray-300'
              }`}
            >
              <div className="text-4xl mb-2">🎤</div>
              <div className="font-semibold text-navy-500">{t('modes.voice')}</div>
              <div className="text-sm text-gray-500 mt-1">{t('modes.voiceSub')}</div>
            </button>

            {/* Photo Quote */}
            <button
              onClick={() => setQuoteMode('photo')}
              className={`p-6 rounded-xl border-2 transition-all text-center ${
                quoteMode === 'photo'
                  ? 'border-gold-500 bg-gold-50'
                  : 'border-gray-200 hover:border-gray-300'
              }`}
            >
              <div className="text-4xl mb-2">📸</div>
              <div className="font-semibold text-navy-500">{t('modes.photo')}</div>
              <div className="text-sm text-gray-500 mt-1">{t('modes.photoSub')}</div>
            </button>

            {/* Manual Quote */}
            <button
              onClick={() => setQuoteMode('manual')}
              className={`p-6 rounded-xl border-2 transition-all text-center ${
                quoteMode === 'manual'
                  ? 'border-gold-500 bg-gold-50'
                  : 'border-gray-200 hover:border-gray-300'
              }`}
            >
              <div className="text-4xl mb-2">✏️</div>
              <div className="font-semibold text-navy-500">{t('modes.manual')}</div>
              <div className="text-sm text-gray-500 mt-1">{t('modes.manualSub')}</div>
            </button>
          </div>

          {/* AI Describe Mode UI */}
          {quoteMode === 'describe' && (
            <div className="mt-6 p-6 bg-gradient-to-br from-purple-50 to-blue-50 rounded-xl border border-purple-200">
              <div className="flex items-center gap-2 mb-4">
                <span className="text-2xl">🤖</span>
                <h3 className="font-semibold text-navy-500">{t('describe.title')}</h3>
                <span className="text-xs bg-purple-100 text-purple-700 px-2 py-1 rounded-full">{t('describe.badge')}</span>
              </div>
              <p className="text-gray-600 mb-4 text-sm">
                {t('describe.intro')}
              </p>
              <textarea
                value={jobDescription}
                onChange={(e) => setJobDescription(e.target.value)}
                placeholder={t('describe.placeholder')}
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 min-h-[120px] text-sm"
              />
              <div className="flex items-center gap-3 mt-4">
                <button
                  onClick={processDescriptionWithAI}
                  disabled={isProcessingDescription || !jobDescription.trim()}
                  className="px-6 py-3 bg-gradient-to-r from-purple-600 to-blue-600 hover:from-purple-700 hover:to-blue-700 text-white font-semibold rounded-lg transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                >
                  {isProcessingDescription ? (
                    <>
                      <div className="animate-spin w-5 h-5 border-2 border-white border-t-transparent rounded-full"></div>
                      {t('describe.analyzing')}
                    </>
                  ) : (
                    <>
                      <span>✨</span>
                      {t('describe.generate')}
                    </>
                  )}
                </button>
                <span className="text-sm text-gray-500">
                  {jobDescription.length > 0 && t('describe.words', { count: jobDescription.split(' ').length })}
                </span>
              </div>
            </div>
          )}

          {/* Voice Recording UI */}
          {quoteMode === 'voice' && (
            <div className="mt-6 p-6 bg-navy-50 rounded-xl">
              <div className="text-center">
                {!isRecording && !isProcessingVoice && (
                  <>
                    <p className="text-gray-600 mb-4">
                      {t('voice.intro')}
                      <br />
                      <span className="italic">{t('voice.example')}</span>
                    </p>
                    <button
                      onClick={startVoiceRecording}
                      className="w-20 h-20 bg-gold-500 hover:bg-gold-600 rounded-full flex items-center justify-center mx-auto transition-colors"
                    >
                      <span className="text-4xl">🎤</span>
                    </button>
                  </>
                )}

                {isRecording && (
                  <>
                    <div className="flex items-center justify-center gap-2 mb-4">
                      <div className="w-3 h-3 bg-red-500 rounded-full animate-pulse"></div>
                      <span className="text-red-600 font-medium">{t('voice.recording')}</span>
                    </div>
                    <div className="bg-white p-4 rounded-lg mb-4 min-h-[60px]">
                      <p className="text-gray-700">{voiceTranscript || t('voice.listening')}</p>
                    </div>
                    <button
                      onClick={stopVoiceRecording}
                      className="w-20 h-20 bg-red-500 hover:bg-red-600 rounded-full flex items-center justify-center mx-auto transition-colors"
                    >
                      <span className="text-4xl">⏹️</span>
                    </button>
                    <p className="text-sm text-gray-500 mt-2">{t('voice.stopHint')}</p>
                  </>
                )}

                {isProcessingVoice && (
                  <div className="flex flex-col items-center">
                    <div className="animate-spin w-12 h-12 border-4 border-gold-500 border-t-transparent rounded-full mb-4"></div>
                    <p className="text-gray-600">{t('voice.parsing')}</p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Photo Upload UI */}
          {quoteMode === 'photo' && (
            <div className="mt-6 p-6 bg-gradient-to-br from-blue-50 to-cyan-50 rounded-xl border border-blue-200">
              <div className="flex items-center gap-2 mb-4">
                <span className="text-2xl">📸</span>
                <h3 className="font-semibold text-navy-500">{t('photo.title')}</h3>
                <span className="text-xs bg-blue-100 text-blue-700 px-2 py-1 rounded-full">{t('photo.badge')}</span>
              </div>
              <div className="text-center">
                {!photoPreview && !isAnalyzingPhoto && (
                  <>
                    <p className="text-gray-600 mb-4">
                      {t('photo.intro')}
                    </p>
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      onChange={handlePhotoCapture}
                      ref={fileInputRef}
                      className="hidden"
                    />
                    <button
                      onClick={() => fileInputRef.current?.click()}
                      className="w-24 h-24 bg-gradient-to-br from-blue-500 to-cyan-500 hover:from-blue-600 hover:to-cyan-600 rounded-full flex items-center justify-center mx-auto transition-all shadow-lg"
                    >
                      <span className="text-5xl">📸</span>
                    </button>
                    <p className="text-sm text-gray-500 mt-3">{t('photo.tapHint')}</p>
                  </>
                )}

                {isAnalyzingPhoto && (
                  <div className="flex flex-col items-center">
                    {photoPreview && (
                      <Image src={photoPreview} alt={t('photo.alt')} className="w-64 h-48 object-cover rounded-lg mb-4 shadow-md" width={256} height={192} />
                    )}
                    <div className="flex items-center gap-3 mb-2">
                      <div className="animate-spin w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full"></div>
                      <div className="text-left">
                        <p className="text-gray-700 font-medium">{t('photo.analyzing')}</p>
                        <p className="text-sm text-gray-500">{t('photo.analyzingSub')}</p>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* AI Analysis Results (shown after photo analysis) */}
          {photoAnalysis && (
            <div className="mt-4 p-4 bg-blue-50 rounded-xl border border-blue-200">
              <h4 className="font-medium text-navy-500 mb-2 flex items-center gap-2">
                <span>🔍</span> {t('photo.analysisTitle')}
              </h4>
              <div className="grid md:grid-cols-3 gap-3 text-sm">
                {photoAnalysis.propertySize && (
                  <div className="bg-white p-3 rounded-lg">
                    <div className="text-gray-500 text-xs">{t('photo.propertySize')}</div>
                    <div className="font-medium text-navy-500">{photoAnalysis.propertySize}</div>
                  </div>
                )}
                {photoAnalysis.condition && (
                  <div className="bg-white p-3 rounded-lg">
                    <div className="text-gray-500 text-xs">{t('photo.condition')}</div>
                    <div className="font-medium text-navy-500">{photoAnalysis.condition}</div>
                  </div>
                )}
                {photoAnalysis.challenges && photoAnalysis.challenges.length > 0 && (
                  <div className="bg-white p-3 rounded-lg">
                    <div className="text-gray-500 text-xs">{t('photo.considerations')}</div>
                    <div className="font-medium text-navy-500">{photoAnalysis.challenges.join(', ')}</div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* AI Warnings */}
          {aiWarnings.length > 0 && (
            <div className="mt-4 p-4 bg-amber-50 rounded-xl border border-amber-200">
              <h4 className="font-medium text-amber-700 mb-2 flex items-center gap-2">
                <span>⚠️</span> {t('aiNotes')}
              </h4>
              <ul className="text-sm text-amber-800 space-y-1">
                {aiWarnings.map((warning, idx) => (
                  <li key={idx}>• {warning}</li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <div className="grid lg:grid-cols-3 gap-6">
          {/* Main Form Column */}
          <div className="lg:col-span-2 space-y-6">
            {/* Customer Section */}
            <div className="bg-white rounded-xl shadow-sm p-6">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-lg font-semibold text-navy-500">{t('customer.title')}</h2>
                <div className="flex items-center gap-2 bg-gray-100 rounded-full p-1" role="group" aria-label={t('customer.languageLabel')}>
                  <button
                    type="button"
                    onClick={() => switchLanguage('en')}
                    aria-pressed={language === 'en'}
                    className={`px-3 py-1 rounded-full text-sm transition-colors ${
                      language === 'en' ? 'bg-white shadow-sm' : ''
                    }`}
                  >
                    🇺🇸 EN
                  </button>
                  <button
                    type="button"
                    onClick={() => switchLanguage('es')}
                    aria-pressed={language === 'es'}
                    className={`px-3 py-1 rounded-full text-sm transition-colors ${
                      language === 'es' ? 'bg-white shadow-sm' : ''
                    }`}
                  >
                    🇪🇸 ES
                  </button>
                </div>
              </div>

              {/* Selected Customer Card */}
              {selectedCustomer ? (
                <div className="border border-green-200 bg-green-50 rounded-lg p-4">
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 bg-green-100 rounded-full flex items-center justify-center text-green-600 font-semibold text-lg">
                        {selectedCustomer.name.charAt(0).toUpperCase()}
                      </div>
                      <div>
                        <div className="font-semibold text-navy-500">{selectedCustomer.name}</div>
                        <div className="text-sm text-gray-600 flex flex-wrap gap-x-3 gap-y-0.5">
                          {selectedCustomer.phone && <span>{selectedCustomer.phone}</span>}
                          {selectedCustomer.email && <span>{selectedCustomer.email}</span>}
                        </div>
                        {selectedCustomer.address && (
                          <div className="text-sm text-gray-500">{selectedCustomer.address}</div>
                        )}
                        {selectedCustomer.sms_consent ? (
                          <span className="inline-block mt-1 text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded-full">{t('customer.smsOptedIn')}</span>
                        ) : (
                          <span className="inline-block mt-1 text-xs bg-gray-100 text-gray-500 px-2 py-0.5 rounded-full">{t('customer.noSmsConsent')}</span>
                        )}
                      </div>
                    </div>
                    <button
                      onClick={clearSelectedCustomer}
                      className="text-sm text-gray-500 hover:text-red-500 transition-colors px-3 py-1 rounded-lg hover:bg-white"
                    >
                      {t('customer.change')}
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  {/* Search or Add New Toggle */}
                  {!showNewCustomerForm ? (
                    <>
                      {/* Customer Search */}
                      <div className="relative mb-3">
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          {t('customer.searchLabel')}
                        </label>
                        <input
                          type="text"
                          value={customerSearch}
                          onChange={(e) => {
                            setCustomerSearch(e.target.value);
                            setShowCustomerDropdown(true);
                          }}
                          onFocus={() => setShowCustomerDropdown(true)}
                          placeholder={t('customer.searchPlaceholder')}
                          className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-gold-500 focus:border-gold-500"
                        />
                        {showCustomerDropdown && customerSearch && (
                          <div className="absolute z-10 w-full mt-1 bg-white border border-gray-200 rounded-lg shadow-lg max-h-60 overflow-auto">
                            {filteredCustomers.map((customer) => (
                              <button
                                key={customer.id}
                                onClick={() => {
                                  setSelectedCustomer(customer);
                                  setNewCustomer({
                                    name: customer.name,
                                    phone: customer.phone || '',
                                    email: customer.email || '',
                                    address: customer.address || '',
                                    city: '', state: customer.state || '', zip: '', notes: '', sms_consent: customer.sms_consent || false,
                                  });
                                  applyStateTax(customer.state || detectStateFromAddress(customer.address || ''));
                                  setCustomerSearch('');
                                  setShowCustomerDropdown(false);
                                }}
                                className="w-full px-4 py-3 text-left hover:bg-gray-50 border-b border-gray-100 last:border-0"
                              >
                                <div className="font-medium text-navy-500">{customer.name}</div>
                                <div className="text-sm text-gray-500">{customer.phone || t('customer.noPhone')} • {customer.address || t('customer.noAddress')}</div>
                              </button>
                            ))}
                            {filteredCustomers.length === 0 && (
                              <div className="px-4 py-3">
                                <div className="text-gray-500 text-sm mb-2">{t('customer.noMatch', { query: customerSearch })}</div>
                                <button
                                  onClick={() => {
                                    setNewCustomer(prev => ({ ...prev, name: customerSearch }));
                                    setShowNewCustomerForm(true);
                                    setShowCustomerDropdown(false);
                                    setCustomerSearch('');
                                  }}
                                  className="w-full text-left px-3 py-2 bg-gold-50 hover:bg-gold-100 text-gold-700 rounded-lg text-sm font-medium transition-colors flex items-center gap-2"
                                >
                                  <span className="text-lg">+</span> {t('customer.addAsNew', { query: customerSearch })}
                                </button>
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Divider with Add New button */}
                      <div className="flex items-center gap-3 mb-3">
                        <div className="flex-1 border-t border-gray-200"></div>
                        <span className="text-sm text-gray-400">{t('customer.or')}</span>
                        <div className="flex-1 border-t border-gray-200"></div>
                      </div>
                      <button
                        onClick={() => setShowNewCustomerForm(true)}
                        className="w-full py-3 border-2 border-dashed border-gold-300 rounded-lg text-gold-600 hover:bg-gold-50 hover:border-gold-400 transition-colors font-medium flex items-center justify-center gap-2"
                      >
                        <span className="text-xl">+</span> {t('customer.addNew')}
                      </button>
                    </>
                  ) : (
                    /* New Customer Form */
                    <div className="border border-gold-200 bg-gold-50/30 rounded-lg p-4">
                      <div className="flex items-center justify-between mb-4">
                        <h3 className="font-semibold text-navy-500 flex items-center gap-2">
                          <span className="text-lg">+</span> {t('customer.newTitle')}
                        </h3>
                        <button
                          onClick={() => {
                            setShowNewCustomerForm(false);
                            setNewCustomer({ name: '', phone: '', email: '', address: '', city: '', state: '', zip: '', notes: '', sms_consent: false });
                            setCustomerFormErrors({});
                          }}
                          className="text-sm text-gray-500 hover:text-gray-700 transition-colors"
                        >
                          {t('customer.cancel')}
                        </button>
                      </div>

                      <div className="space-y-3">
                        {/* Name & Phone */}
                        <div className="grid md:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">
                              {t('customer.name')} <span className="text-red-500">*</span>
                            </label>
                            <input
                              type="text"
                              value={newCustomer.name}
                              onChange={(e) => setNewCustomer(prev => ({ ...prev, name: e.target.value }))}
                              placeholder={t('customer.namePlaceholder')}
                              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-gold-500 focus:border-gold-500"
                            />
                          </div>
                          <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">
                              {t('customer.phone')} <span className="text-red-500">*</span>
                            </label>
                            <input
                              type="tel"
                              value={newCustomer.phone}
                              onChange={(e) => handleNewCustomerPhone(e.target.value)}
                              placeholder={t('customer.phonePlaceholder')}
                              className={`w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-gold-500 focus:border-gold-500 ${customerFormErrors.phone ? 'border-red-500' : 'border-gray-300'}`}
                            />
                            {customerFormErrors.phone && <p className="text-red-500 text-xs mt-1">{customerFormErrors.phone}</p>}
                          </div>
                        </div>

                        {/* Email */}
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1">{t('customer.email')}</label>
                          <input
                            type="email"
                            value={newCustomer.email}
                            onChange={(e) => handleNewCustomerEmail(e.target.value)}
                            placeholder={t('customer.emailPlaceholder')}
                            className={`w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-gold-500 focus:border-gold-500 ${customerFormErrors.email ? 'border-red-500' : 'border-gray-300'}`}
                          />
                          {customerFormErrors.email && <p className="text-red-500 text-xs mt-1">{customerFormErrors.email}</p>}
                        </div>

                        {/* Address */}
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1">{t('customer.address')}</label>
                          <input
                            type="text"
                            value={newCustomer.address}
                            onChange={(e) => setNewCustomer(prev => ({ ...prev, address: e.target.value }))}
                            placeholder={t('customer.addressPlaceholder')}
                            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-gold-500 focus:border-gold-500"
                          />
                        </div>

                        {/* City, State, Zip */}
                        <div className="grid grid-cols-3 gap-3">
                          <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">{t('customer.city')}</label>
                            <input
                              type="text"
                              value={newCustomer.city}
                              onChange={(e) => setNewCustomer(prev => ({ ...prev, city: e.target.value }))}
                              placeholder={t('customer.cityPlaceholder')}
                              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-gold-500 focus:border-gold-500"
                            />
                          </div>
                          <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">{t('customer.state')}</label>
                            <input
                              type="text"
                              value={newCustomer.state}
                              onChange={(e) => setNewCustomer(prev => ({ ...prev, state: e.target.value }))}
                              onBlur={(e) => {
                                applyStateTax(e.target.value);
                              }}
                              placeholder="CA"
                              maxLength={2}
                              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-gold-500 focus:border-gold-500"
                            />
                          </div>
                          <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">{t('customer.zip')}</label>
                            <input
                              type="text"
                              value={newCustomer.zip}
                              onChange={(e) => setNewCustomer(prev => ({ ...prev, zip: e.target.value }))}
                              placeholder="12345"
                              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-gold-500 focus:border-gold-500"
                            />
                          </div>
                        </div>

                        {/* Notes */}
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1">{t('customer.notes')}</label>
                          <textarea
                            value={newCustomer.notes}
                            onChange={(e) => setNewCustomer(prev => ({ ...prev, notes: e.target.value }))}
                            rows={2}
                            placeholder={t('customer.notesPlaceholder')}
                            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-gold-500 focus:border-gold-500"
                          />
                        </div>

                        {/* SMS Consent Notice */}
                        <div className="border rounded-lg p-3 bg-blue-50 border-blue-200">
                          <div className="flex items-start gap-3">
                            <span className="mt-0.5 text-blue-500 text-lg">&#x2139;</span>
                            <div>
                              <span className="text-sm font-medium text-blue-800">{t('customer.smsNoticeTitle')}</span>
                              <p className="text-xs text-blue-600 mt-0.5">
                                {t('customer.smsNoticeText')}
                              </p>
                            </div>
                          </div>
                        </div>

                        {/* Save & Select Button */}
                        <button
                          onClick={saveNewCustomerInline}
                          disabled={!newCustomer.name.trim() || isSavingCustomer}
                          className="w-full py-2.5 bg-gold-500 hover:bg-gold-600 disabled:bg-gray-300 disabled:cursor-not-allowed text-white font-medium rounded-lg transition-colors flex items-center justify-center gap-2"
                        >
                          {isSavingCustomer ? (
                            <>
                              <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" /><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" /></svg>
                              {t('customer.saving')}
                            </>
                          ) : (
                            <>{t('customer.saveSelect')}</>
                          )}
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Line Items Section */}
            <div className="bg-white rounded-xl shadow-sm p-6">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-lg font-semibold text-navy-500">{t('lineItems.title')}</h2>
                {lineItems.length > 0 && (
                  <button
                    onClick={async () => {
                      // Optimize all prices with AI
                      for (const item of lineItems) {
                        await getAiSuggestion(item);
                      }
                    }}
                    className="px-3 py-1.5 bg-gradient-to-r from-purple-500 to-blue-500 hover:from-purple-600 hover:to-blue-600 text-white text-sm rounded-lg transition-all flex items-center gap-1.5 shadow-sm"
                  >
                    <span>🤖</span>
                    <span>{t('lineItems.optimizePrices')}</span>
                  </button>
                )}
              </div>

              {/* Add from the company's price book */}
              {priceBookItems.length > 0 && (
                <div className="mb-3">
                  <select
                    value=""
                    onChange={(e) => {
                      if (e.target.value) addPriceBookItem(e.target.value);
                      e.target.value = '';
                    }}
                    className="input max-w-sm"
                    aria-label="Add from price book"
                  >
                    <option value="">+ Add from price book…</option>
                    {priceBookItems.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name} — ${item.default_price}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Quick Add Buttons */}
              <div className="flex flex-wrap gap-2 mb-6">
                {quickAddServices.map((service) => (
                  <button
                    key={service.key}
                    onClick={() => addLineItem(service)}
                    className="px-3 py-2 bg-gray-100 hover:bg-gray-200 rounded-lg text-sm font-medium text-navy-500 transition-colors flex items-center gap-1"
                  >
                    <span>{service.icon}</span>
                    <span>{t(`lineItems.quickAdd.${service.key}`)}</span>
                    <span className="text-gray-500">${service.price}</span>
                  </button>
                ))}
                <button
                  onClick={() => addLineItem()}
                  className="px-3 py-2 bg-gold-100 hover:bg-gold-200 rounded-lg text-sm font-medium text-gold-700 transition-colors"
                >
                  {t('lineItems.custom')}
                </button>
              </div>

              {/* Line Items Table */}
              {lineItems.length === 0 ? (
                <div className="text-center py-8 text-gray-500">
                  <div className="text-4xl mb-2">📋</div>
                  <p>{t('lineItems.empty')}</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr className="border-b border-gray-200">
                        <th className="text-left py-2 px-2 text-sm font-medium text-gray-500">{t('lineItems.description')}</th>
                        <th className="text-center py-2 px-2 text-sm font-medium text-gray-500 w-20">{t('lineItems.qty')}</th>
                        <th className="text-center py-2 px-2 text-sm font-medium text-gray-500 w-24">{t('lineItems.unit')}</th>
                        <th className="text-right py-2 px-2 text-sm font-medium text-gray-500 w-24">{t('lineItems.price')}</th>
                        <th className="text-right py-2 px-2 text-sm font-medium text-gray-500 w-24">{t('lineItems.total')}</th>
                        <th className="text-center py-2 px-2 text-sm font-medium text-gray-500 w-16">{t('lineItems.ai')}</th>
                        <th className="w-10"></th>
                      </tr>
                    </thead>
                    <tbody>
                      {lineItems.map((item) => (
                        <tr key={item.id} className="border-b border-gray-100">
                          <td className="py-2 px-2">
                            <input
                              type="text"
                              value={item.description}
                              onChange={(e) => updateLineItem(item.id, { description: e.target.value })}
                              className="w-full px-2 py-1 border border-gray-200 rounded focus:ring-1 focus:ring-gold-500 focus:border-gold-500"
                              placeholder={t('lineItems.descPlaceholder')}
                            />
                          </td>
                          <td className="py-2 px-2">
                            <input
                              type="number"
                              value={item.quantity}
                              onChange={(e) => updateLineItem(item.id, { quantity: Number(e.target.value) })}
                              className="w-full px-2 py-1 border border-gray-200 rounded text-center focus:ring-1 focus:ring-gold-500 focus:border-gold-500"
                              min="1"
                            />
                          </td>
                          <td className="py-2 px-2">
                            <select
                              value={item.unit}
                              onChange={(e) => updateLineItem(item.id, { unit: e.target.value as LineItem['unit'] })}
                              className="w-full px-2 py-1 border border-gray-200 rounded focus:ring-1 focus:ring-gold-500 focus:border-gold-500"
                            >
                              {LINE_ITEM_UNITS.map((unit) => (
                                <option key={unit} value={unit}>{t(`lineItems.units.${unit}`)}</option>
                              ))}
                            </select>
                          </td>
                          <td className="py-2 px-2">
                            <div className="relative">
                              <span className="absolute left-2 top-1/2 -translate-y-1/2 text-gray-400">$</span>
                              <input
                                type="number"
                                value={item.price}
                                onChange={(e) => updateLineItem(item.id, { price: Number(e.target.value) })}
                                className="w-full px-2 py-1 pl-6 border border-gray-200 rounded text-right focus:ring-1 focus:ring-gold-500 focus:border-gold-500"
                                min="0"
                                step="0.01"
                              />
                            </div>
                          </td>
                          <td className="py-2 px-2 text-right font-medium text-navy-500">
                            ${item.total.toFixed(2)}
                          </td>
                          <td className="py-2 px-2 text-center relative">
                            <button
                              onClick={() => getAiSuggestion(item)}
                              className="p-1 hover:bg-gold-100 rounded transition-colors"
                              title={t('lineItems.aiTooltip')}
                            >
                              💡
                            </button>
                            {showAiSuggestion === item.id && item.aiSuggestion && (
                              <div className="absolute z-20 right-0 mt-1 p-4 bg-white border border-gray-200 rounded-lg shadow-xl text-left text-sm w-72">
                                <div className="flex items-center gap-2 mb-2">
                                  <span className="text-lg">🤖</span>
                                  <div className="font-medium text-navy-500">{t('lineItems.aiAnalysis')}</div>
                                </div>
                                <div className="bg-gray-50 rounded-lg p-3 mb-3">
                                  <div className="text-xs text-gray-500 mb-1">{t('lineItems.marketRange')}</div>
                                  <div className="text-lg font-bold text-navy-500">
                                    ${item.aiSuggestion.min} - ${item.aiSuggestion.max}
                                  </div>
                                </div>
                                <div className={`p-2 rounded-lg mb-2 ${
                                  item.price >= item.aiSuggestion.min && item.price <= item.aiSuggestion.max
                                    ? 'bg-green-50 text-green-700'
                                    : item.price < item.aiSuggestion.min
                                    ? 'bg-amber-50 text-amber-700'
                                    : 'bg-red-50 text-red-700'
                                }`}>
                                  <div className="font-medium">
                                    {t('lineItems.yourPrice', { price: item.price })}{' '}
                                    {item.price >= item.aiSuggestion.min && item.price <= item.aiSuggestion.max
                                      ? t('lineItems.competitive')
                                      : item.price < item.aiSuggestion.min
                                      ? t('lineItems.belowMarket')
                                      : t('lineItems.aboveMarket')}
                                  </div>
                                </div>
                                {item.aiReason && (
                                  <div className="text-xs text-gray-600 mb-2 italic">
                                    &quot;{item.aiReason}&quot;
                                  </div>
                                )}
                                <div className="flex gap-2">
                                  {item.price < item.aiSuggestion.min && (
                                    <button
                                      onClick={() => {
                                        updateLineItem(item.id, { price: item.aiSuggestion!.min });
                                        setShowAiSuggestion(null);
                                      }}
                                      className="flex-1 px-2 py-1 bg-green-500 hover:bg-green-600 text-white text-xs rounded transition-colors"
                                    >
                                      {t('lineItems.use', { price: item.aiSuggestion.min })}
                                    </button>
                                  )}
                                  {item.price > item.aiSuggestion.max && (
                                    <button
                                      onClick={() => {
                                        updateLineItem(item.id, { price: item.aiSuggestion!.max });
                                        setShowAiSuggestion(null);
                                      }}
                                      className="flex-1 px-2 py-1 bg-amber-500 hover:bg-amber-600 text-white text-xs rounded transition-colors"
                                    >
                                      {t('lineItems.use', { price: item.aiSuggestion.max })}
                                    </button>
                                  )}
                                  <button
                                    onClick={() => setShowAiSuggestion(null)}
                                    className="px-2 py-1 text-xs text-gray-500 hover:text-gray-700 border border-gray-200 rounded"
                                  >
                                    {t('lineItems.close')}
                                  </button>
                                </div>
                              </div>
                            )}
                          </td>
                          <td className="py-2 px-2">
                            <button
                              onClick={() => removeLineItem(item.id)}
                              className="p-1 text-red-500 hover:bg-red-50 rounded transition-colors"
                            >
                              🗑️
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <button
                onClick={() => addLineItem()}
                className="mt-4 px-4 py-2 border-2 border-dashed border-gray-300 hover:border-gold-500 rounded-lg text-gray-500 hover:text-gold-600 transition-colors w-full"
              >
                {t('lineItems.addLineItem')}
              </button>
            </div>

            {/* AI Upsells Section */}
            {aiUpsells.length > 0 && showUpsells && (
              <div className="bg-gradient-to-br from-green-50 to-emerald-50 rounded-xl shadow-sm p-6 border border-green-200">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2">
                    <span className="text-2xl">💰</span>
                    <h2 className="text-lg font-semibold text-navy-500">{t('upsells.title')}</h2>
                    <span className="text-xs bg-green-100 text-green-700 px-2 py-1 rounded-full">{t('upsells.badge')}</span>
                  </div>
                  <button
                    onClick={() => setShowUpsells(false)}
                    className="text-gray-400 hover:text-gray-600 text-sm"
                  >
                    {t('upsells.dismiss')}
                  </button>
                </div>
                <p className="text-sm text-gray-600 mb-4">
                  {t('upsells.intro')}
                </p>
                <div className="grid md:grid-cols-2 gap-3">
                  {aiUpsells.map((upsell, idx) => (
                    <div
                      key={idx}
                      className="bg-white p-4 rounded-lg border border-green-100 flex items-start justify-between"
                    >
                      <div className="flex-1">
                        <div className="font-medium text-navy-500">{upsell.name}</div>
                        <div className="text-sm text-gray-500 mt-1">{upsell.description}</div>
                        {upsell.value && (
                          <div className="text-xs text-green-600 mt-1">✓ {upsell.value}</div>
                        )}
                      </div>
                      <div className="text-right ml-4">
                        <div className="font-bold text-green-600">${upsell.price}</div>
                        <button
                          onClick={() => addUpsellToQuote(upsell)}
                          className="mt-2 px-3 py-1 bg-green-500 hover:bg-green-600 text-white text-xs rounded-full transition-colors"
                        >
                          {t('upsells.add')}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* AI Notes */}
            {aiNotes && (
              <div className="bg-blue-50 rounded-xl p-4 border border-blue-200">
                <div className="flex items-start gap-2">
                  <span className="text-xl">💡</span>
                  <div>
                    <div className="font-medium text-navy-500 text-sm">{t('aiRecommendation')}</div>
                    <p className="text-sm text-gray-600 mt-1">{aiNotes}</p>
                  </div>
                </div>
              </div>
            )}

            {/* Good/Better/Best Toggle */}
            <div className="bg-white rounded-xl shadow-sm p-6">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-semibold text-navy-500">{t('tiers.title')}</h2>
                  <p className="text-sm text-gray-500">{t('tiers.subtitle')}</p>
                </div>
                <div className="flex items-center gap-3">
                  {lineItems.length > 0 && !aiTiers && (
                    <button
                      onClick={generateAiTiers}
                      disabled={isGeneratingTiers}
                      className="px-3 py-1 bg-purple-100 hover:bg-purple-200 text-purple-700 text-sm rounded-full transition-colors flex items-center gap-1 disabled:opacity-50"
                    >
                      {isGeneratingTiers ? (
                        <>
                          <div className="animate-spin w-3 h-3 border-2 border-purple-700 border-t-transparent rounded-full"></div>
                          {t('tiers.generating')}
                        </>
                      ) : (
                        <>
                          <span>🤖</span> {t('tiers.generate')}
                        </>
                      )}
                    </button>
                  )}
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showMultipleOptions}
                      onChange={(e) => setShowMultipleOptions(e.target.checked)}
                      className="sr-only peer"
                    />
                    <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-gold-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-gold-500"></div>
                  </label>
                </div>
              </div>

              {showMultipleOptions && (
                <div className="mt-6">
                  {aiTiers ? (
                    // AI-generated tiers
                    <div className="grid md:grid-cols-3 gap-4">
                      {(['good', 'better', 'best'] as const).map((tierKey, index) => {
                        const tier = aiTiers[tierKey];
                        const multiplier = tier.multiplier || (1 + index * 0.35);
                        return (
                          <div
                            key={tierKey}
                            className={`p-4 rounded-xl border-2 ${
                              index === 1 ? 'border-gold-500 bg-gold-50 ring-2 ring-gold-200' : 'border-gray-200 hover:border-gray-300'
                            }`}
                          >
                            <div className="text-center mb-3">
                              <div className="text-2xl mb-1">
                                {index === 0 ? '⭐' : index === 1 ? '⭐⭐' : '⭐⭐⭐'}
                              </div>
                              <div className="font-bold text-navy-500">{tier.name || tierKey}</div>
                              <div className="text-sm text-gray-500">{tier.description}</div>
                            </div>
                            <div className="text-center text-2xl font-bold text-navy-500">
                              ${(subtotal * multiplier).toFixed(0)}
                            </div>
                            {index === 1 && (
                              <div className="text-center">
                                <span className="text-xs bg-gold-200 text-gold-800 px-2 py-0.5 rounded-full">{t('tiers.recommended')}</span>
                              </div>
                            )}
                            {tier.extras && tier.extras.length > 0 && (
                              <div className="mt-3 pt-3 border-t border-gray-200">
                                <div className="text-xs text-gray-500 mb-1">{t('tiers.includes')}</div>
                                <ul className="text-xs text-gray-600 space-y-1">
                                  {tier.extras.slice(0, 3).map((extra, i) => (
                                    <li key={i} className="flex items-start gap-1">
                                      <span className="text-green-500">✓</span>
                                      <span>{extra}</span>
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    // Default tiers (simple multiplier)
                    <div className="grid md:grid-cols-3 gap-4">
                      {(['good', 'better', 'best'] as const).map((tier, index) => (
                        <div
                          key={tier}
                          className={`p-4 rounded-xl border-2 ${
                            index === 1 ? 'border-gold-500 bg-gold-50' : 'border-gray-200'
                          }`}
                        >
                          <div className="text-center mb-3">
                            <div className="text-2xl mb-1">
                              {index === 0 ? '⭐' : index === 1 ? '⭐⭐' : '⭐⭐⭐'}
                            </div>
                            <div className="font-bold text-navy-500">{t(`tiers.${tier}`)}</div>
                            <div className="text-sm text-gray-500">
                              {t(`tiers.${tier}Desc`)}
                            </div>
                          </div>
                          <div className="text-center text-2xl font-bold text-navy-500">
                            ${(subtotal * (1 + index * 0.35)).toFixed(0)}
                          </div>
                          <p className="text-xs text-gray-500 text-center mt-2">
                            {t(`tiers.${tier}Note`)}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                  {aiTiers && (
                    <div className="mt-3 text-center">
                      <span className="text-xs text-purple-600 bg-purple-50 px-2 py-1 rounded-full">
                        {t('tiers.aiOptimized')}
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Notes */}
            <div className="bg-white rounded-xl shadow-sm p-6">
              <h2 className="text-lg font-semibold text-navy-500 mb-4">{t('notes.title')}</h2>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={t('notes.placeholder')}
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-gold-500 focus:border-gold-500 min-h-[100px]"
              />
              <div className="mt-4 flex flex-wrap items-center gap-4">
                <label className="text-sm text-gray-600">{t('notes.validFor')}</label>
                <select
                  value={validDays}
                  onChange={(e) => setValidDays(Number(e.target.value))}
                  className="px-3 py-1 border border-gray-300 rounded-lg focus:ring-2 focus:ring-gold-500 focus:border-gold-500"
                >
                  {[7, 14, 30, 60].map((days) => (
                    <option key={days} value={days}>{t('notes.days', { count: days })}</option>
                  ))}
                </select>
                <label className="text-sm text-gray-600">{t('notes.frequency')}</label>
                <select
                  value={frequency}
                  onChange={(e) => setFrequency(e.target.value)}
                  className="px-3 py-1 border border-gray-300 rounded-lg focus:ring-2 focus:ring-gold-500 focus:border-gold-500"
                >
                  {QUOTE_FREQUENCIES.map((f) => (
                    <option key={f.value} value={f.value}>{t(`notes.frequencies.${f.value}`)}</option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Quote Summary Sidebar */}
          <div className="lg:col-span-1">
            <div className="bg-white rounded-xl shadow-sm p-6 sticky top-6">
              <h2 className="text-lg font-semibold text-navy-500 mb-4">{t('summary.title')}</h2>

              {/* Customer Preview */}
              {newCustomer.name && (
                <div className="mb-4 p-3 bg-gray-50 rounded-lg">
                  <div className="font-medium text-navy-500">{newCustomer.name}</div>
                  {newCustomer.phone && <div className="text-sm text-gray-500">{newCustomer.phone}</div>}
                  {newCustomer.address && <div className="text-sm text-gray-500">{newCustomer.address}</div>}
                </div>
              )}

              {/* Items Count */}
              <div className="text-sm text-gray-500 mb-4">
                {t('summary.items', { count: lineItems.length })}
              </div>

              {/* Totals */}
              <div className="space-y-2 border-t border-gray-200 pt-4">
                <div className="flex justify-between text-sm">
                  <span className="text-gray-500">{t('summary.subtotal')}</span>
                  <span className="text-navy-500">${subtotal.toFixed(2)}</span>
                </div>

                {/* Tax */}
                <div className="flex justify-between items-center text-sm">
                  <div>
                    <span className="text-gray-500">{t('summary.tax')}</span>
                    {(() => {
                      const detectedState = selectedCustomer?.state || detectStateFromAddress(newCustomer.address);
                      return detectedState ? (
                        <span className="text-xs text-gray-400 ml-1">({detectedState})</span>
                      ) : null;
                    })()}
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      value={taxRate}
                      onChange={(e) => { setTaxRateTouched(true); setTaxRate(Number(e.target.value)); }}
                      className="w-16 px-2 py-1 border border-gray-200 rounded text-right text-sm"
                      min="0"
                      max="20"
                      step="0.01"
                    />
                    <span className="text-gray-400">%</span>
                    <span className="text-navy-500 w-20 text-right">${taxAmount.toFixed(2)}</span>
                  </div>
                </div>

                {/* Discount */}
                <div className="flex justify-between items-center text-sm">
                  <span className="text-gray-500">{t('summary.discount')}</span>
                  <div className="flex items-center gap-2">
                    <div
                      role="group"
                      aria-label={t('summary.discountType')}
                      className="flex rounded border border-gray-200 overflow-hidden"
                    >
                      {DISCOUNT_TYPES.map((opt) => (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => setDiscountType(opt.value)}
                          aria-pressed={discountType === opt.value}
                          title={opt.value === 'percent' ? t('summary.discountPercentTip') : t('summary.discountFixedTip')}
                          className={`px-2 py-1 text-xs font-medium transition-colors ${
                            discountType === opt.value
                              ? 'bg-navy-500 text-white'
                              : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                    <input
                      type="number"
                      value={discount}
                      onChange={(e) => setDiscount(Number(e.target.value))}
                      aria-label={discountType === 'percent' ? t('summary.discountPercentLabel') : t('summary.discountAmountLabel')}
                      className="w-16 px-2 py-1 border border-gray-200 rounded text-right text-sm"
                      min="0"
                      max={discountType === 'percent' ? 100 : undefined}
                      step={discountType === 'percent' ? '0.1' : '0.01'}
                    />
                    <span className="text-navy-500 w-20 text-right">
                      {discountAmount > 0 ? `-$${discountAmount.toFixed(2)}` : '$0.00'}
                    </span>
                  </div>
                </div>

                <div className="flex justify-between text-lg font-bold border-t border-gray-200 pt-2 mt-2">
                  <span className="text-navy-500">{t('summary.total')}</span>
                  <span className="text-gold-600">
                    ${grandTotal.toFixed(2)}
                    {frequencySuffix(frequency) && (
                      <span className="text-sm font-normal text-gray-500 ml-1">{t(`notes.frequencySuffix.${frequency}`)}</span>
                    )}
                  </span>
                </div>
              </div>

              {/* Send Options */}
              <div className="mt-6 space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">{t('summary.sendVia')}</label>
                  {selectedCustomer?.sms_consent ? (
                    <div className="flex gap-2">
                      {['sms', 'email', 'both'].map((method) => (
                        <button
                          key={method}
                          onClick={() => setSendMethod(method as typeof sendMethod)}
                          className={`flex-1 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                            sendMethod === method
                              ? 'bg-navy-500 text-white'
                              : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                          }`}
                        >
                          {method === 'sms' ? t('summary.sms') : method === 'email' ? t('summary.email') : t('summary.both')}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <div>
                      <div className="flex gap-2">
                        <div className="flex-1 px-3 py-2 rounded-lg text-sm font-medium bg-navy-500 text-white text-center">
                          {t('summary.email')}
                        </div>
                        <button
                          disabled
                          className="flex-1 px-3 py-2 rounded-lg text-sm font-medium bg-gray-100 text-gray-400 cursor-not-allowed"
                          title={t('summary.smsOptInFirst')}
                        >
                          {t('summary.sms')}
                        </button>
                        <button
                          disabled
                          className="flex-1 px-3 py-2 rounded-lg text-sm font-medium bg-gray-100 text-gray-400 cursor-not-allowed"
                          title={t('summary.smsOptInFirst')}
                        >
                          {t('summary.both')}
                        </button>
                      </div>
                      <p className="text-xs text-amber-600 mt-2 flex items-center gap-1">
                        <span>&#9888;</span> {t('summary.smsUnavailable')}
                      </p>
                    </div>
                  )}
                </div>

                {/* Error display */}
                {saveError && (
                  <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-center">
                    <div className="text-sm text-red-600">{saveError}</div>
                  </div>
                )}

                {quoteSent ? (
                  <div className="p-4 bg-green-50 rounded-lg text-center">
                    <div className="text-4xl mb-2">✅</div>
                    <div className="font-medium text-green-700">{t('summary.sent')}</div>
                    <div className="text-sm text-green-600">{t('summary.redirecting')}</div>
                  </div>
                ) : (
                  <button
                    onClick={sendQuote}
                    disabled={isSending || isSaving || lineItems.length === 0 || !newCustomer.name || (!newCustomer.phone && !newCustomer.email)}
                    className="w-full py-3 bg-gold-500 hover:bg-gold-600 text-navy-900 font-semibold rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                  >
                    {isSending ? (
                      <>
                        <div className="animate-spin w-5 h-5 border-2 border-navy-900 border-t-transparent rounded-full"></div>
                        {t('summary.sending')}
                      </>
                    ) : (
                      <>
                        <span>📤</span>
                        {t('summary.send')}
                      </>
                    )}
                  </button>
                )}

                <div className="flex gap-2">
                  <button
                    onClick={saveDraft}
                    disabled={isSaving || isSending || lineItems.length === 0 || !newCustomer.name}
                    className="flex-1 py-2 border border-gray-300 text-gray-600 hover:bg-gray-50 rounded-lg text-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-1"
                  >
                    {isSaving && !isSending ? (
                      <>
                        <div className="animate-spin w-4 h-4 border-2 border-gray-600 border-t-transparent rounded-full"></div>
                        {t('summary.saving')}
                      </>
                    ) : (
                      <>{t('summary.saveDraft')}</>
                    )}
                  </button>
                  <Link
                    href="/dashboard/quotes"
                    className="flex-1 py-2 border border-gray-300 text-gray-600 hover:bg-gray-50 rounded-lg text-sm transition-colors text-center"
                  >
                    {t('summary.cancel')}
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
