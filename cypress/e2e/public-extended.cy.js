/**
 * Extended public / unauthenticated E2E — broadens public-pages.cy.js with the
 * free tools, self-contained demo pages, auth entry points, graceful handling
 * of invalid public links, and client-side form validation. No backend data or
 * secrets required, so this runs in CI against a local build.
 *
 *   npx cypress run --spec cypress/e2e/public-extended.cy.js
 */

describe('Auth entry pages render', () => {
  for (const path of ['/auth/login', '/auth/signup', '/auth/forgot-password']) {
    it(`${path} renders a form`, () => {
      cy.visit(path);
      cy.get('form').should('exist');
      cy.get('input').its('length').should('be.gte', 1);
    });
  }
});

describe('Free tools render and are interactive', () => {
  const tools = ['/tools', '/tools/calculator', '/tools/classification', '/tools/checklist', '/tools/final-wage'];
  for (const path of tools) {
    it(`${path} renders`, () => {
      cy.visit(path);
      cy.get('body').should('be.visible');
      cy.get('body').invoke('text').its('length').should('be.gt', 50);
    });
  }
});

describe('Self-contained demo pages render (no backend)', () => {
  const demos = ['/demo/booking', '/demo/dashboard', '/demo/invoicing', '/demo/estimator', '/demo/scheduling', '/demo/reviews'];
  for (const path of demos) {
    it(`${path} renders`, () => {
      cy.visit(path);
      cy.get('body').should('be.visible');
      cy.get('body').invoke('text').its('length').should('be.gt', 50);
    });
  }
});

describe('Comparison / SEO pages render', () => {
  for (const path of ['/compare', '/compare/jobber', '/compare/housecall-pro']) {
    it(`${path} renders`, () => {
      cy.visit(path);
      cy.get('body').should('be.visible');
    });
  }
});

// The save itself is stubbed, so no lead is written anywhere.
describe('A visitor can leave their details', () => {
  const pages = [
    { path: '/', source: 'home', asksTrade: true },
    { path: '/pricing', source: 'pricing', asksTrade: true },
    { path: '/compare', source: 'compare', asksTrade: true },
    { path: '/compare/jobber', source: 'compare', sourceDetail: 'jobber', asksTrade: true },
    { path: '/industries', source: 'industry', asksTrade: true },
    { path: '/industries/plumbing', source: 'industry', sourceDetail: 'plumbing', trade: 'plumbing' },
  ];

  for (const { path, source, sourceDetail, asksTrade, trade } of pages) {
    it(`${path} sends the form with its page and source`, () => {
      cy.intercept('POST', '**/api/growth/lead**', { statusCode: 200, body: { ok: true } }).as('lead');
      cy.visit(`${path}?utm_source=cypress`);
      // Let React attach before typing, or the first keystrokes are lost.
      cy.wait(1500);
      cy.get('#contact-me').within(() => {
        cy.get('input[name="name"]').type('Sam Rivera').should('have.value', 'Sam Rivera');
        cy.get('input[name="email"]').type('sam@example.com').should('have.value', 'sam@example.com');
        cy.get('input[name="phone"]').type('555-0100');
        if (asksTrade) cy.get('select[name="trade"]').select('hvac');
        else cy.get('select[name="trade"]').should('not.exist');
        cy.get('input[name="consent"]').should('not.be.checked');
        cy.get('button[type="submit"]').click();
        cy.contains('Thanks, we have your details.').should('be.visible');
      });
      cy.wait('@lead').then(({ request: { body } }) => {
        expect(body.source).to.equal(source);
        expect(body.sourceDetail).to.equal(sourceDetail || null);
        expect(body.trade).to.equal(trade || 'hvac');
        expect(body.page.replace(/\/$/, '') || '/').to.equal(path);
        expect(body.utmSource).to.equal('cypress');
        expect(body.marketingConsent).to.equal(false);
      });
    });
  }

  it('says so when the save fails, and keeps what they typed', () => {
    cy.intercept('POST', '**/api/growth/lead**', { statusCode: 500, body: { error: 'x' } });
    cy.visit('/compare/jobber');
    cy.wait(1500);
    cy.get('#contact-me').within(() => {
      cy.get('input[name="name"]').type('Sam Rivera');
      cy.get('input[name="email"]').type('sam@example.com');
      cy.get('select[name="trade"]').select('plumbing');
      cy.get('button[type="submit"]').click();
      cy.get('[role="alert"]').should('contain', "We couldn't save your details");
      cy.get('input[name="email"]').should('have.value', 'sam@example.com');
    });
  });

  it('a demo page sends its request to the same list', () => {
    cy.intercept('POST', '**/api/growth/lead**', { statusCode: 200, body: { ok: true } }).as('lead');
    cy.visit('/demo/estimator');
    cy.wait(1500);
    cy.contains('button', 'Get a personalized demo').click();
    cy.contains('form', 'Request my demo').within(() => {
      cy.get('input[type="text"]').first().type('Sam Rivera');
      cy.get('input[type="email"]').type('sam@example.com');
      cy.get('button[type="submit"]').click();
    });
    cy.wait('@lead').its('request.body').should('include', {
      source: 'demo',
      sourceDetail: 'estimator_demo',
      email: 'sam@example.com',
    });
  });

  it('shows the form in Spanish', () => {
    cy.setCookie('NEXT_LOCALE', 'es');
    cy.visit('/pricing');
    cy.get('#contact-me').should('contain', 'Vea si Task Iguana es para su negocio');
  });
});

describe('Graceful handling of invalid public links (TC-NEG-05)', () => {
  it('an invalid quote id does not crash the page', () => {
    cy.visit('/quote/zzz-does-not-exist-999', { failOnStatusCode: false });
    cy.get('body').should('be.visible');
    // Must show *something* meaningful, not a blank white screen.
    cy.get('body').invoke('text').its('length').should('be.gt', 20);
  });

  it('an invalid invoice id does not crash the page', () => {
    cy.visit('/invoice/zzz-does-not-exist-999', { failOnStatusCode: false });
    cy.get('body').should('be.visible');
    cy.get('body').invoke('text').its('length').should('be.gt', 20);
  });
});

describe('Client-side form validation (TC-NEG-01)', () => {
  it('signup does not navigate away on empty submit', () => {
    cy.visit('/auth/signup');
    cy.get('form').first().find('button[type="submit"]').click({ force: true });
    // Native required-field validation should keep us on the signup page.
    cy.location('pathname').should('include', '/auth/signup');
  });
});
