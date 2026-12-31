// Multi-State Compliance Knowledge Base
// Structured legal reference data injected into AI prompts for accuracy.
// Sources: state labor department websites and practitioner alerts, verified as of
// KNOWLEDGE_VERIFIED_AS_OF below. Minimum wages change on Jan 1 and Jul 1: re-check then.

const KNOWLEDGE_VERIFIED_AS_OF = '2026-12-31';
//
// This module provides state-specific compliance knowledge that gets injected
// into Jenny AI prompts so the AI cites real codes, not hallucinated ones.
// It works alongside src/lib/state-compliance.ts which holds the structured rules.

// ============================================================
// STATE COMPLIANCE KNOWLEDGE — Authoritative Reference Data
// Each entry contains: labor codes, penalties, key rules with citations
// ============================================================

const STATE_KNOWLEDGE = {
  CA: {
    stateName: 'California',
    laborDept: 'Department of Industrial Relations (DIR) / DLSE',
    laborDeptUrl: 'https://www.dir.ca.gov/dlse/',

    mealBreaks: {
      rule: '30-minute unpaid meal break before end of 5th hour; second 30-minute break before end of 10th hour',
      waiver: 'First meal break waivable if shift ≤ 6 hours (mutual consent). Second waivable if shift ≤ 12 hours AND first was not waived.',
      penalty: 'One hour of pay at the regular rate of compensation, at most once per workday for meal periods and once per workday for rest breaks (Labor Code 226.7; Ferra v. Loews, 2021)',
      code: 'Labor Code §512; IWC Wage Orders',
      caselaw: 'Brinker Restaurant Corp. v. Superior Court (2012) — employer must provide, not ensure breaks are taken',
    },

    restBreaks: {
      rule: '10-minute paid rest break per 4 hours worked (or major fraction thereof)',
      timing: 'Middle of each work period insofar as practicable',
      penalty: 'One hour of pay at the regular rate of compensation, at most once per workday for meal periods and once per workday for rest breaks (Labor Code 226.7; Ferra v. Loews, 2021)',
      code: 'Labor Code §226.7; IWC Wage Orders',
    },

    overtime: {
      daily: '1.5x after 8 hours/day; 2x after 12 hours/day',
      weekly: '1.5x after 40 hours/week',
      seventhDay: '1.5x for first 8 hours on 7th consecutive day; 2x after 8 hours',
      code: 'Labor Code §510',
      note: 'California is one of few states with DAILY overtime — most states only have weekly',
    },

    minimumWage: {
      statewide: '$16.90/hour (effective 2026-01-01); $17.40/hour effective 2027-01-01',
      localOverrides: [
        'San Francisco: $19.61 (from 2026-07-01)',
        'Los Angeles (city): $18.42 (from 2026-07-01)',
        'San Jose: $18.45 (2026); $19.00 from 2027-01-01',
        'Berkeley: $19.61 (from 2026-07-01)',
        'Emeryville: $20.34 (from 2026-07-01)',
      ],
      exemptSalary: 'Exempt employees must earn at least 2x the state minimum wage for full-time work: $70,304/year in 2026, $72,384/year from 2027-01-01',
      tipCredit: 'None — California does not allow tip credits',
      code: 'Labor Code §1182.12',
    },

    workerClassification: {
      test: 'ABC Test (AB5 — Assembly Bill 5)',
      prongs: [
        'A: Worker is free from control and direction (both contractually and in fact)',
        'B: Worker performs work outside the usual course of the hiring entity\'s business',
        'C: Worker is customarily engaged in an independently established trade/business',
      ],
      burden: 'ALL three prongs must be proven by the HIRING ENTITY to classify as 1099',
      penalty: 'Willful misclassification: $5,000–$15,000 per violation; $10,000–$25,000 for a pattern (Labor Code 226.8)',
      code: 'Labor Code §2775 (AB5); Dynamex Operations West v. Superior Court (2018)',
      exemptions: 'Construction: an unlicensed person doing work that requires a CSLB license is presumed an employee (Labor Code 2750.5). A licensed construction subcontractor is judged under the Borello test instead of ABC only if every condition of Labor Code 2781 is met, including a written contract and a CSLB license. Business-to-business exemption: Labor Code 2776. Have an employment attorney confirm before relying on an exemption.',
      paga: 'PAGA (as reformed in 2024) lets employees bring representative actions for Labor Code violations. Default penalty $100 per employee per pay period, lower for isolated or promptly cured violations, and capped at 15% or 30% if the employer took reasonable compliance steps before or after notice (Labor Code 2699)',
    },

    finalPay: {
      fired: 'Immediately — same day (Labor Code §201)',
      quitWithNotice: 'Last day of employment if 72+ hours notice (Labor Code §202)',
      quitWithoutNotice: 'Within 72 hours (Labor Code §202)',
      penalty: 'Waiting time penalty: 1 day of wages per day late, up to 30 days (Labor Code §203)',
      mustInclude: 'All earned wages, accrued unused vacation/PTO, commissions, expense reimbursements',
    },

    sickLeave: {
      minimum: '5 days / 40 hours per year (SB 616, effective 2024)',
      accrual: '1 hour per 30 hours worked, or frontload at start of year',
      usage: 'Available after 90 days of employment',
      code: 'Labor Code §245-249',
    },

    wageStatement: {
      rule: 'Every pay stub must show the 9 items in Labor Code 226(a), including gross and net wages, total hours worked, all hourly rates and hours at each rate, deductions, pay period dates, the employee\'s name and last 4 SSN digits (or ID), the employer\'s legal name and address, and paid sick leave available',
      penalty: '$50 per employee for the first pay period with a violation, $100 per employee for each later one, up to $4,000 per employee (Labor Code 226(e))',
      code: 'Labor Code §226',
    },

    wageTheft: {
      notice: 'Written notice at hire (Labor Code 2810.5) with pay rate and basis, overtime rate, allowances, payday, employer and insurance details, paid sick leave terms, and any federal or state emergency or disaster declaration for the work county issued within 30 days before hire. Give it in the language normally used with the employee. Notify of changes within 7 days.',
      penalty: 'Enforced through Labor Code 226 and PAGA penalties',
      code: 'Labor Code §2810.5',
    },

    heatIllness: {
      rule: 'Outdoor workers (Cal/OSHA §3395): water, shade when temp exceeds 80°F, preventive cool-down rest allowed at any temperature, high-heat procedures at 95°F. Indoor workplaces (§3396) apply at 82°F',
      requirements: 'Written Heat Illness Prevention Plan required; training required',
      code: 'Cal/OSHA Title 8 §3395',
    },

    harassment: {
      training: 'Required for employers with 5+ employees: 2 hours for supervisors, 1 hour for non-supervisory (SB 1343)',
      frequency: 'Within 6 months of hire, then every 2 years',
      code: 'Government Code §12950.1',
    },
  },

  TX: {
    stateName: 'Texas',
    laborDept: 'Texas Workforce Commission (TWC)',
    laborDeptUrl: 'https://www.twc.texas.gov/',

    mealBreaks: {
      rule: 'No state requirement for meal or rest breaks for adult employees',
      note: 'Federal FLSA requires breaks under 20 minutes to be paid. Texas follows federal law only.',
      code: 'Texas follows FLSA — 29 U.S.C. §207',
    },

    restBreaks: {
      rule: 'No state requirement for rest breaks',
      note: 'Breaks of 20 minutes or less must be paid under FLSA',
    },

    overtime: {
      daily: 'None — Texas has no daily overtime',
      weekly: '1.5x after 40 hours/week (FLSA)',
      code: 'FLSA 29 U.S.C. §207; Texas Labor Code Ch. 62',
      note: 'Texas relies entirely on federal FLSA for overtime. No state-level overtime enhancements.',
    },

    minimumWage: {
      statewide: '$7.25/hour (federal minimum — Texas has no higher state minimum)',
      localOverrides: ['Texas preempts local minimum wage ordinances for private employers (Texas Labor Code §62.0515)'],
      tipCredit: '$2.13/hour tipped minimum (must reach $7.25 with tips)',
      code: 'Texas Labor Code Ch. 62; FLSA §203(m)',
    },

    workerClassification: {
      test: 'Common Law Right-to-Control Test',
      factors: [
        'Right to control details of work performance',
        'Worker\'s investment in equipment/facilities',
        'Opportunity for profit or loss',
        'Right to discharge without breach',
        'Whether work is part of employer\'s regular business',
        'Permanency of the relationship',
      ],
      penalty: 'Back wages, unemployment taxes and IRS penalties. Government contractors: $200 per misclassified individual (Texas Labor Code §214.008)',
      code: 'Texas Labor Code §201.041; TWC guidelines',
      note: 'No state income tax, but misclassification carries UI tax penalties and federal liability',
    },

    finalPay: {
      fired: 'Within 6 calendar days (Texas Payday Law)',
      quit: 'Next regularly scheduled payday',
      penalty: 'TWC can order payment of wages + penalties',
      code: 'Texas Labor Code §61.014, §61.015',
    },

    sickLeave: {
      minimum: 'No state requirement (some cities had ordinances but enforcement is preempted)',
      note: 'Austin, San Antonio, and Dallas passed sick leave ordinances but state preemption and court rulings have blocked enforcement',
      code: 'No state paid sick leave law (Texas Gov. Code Ch. 2258 is prevailing wage, not sick leave)',
    },

    heatIllness: {
      rule: 'No state-specific standard (OSHA General Duty Clause applies)',
      note: 'Texas passed HB 2127 (2023) preempting local heat protection ordinances. Federal OSHA proposing heat standard.',
      code: 'OSHA General Duty Clause — 29 U.S.C. §654(a)(1)',
    },
  },

  FL: {
    stateName: 'Florida',
    laborDept: 'Florida Department of Economic Opportunity (DEO)',
    laborDeptUrl: 'https://www.floridajobs.org/',

    mealBreaks: {
      rule: 'No state requirement for meal breaks for adult employees',
      minors: 'Employees under 18 must receive a 30-minute break after 4 consecutive hours',
      code: 'Florida Statutes §450.081 (minors only)',
    },

    restBreaks: {
      rule: 'No state requirement for rest breaks',
    },

    overtime: {
      daily: 'None — Florida has no daily overtime',
      weekly: '1.5x after 40 hours/week (FLSA)',
      code: 'FLSA; Florida Constitution Art. X §24 (minimum wage only)',
      note: 'Florida relies on federal FLSA for overtime.',
    },

    minimumWage: {
      statewide: '$15.00/hour (effective September 30, 2026)',
      trajectory: 'Indexed to inflation from January 1, 2028',
      localOverrides: ['Florida preempts local wage laws'],
      tipCredit: '$11.98/hour tipped minimum (must reach $15.00 with tips)',
      code: 'Florida Constitution Art. X §24 (Amendment 2, 2020)',
    },

    workerClassification: {
      test: 'Common Law + F.S. 440/443 Statutory Test',
      factors: [
        'Right to control manner and means of work',
        'Business independence and separate entity',
        'Permanence of the relationship',
        'Investment in tools/equipment',
        'Multiple clients vs. economic dependence',
      ],
      penalty: '$1,000 per misclassified worker + back wages + UI insurance',
      code: 'Florida Statutes §440.02, §443.036',
      note: 'SB 1718 (2023) requires E-Verify for employers with 25+ employees. Unlicensed contracting is a crime (F.S. 489.127), and a felony on a repeat offense or during a declared state of emergency. Construction employers with 1+ employee must carry workers\' comp (F.S. 440.02).',
    },

    finalPay: {
      fired: 'Next regular payday',
      quit: 'Next regular payday',
      penalty: 'No waiting time penalty statute — pursue through FLSA or civil action',
      code: 'No state final pay statute — follow FLSA',
    },

    sickLeave: {
      minimum: 'No statewide paid sick leave requirement',
      note: 'No local paid sick leave mandates in effect.',
    },

    heatIllness: {
      rule: 'No state-specific standard',
      note: 'Florida has no state OSHA plan. Federal OSHA General Duty Clause applies. Outdoor worker heat protections follow federal guidance.',
      code: 'OSHA General Duty Clause — 29 U.S.C. §654(a)(1)',
    },

    licensing: {
      note: 'Florida strictly enforces contractor licensing (DBPR). Unlicensed contracting is a crime, and a third-degree felony on a repeat offense or during a declared state of emergency (F.S. 489.127). Hurricane-related repairs have additional scrutiny.',
      code: 'Florida Statutes §489',
    },
  },

  NY: {
    stateName: 'New York',
    laborDept: 'New York State Department of Labor (NYSDOL)',
    laborDeptUrl: 'https://dol.ny.gov/',

    mealBreaks: {
      rule: '30-minute meal break for shifts over 6 hours that extend over the noon period (11am-2pm)',
      additionalRules: 'Shifts starting before 11am and extending past 7pm: additional 20-minute break between 5pm-7pm. Shifts of 6+ hours starting between 1pm-6am: 45-minute break midway.',
      penalty: 'Violations under NY Labor Law §162',
      code: 'NY Labor Law §162',
    },

    restBreaks: {
      rule: 'No state requirement for rest breaks (only meal breaks)',
      note: 'One day of rest in seven is required for factory workers and certain other categories',
      code: 'NY Labor Law §161',
    },

    overtime: {
      daily: 'None — New York has no daily overtime',
      weekly: '1.5x after 40 hours/week',
      code: '12 NYCRR §142-2.2 (overtime at 1.5x the regular rate after 40 hours)',
      note: 'NYC, Long Island, and Westchester may have industry-specific overtime orders',
    },

    minimumWage: {
      statewide: '$16.00/hour outside NYC, Long Island and Westchester (2026). No automatic increase on 2027-01-01; a proposed March 2027 increase is not yet law',
      localOverrides: [
        'NYC: $17.00 (2026)',
        'Long Island (Nassau/Suffolk): $17.00 (2026)',
        'Westchester: $17.00 (2026)',
      ],
      tipCredit: '$11.00/hour tipped minimum',
      code: 'NY Labor Law §652',
    },

    workerClassification: {
      test: 'Construction: ABC presumption under the Construction Industry Fair Play Act; other work: common law',
      factors: [
        'A: Direction & control over how work is performed',
        'B: Nature of work — is it core to the business?',
        'C: Independent enterprise — does the worker have their own business?',
      ],
      penalty: '$2,500 per worker (first offense); $5,000 per worker (subsequent)',
      code: 'NY Labor Law §861-c (ABC presumption for construction), §861-d (separate business entity test), §861-e (penalties)',
      note: 'Wage Theft Prevention Act requires a written wage notice at hire and when pay changes. Paid Family Leave applies to W-2 employees.',
    },

    finalPay: {
      fired: 'Next regular payday',
      quit: 'Next regular payday',
      penalty: 'Liquidated damages up to 100% of unpaid wages + attorney fees',
      code: 'NY Labor Law §191, §198',
    },

    sickLeave: {
      minimum: '0-4 employees: 40 hours unpaid (paid if net income over $1M). 5-99 employees: 40 hours paid. 100+ employees: 56 hours paid. Accrual 1 hour per 30 hours worked. NYC has its own Earned Safe and Sick Time Act.',
      code: 'NY Labor Law §196-b',
    },

    wageTheft: {
      notice: 'Written notice at hire, and before any pay change, with: rate of pay, overtime rate, pay day, employer info, allowances. (The annual notice requirement was repealed in 2015.)',
      penalty: '$50 per day per employee for failure to provide notice (up to $5,000)',
      code: 'NY Labor Law §195 (Wage Theft Prevention Act)',
    },
  },

  IL: {
    stateName: 'Illinois',
    laborDept: 'Illinois Department of Labor (IDOL)',
    laborDeptUrl: 'https://labor.illinois.gov/',

    mealBreaks: {
      rule: '20-minute meal break no later than 5 hours after start of shift (for shifts of 7.5+ hours)',
      additionalRules: 'Hotel room attendants: additional break after 7 hours',
      code: '820 ILCS 140 (One Day Rest in Seven Act)',
    },

    restBreaks: {
      rule: 'No state-mandated rest breaks beyond the One Day Rest in Seven Act meal break',
      dayOfRest: 'Employees entitled to 24 consecutive hours of rest per calendar week',
      code: '820 ILCS 140',
    },

    overtime: {
      daily: 'None — Illinois has no daily overtime',
      weekly: '1.5x after 40 hours/week',
      code: '820 ILCS 105/4a (Illinois Minimum Wage Law)',
    },

    minimumWage: {
      statewide: '$15.00/hour (since 2025-01-01)',
      localOverrides: [
        'Chicago: $17.05 (from 2026-07-01, employers with 4+ employees)',
        'Cook County: $15.40 (from 2026-07-01)',
      ],
      tipCredit: '$9.00/hour tipped minimum (60% of state minimum)',
      code: '820 ILCS 105 (Illinois Minimum Wage Law)',
    },

    workerClassification: {
      test: 'ABC Test (Employee Classification Act)',
      prongs: [
        'A: Free from control and direction over work performance',
        'B: Service performed outside the usual course of employer\'s business',
        'C: Individual is customarily engaged in an independently established trade/business',
      ],
      penalty: '$1,500 per violation (first); $2,500 (subsequent); criminal penalties possible for construction',
      code: '820 ILCS 185 (Employee Classification Act)',
      note: 'Construction industry faces the strictest enforcement. Day and Temporary Labor Services Act (820 ILCS 175) has additional rules for temp workers.',
    },

    finalPay: {
      fired: 'Next regular payday',
      quit: 'Next regular payday',
      penalty: '5% per month of the underpayment until paid (820 ILCS 115/14), plus attorney fees',
      code: '820 ILCS 115 (Illinois Wage Payment and Collection Act)',
    },

    sickLeave: {
      minimum: '1 hour per 40 hours worked, up to 40 hours/year (Paid Leave for All Workers Act, 2024)',
      note: 'Chicago has its own ordinance: 5 paid sick days + 5 paid leave days per year',
      code: '820 ILCS 192 (Paid Leave for All Workers Act)',
    },

    harassment: {
      training: 'Annual sexual harassment prevention training required for all employees',
      restaurants: 'Restaurants/bars have additional requirements under SB 75',
      code: '775 ILCS 5/2-109 (Illinois Human Rights Act)',
    },
  },
};

