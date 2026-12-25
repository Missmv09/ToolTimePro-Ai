# Pre-Launch — open blockers, config tasks & QA status

**Internal.** This is the running list of what must be true before Task Iguana goes
live, plus the results of the manual QA pass. It is *not* customer-facing — end-user
help lives in `wiki/` (shown to users in the app at `/help`). For the routine ~10-minute release pass see
`docs/PRE_RELEASE_CHECKLIST.md`; automated coverage is in `docs/QA_TEST_CASES.md`.

_Last updated from the manual QA run on the sandbox (`sandbox--lively-yeot-c640cd.netlify.app`)._

---

## 🔴 Bugs / blockers found in QA

### 1. Stripe webhooks not wired — successful payments & subscriptions don't reflect in-app
**✅ RESOLVED on sandbox (verified end-to-end).** Root cause was the **trailing slash**:
the endpoint URLs in Stripe were registered without the trailing `/`, so with
`trailingSlash: true` every delivery got a **308 redirect** — which Stripe does not follow
— and died before the handler (or the signing-secret check) ever ran. The "100% error
rate" and "secret mismatch" theories were both downstream symptoms of this. Adding the
trailing slash to both endpoint URLs made `checkout.session.completed` return **200** and
the plan flip to Elite in-app. **Still TODO: set up the two LIVE endpoints the same way
(with trailing slashes) before launch — see config tasks below.**

**Impact:** high — the core of "accept online payments" and "sell plans." There are **two
separate** Stripe webhooks. The code paths are correct; this is Dashboard + env config.

**1a. Invoice payments →** invoice stays **unpaid** after a successful card payment
("Mark Paid" still shows, never moves to the Paid tab). Owner would reconcile every
payment by hand, and reminders could go to customers who already paid.
- Endpoint `/api/webhook/stripe-connect/`, secret `STRIPE_CONNECT_WEBHOOK_SECRET`.
- Event: `checkout.session.completed` (covers invoice payments *and* quote deposits).

**1b. Subscriptions / plans →** after a successful plan checkout ("You're subscribed —
Elite"), the app **stays on Free Trial** and never upgrades. Confirmed in TC-BILL-01.
- Endpoint `/api/webhook/stripe/`, secret `STRIPE_WEBHOOK_SECRET`.
- Events: `checkout.session.completed`, `customer.subscription.created`,
  `customer.subscription.updated`, `customer.subscription.deleted`.

**Fix (per environment — do both endpoints):**
1. Stripe Dashboard → Developers → Webhooks → add each endpoint:
   - Invoices: `…/api/webhook/stripe-connect/`
   - Billing:  `…/api/webhook/stripe/`
   - **Keep the trailing slash.** `next.config.js` sets `trailingSlash: true`, so the
     slashless URL answers with a 308 redirect, and Stripe does not follow redirects —
     every delivery fails as "other errors" and the endpoint is eventually disabled.
   - **Test host:** `https://sandbox--lively-yeot-c640cd.netlify.app`
   - **Live host:** `https://taskiguana.com`
2. Copy each endpoint's signing secret (`whsec_…`).
3. Set `STRIPE_CONNECT_WEBHOOK_SECRET` and `STRIPE_WEBHOOK_SECRET` in the Netlify env for
   that scope (sandbox branch / production) → redeploy.
4. Re-test: pay an invoice with `4242…` → flips to Paid; subscribe to a plan → plan
   upgrades. If not, the endpoint's recent deliveries show why (`Invalid signature` =
   secret mismatch; `Missing signature or secret` = env var not set; a 3xx = the URL is
   missing its trailing slash).


### 2. Quote approval gate not enforced before send — FIXED
**Impact:** medium — an employee/admin could send a quote (with pricing) to a customer
without owner review. The gap: the main quotes dashboard already routed plain workers to
"Submit for Approval", but the **smart-quote builder** set `status: 'sent'` and emailed
the customer with **no approval routing**, and nothing enforced the gate on the server.

**Fix (shipped):**
- **`src/lib/quote-approval.ts`** — one shared `canSendQuoteDirectly()` rule, now the single
  source of truth for the dashboard, the builder, and the server. Owners always send
  directly; admins/worker_admins do unless the `quotes` permission is toggled off or the
  company turns on required approval; plain workers never do; a designated approver always can.
