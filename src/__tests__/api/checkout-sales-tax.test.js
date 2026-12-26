/**
 * @jest-environment node
 */

const mockSessionCreate = jest.fn();
const mockProductsList = jest.fn();
const mockProductsUpdate = jest.fn();
const mockProductsCreate = jest.fn();
const mockPricesList = jest.fn();
const mockPricesCreate = jest.fn();

jest.mock('stripe', () =>
  jest.fn(() => ({
    checkout: { sessions: { create: mockSessionCreate } },
    products: { list: mockProductsList, update: mockProductsUpdate, create: mockProductsCreate },
    prices: { list: mockPricesList, create: mockPricesCreate },
  }))
);
jest.mock('@/lib/platform-admin', () => ({ verifyPlatformAdmin: jest.fn(async () => true) }));

process.env.STRIPE_SECRET_KEY = 'sk_test_fake';
process.env.NEXT_PUBLIC_STRIPE_PRICES = JSON.stringify({ pro: { monthly: 'price_pro_m' } });

const fs = require('fs');
const path = require('path');
const { GET } = require('@/app/api/checkout/route');
const { POST: setupProducts } = require('@/app/api/stripe/setup-products/route');
const { taxCodeFor } = require('@/lib/stripe-tax');
const { PRODUCTS } = require('../../../scripts/stripe-products');

const checkout = () => GET(new Request('http://localhost/api/checkout?tier=pro'));
const taxNotSetUp = new Error('You must have a valid head office address to enable automatic tax calculation in test mode.');

beforeEach(() => {
  jest.clearAllMocks();
  delete process.env.STRIPE_TAX_ENABLED;
  process.env.STRIPE_SECRET_KEY = 'sk_test_fake';
  mockSessionCreate.mockReset().mockResolvedValue({ url: 'https://checkout.stripe.com/x' });
  mockPricesList.mockResolvedValue({ data: [], has_more: false });
  mockPricesCreate.mockResolvedValue({ id: 'price_new' });
  mockProductsCreate.mockResolvedValue({ id: 'prod_new' });
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  jest.spyOn(console, 'error').mockImplementation(() => {});
});

describe('sales tax at checkout', () => {
  it.each([undefined, '', 'false', '1'])('stays off when STRIPE_TAX_ENABLED is %p', async (value) => {
    if (value !== undefined) process.env.STRIPE_TAX_ENABLED = value;
    expect((await checkout()).status).toBe(303);
    expect(mockSessionCreate).toHaveBeenCalledTimes(1);
    expect(mockSessionCreate.mock.calls[0][0]).not.toHaveProperty('automatic_tax');
  });

  it('asks Stripe to add tax when on, with the billing address it needs', async () => {
    process.env.STRIPE_TAX_ENABLED = 'true';
    expect((await checkout()).status).toBe(303);
    expect(mockSessionCreate.mock.calls[0][0]).toMatchObject({
      automatic_tax: { enabled: true },
      billing_address_collection: 'required',
    });
  });

  it('keeps a test checkout working when test tax settings are unfinished', async () => {
    process.env.STRIPE_TAX_ENABLED = 'true';
    mockSessionCreate.mockRejectedValueOnce(taxNotSetUp);
    expect((await checkout()).status).toBe(303);
    expect(mockSessionCreate).toHaveBeenCalledTimes(2);
    expect(mockSessionCreate.mock.calls[1][0]).not.toHaveProperty('automatic_tax');
  });

  it('never sells without tax on a live key once tax is on', async () => {
    process.env.STRIPE_TAX_ENABLED = 'true';
    process.env.STRIPE_SECRET_KEY = 'sk_live_fake';
    mockSessionCreate.mockRejectedValue(taxNotSetUp);
    expect((await checkout()).status).toBe(500);
    for (const [config] of mockSessionCreate.mock.calls) {
      expect(config).toHaveProperty('automatic_tax');
    }
  });

  it('is switched on for the sandbox branch only', () => {
    const toml = fs.readFileSync(path.join(process.cwd(), 'netlify.toml'), 'utf8');
    const sections = toml.split(/^(?=\[)/m).filter((s) => /^\s*STRIPE_TAX_ENABLED\s*=/m.test(s));
    expect(sections).toHaveLength(1);
    expect(sections[0]).toMatch(/^\[context\.sandbox\.environment\]/);
  });
});

describe('product tax categories', () => {
  const existing = { id: 'prod_pro', active: true, tax_code: 'txcd_10102000', metadata: { tooltime_id: 'pro' } };
  const post = () => setupProducts(new Request('http://localhost/api/stripe/setup-products', { method: 'POST' }));

  it('files plans and add-ons as business software and setup packages as optional setup', () => {
    for (const { id } of PRODUCTS) {
      const setup = id === 'assisted_onboarding' || id === 'white_glove';
      expect([id, taxCodeFor(id)]).toEqual([id, setup ? 'txcd_20120001' : 'txcd_10103001']);
    }
  });

  it('corrects an existing product only where tax is on', async () => {
    mockProductsList.mockResolvedValue({ data: [existing], has_more: false });

    await post();
    expect(mockProductsUpdate).not.toHaveBeenCalled();

    process.env.STRIPE_TAX_ENABLED = 'true';
    const body = await (await post()).json();
    expect(mockProductsUpdate).toHaveBeenCalledWith('prod_pro', { tax_code: 'txcd_10103001' });
    expect(body.tax_codes_updated).toEqual(['pro']);
  });
});
