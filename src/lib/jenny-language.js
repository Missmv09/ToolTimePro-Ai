// Bilingual helpers for the Jenny Pro booking agent (SMS + voice).
//
// Jenny is Spanish-aware: she detects the language of an inbound message and
// replies in kind. The operator (contractor) has their own preferred language
// for notifications, independent of how the customer is talking to Jenny.

// Common Spanish tokens / accented characters used for lightweight detection.
// We don't need perfect language ID — the AI also reports the language it used.
const SPANISH_HINTS = [
  ' hola', 'buenos dias', 'buenos días', 'buenas', 'gracias', 'por favor',
  'necesito', 'quiero', 'cuanto', 'cuánto', 'cuesta', 'precio', 'cita',
  'mañana', 'manana', 'hoy', 'jardin', 'jardín', 'plomero', 'plomería',
  'fuga', 'agua', 'cesped', 'césped', 'arreglar', 'servicio', 'disponible',
  'ayuda', 'señor', 'senor', 'está', 'esta', 'puedo', 'tengo', 'sí',
];

const ACCENTED = /[áéíóúñ¿¡]/i;

/**
 * Detect whether an inbound message is Spanish or English.
 * @param {string} text
 * @returns {'es' | 'en'}
 */
function detectLanguage(text) {
  if (!text) return 'en';
  const lower = ` ${text.toLowerCase()} `;
  if (ACCENTED.test(text)) return 'es';
  const hits = SPANISH_HINTS.filter((h) => lower.includes(h)).length;
  return hits >= 1 ? 'es' : 'en';
}

/**
 * Resolve the language Jenny should reply in, honoring the company setting.
 * - setting 'en'  → always English
 * - setting 'es'  → always Spanish
 * - setting 'both'/undefined → mirror the customer (auto-detect)
 *
 * @param {string} detected - 'en' | 'es'
 * @param {string} [setting] - jenny_pro_settings.language
 * @returns {'es' | 'en'}
 */
function resolveReplyLanguage(detected, setting) {
  if (setting === 'en' || setting === 'es') return setting;
  return detected === 'es' ? 'es' : 'en';
}

const STRINGS = {
  en: {
    optOutConfirm: 'You have been unsubscribed and will no longer receive messages. Reply START to opt back in.',
    optInConfirm: "You're subscribed again. How can we help you today?",
    help: 'This is an automated assistant. Reply STOP to unsubscribe. For urgent help, please call us directly.',
    emergencyReply: "This sounds urgent — I'm connecting you with our team right now. Someone will call you shortly. If this is a life-threatening emergency, please call 911.",
    fallback: "Thanks for your message! Someone from our team will get back to you shortly.",
    missedCallText: (company) =>
      `Hi! This is ${company}. Sorry we missed your call. How can we help? Reply here and I can get you scheduled. (Reply STOP to opt out.)`,
    voiceGreeting: (company) =>
      `Thank you for calling ${company}. I'm Jenny, the automated assistant. How can I help you today?`,
    voiceMissed: (company) =>
      `Sorry we couldn't take your call. ${company} will text you right now so we can help. Goodbye.`,
    bookingConfirmed: ({ name, service, date, time, company }) =>
      `Hi ${name}! Your ${service} appointment with ${company} is confirmed for ${date} at ${time}. Reply STOP to opt out.`,
  },
  es: {
    optOutConfirm: 'Te has dado de baja y ya no recibirás mensajes. Responde ALTA o START para volver a suscribirte.',
    optInConfirm: 'Estás suscrito de nuevo. ¿Cómo podemos ayudarte hoy?',
    help: 'Este es un asistente automático. Responde ALTO o STOP para darte de baja. Si es urgente, por favor llámanos directamente.',
    emergencyReply: 'Esto parece urgente — te estoy comunicando con nuestro equipo ahora mismo. Alguien te llamará en breve. Si es una emergencia de vida o muerte, llama al 911.',
    fallback: '¡Gracias por tu mensaje! Alguien de nuestro equipo te responderá muy pronto.',
    missedCallText: (company) =>
      `¡Hola! Habla ${company}. Lamentamos no haber contestado tu llamada. ¿En qué podemos ayudarte? Respóndeme aquí y te agendo una cita. (Responde STOP para darte de baja.)`,
    voiceGreeting: (company) =>
      `Gracias por llamar a ${company}. Soy Jenny, la asistente automatizada. ¿En qué puedo ayudarte hoy?`,
    voiceMissed: (company) =>
      `Lamentamos no poder contestar tu llamada. ${company} te enviará un mensaje de texto ahora mismo para ayudarte. Adiós.`,
    bookingConfirmed: ({ name, service, date, time, company }) =>
      `¡Hola ${name}! Tu cita de ${service} con ${company} está confirmada para el ${date} a las ${time}. Responde STOP para darte de baja.`,
  },
};

