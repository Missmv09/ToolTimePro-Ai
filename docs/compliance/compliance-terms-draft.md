# Compliance Features Terms: draft for attorney review

Prepared 2026-12-31. Task Iguana is software for trades contractors (plumbing, electrical,
HVAC, painting and others) that includes employment compliance features. This document
asks an employment attorney to review and finalize the terms customers accept before using
those features.

Related: `docs/compliance/attorney-review.md` lists the legal figures and rules the app uses.

## How customers accept these terms

- The first time an owner or admin opens any compliance screen, the app shows the terms
  below with a checkbox and an "Accept and continue" button. The compliance screens do not
  open until they accept.
- The server records the person, company, role, terms version, time, IP address and
  browser. Records are never edited or deleted by the app.
- When the terms change, the version changes and every owner and admin must accept again.
- Workers and team-member admins cannot open compliance screens, so they are not asked.
- The text is in `src/lib/compliance-terms.ts`. A test keeps this document identical to it.

## Decisions already made by the owner

1. **Liability cap:** 12 months of fees paid for the compliance features.
2. **Indemnity:** included in a narrow form. It covers third-party claims (for example, a
   former worker or an agency) that arise from the customer's own employment, pay or
   classification decisions or the data they entered. It excludes Task Iguana's gross
   negligence or willful misconduct.
3. **AI disclosure:** general language that covers Jenny wherever the customer operates,
   plus a statement that customers are responsible for any employer-side AI notices their
   laws require. Every Jenny compliance answer is labeled "AI-generated answer, not
   reviewed by a person".
4. **Clickwrap:** customers must click to accept, as described above.

## Draft terms (as shown in the app)

**Compliance Features Terms** (version `2026-12-31-draft`)

These terms apply to Shield Iguana, Compliance Autopilot, the HR Toolkit, Workforce tools, break and overtime alerts, compliance templates, the free compliance tools and Jenny's compliance and HR answers (together, the "Compliance Features"). They add to the Task Iguana Terms of Service.

**1. What the Compliance Features are.**

The Compliance Features provide general information about employment and labor rules and help you organize your records. They are tools that support your decisions. They do not make decisions for you.

**2. Not legal advice.**

Task Iguana is not a law firm and does not provide legal advice. Using the Compliance Features does not create an attorney-client relationship. Nothing in the Compliance Features is a substitute for advice from a licensed attorney about your specific situation.

**3. Rules depend on your situation.**

Which laws apply to your business depends on facts Task Iguana may not know, including where your employees work (state, county and city), how many employees you have, your industry or trade, any collective bargaining agreement, how your workers are engaged, and the dates involved.

Task Iguana currently covers selected rules for California, Florida, Illinois, New York and Texas. Rules for other states, and local rules not shown in the app, may not be reflected.

**4. Accuracy and updates.**

We work to keep the rules and figures in the Compliance Features current and review them periodically. Laws change, often on January 1 and July 1. We cannot guarantee that every rule, rate, deadline or penalty shown is complete, current or correct for your business at every moment. You are responsible for confirming the requirements that apply to you before acting on them.

**5. Alerts and calculations.**

Alerts (such as possible missed meal or rest breaks, overtime, expiring licenses or insurance, and classification flags) are based on the information entered into Task Iguana. Calculations (such as waiting-time penalty estimates) are estimates. An alert is not a finding that a violation occurred, and the absence of an alert is not a guarantee that none occurred. Results depend on complete and accurate time records and company settings, including state, city and time zone.

**6. AI-generated answers.**

Jenny is an AI assistant. Her answers are generated automatically by artificial intelligence and are not reviewed by a person before you see them. They can be incomplete, out of date or wrong, even when they cite a law. Do not use a Jenny answer as the only basis for a decision about hiring, pay, scheduling, discipline, classification or termination of any worker. Check any rule, figure or deadline against the official source or with an attorney.

If you use AI tools, including Jenny, in making decisions about your workers, you are responsible for any notices, disclosures or other steps that the laws where you operate require of employers who use them.

**7. Your responsibilities.**

You remain solely responsible for complying with all employment, wage and hour, tax, licensing and worker classification laws that apply to you; for paying your workers correctly and on time; for keeping required records and giving required notices; and for the accuracy of the information you enter into Task Iguana.

**8. No guarantee of outcome.**

Task Iguana does not guarantee that using the Compliance Features will prevent claims, audits, penalties, lawsuits or other liability.

**9. Templates and documents.**

Templates such as wage notices, contractor agreements and checklists are starting points. Review them with an attorney before use and adapt them to your business.

**10. Limitation of liability.**

To the extent permitted by law, Task Iguana is not liable for wages, penalties, premiums, damages, taxes, fines, attorney fees or other amounts arising from your employment or classification decisions, including decisions made with the help of the Compliance Features. Task Iguana's total liability relating to the Compliance Features is limited to the fees you paid for them in the 12 months before the event giving rise to the claim.

**11. Indemnity.**

You agree to defend and indemnify Task Iguana against third-party claims, including claims by your current or former workers or by government agencies, to the extent they arise from your employment, pay or classification decisions or from information you entered into Task Iguana. This does not apply to claims caused by Task Iguana's gross negligence or willful misconduct.

Checkbox: "I have read and agree to the Compliance Features Terms on behalf of my company."

## Questions for the attorney

1. Are sections 10 (limitation of liability) and 11 (indemnity) enforceable as written for
   small business customers in California, and in the other covered states?
2. Is the narrow indemnity reasonable, or likely to put off small contractors? Should it
   be reciprocal (Task Iguana covering claims caused by its own errors)?
3. Is the general AI language in section 6 enough, or do any state AI laws (including
   rules on AI used in employment decisions) require more of Task Iguana itself, such as
   specific notices or features?
4. Does the clickwrap flow (checkbox, version tracking, server-side record) meet the
   standard for an enforceable online agreement? Should the main Terms of Service link
   to or incorporate this section?
5. Are the marketing claims consistent with these terms? For example: "catches missed
   breaks, overtime and expiring licenses before they cost you" and "spot problems before
   they turn into claims".
6. Anything missing: governing law, dispute resolution, or how these terms interact with
   the main Terms of Service?

## Cover note

> Hi [Name],
>
> I run Task Iguana, software for trades contractors that includes employment compliance
> features: break and overtime alerts, minimum wage and final pay rules, worker
> classification tools and templates.
>
> I'd like a limited-scope review of two things:
> 1. The draft Compliance Features Terms in this document, which customers must click to
>    accept in the app.
> 2. The list of legal figures and rules the app uses (attorney-review.md), to confirm
>    they're accurate.
>
> Could you let me know your rate and roughly how many hours this would take?
>
> Thanks,
> [Your name]

## After the attorney's review

1. Put the final wording in `src/lib/compliance-terms.ts`.
2. Change `COMPLIANCE_TERMS_VERSION` to the date of the final version and set
   `COMPLIANCE_TERMS_IS_DRAFT` to `false`.
3. Regenerate the "Draft terms" section of this document (the test will fail until it matches).