// ============================================================
// FEDERAL COMPLIANCE KNOWLEDGE — Applies in ALL states
// These are the federal floor; state rules may exceed but not fall below
// ============================================================

const FEDERAL_BASELINE = {
  flsa: {
    name: 'Fair Labor Standards Act (FLSA)',
    code: '29 U.S.C. §201-219',
    minimumWage: '$7.25/hour (federal floor since 2009). State/local rates supersede if higher.',
    overtime: '1.5x regular rate after 40 hours/workweek. No daily overtime requirement.',
    exemptions: 'Executive, administrative, professional, outside sales, computer employees exempt only if salary is at least $684/week ($35,568/year) federally AND the duties test is met (the 2024 increase was vacated; DOL restored $684/week on 2026-05-15). State minimums can be higher (CA: $70,304 in 2026, $72,384 from 2027-01-01).',
    tippedMinimum: '$2.13/hour federal tipped minimum (employer must make up difference if tips + wage < $7.25).',
    youth: '$4.25/hour for employees under 20 during first 90 days.',
    breaks: 'FLSA does not require meal or rest breaks. However, breaks under 20 minutes must be compensated. Meal periods of 30+ minutes may be unpaid if employee is completely relieved of duties.',
    recordKeeping: 'Employers must keep payroll records for 3 years. Time cards and wage computation records for 2 years.',
    penalties: 'Willful violations: up to $10,000 fine per violation and/or imprisonment. Back wages + equal amount in liquidated damages.',
  },

  fmla: {
    name: 'Family and Medical Leave Act (FMLA)',
    code: '29 U.S.C. §2601-2654',
    applies: 'Employers with 50+ employees within 75 miles',
    eligibility: 'Employee must have worked 12 months and 1,250 hours in prior 12 months',
    leave: '12 weeks unpaid leave per year for: birth/adoption, serious health condition (self or family member), military family leave',
    jobProtection: 'Employee must be restored to same or equivalent position',
    note: 'Many states (CA, NY, IL) have supplemental paid family leave laws with lower thresholds',
  },

  osha: {
    name: 'Occupational Safety and Health Act (OSHA)',
    code: '29 U.S.C. §651-678',
    generalDuty: 'Section 5(a)(1): Employer must furnish a place of employment free from recognized hazards causing or likely to cause death or serious harm.',
    reporting: 'Must report fatalities within 8 hours. Must report hospitalizations, amputations, or eye loss within 24 hours.',
    recordKeeping: 'Employers with 11+ employees must maintain the OSHA 300 log of injuries and illnesses (some low-hazard industries are exempt).',
    heat: 'No final federal heat standard yet (proposed rule pending). General Duty Clause applies. NIOSH recommends action at heat index 80°F.',
    penalties: 'Serious violations: up to $16,550 per violation. Willful or repeat: up to $165,514 per violation (2025 amounts; no 2026 adjustment).',
    construction: 'Construction industry has specific standards under 29 CFR 1926 (fall protection, scaffolding, excavation, etc.)',
  },

  ada: {
    name: 'Americans with Disabilities Act (ADA)',
    code: '42 U.S.C. §12101-12213',
    applies: 'Employers with 15+ employees',
    requirements: 'Must provide reasonable accommodations for qualified individuals with disabilities. Cannot discriminate in hiring, firing, promotion, or compensation.',
    interactiveProcess: 'Must engage in good-faith interactive process to determine reasonable accommodations.',
  },

  titleVII: {
    name: 'Title VII of the Civil Rights Act',
    code: '42 U.S.C. §2000e',
    applies: 'Employers with 15+ employees',
    protectedClasses: 'Race, color, religion, sex (including pregnancy, sexual orientation, gender identity), national origin',
    harassment: 'Sexual harassment and hostile work environment are violations of Title VII',
    penalties: '$50,000-$300,000 in compensatory/punitive damages depending on employer size',
  },

  taxes: {
    name: 'Federal Tax Obligations',
    classification: 'IRS uses 20-Factor Test / Common Law Test for worker classification. Three categories: behavioral control, financial control, type of relationship.',
    form1099: '1099-NEC required for payments of $2,000 or more to a contractor in 2026 (was $600 through 2025; indexed for inflation from 2027). Due January 31. Check your state threshold separately.',
    formW2: 'W-2 required for all employees. Due January 31.',
    withholding: 'Employers must withhold federal income tax, Social Security (6.2%), and Medicare (1.45%) for employees.',
    penaltyMisclass: 'IRS §3509: employer liable for employee\'s share of FICA + income tax withholding. 100% penalty tax for willful failure.',
    code: 'IRC §3509, §6721, §6722',
  },

  eVerify: {
    name: 'E-Verify / I-9 Requirements',
    i9: 'Form I-9 required for ALL employees within 3 business days of hire. Must be retained for 3 years after hire or 1 year after termination (whichever is later).',
    eVerify: 'E-Verify required for federal contractors. Some states mandate it for private employers.',
    penalties: 'Paperwork violations: $288–$2,861 per form. Knowingly hiring or continuing to employ an unauthorized worker: $716–$5,724 per worker, first offense (2025 amounts).',
    code: '8 U.S.C. §1324a (Immigration and Nationality Act)',
  },

  finalPay: {
    note: 'No federal law mandates a specific final pay deadline — state law governs timing.',
    wages: 'FLSA requires all earned wages to be paid. Failure to pay can result in back wages + liquidated damages.',
  },

  sickLeave: {
    note: 'No federal paid sick leave requirement for private employers.',
    fmla: 'FMLA provides up to 12 weeks UNPAID leave for qualifying conditions (50+ employee employers).',
  },
};