/**
 * Get the localized string bundle for a language.
 * @param {'en'|'es'} lang
 */
function t(lang) {
  return STRINGS[lang === 'es' ? 'es' : 'en'];
}

// Inbound keyword compliance (A2P 10DLC). Spanish keywords sit beside the
// English ones so ALTO / AYUDA work like STOP / HELP.
//
// Twilio Advanced Opt-Out only acts on its own (English) keyword list: for
// those it sends the confirmation and blocks further sends itself, so we stay
// silent. For the Spanish ones Twilio does nothing, so WE must confirm the
// opt-out and record it (customers.sms_consent = false).
const TWILIO_STOP_WORDS = ['stop', 'stopall', 'unsubscribe', 'cancel', 'end', 'quit', 'revoke', 'optout'];
const SPANISH_STOP_WORDS = ['alto', 'baja', 'parar', 'para', 'detener', 'cancelar', 'darmedebaja', 'nomas', 'nomasmensajes'];
const SPANISH_START_WORDS = ['alta', 'iniciar', 'reanudar', 'suscribir'];
const SPANISH_HELP_WORDS = ['ayuda', 'informacion'];
const STOP_WORDS = [...TWILIO_STOP_WORDS, ...SPANISH_STOP_WORDS];
const START_WORDS = ['start', 'unstop', 'yes', ...SPANISH_START_WORDS];
const HELP_WORDS = ['help', 'info', ...SPANISH_HELP_WORDS];

// Fold accents so "AYÚDA" / "INFORMACIÓN" / "NO MÁS" match.
function keywordOf(text) {
  return (text || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z]/g, '');
}

function classifyKeyword(text) {
  const word = keywordOf(text);
  if (STOP_WORDS.includes(word)) return 'stop';
  if (START_WORDS.includes(word)) return 'start';
  if (HELP_WORDS.includes(word)) return 'help';
  return null;
}

/** 'es' when the keyword itself is Spanish (ALTO, AYUDA…), else null. */
function keywordLanguage(text) {
  const word = keywordOf(text);
  return [...SPANISH_STOP_WORDS, ...SPANISH_START_WORDS, ...SPANISH_HELP_WORDS].includes(word) ? 'es' : null;
}

/** True when Twilio's Advanced Opt-Out already handled (and replied to) this STOP. */
function isCarrierHandledStop(text) {
  return TWILIO_STOP_WORDS.includes(keywordOf(text));
}

/**
 * The customer's language from what they wrote, or null when the text is too
 * short to tell ("ok", "7pm", "👍"). Used to remember a customer's language,
 * so it is stricter than detectLanguage(): only a clear Spanish signal, or a
 * real English sentence (3+ words, no Spanish signal), counts.
 * @param {string} text
 * @returns {'es' | 'en' | null}
 */
function detectCustomerLanguage(text) {
  if (!text || classifyKeyword(text)) return null;
  if (detectLanguage(text) === 'es') return 'es';
  const words = text.toLowerCase().match(/[a-z]{2,}/g) || [];
  return words.length >= 3 ? 'en' : null;
}

/**
 * Save a detected language on the customer, but only if they have none yet —
 * a language someone chose on the customer form is never overwritten.
 * Never throws: remembering a language must not break a reply.
 * @returns {Promise<boolean>} whether a language was saved
 */
async function rememberCustomerLanguage(supabase, customerId, lang) {
  const { normalizeLanguage } = require('./languages');
  const code = normalizeLanguage(lang);
  if (!supabase || !customerId || !code) return false;
  try {
    const { data, error } = await supabase
      .from('customers')
      .update({ preferred_language: code })
      .eq('id', customerId)
      .is('preferred_language', null)
      .select('id');
    if (error) {
      console.error('[jenny-language] could not save customer language:', error.message);
      return false;
    }
    return Array.isArray(data) && data.length > 0;
  } catch (err) {
    console.error('[jenny-language] could not save customer language:', err);
    return false;
  }
}

module.exports = {
  detectLanguage,
  resolveReplyLanguage,
  classifyKeyword,
  isCarrierHandledStop,
  keywordLanguage,
  detectCustomerLanguage,
  rememberCustomerLanguage,
  t,
};
