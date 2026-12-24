// After Jenny books a job by text or phone, draft a quote for it from the
// company's own service price list, for the owner to review and send.
//
// Safety rules:
//   - the quote is ALWAYS saved as status 'draft'. Jenny never sends it; the
//     customer sees nothing until the owner taps Send on the Quotes page, which
//     goes through the existing send path and approval rules.
//   - price comes only from the company's own active `services` row. If the
//     booked service does not match exactly one priced service, nothing is
//     drafted rather than guessing a price.
//   - best effort: any failure is logged and never blocks the booking or the
//     customer's reply.

const DRAFT_VALID_DAYS = 30;

const { localizedField } = require('./languages');

function normalize(name) {
  return String(name || '')
    .toLowerCase()
    .replace(/[^a-z0-9áéíóúñü ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Pick the company service that the booked service name refers to.
 * Exact (case-insensitive) match first; otherwise a single service whose name
 * contains, or is contained in, the booked name. Ambiguous or no match → null.
 */
function matchService(services, bookedName) {
  const target = normalize(bookedName);
  if (!target) return null;
  const priced = (services || []).filter(
    (s) => s && s.name && s.default_price != null && Number.isFinite(Number(s.default_price)) && Number(s.default_price) > 0
  );

  const exact = priced.filter((s) => normalize(s.name) === target);
  if (exact.length === 1) return exact[0];
  if (exact.length > 1) return null;

  const partial = priced.filter((s) => {
    const n = normalize(s.name);
    return n && (target.includes(n) || n.includes(target));
  });
  return partial.length === 1 ? partial[0] : null;
}

function addDays(date, days) {
  const d = new Date(date.getTime() + days * 86400000);
  return d.toISOString().slice(0, 10);
}

/**
 * Draft a quote for a booking Jenny just made.
 *
 * @param {object} supabase - service-role client
 * @param {object} args
 * @param {string} args.companyId
 * @param {string} args.customerId   - from createBooking's result
 * @param {string} args.customerName
 * @param {string} args.serviceName  - what Jenny booked
 * @param {string} [args.scheduledDate]
 * @param {'sms'|'voice'} args.channel
 * @param {string} [args.operatorLanguage]
 * @param {Date}   [args.now]
 * @returns {Promise<{ drafted: boolean, quoteId?: string, total?: number, reason?: string }>}
 */
async function draftQuoteForBooking(supabase, args) {
  const { companyId, customerId, customerName, serviceName, scheduledDate, channel } = args;
  // The customer's language: the quote title and line item are what the
  // customer reads, so a Spanish customer gets the service's Spanish name.
  const lang = args.lang || 'en';
  const now = args.now || new Date();
  try {
    if (!companyId || !customerId || !serviceName) return { drafted: false, reason: 'missing_fields' };

    const { data: services, error: servicesError } = await supabase
      .from('services')
      .select('id, name, name_es, default_price, price_type')
      .eq('company_id', companyId)
      .eq('is_active', true);
    if (servicesError) {
      console.error('[jenny-draft-quote] could not load services:', servicesError.message);
      return { drafted: false, reason: 'services_error' };
    }

    const service = matchService(services, serviceName);
    if (!service) return { drafted: false, reason: 'no_price' };

    const price = Math.round(Number(service.default_price) * 100) / 100;
    const notFixed = service.price_type && service.price_type !== 'fixed';
    const via = channel === 'voice' ? 'a phone call' : 'a text conversation';
    const notes =
      `Drafted by Jenny from ${via}${scheduledDate ? ` for the ${scheduledDate} booking` : ''}, ` +
      `using your listed price for ${service.name}. Check the price, quantity and tax before you send it.` +
      (notFixed ? ` This service is priced per ${service.price_type === 'hourly' ? 'hour' : 'unit'}, so set the quantity.` : '');

    const { data: quote, error: quoteError } = await supabase
      .from('quotes')
      .insert({
        company_id: companyId,
        customer_id: customerId,
        title: localizedField(service, 'name', lang),
        subtotal: price,
        total: price,
        status: 'draft',
        valid_until: addDays(now, DRAFT_VALID_DAYS),
        notes,
      })
      .select('id')
      .single();
    if (quoteError || !quote) {
      console.error('[jenny-draft-quote] quote insert failed:', quoteError?.message);
      return { drafted: false, reason: 'insert_failed' };
    }

    const { error: itemError } = await supabase.from('quote_items').insert({
      quote_id: quote.id,
      service_id: service.id,
      description: localizedField(service, 'name', lang),
      quantity: 1,
      unit_price: price,
      total_price: price,
      sort_order: 0,
    });
    if (itemError) {
      // A draft with no line item would show $X with nothing under it; remove it.
      console.error('[jenny-draft-quote] item insert failed:', itemError.message);
      await supabase.from('quotes').delete().eq('id', quote.id);
      return { drafted: false, reason: 'insert_failed' };
    }

    const es = args.operatorLanguage === 'es';
    const total = `$${price.toFixed(2)}`;
    const { data: users } = await supabase.from('users').select('id').eq('company_id', companyId);
    if (users && users.length) {
      const { error: notifyError } = await supabase.from('notifications').insert(
        users.map((u) => ({
          company_id: companyId,
          user_id: u.id,
          type: 'booking_received',
          title: es ? 'Cotización lista para revisar' : 'Quote ready to review',
          message: es
            ? `Jenny preparó una cotización de ${total} para ${customerName || 'el cliente'} (${service.name}). Revísela y envíela desde Cotizaciones.`
            : `Jenny drafted a ${total} quote for ${customerName || 'the customer'} (${service.name}). Review it and tap Send on the Quotes page.`,
          link: '/dashboard/quotes',
        }))
      );
      if (notifyError) console.error('[jenny-draft-quote] notify failed:', notifyError.message);
    }

    return { drafted: true, quoteId: quote.id, total: price };
  } catch (err) {
    console.error('[jenny-draft-quote] failed:', err && err.message);
    return { drafted: false, reason: 'error' };
  }
}

module.exports = { draftQuoteForBooking, matchService, DRAFT_VALID_DAYS };
