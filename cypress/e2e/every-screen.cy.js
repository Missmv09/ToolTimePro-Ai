/**
 * TC-SCREEN-01 — opens every main dashboard screen on a phone and on a laptop
 * and checks that it loads, does not show the error page, does not spill off
 * the side of the screen, and never says ToolTime (the old name).
 *
 * Read-only. Skips unless E2E_EMAIL / E2E_PASSWORD are set.
 */

const hasCreds = !!Cypress.env('E2E_EMAIL') && !!Cypress.env('E2E_PASSWORD');

const SCREENS = [
  '/dashboard', '/dashboard/customers', '/dashboard/leads', '/dashboard/quotes', '/dashboard/jobs',
  '/dashboard/schedule', '/dashboard/invoices', '/dashboard/payment-plans', '/dashboard/recurring-jobs',
  '/dashboard/services', '/dashboard/price-book', '/dashboard/booking', '/dashboard/reviews',
  '/dashboard/team', '/dashboard/time-logs', '/dashboard/reports', '/dashboard/settings',
  '/dashboard/jenny-lite', '/dashboard/jenny-actions', '/help', '/help/Getting-Started',
];

(hasCreds ? describe : describe.skip)('TC-SCREEN-01: every main screen', () => {
  beforeEach(() => {
    cy.login();
  });

  [['phone', 390, 844], ['laptop', 1280, 720]].forEach(([device, width, height]) => {
    it(`opens cleanly on a ${device}`, () => {
      // Collect every problem, so one run lists them all.
      const problems = [];
      cy.viewport(width, height);
      cy.wrap(SCREENS).each((path) => {
        cy.visit(path);
        cy.get('h1', { timeout: 45000 }).should('exist');
        cy.wait(1500); // let the page's own data replace its loading state
        cy.document().then((doc) => {
          const text = doc.body.innerText || '';
          const extra = doc.documentElement.scrollWidth - doc.documentElement.clientWidth;
          if (/Something went wrong on our end/i.test(text)) problems.push(`${path}: shows the error page`);
          if (/tool\s?time/i.test(text)) problems.push(`${path}: says ToolTime`);
          if (extra > 1) problems.push(`${path}: ${extra}px wider than the screen`);
        });
      });
      cy.then(() => expect(problems, problems.join('\n')).to.have.length(0));
    });
  });
});
