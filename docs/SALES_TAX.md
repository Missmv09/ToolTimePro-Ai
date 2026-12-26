# Sales tax at checkout

California taxes online software from January 1, 2027 (Senate Bill 122). Stripe Tax can add the
right local rate on top of a plan's price at checkout. The code is in `src/lib/stripe-tax.js`.

It is **off** unless `STRIPE_TAX_ENABLED` is `true`. `netlify.toml` sets that for the sandbox
branch only, so the live checkout is unchanged even when this code is on `main`.

## Sandbox (Stripe test mode)

1. Stripe, test mode, **Tax settings**: fill in the head office address.
2. **Tax, Locations**: add California. This is a test entry and registers nothing with the state.
3. Sign in to the sandbox as a platform admin and `POST /api/stripe/setup-products/` to give each
   product its tax category. Or set the category on each product by hand.
4. Open a checkout with a California address. A tax line should show under the price.

Until steps 1 to 3 are done, the sandbox checkout still works, without tax.

## Live

Not before the business holds a California seller's permit. Then: add the permit under
**Tax, Locations** in live Stripe, correct the product categories, set `STRIPE_TAX_ENABLED` to
`true` for production in Netlify, and redeploy. With a live key there is no fallback: if the tax
settings are unfinished, checkout stops with an error rather than selling without tax.

Whether each product is taxable is for a tax professional to confirm. The categories here
(software for the plans and add-ons, optional setup for the two onboarding packages) are the
closest match in Stripe's list, not a ruling.
