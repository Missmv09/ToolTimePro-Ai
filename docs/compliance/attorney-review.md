# Compliance content: items for employment attorney review

Prepared 2026-12-31 with the compliance fixes in PRs #804 (legal figures), #806 (break and
overtime alerts) and #805 (access and security).

Task Iguana shows legal figures and rules to contractors in five places: the Shield
dashboard pages, the workforce compliance-rules page, the free tools under `/tools`,
the static `tooltimepro/hr-compliance.html` page, and the AI compliance helper (which
reads `src/lib/compliance-knowledge.js`). The structured rules live in
`src/lib/state-compliance.ts`.

The figures below were checked against secondary sources (law-firm and payroll-provider
alerts, agency press releases) on 2026-12-31, not against the statutes themselves. A
licensed California employment attorney should confirm them before the compliance
features are marketed as "full" compliance. Items in section A were changed in this PR;
items in section B were left as-is because we could not confirm them.

## A. Changed in this PR: please confirm

### California
1. Minimum wage $16.90 (2026) and $17.40 from 2027-01-01. The app now switches on the
   effective date in the company's time zone.
2. City rates from 2026-07-01: San Francisco $19.61, Los Angeles (city) $18.42, Berkeley
   $19.61, Emeryville $20.34, Santa Monica $18.47, Fremont $18.05; San Jose $18.45 (2026),
   $19.00 from 2027-01-01; Oakland $17.34; San Diego $17.75 (sources disagreed; we used the
   2026 figure). Long Beach and Sacramento have no general city minimum, so the state rate
   applies. Hotel rates: Long Beach $26.50, Santa Monica $25.00.
3. Exempt salary minimum $70,304 (2026) and $72,384 (2027).
4. Final pay: a layoff or the end of a project is a discharge, so pay is due immediately
   (Labor Code 201). We removed a "seasonal / job completion: 72 hours" row. Industry
   exceptions listed: film/TV next payday (201.5), oil drilling 24 hours (201.7), seasonal
   food processing 72 hours (201).
5. Quit without notice: 72 calendar hours (Labor Code 202). We removed logic that pushed
   the deadline to Monday when it fell on a weekend.
6. Waiting-time penalty calculator (Labor Code 203):
   - Salaried daily rate is now annual salary / 260 workdays (was / 365). Please confirm
     this is a reasonable estimate under Mamika v. Barca, or tell us the method you prefer.
   - Hourly daily rate now includes the daily overtime the worker usually works (1.5x after
     8 hours, 2x after 12). Please confirm.
   - Part days count as a full day.
   - Wording now says the penalty applies when the failure to pay is willful, and that it
     runs until paid or until a lawsuit is filed, up to 30 days.
7. Meal and rest premiums: one hour of pay at the regular rate of compensation, at most one
   meal premium and one rest premium per workday (Labor Code 226.7; Ferra v. Loews).
8. Willful misclassification (Labor Code 226.8): $5,000–$15,000 per violation, $10,000–
   $25,000 for a pattern. The old text said $5,000–$25,000.
9. Construction classification: added Labor Code 2750.5 (unlicensed person doing licensed
   work is presumed an employee), 2781 (licensed subcontractor judged under Borello if every
   condition is met) and 2776 (business-to-business). Shown as a notice on the free
   classification tool and in the AI helper's data. Please review the wording.
10. CSLB license threshold: $1,000 (labor plus materials), or any job that needs a permit,
    or when the unlicensed person employs anyone (B&P 7048 as amended in 2025). All licensees
    must carry workers' comp by 2028-01-01.
11. Headcount thresholds on the HR page: FEHA and CFRA at 5+ employees (was 15+ and 25+);
    CalSavers at 1+ (was 5+); lactation break and space for all employers (was 50+).
12. Wage notice template (Labor Code 2810.5): added the paid sick leave section and the
    emergency or disaster declaration section; rewrote the meal, rest and final-pay rights
    lines. Please review the whole template against the current DLSE form.
13. PAGA: described the 2024 reform (lower penalties for cured or isolated violations, caps
    of 15% or 30% if the employer took reasonable steps).
14. Heat illness: outdoor rule (§3395) shade at 80°F and high-heat procedures at 95°F;
    indoor rule (§3396) at 82°F.
15. Classification email wording: a contractor result now says "may qualify" instead of
    "likely".

