// The saved language of a known caller/texter, looked up by phone number.
//
// Jenny's missed-call text-back and instant lead replies go to a phone number,
// not a customer record. When that number belongs to a customer who has a
// language on file, answer in it; otherwise the caller keeps whatever
// language Jenny would have used (company setting / detected from the text).

const { normalizeLanguage } = require('./languages');

/**
 * @param {import('@supabase/supabase-js').SupabaseClient} supabase
 * @param {string} companyId
 * @param {string} phone  any format; the last 10 digits are matched
 * @returns {Promise<string | null>} 'en' | 'es' | null when unknown
 */
async function knownCustomerLanguage(supabase, companyId, phone) {
  const digits = String(phone || '').replace(/\D/g, '').slice(-10);
  if (!supabase || !companyId || digits.length < 7) return null;
  try {
    const { data, error } = await supabase
      .from('customers')
      .select('preferred_language')
      .eq('company_id', companyId)
      .ilike('phone', `%${digits}%`)
      .not('preferred_language', 'is', null)
      .limit(1)
      .maybeSingle();
    if (error) return null;
    return normalizeLanguage(data && data.preferred_language);
  } catch {
    // Never let a lookup break a call or a reply.
    return null;
  }
}

module.exports = { knownCustomerLanguage };