- **Server gate in `/api/quote/save`** — the authoritative enforcement. If a caller who may
  not send directly tries to save a quote as `sent`, the route **downgrades it to
  `pending_approval`** and strips the sent stamps, then returns `pendingApproval: true`.
  This closes the hole "by role, not just the UI" — a hand-crafted request can't bypass it.
- **Smart-quote builder** — when the server holds a quote, it now **skips the customer
  send**, notifies the owner(s)/approver(s), and tells the user it's pending approval.
- **Dashboard** — refactored to the shared helper (behavior unchanged).

**Tests:** `quote-approval.test.ts` (helper matrix) and new `quote-save.test.js` cases
(worker `sent` → held; owner `sent` → sent; admin held only when approval required; drafts
never gated). Full suite green (1056).

**Residual (follow-up, not a blocker):** the dashboard's *own* "Send" button does a direct
client-side status update (RLS-permitted for company members) and is gated in the UI only.
A DB trigger/RLS policy blocking a non-approver from setting `status = 'sent'` would make
that path belt-and-suspenders too. The realistic hole (builder sending without review, no
server enforcement) is closed.

### 3. New-signup could land in the app without ever setting a password — FIXED
**Impact:** high (front door). On email confirmation, `/auth/callback` checks
`check-needs-password` and should route new users to `/auth/set-password`. That check
can fail transiently (cold auth function), and the old code **fell through straight into
the app** — leaving a brand-new user with a temp password they never set, locked out on
next login. Intermittent: it hit a tester's signup but not others'. The `set-password`
page had the same weakness (it trusted a client-side flag Supabase can drop).

**Fix:** both now **fail closed**. The callback retries the server check and only skips
set-password when a password is *positively* confirmed; on "needs password" or any
uncertainty it routes to `/auth/set-password`. The set-password page redirects away only
when the *server* confirms a password exists, and otherwise stays put.

**Immediate recovery for an already-stuck account:** "Forgot password" on the login page →
reset link → set a password.

---

## 🚦 Config / dashboard tasks before launch (no code)