/**
 * Build federal compliance context for AI prompts.
 * This is ALWAYS included alongside state-specific knowledge.
 * @returns {string}
 */
function getFederalKnowledge() {
  const sections = [];
  sections.push('=== FEDERAL LABOR LAW REFERENCE (applies in all states) ===');
  sections.push('');

  sections.push(`FLSA (${FEDERAL_BASELINE.flsa.code}):`);
  sections.push(`- Minimum wage: ${FEDERAL_BASELINE.flsa.minimumWage}`);
  sections.push(`- Overtime: ${FEDERAL_BASELINE.flsa.overtime}`);
  sections.push(`- Exemptions: ${FEDERAL_BASELINE.flsa.exemptions}`);
  sections.push(`- Breaks: ${FEDERAL_BASELINE.flsa.breaks}`);
  sections.push(`- Penalties: ${FEDERAL_BASELINE.flsa.penalties}`);
  sections.push('');

  sections.push(`FMLA (${FEDERAL_BASELINE.fmla.code}):`);
  sections.push(`- Applies to: ${FEDERAL_BASELINE.fmla.applies}`);
  sections.push(`- Leave: ${FEDERAL_BASELINE.fmla.leave}`);
  sections.push(`- Job protection: ${FEDERAL_BASELINE.fmla.jobProtection}`);
  sections.push('');

  sections.push(`OSHA (${FEDERAL_BASELINE.osha.code}):`);
  sections.push(`- General Duty: ${FEDERAL_BASELINE.osha.generalDuty}`);
  sections.push(`- Reporting: ${FEDERAL_BASELINE.osha.reporting}`);
  sections.push(`- Construction: ${FEDERAL_BASELINE.osha.construction}`);
  sections.push(`- Penalties: ${FEDERAL_BASELINE.osha.penalties}`);
  sections.push('');

  sections.push(`ADA (${FEDERAL_BASELINE.ada.code}):`);
  sections.push(`- Applies to: ${FEDERAL_BASELINE.ada.applies}`);
  sections.push(`- ${FEDERAL_BASELINE.ada.requirements}`);
  sections.push('');

  sections.push(`WORKER CLASSIFICATION (Federal):`);
  sections.push(`- ${FEDERAL_BASELINE.taxes.classification}`);
  sections.push(`- 1099-NEC: ${FEDERAL_BASELINE.taxes.form1099}`);
  sections.push(`- Misclassification penalty: ${FEDERAL_BASELINE.taxes.penaltyMisclass}`);
  sections.push('');

  sections.push(`E-VERIFY / I-9:`);
  sections.push(`- ${FEDERAL_BASELINE.eVerify.i9}`);
  sections.push(`- Penalties: ${FEDERAL_BASELINE.eVerify.penalties}`);
  sections.push('');

  return sections.join('\n');
}

