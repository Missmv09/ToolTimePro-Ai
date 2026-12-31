# Lead follow-up sequence (draft for review)

**Who gets it:** website leads in `growth_leads` with `marketing_consent = true` and no unsubscribe. Leads who didn't tick the tips box get only the tool result they asked for, never this sequence.

**Stops when:** they start a trial (`status = 'converted'`), unsubscribe, or the email bounces.

**Personalized by:** `{first_name}` (falls back to "there") and `{trade}`, one of plumbing, electrical, HVAC, painting or other. Lines marked **[trade]** change per trade. There's a table at the end.

**Language:** send in the lead's `metadata.language` (`es` or `en`). Spanish versions should be written natively, not machine-translated. That's a follow-up task.

**Every email:** one link to start the free trial, the unsubscribe link already in `growth_leads.unsubscribe_token`, and a reply-to address that a person actually reads.

**Facts used** (checked against the code on Dec 28, 2026; re-check before sending):

| What | Value | Where it lives |
|---|---|---|
| Trial | 14 days, no credit card | `messages/en/marketing.json` |
| Starter / Pro / Elite | $49 (3 users) / $79 (15 users) / $129 (unlimited) | `src/lib/plan-features.ts` |
| Jobber | Connect $149/mo for 2-5 users, Grow $299/mo for 6-10 (billed annually) | `src/lib/competitor-data.ts` |
| Housecall Pro | Essentials $189/mo up to 5 users, MAX $329/mo up to 8 | `src/lib/competitor-data.ts` |

---

## Email 1 (day 0, about an hour after they sign up)

**Subject:** Your {tool_name} result, plus one thing we'd add
**Preview:** Most small shops find this out the expensive way.

Hi {first_name},

Your result from the {tool_name} is in the email we just sent. Keep it handy.

I'm the founder of Task Iguana. We built those tools because the rules for paying and classifying workers are where small crews lose money without seeing it coming: a late final paycheck, or a 1099 helper who should have been on payroll.

Over the next two weeks I'll send you four short emails. Each one covers a single thing that costs a {trade} shop time or money, and what to do about it. If any of it isn't useful, the unsubscribe link is at the bottom.

Reply with the biggest headache in your business right now. I read every reply.

— {founder_name}, Task Iguana

> **No tool behind the lead** (they came from a comparison or industry page): drop the first paragraph and open with "Thanks for reaching out about Task Iguana."

---

## Email 2 (day 2): the compliance cost

**Subject:** The paycheck mistake that can cost {trade_plural} 30 days of wages
**Preview:** A late last paycheck can cost up to 30 days of wages.

Hi {first_name},

Here are two ways a small {trade} business gets hit without breaking any obvious rule:

1. **The last paycheck goes out late.** In California, if you let someone go, their final wages are due that same day. If the delay is willful, every day late can add a full day's pay as a penalty, for up to 30 days.
2. **A helper is paid as a 1099 but works like an employee.** Under California's ABC test (AB5), you have to prove all three parts, or they count as an employee for back pay and taxes.

Task Iguana keeps your crew's time, final-pay deadlines and contractor paperwork in the same place you run jobs, with California's rules built in, so you can check before a paycheck goes out instead of after a letter arrives.

[See how compliance tracking works →]

> **Do not promise automatic break or overtime warnings** until the phase 2 compliance PR (break and overtime alerts) is live in production. Today the dashboard does not create those alerts. Once it does, this line can go back to "these show up as a warning in your dashboard".
>
> **Check before sending:** both examples are California law. For leads outside California, swap in the matching rule from `src/lib/state-compliance.ts`, or leave this email out.

---

## Email 3 (day 5): the price math

**Subject:** What a 6-person {trade} crew pays for job software
**Preview:** Same crew, three prices.

Hi {first_name},

Field service software is usually priced per user, so the bill grows every time you hire. Here's a 6-person crew on each option, using the published prices:

| | Monthly |
|---|---|
| Jobber Grow (6-10 users, billed annually) | $299 |
| Housecall Pro MAX (up to 8 users) | $329 |
| **Task Iguana Pro (up to 15 users)** | **$79** |

Scheduling, quotes, invoices, card payments and a mobile app for your crew are all in that $79.

[Compare the full side-by-side →] (link: /compare/jobber or /compare/housecall-pro)

> **Check before sending:** re-check competitor prices on the day. They change, and an out-of-date price in an email is hard to correct.

---

## Email 4 (day 9): Jenny

**Subject:** The quote you sent last Tuesday
**Preview:** Most jobs are lost to no follow-up, not to price.

Hi {first_name},

**[trade]** You send the quote and get busy on the next job. Three days later the customer has hired someone who called back.

Jenny, the assistant built into Task Iguana, follows up on open quotes and new leads for you, in the customer's language. She can write to a customer in Spanish while you read the conversation in English.

[Watch the 2-minute demo →] (link: /demo)

> **Check before sending:** confirm which Jenny features are in the free Lite tier and which need Jenny Pro ($49). Only promise Lite features without naming the price.

---

## Email 5 (day 14): the ask

**Subject:** Try it on next week's jobs
**Preview:** 14 days free, no card, cancel by doing nothing.

Hi {first_name},

This is my last email in this series.

If any of the last four sounded familiar, try Task Iguana on your real jobs for the next two weeks. Bring over your customers, send one quote, and put one crew on the app. It's free for 14 days, and we don't ask for a card.

[Start my free trial →]

If now isn't the time, reply "later" and I'll check back in a few months. Or just ignore this, and you won't get more emails from this series.

— {founder_name}

---

## [trade] lines

| Trade | {trade_plural} in email 2 | Email 4 opening |
|---|---|---|
| plumbing | plumbers | You quote a repipe on Monday… |
| electrical | electrical contractors | You quote a panel upgrade on Monday… |
| hvac | HVAC shops | You quote a system replacement on Monday… |
| painting | painting crews | You quote an exterior repaint on Monday… |
| other | small crews | (generic version above) |

## Building it: open questions

1. Nothing in the code sends a sequence today. It needs a scheduled job (in `netlify.toml`) that picks consented leads due for their next email and records each send in `growth_leads.metadata`.
2. Which address it comes from, and who reads the replies.