### Federal
16. 1099-NEC threshold $2,000 for payments made in 2026 (was $600), indexed from 2027.
17. FLSA exempt salary $684/week ($35,568/year).
18. OSHA maximums: serious $16,550; willful or repeat $165,514 (2025 amounts).
19. I-9 penalties: paperwork $288–$2,861; knowing hire $716–$5,724 (first offense).
20. OSHA 300 log at 11+ employees (was 10+).

### Other states
21. Florida: $15.00 from 2026-09-30, tipped $11.98. Unlicensed contracting is a felony only
    on a repeat offense or during a declared emergency (F.S. 489.127). Private construction
    prompt payment is F.S. 715.12 and the lien law; F.S. 218.70 covers local government
    work only. Construction employers need workers' comp at 1+ employee.
22. New York: $16.00 upstate, $17.00 in NYC, Long Island and Westchester (2026). Construction
    classification cites the Construction Industry Fair Play Act (§861-c, §861-d). Sick leave
    tiers 0–4 / 5–99 / 100+. The annual wage notice was repealed in 2015; notice is at hire
    and before pay changes.
23. Illinois: late final pay 5% per month (820 ILCS 115/14), was 2%. Chicago $17.05 (4+
    employees) and Cook County $15.40 from 2026-07-01. Plumbing is licensed by IDPH.
24. Texas: local wage preemption cited to Labor Code §62.0515; misclassification penalty of
    $200 per individual applies to government contractors only (§214.008).

## B. Not changed: please advise

1. New York tipped minimum wage ($11.00 in the data). Not confirmed for 2026.
2. New York 2027 increase: reported as proposed but not law. The app keeps $16.00 / $17.00.
3. Whether the free tools should say more clearly that they cover California only.
4. Whether the 260-workday method should be configurable (6-day crews).
5. Texas, Florida, New York and Illinois final-pay and break rules in `state-compliance.ts`
   were not reviewed line by line.
6. Spanish translations of the legal text (tools and HR page) were updated for the changed
   items only. A native-speaking reviewer should check the legal terms.
7. The AI helper's instructions (no definitive legal conclusions, no silent default to
   California) are being changed in the separate phase 3 PR.

## C. Break and overtime alert rules (phase 2, PR #806): please confirm

When a worker clocks out, the app checks the shift and raises an alert on the
owner's dashboard. These are the rules it applies. Each is a judgment call where
the statute or regulations leave room.

1. A workday is the company-local calendar date of clock-in. A shift that crosses
   midnight counts entirely to the day it started.
2. The workweek starts on Sunday for every company. There is no per-company setting.
3. A "meal" break shorter than 30 minutes is treated as paid time and does not satisfy
   the meal period requirement.
4. A gap of 30 minutes or more off the clock between two shifts on the same day counts
   as a meal period.
5. A rest break counts only if it lasts a full 10 minutes. The app does not check
   whether the rest break fell near the middle of the work period.
6. Meal waivers are accepted as recorded. The app does not check that a written
   mutual-consent agreement exists. (First meal: shifts of 6 hours or less. Second meal:
   12 hours or less, and only if the first was not waived.)
7. For shifts over 14 hours, the number of rest breaks owed is extended at one per extra
   4 hours.
8. If a worker reports at clock-out that they missed a meal or rest break, the app
   records a violation even when the time records look compliant, as long as that break
   was required that day.
9. At most one meal premium and one rest premium per workday (Labor Code 226.7).
10. Overtime: California daily (1.5x after 8 hours, 2x after 12), weekly (1.5x after 40)
    and 7th consecutive workday rules. Other states: federal weekly overtime after 40
    only. With no state set, federal rules only.
11. Meal and rest rules are applied for California only, not Illinois or New York.
12. Shifts left open more than 16 hours are flagged for the owner to correct.

## Where each figure lives

| Content | File |
|---|---|
| Structured state rules and minimum wages | `src/lib/state-compliance.ts` |
| AI helper reference data | `src/lib/compliance-knowledge.js` |
| Calculator math | `src/lib/compliance-calc.ts` |
| Tool result emails | `src/lib/growth-tool-results.ts` |
| Free tool text (English / Spanish) | `messages/en/tools.json`, `messages/es/tools.json` |
| Static HR page | `tooltimepro/hr-compliance.html` |
| Wage notice template | `public/templates/wage-theft-notice.html` |

Minimum wages change on January 1 and July 1. Re-check section A items 1, 2 and 22–23
before each of those dates.
