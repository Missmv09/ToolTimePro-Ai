/**
 * Sales tax on what Task Iguana itself sells (plans, add-ons, setup packages).
 * Not to be confused with src/lib/sales-tax.ts, which is the tax a contractor
 * puts on their own quotes and invoices.
 *
 * California taxes online software from January 1, 2027 (SB 122). Stripe Tax
 * works out the rate and adds it on top of the price, but only where the
 * Stripe account has an active registration.
 *
 * OFF unless STRIPE_TAX_ENABLED is exactly "true". netlify.toml sets it for the
 * sandbox branch only. Do not turn it on for production until the business
 * holds a California seller's permit: tax may not be collected before then.
 *
 * CommonJS on purpose, so the Node scripts in scripts/ can share it.
 */

// Stripe's preset for this account is "Platform as a service", which Stripe
// leaves untaxed in California. Every product needs its own category.
const SAAS_BUSINESS = 'txcd_10103001'; // Software as a service, business use
const OPTIONAL_SETUP = 'txcd_20120001'; // SaaS implementation and setup, optional

const SETUP_PRODUCTS = ['assisted_onboarding', 'white_glove'];

/** Stripe tax category for one of our catalog ids (tooltime_id). */
function taxCodeFor(productId) {
  return SETUP_PRODUCTS.includes(productId) ? OPTIONAL_SETUP : SAAS_BUSINESS;
}

function stripeTaxEnabled() {
  return process.env.STRIPE_TAX_ENABLED === 'true';
}

function isTaxSetupError(err) {
  return /automatic[ _]tax|stripe tax|head office|origin address/i.test(String(err?.message || ''));
}

/**
 * Create a Checkout Session, with Stripe adding sales tax when it is on.
 *
 * If the Stripe account's tax settings are unfinished, Stripe rejects the whole
 * session. With a test key we retry without tax so the sandbox checkout keeps
 * working. With a live key the error stands: a sale that silently skips tax
 * would leave the business owing it.
 */
async function createCheckoutSession(stripe, config) {
  if (!stripeTaxEnabled()) return stripe.checkout.sessions.create(config);

  try {
    return await stripe.checkout.sessions.create({ ...config, automatic_tax: { enabled: true } });
  } catch (err) {
    const isTestKey = /^(sk|rk)_test_/.test(process.env.STRIPE_SECRET_KEY || '');
    if (!isTestKey || !isTaxSetupError(err)) throw err;
    console.warn('Stripe Tax is on but not set up in this test account, so checkout has no tax:', err.message);
    return stripe.checkout.sessions.create(config);
  }
}

module.exports = { taxCodeFor, stripeTaxEnabled, createCheckoutSession };
