# Daily Autopilot Briefing — Build Spec (Phase 1)

_Internal build spec. The first real step toward the "autonomous operator" vision
(see the strategy doc). The point: we are **surfacing** autonomy we already run, not
building new autonomy._

## Why this is the leapfrog, not a feature
Jenny already runs ~13 autonomous actions on a cron and logs every one to
`jenny_action_log`. The work is real but **invisible** — it only surfaces in a weekly
email. Our own code says it best (`src/lib/jenny-digest.ts`):

> "The work is real but invisible... so the product feels like a calendar with a chatbot bolted on."

That's the whole problem. Competitors ship point AI features; **we already run the full
autonomous loop** — we just don't show it, so the visible product looks like everyone
else's. Making the daily "what Jenny did" the **home screen** turns "a calendar with a
chatbot" into "the AI that runs your business." No incumbent ships that as their soul.
It's the fastest path from parity-looking to a category ahead — because it's mostly
surfacing existing data.

## What we already have (reuse, do not rebuild)
- **`jenny_action_log`** (migration 016, widened 051): `action_type`, `status`
  (`executed` / `pending` / `skipped` / `failed`), `created_at`, `company_id`, `title`,
  `target_name`.
- **`src/lib/jenny-digest.ts` → `buildWeeklyDigest(rows, start, end)`** — a **pure,
  unit-tested** aggregator that already groups actions into the four things an owner
  cares about: **Money**, **Jobs & Crew**, **Leads & Reviews**, **Compliance** — with
  `totalCompleted`, `totalAwaiting`, per-category counts and sample titles. `executed` =
  done for you; `pending` = waiting on you; `skipped`/`failed` excluded.
- Weekly digest **delivery + cron** (migration 052 + its API route).

## What we're building (Phase 1 — surface it)
Make the dashboard home a **Daily Autopilot Briefing**: *"Here's what your business did
itself today — and the few things that need you."*

1. **Generalize the aggregator.** Extend `buildWeeklyDigest` into `buildBriefing(rows,
   start, end)` (same category logic), or add a thin `buildDailyBriefing`. The weekly
   email keeps calling the same core. Pure function — add tests for the daily window.
2. **Briefing data source** — `GET /api/jenny/briefing` (or a `useAutopilotBriefing()`
   hook): fetch **today's** `jenny_action_log` rows for the company, **plus all open
   `pending` rows regardless of date** (a "needs you" item must not expire at midnight),
   then run `buildBriefing`.
3. **The briefing component** (top of `/dashboard`):
   - **Headline** — time-aware: *"Good evening — Jenny handled 11 things for you today."*
   - **Needs you (triage, at the very top)** — the `pending` actions as a short list:
     the 1-3 calls only the owner can make (a quote over the auto-approve limit, a
     reschedule request). Each links straight to the thing. This is the "2 things need
     you" from the vision.
   - **What ran, by category** — Money / Jobs & Crew / Leads & Reviews / Compliance,
     each a count + a few real titles, collapsible.
   - **Empty state** — never "Jenny did 0 things." Show the last 24-48h, or "Jenny's on
     watch — nothing needed you today."
4. **Make it the landing** — `/dashboard` leads with the briefing; the existing metrics
   move below it or behind a tab.

## Make it visceral (the part that actually wins)
Counts are table stakes. The magic is **dollars** and **"while you were out."**
- **Dollar impact** — *"collected $340 overdue," "booked $4,200 of work."* This needs an
  **`amount`** column on `jenny_action_log` (today it only has `title` / `target_name`).
  Small migration (057) + populate `amount` where the action knows it (invoice collected,
  quote/job booked). Ship Phase 1 on titles if needed; the dollar roll-up is **Phase 1.5**
  and it's what makes the screen land.
- **"While you were out" framing** + the time-aware greeting.
- **One-tap on "needs you"** — approve / handle inline, so the briefing is also the
  fastest way to clear the day.

## Non-goals (Phase 1)
Undo-any-action, full per-action audit view, push/morning notification, voice briefing,
cross-day trends. All later.

## Open decisions
1. **Replace the current `/dashboard` home, or add the briefing as a prominent top card
   above it?** _Rec: lead with the briefing, keep the metrics below._
2. **Add the `amount` column now (migration 057) so dollars land in Phase 1**, or defer to
   1.5? _Rec: add it now — the dollars are the whole emotional payload, and it's a small
   migration._
3. **"Needs you" window** — confirm pending actions never auto-expire at midnight. _Rec:
   show all open pending, newest first._
4. **Cadence** — render fresh on each visit (rec), with an optional morning push later.

## Rough effort — Phase 1
Generalize aggregator + tests (S) · briefing API/hook (S) · dashboard briefing component
(M) · `amount` column migration + populate (S-M) · make it the landing (S). ≈ a few
focused days for the surfacing MVP; dollars add the small migration.

## Why this ships "light years ahead"
It is not new autonomy — the engine is already running. It is making the invisible
visible as the product's soul. No competitor ships *"your business ran itself today"* as
the home screen, and we can, this quarter, because the hard part is already built.
