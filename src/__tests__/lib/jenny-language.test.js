/**
 * @jest-environment node
 */

const {
  detectLanguage,
  resolveReplyLanguage,
  classifyKeyword,
  isCarrierHandledStop,
  keywordLanguage,
  detectCustomerLanguage,
  rememberCustomerLanguage,
  t,
} = require('@/lib/jenny-language');

describe('jenny-language', () => {
  describe('detectLanguage', () => {
    it('detects Spanish from accented characters', () => {
      expect(detectLanguage('¿Cuánto cuesta el servicio?')).toBe('es');
    });

    it('detects Spanish from common words', () => {
      expect(detectLanguage('hola necesito una cita para mañana')).toBe('es');
    });

    it('defaults to English for plain English text', () => {
      expect(detectLanguage('Hi, I need a quote for lawn mowing')).toBe('en');
    });

    it('defaults to English on empty input', () => {
      expect(detectLanguage('')).toBe('en');
    });
  });

  describe('resolveReplyLanguage', () => {
    it('forces English when company setting is en', () => {
      expect(resolveReplyLanguage('es', 'en')).toBe('en');
    });

    it('forces Spanish when company setting is es', () => {
      expect(resolveReplyLanguage('en', 'es')).toBe('es');
    });

    it('mirrors the customer when setting is both', () => {
      expect(resolveReplyLanguage('es', 'both')).toBe('es');
      expect(resolveReplyLanguage('en', 'both')).toBe('en');
    });

    it('mirrors the customer when setting is undefined', () => {
      expect(resolveReplyLanguage('es')).toBe('es');
    });
  });

  describe('classifyKeyword', () => {
    it('recognizes STOP variants', () => {
      expect(classifyKeyword('STOP')).toBe('stop');
      expect(classifyKeyword('unsubscribe')).toBe('stop');
      expect(classifyKeyword('baja')).toBe('stop');
    });

    it('recognizes START and HELP', () => {
      expect(classifyKeyword('start')).toBe('start');
      expect(classifyKeyword('HELP')).toBe('help');
      expect(classifyKeyword('ayuda')).toBe('help');
    });

    it('returns null for ordinary messages', () => {
      expect(classifyKeyword('I need a plumber tomorrow')).toBeNull();
    });
  });

  describe('t (string bundles)', () => {
    it('returns Spanish strings for es', () => {
      expect(t('es').missedCallText('Mi Compañía')).toContain('Lamentamos');
    });

    it('returns English strings for en', () => {
      expect(t('en').missedCallText('My Co')).toContain('Sorry we missed');
    });

    it('builds a localized booking confirmation', () => {
      const msg = t('es').bookingConfirmed({
        name: 'Ana', service: 'Jardinería', date: 'lun, jun 22', time: '9:00 AM', company: 'Verde',
      });
      expect(msg).toContain('Ana');
      expect(msg).toContain('Verde');
    });
  });

  describe('Spanish opt-out keywords', () => {
    it.each(['ALTO', 'alto', 'Baja', 'PARAR', 'Cancelar', 'detener', 'No más', 'alto!'])('%s opts out', (word) => {
      expect(classifyKeyword(word)).toBe('stop');
    });

    it.each(['AYUDA', 'Ayúda', 'información'])('%s asks for help', (word) => {
      expect(classifyKeyword(word)).toBe('help');
    });

    it('keeps the English keywords working', () => {
      expect(classifyKeyword('STOP')).toBe('stop');
      expect(classifyKeyword('Unsubscribe')).toBe('stop');
      expect(classifyKeyword('HELP')).toBe('help');
      expect(classifyKeyword('START')).toBe('start');
    });

    it('only treats a whole-message keyword as a keyword', () => {
      expect(classifyKeyword('alto el fuego, necesito una cita')).toBeNull();
      expect(classifyKeyword('please help me book')).toBeNull();
    });

    it('knows which STOP words Twilio already confirms itself', () => {
      expect(isCarrierHandledStop('STOP')).toBe(true);
      expect(isCarrierHandledStop('cancel')).toBe(true);
      expect(isCarrierHandledStop('ALTO')).toBe(false);
      expect(isCarrierHandledStop('baja')).toBe(false);
    });

    it('answers a Spanish keyword in Spanish', () => {
      expect(keywordLanguage('ALTO')).toBe('es');
      expect(keywordLanguage('AYUDA')).toBe('es');
      expect(keywordLanguage('STOP')).toBeNull();
      expect(t('es').optOutConfirm).toContain('baja');
      expect(t('es').help).toContain('ALTO');
    });
  });

  describe('detectCustomerLanguage', () => {
    it('detects clear Spanish', () => {
      expect(detectCustomerLanguage('Hola, necesito una cita para mañana')).toBe('es');
    });

    it('detects a real English sentence', () => {
      expect(detectCustomerLanguage('I need someone to fix my sprinklers')).toBe('en');
    });

    it('refuses to guess from short or keyword texts', () => {
      expect(detectCustomerLanguage('ok')).toBeNull();
      expect(detectCustomerLanguage('7pm works')).toBeNull();
      expect(detectCustomerLanguage('STOP')).toBeNull();
      expect(detectCustomerLanguage('')).toBeNull();
    });
  });

  describe('rememberCustomerLanguage', () => {
    function supabaseReturning(result) {
      const calls = {};
      const q = {
        update: jest.fn((p) => { calls.update = p; return q; }),
        eq: jest.fn((c, v) => { calls.eq = [c, v]; return q; }),
        is: jest.fn((c, v) => { calls.is = [c, v]; return q; }),
        select: jest.fn(() => Promise.resolve(result)),
      };
      return { client: { from: jest.fn(() => q) }, calls };
    }

    it('saves only onto a customer with no language yet', async () => {
      const { client, calls } = supabaseReturning({ data: [{ id: 'c1' }], error: null });
      await expect(rememberCustomerLanguage(client, 'c1', 'es')).resolves.toBe(true);
      expect(calls.update).toEqual({ preferred_language: 'es' });
      expect(calls.eq).toEqual(['id', 'c1']);
      expect(calls.is).toEqual(['preferred_language', null]);
    });

    it('reports false when the customer already had a language (no row matched)', async () => {
      const { client } = supabaseReturning({ data: [], error: null });
      await expect(rememberCustomerLanguage(client, 'c1', 'es')).resolves.toBe(false);
    });

    it('ignores missing or unsupported languages without touching the database', async () => {
      const { client } = supabaseReturning({ data: [], error: null });
      await expect(rememberCustomerLanguage(client, 'c1', null)).resolves.toBe(false);
      await expect(rememberCustomerLanguage(client, 'c1', 'fr')).resolves.toBe(false);
      expect(client.from).not.toHaveBeenCalled();
    });

    it('never throws when the write fails', async () => {
      const { client } = supabaseReturning({ data: null, error: { message: 'column does not exist' } });
      jest.spyOn(console, 'error').mockImplementation(() => {});
      await expect(rememberCustomerLanguage(client, 'c1', 'es')).resolves.toBe(false);
      console.error.mockRestore();
    });
  });
});