- [x] **Stripe webhooks — LIVE** (blocker #1 for production). ✅ Done. Both live endpoints
      wired at `www.taskiguana.com` with **trailing slashes**:
      `adventurous-celebration` → `/api/webhook/stripe/` (billing, snapshot, 19 events) and a
      new snapshot destination → `/api/webhook/stripe-connect/` (invoices,
      `checkout.session.completed`). Each endpoint's live `whsec_…` is in the Netlify
      **Production** slot of `STRIPE_WEBHOOK_SECRET` / `STRIPE_CONNECT_WEBHOOK_SECRET`; the
      **Branch deploys** (+ other non-prod) slots keep the sandbox (charming-serenity /
      charming-oasis) secrets. The leftover V2 `sophisticated-finesse` endpoint is
      unused by the app. Verifies on the first real live payment.
- [x] **Stripe Connect branding — LIVE mode.** ✅ Done. Renamed to **Task Iguana** with
      brand colors in Settings → Connect → Branding, plus public business details.
- [x] **Email auth (SPF·DKIM·DMARC).** ✅ Done. Netlify DNS confirmed: Resend **DKIM**
      (`resend._domainkey`), **SPF** on `send.taskiguana.com` (`include:amazonses.com`) and
      root (`include:_spf.google.com`), and a **single** valid **DMARC**
      (`v=DMARC1; p=none; rua=…`) after removing an accidental duplicate (two `_dmarc`
      records = invalid). `from` = `no-reply@taskiguana.com` aligns to the DKIM domain, so
      no subdomain change needed. **Remaining:** young-domain *reputation* warm-up only —
      steady low volume, ask first users to mark "Not junk"/reply; verify ~9–10/10 on
      mail-tester.com. Not a config gap.

---

## ✅ Manual QA pass — results (sandbox)

| Check | Result |
|---|---|
| TC-AUTH-09 — 2FA SMS on untrusted-device login | ✅ Pass (fires on a fresh login, not at setup) |
| TC-INV-02 — Send invoice (email + SMS w/ pay link) | ✅ Pass (email delivered, in junk — see warm-up) |
| TC-INV-03 — Pay invoice with card | ✅ Pass (auto-marks Paid now that webhooks deliver — bug #1 fixed) |
| TC-INV-04 — Declined card | ✅ Pass (declined, invoice stayed unpaid) |
| TC-QUOTE-03 — Customer approves quote | ✅ Pass (moved to Accepted, owner notified) |
| TC-BILL-01 — Plan checkout | ✅ Pass (plan upgrades in-app — webhook 1b fixed via trailing slash) |
| TC-WORK-03 — Worker "On my way" SMS | ✅ Pass (customer received tracking-link SMS, job → in progress) |

**✅ Manual QA pass complete** — all P0 flows verified on the sandbox. Remaining work is
launch config (live Stripe webhooks with trailing slashes, Connect branding, email
warm-up) and the quote-approval-gate verification (blocker #2), none of which block the
manual pass.

**Prerequisite discovered:** the invoice **Pay Now** button only appears once the company
has **onboarded Stripe Connect** (`stripe_connect_onboarded = true`, Settings →
Integrations → Stripe Payments → Connect). Without it (and with no alternative methods
like Zelle/Venmo configured) the public invoice page shows no way to pay.

---

## 🗺️ Roadmap / feature follow-ups (not launch blockers)

These are being handled as feature work, not in the QA pass:

- **Post-payment flow** — receipt on payment, auto review request (delayed), rebook /
  "next steps" CTA. See `docs/AFTER_PAYMENT.md`.
- **Automatic quote follow-up** — sent quotes should schedule their own follow-up instead
  of the owner setting a date by hand (model on the existing Jenny *lead* follow-up).
- **Quote reminder cadence** — automated "following up on your quote" email/SMS nudges for
  outstanding quotes (leads and overdue invoices already have this; quotes don't).
- **Card-on-file → auto-charge** for recurring services (lawn/pool/pest, plans) — the
  biggest accounts-receivable lever for a solo operator.

---

## ⚠️ Gotcha: sandbox env-var changes need a SANDBOX BRANCH deploy
Netlify "Trigger deploy → Deploy site" rebuilds **production (`main`)**, not the sandbox.
The sandbox site (`sandbox--…netlify.app`) is a **branch deploy of `sandbox`**, so after
changing a secret for the sandbox you must deploy the **`sandbox` branch** (push a commit
to `sandbox`, or retry the latest `Branch Deploy: sandbox@…` in Netlify) — otherwise the
sandbox keeps running the old build with the old value. This is what delayed the billing
webhook fix: the new `STRIPE_WEBHOOK_SECRET` was only ever applied to production builds.

## ⚠️ Gotcha: per-context secrets need a value in the "Branch deploys" slot
**Root cause of the webhook 100% error rate.** Both `STRIPE_WEBHOOK_SECRET` and
`STRIPE_CONNECT_WEBHOOK_SECRET` in Netlify are set to **"Different value for each deploy
context."** That is correct — production uses the **live** signing secret and the sandbox
uses the **test** one — but the **Branch deploys** slot was left **empty**, so the sandbox
(a branch deploy) ran with **no webhook secret at all**. Stripe's events reached the
endpoints (`charming-serenity` → `/api/webhook/stripe`, `charming-oasis` →
`/api/webhook/stripe-connect`) but every delivery failed signature verification →
**100% error rate**, so plans never flipped and invoices never auto-marked Paid.

**Correct setup (per secret):** keep "Different value for each deploy context"; put the
**live** endpoint's `whsec_…` in **Production** and the **sandbox** endpoint's `whsec_…`
in **Branch deploys**. Map: `charming-serenity` secret → `STRIPE_WEBHOOK_SECRET` (Branch
deploys); `charming-oasis` secret → `STRIPE_CONNECT_WEBHOOK_SECRET` (Branch deploys). A
Stripe endpoint's signing secret is permanent — reveal and copy it, never delete/recreate
the endpoint. Then redeploy the `sandbox` branch.

**Note on endpoint names:** the live billing endpoint we chased earlier (`dynamic-radiance`,
0 deliveries) was in a *different* sandbox and was a red herring. The real listeners in the
app's sandbox are `charming-serenity` (billing) and `charming-oasis` (invoices).
