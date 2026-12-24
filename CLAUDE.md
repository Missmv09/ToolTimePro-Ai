# CLAUDE.md — Task Iguana Development Guidelines

## Project Overview
Task Iguana is a field service management SaaS for contractors (landscaping, plumbing, HVAC, etc.). Built with Next.js 14, TypeScript, React, Supabase, deployed on Netlify.

## Quality Gates — MUST FOLLOW

### Before Every Commit
1. **Run `npm run build`** — catches TypeScript errors that `npm test` misses
2. **Run `npm test`** — all 382+ tests must pass
3. **Run `npm run lint`** — no new lint errors

### Code Standards
- **Use `.js` for API routes** that use complex SDK types (Stripe, external APIs) to avoid TypeScript inference issues
- **Use `.tsx` for React components** with proper type annotations
- **Never commit `.env` files** — all secrets go in Netlify env vars
- **Test locally before pushing** — the CI checks lint + test + build

### Architecture Rules
- **Supabase** is the database — all queries go through `@/lib/supabase`
- **Stripe prices** use `NEXT_PUBLIC_STRIPE_PRICES` JSON env var parsed by `@/lib/stripe-prices.js` — never hardcode price IDs
- **Auth** is via Supabase Auth (client-side localStorage + cookie refresh in `src/proxy.ts`)
- **Cron schedules** go in `netlify.toml` ONLY — never duplicate in function file config exports
- **Static marketing site** lives in `tooltimepro/` — separate from the Next.js app
- **Customer language** — anything sent to or shown to a customer (emails, texts, quote/invoice pages, portal) goes out in `resolveCustomerLanguage(customer, company)` from `@/lib/languages` (customer → company → `en`). Words live in `messages/<lang>/customer-*.json` (server, via `@/lib/customer-i18n`) or `misc`/`portal` (pages); dates and money go through `formatDate`/`formatMoney`/`formatTime`, never a hardcoded `'en-US'`. The language list is `LANGUAGES` in `src/lib/languages.js` — adding one also needs its message files and a migration widening the `*_preferred_language_check` constraints (`customer-language.test.js` fails until all three agree). `customers.preferred_language` NULL means "not chosen" — Jenny fills it from texts; never default it to `'en'` in code that creates customers

### Pricing & Products
When adding new products or add-ons:
1. Add to `src/lib/stripe-prices.js` schema comment
2. Add to `scripts/setup-stripe-products.js` PRODUCTS array
3. Add to `src/app/api/stripe/setup-products/route.js` PRODUCTS array
4. Add to `src/app/pricing/page.jsx` UI
5. Add to `src/app/page.tsx` features/demoCards/pricingPlans
6. Add to `tooltimepro/index.html` features + pricing sections
7. Add to `netlify/functions/checkout.js` if needed

### Current Product Catalog (keep in sync)
**Plans:** Starter ($49), Pro ($79), Elite ($129), Booking Only ($15), Invoicing Only ($15)
**Jenny AI:** Lite (free/included), Pro ($49), Exec Admin ($79)
**Add-ons:** Website Builder ($25), Compliance Autopilot ($29), Extra Page ($10), QuickBooks Sync ($12), Customer Portal Pro ($24), Extra Worker ($7/user)
**Setup:** Assisted Onboarding ($199), White Glove ($499)

### Branch & PR Workflow
- Always develop on feature branches (`claude/feature-name-xxxxx`)
- Push with `git push -u origin <branch-name>`
- Merge main into your branch before creating PR if branch is behind
- Check CI passes before requesting merge
- **Target `sandbox`, not `main`.** The authenticated Cypress suite only runs on push to `sandbox`, because that is the only deploy with isolated Supabase/Stripe credentials (docs/SANDBOX.md). A branch merged straight into `main` reaches production without ever having been through it, so `promotion-guard.yml` fails PRs into `main` whose head is not `sandbox`. Once sandbox is green, `promote-sandbox.yml` opens the `sandbox -> main` PR for you
- The `hotfix` label bypasses that gate for emergencies, with a warning — it means the authenticated suite has not run, so verify on the sandbox after back-sync

### Common Pitfalls to Avoid
- Don't define cron schedules in both `netlify.toml` AND function config exports
- Don't use TypeScript for Stripe API routes (circular type inference fails the build)
- Don't forget to update BOTH `tooltimepro/index.html` AND `src/app/page.tsx` when adding features
- Don't push without verifying `npm run build` succeeds
- Always add `customer_portal_pro` when listing add-ons (it's new and easy to forget)
- When adding a Jenny autonomous action, update all four places or it silently never runs: the `action_type` CHECK on `jenny_action_log` AND `jenny_action_configs` (see migration 051), `JennyActionType`, and `CONFIGURABLE_ACTION_TYPES`. The dispatcher iterates over enabled config rows, so a type the constraint rejects is dead code
- Put every schema change in `supabase/migrations/` (idempotent, timestamped). `migrate.yml` applies that folder to production when it reaches `main`; `database/migrations/` is applied by nobody, and production once went months without columns the payment code needed because of it. The sandbox has no such job: run the same file in its SQL editor. Never write `CREATE POLICY IF NOT EXISTS` (not valid Postgres), and never write a policy `USING (true)` for "service access" — the service role skips RLS, so that rule only opens the table to everyone else
- Register Stripe webhook URLs WITH the trailing slash (`/api/webhook/stripe/`, `/api/webhook/stripe-connect/`). `trailingSlash: true` in `next.config.js` 308-redirects the slashless URL and Stripe does not follow redirects, so every delivery fails as "other errors"
- Never write `await supabase.from(...).insert(...)` without checking `error` — supabase-js resolves with `{ error }` instead of throwing, so constraint violations vanish silently. Tests mock Supabase and will not catch it
- Never write an E2E assertion that cannot fail. TC-WORK-04 stayed red for five CI rounds because the three assertions around it passed while the app was completely broken: `cy.location('pathname').should('include', '/worker')` is satisfied by `/worker/login`, `cy.get('body').should('be.visible')` is satisfied by an EMPTY body, and "no 24-hour times in the page text" is satisfied by a page with no text at all. A signed-out suite looked 2/3 green, so every round chased the one test that needed a real button instead of the login that had already failed. When one test is stubbornly red in an otherwise-green suite, suspect its neighbours first — assert the state you actually require (a specific path, a real control, `not.include` the login route), and give `cy.session` a `validate` so a cached session that no longer logs in is re-created rather than trusted
- Make the failure name its own cause before fixing anything. `cy.contains()` reports only what it could NOT find, which is why four rounds of inference went into a missing button; asserting by hand and printing what WAS on screen (every button label plus the page text) identified the real error — "Couldn't load your account / Auth session missing!" — on the first run that had it. Upload `cypress/screenshots` on failure too: an authenticated spec tests a DEPLOYED environment, so the failure cannot be reproduced from the checkout afterwards

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