/**
 * Build compliance context for AI prompts based on user's state.
 * Returns BOTH federal AND state-specific knowledge for injection into AI prompts.
 *
 * @param {string} stateCode - Two-letter state code (e.g., 'CA', 'TX')
 * @returns {string} Formatted compliance knowledge for AI prompt injection
 */
function getComplianceKnowledge(stateCode) {
  // Always start with federal knowledge
  let knowledge = getFederalKnowledge() + '\n';

  const state = STATE_KNOWLEDGE[stateCode];

  if (!state) {
    return knowledge + `\nNo state-specific compliance data available for "${stateCode}".

IMPORTANT: Clearly tell the user that state-specific rules for ${stateCode} are not yet in our database. Use the federal rules above as a baseline, but recommend they consult their state labor department or an employment attorney for state-specific requirements.
Supported states: ${Object.keys(STATE_KNOWLEDGE).join(', ')}`;
  }

  const sections = [];

  sections.push(`=== ${state.stateName} LABOR LAW REFERENCE ===`);
  sections.push(`Source: ${state.laborDept} (${state.laborDeptUrl})`);
  sections.push(`Reference data verified as of ${KNOWLEDGE_VERIFIED_AS_OF}. Rates change on Jan 1 and Jul 1; tell the user to confirm current figures with the agency.`);
  sections.push('');

  if (state.minimumWage) {
    sections.push('MINIMUM WAGE:');
    sections.push(`- Statewide: ${state.minimumWage.statewide}`);
    if (state.minimumWage.localOverrides?.length > 0) {
      sections.push(`- Local rates: ${state.minimumWage.localOverrides.join('; ')}`);
    }
    if (state.minimumWage.exemptSalary) sections.push(`- Exempt salary minimum: ${state.minimumWage.exemptSalary}`);
    sections.push(`- Tip credit: ${state.minimumWage.tipCredit}`);
    sections.push(`- Citation: ${state.minimumWage.code}`);
    sections.push('');
  }

  if (state.overtime) {
    sections.push('OVERTIME:');
    if (state.overtime.daily) sections.push(`- Daily: ${state.overtime.daily}`);
    sections.push(`- Weekly: ${state.overtime.weekly}`);
    if (state.overtime.seventhDay) sections.push(`- 7th day: ${state.overtime.seventhDay}`);
    sections.push(`- Citation: ${state.overtime.code}`);
    if (state.overtime.note) sections.push(`- Note: ${state.overtime.note}`);
    sections.push('');
  }

  if (state.mealBreaks) {
    sections.push('MEAL BREAKS:');
    sections.push(`- Rule: ${state.mealBreaks.rule}`);
    if (state.mealBreaks.waiver) sections.push(`- Waiver: ${state.mealBreaks.waiver}`);
    if (state.mealBreaks.penalty) sections.push(`- Penalty: ${state.mealBreaks.penalty}`);
    if (state.mealBreaks.code) sections.push(`- Citation: ${state.mealBreaks.code}`);
    if (state.mealBreaks.caselaw) sections.push(`- Key case: ${state.mealBreaks.caselaw}`);
    sections.push('');
  }

  if (state.restBreaks) {
    sections.push('REST BREAKS:');
    sections.push(`- Rule: ${state.restBreaks.rule}`);
    if (state.restBreaks.penalty) sections.push(`- Penalty: ${state.restBreaks.penalty}`);
    if (state.restBreaks.code) sections.push(`- Citation: ${state.restBreaks.code}`);
    sections.push('');
  }

  if (state.workerClassification) {
    sections.push('WORKER CLASSIFICATION:');
    sections.push(`- Test: ${state.workerClassification.test}`);
    const items = state.workerClassification.prongs || state.workerClassification.factors || [];
    items.forEach((item) => sections.push(`  ${item}`));
    if (state.workerClassification.burden) sections.push(`- Burden: ${state.workerClassification.burden}`);
    sections.push(`- Penalty: ${state.workerClassification.penalty}`);
    sections.push(`- Citation: ${state.workerClassification.code}`);
    if (state.workerClassification.exemptions) sections.push(`- Exemptions: ${state.workerClassification.exemptions}`);
    if (state.workerClassification.paga) sections.push(`- PAGA: ${state.workerClassification.paga}`);
    if (state.workerClassification.note) sections.push(`- Note: ${state.workerClassification.note}`);
    sections.push('');
  }

  if (state.finalPay) {
    sections.push('FINAL PAY:');
    sections.push(`- Fired: ${state.finalPay.fired}`);
    sections.push(`- Quit: ${state.finalPay.quit || state.finalPay.quitWithNotice || 'Next regular payday'}`);
    sections.push(`- Penalty: ${state.finalPay.penalty}`);
    sections.push(`- Citation: ${state.finalPay.code}`);
    if (state.finalPay.mustInclude) sections.push(`- Must include: ${state.finalPay.mustInclude}`);
    sections.push('');
  }

  if (state.sickLeave) {
    sections.push('PAID SICK LEAVE:');
    sections.push(`- Minimum: ${state.sickLeave.minimum}`);
    if (state.sickLeave.accrual) sections.push(`- Accrual: ${state.sickLeave.accrual}`);
    if (state.sickLeave.code) sections.push(`- Citation: ${state.sickLeave.code}`);
    if (state.sickLeave.note) sections.push(`- Note: ${state.sickLeave.note}`);
    sections.push('');
  }

  if (state.heatIllness) {
    sections.push('HEAT ILLNESS PREVENTION:');
    sections.push(`- Rule: ${state.heatIllness.rule}`);
    if (state.heatIllness.requirements) sections.push(`- Requirements: ${state.heatIllness.requirements}`);
    sections.push(`- Citation: ${state.heatIllness.code}`);
    sections.push('');
  }

  if (state.harassment) {
    sections.push('HARASSMENT TRAINING:');
    sections.push(`- Requirement: ${state.harassment.training}`);
    if (state.harassment.frequency) sections.push(`- Frequency: ${state.harassment.frequency}`);
    sections.push(`- Citation: ${state.harassment.code}`);
    sections.push('');
  }

  if (state.wageStatement) {
    sections.push('PAY STUBS (WAGE STATEMENTS):');
    sections.push(`- Rule: ${state.wageStatement.rule}`);
    sections.push(`- Penalty: ${state.wageStatement.penalty}`);
    sections.push(`- Citation: ${state.wageStatement.code}`);
    sections.push('');
  }

  if (state.wageTheft) {
    sections.push('WAGE THEFT PREVENTION:');
    sections.push(`- Notice: ${state.wageTheft.notice}`);
    sections.push(`- Penalty: ${state.wageTheft.penalty}`);
    sections.push(`- Citation: ${state.wageTheft.code}`);
    sections.push('');
  }

  if (state.licensing) {
    sections.push('CONTRACTOR LICENSING:');
    sections.push(`- ${state.licensing.note}`);
    sections.push(`- Citation: ${state.licensing.code}`);
    sections.push('');
  }

  sections.push('INSTRUCTIONS FOR AI:');
  sections.push('- ALWAYS cite the specific code section when answering compliance questions');
  sections.push('- If a question falls outside the data above, say so and recommend consulting a licensed attorney');
  sections.push('- Never guess at penalty amounts — use only the figures provided above');
  sections.push('- When the user\'s state is not supported, clearly state that and provide federal baseline guidance');
  sections.push(`- Include the disclaimer: "This is general information based on ${state.stateName} law, not legal advice. Consult an employment attorney for your specific situation."`);

  return sections.join('\n');
}

/**
 * Get list of supported state codes.
 * @returns {string[]}
 */
function getSupportedStates() {
  return Object.keys(STATE_KNOWLEDGE);
}

/**
 * Check if a state is supported.
 * @param {string} stateCode
 * @returns {boolean}
 */
function isStateSupported(stateCode) {
  return stateCode in STATE_KNOWLEDGE;
}

module.exports = {
  KNOWLEDGE_VERIFIED_AS_OF,
  getComplianceKnowledge,
  getFederalKnowledge,
  getSupportedStates,
  isStateSupported,
  STATE_KNOWLEDGE,
  FEDERAL_BASELINE,
};
