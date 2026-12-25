# Pre-Beta QA Checklist

Run this on the **sandbox** (`https://sandbox--lively-yeot-c640cd.netlify.app`) as a
contractor account before inviting beta users. It covers the new work from the
autopilot/price-book/rebrand stretch plus a regression of the money paths betas
depend on. Automated coverage: 1,371 unit tests + the authenticated Cypress e2e
suite gate every promotion; this is the human click-through that automation can't
fully stand in for.

Mark each: ✅ pass / ❌ fail (note what you saw).

## New features

- [ ] **Autopilot briefing** (`/dashboard`): dark card at top reads "Jenny handled N
  things for you today," greeting matches your local time, the **$ collected · $ booked**
  line shows, and the amber "needs you" box lists pending items.
- [ ] **Price book** (`/dashboard/price-book`): empty state → **Load starter list** adds
  items → edit a price (pencil) persists → **+ Add from price book** appears in a quote
  and drops the item in with its price.
- [ ] **Quote approval gate**: with "require approval" on, a non-owner sending a quote
  lands it in **Pending Approval** (customer is NOT emailed); owner **Approve & Send**
  releases it.

## Brand / visual (just look — no "AI," no "she," 4 trades featured)

- [ ] Home hero: "Meet Jenny, your business partner. You just do the jobs."
- [ ] `/jenny`, `/pricing`, `/compare`, `/industries` — consistent voice; `/industries`
  leads with Plumbing/Electrical/HVAC/Painting with the full list still reachable.
- [ ] Spanish toggle on the home hero reads "Conoce a Jenny, tu socia de negocio."

## Core regression (the money paths)

- [ ] **Signup → onboarding** completes (fresh your own address with `+test1`, `+test2`… before the @).
- [ ] **2FA login** text arrives.
- [ ] **Quote** → send to a customer (email + SMS received).
- [ ] **Invoice** → pay with `4242 4242 4242 4242` → invoice auto-marks **Paid**.
- [ ] **Subscribe** to a plan (test card) → plan upgrades in-app; Stripe billing webhook
  shows a **200** delivery.
- [ ] **Worker "On my way"** / a Jenny booking text → the customer message identifies
  Jenny as an **automated assistant** (disclosure present).

## Sign-off

- [ ] All of the above pass on sandbox → safe to promote the held page-polish batch to
  production and begin beta outreach.
