/**
 * TC-PATH-01 — the whole money path, once in English and once in Spanish:
 * customer → quote → the customer signs it on a phone → the contractor sees it
 * approved → invoice from the quote → invoice emailed → the customer opens it
 * on a phone, in their language, with the right total.
 *
 * Stops before the card form (Stripe's own page). A person pays a real $1
 * invoice before launch; see docs/E2E_TESTING.md.
 *
 * MESSAGES: the customer's address is Resend's test inbox (delivered+…@resend.dev),
 * so the approval and invoice emails really go through our sender and reach
 * nobody. The customer has no phone, so no text is sent. The alert to the
 * company owner is stubbed. Self-cleans.
 *
 * Skips unless E2E_EMAIL / E2E_PASSWORD are set.
 */

const hasCreds = !!Cypress.env('E2E_EMAIL') && !!Cypress.env('E2E_PASSWORD');
const PHONE = [390, 844];
const LAPTOP = [1280, 720];

/** Nothing sticks out sideways: a customer never has to scroll a page left and right. */
function fitsScreen(label) {
  cy.document().should((doc) => {
    const { scrollWidth, clientWidth } = doc.documentElement;
    expect(scrollWidth, `${label}: page width on a ${clientWidth}px screen`).to.be.at.most(clientWidth + 1);
  });
}

/** What a person sees (innerText), without the translation bundle in <script>. */
const seen = ($body) => $body[0].innerText || '';

(hasCreds ? describe : describe.skip)('TC-PATH-01: quote to invoice', () => {
  const text = {};
  before(() => {
    ['en', 'es'].forEach((lang) => {
      cy.readFile(`messages/${lang}/misc.json`).then((m) => { text[lang] = m.misc; });
    });
  });

  beforeEach(() => {
    cy.viewport(...LAPTOP);
    cy.login();
  });

  ['en', 'es'].forEach((lang) => {
    it(`works from new customer to opened invoice (${lang})`, () => {
      const uid = `e2e-${Date.now()}-${Cypress._.random(1e9)}`;
      const name = `E2E Path ${uid}`;
      const TOTAL = '$220.00'; // 2 × $100 + 10% tax
      const words = text[lang];
      const other = text[lang === 'en' ? 'es' : 'en'];

      cy.intercept('POST', '**/api/quote/notify-approval*', { statusCode: 200, body: { success: true, stubbedByCypress: true } }).as('ownerAlert');
      cy.intercept('POST', '**/api/quote/respond*').as('approve');
      cy.intercept('POST', '**/api/invoice/send*').as('invoiceEmail');
      cy.on('window:confirm', () => true);

      // ── Contractor: add the customer ───────────────────────────────────────
      cy.visit('/dashboard/customers');
      cy.contains('button', /add (your first )?customer/i, { timeout: 20000 }).first().click();
      cy.contains(/Add New Customer/i, { timeout: 10000 }).should('be.visible');
      cy.get('.fixed.inset-0').within(() => {
        cy.get('input[type="text"]').first().should('not.be.disabled').clear().type(name);
        cy.get('input[type="email"]').first().clear().type(`delivered+${uid}@resend.dev`);
        cy.get('[data-testid="customer-language"]').select(lang).should('have.value', lang);
        cy.contains('button', /save customer/i).click();
      });
      cy.contains(name, { timeout: 20000 }).should('exist');

      // ── Contractor: quote it ───────────────────────────────────────────────
      cy.visit('/dashboard/quotes');
      cy.contains('button', /new quote/i, { timeout: 20000 }).click();
      cy.contains(/quick quote/i, { timeout: 10000 }).click();
      cy.get('.fixed.inset-0', { timeout: 10000 }).within(() => {
        cy.get('select').first().should('not.be.disabled').select(name);
        cy.get('input[placeholder="Description"]').first().clear().type('E2E line item');
        cy.get('input[placeholder="Qty"]').first().type('{selectall}2').should('have.value', '2');
        cy.get('input[placeholder="Price"]').first().type('{selectall}100').should('have.value', '100');
        cy.get('input[aria-label="Tax rate percent"]').type('{selectall}10').should('have.value', '10');
        cy.contains('button', /^\s*save quote\s*$/i).click();
      });
      cy.contains('tr', name, { timeout: 40000 }).within(() => {
        cy.get('select').select('Sent');
      });

      // ── Customer, on a phone: read, sign and approve ───────────────────────
      cy.contains('tr', name).find('a[href*="/quote/"]').invoke('attr', 'href').then((href) => {
        cy.viewport(...PHONE);
        cy.visit(href);
      });
      cy.contains('button', words.quote.signApprove, { timeout: 30000 }).should('be.visible');
      cy.get('body').should(($body) => {
        expect(seen($body)).to.contain(TOTAL);
        expect(seen($body), 'quote page in the wrong language').not.to.contain(other.quote.signApprove);
      });
      fitsScreen('quote page');
      cy.contains('button', words.quote.signApprove).click();
      cy.contains(words.quote.signToApprove).should('be.visible');
      fitsScreen('signature box');
      cy.get('canvas')
        .trigger('mousedown', 40, 60)
        .trigger('mousemove', 120, 90)
        .trigger('mousemove', 200, 50)
        .trigger('mouseup');
      cy.get('.fixed.inset-0').contains('button', words.quote.save).click();
      cy.contains('button', TOTAL).click();
      cy.wait('@approve', { timeout: 30000 }).its('response.statusCode').should('eq', 200);
      cy.contains(words.quote.quoteApproved, { timeout: 20000 }).should('be.visible');

      // ── Contractor: sees it approved, turns it into an invoice, emails it ──
      cy.viewport(...LAPTOP);
      cy.visit('/dashboard/quotes');
      const alerts = [];
      cy.on('window:alert', (msg) => { alerts.push(msg); });
      cy.contains('tr', name, { timeout: 25000 }).contains('button', /^\s*invoice\s*$/i).click();
      // The page says so only once the line items are saved too. Leaving
      // earlier would cancel that save.
      cy.wrap(alerts, { timeout: 20000 }).should((all) => { expect(all.join(' ')).to.contain('Invoice created'); });

      cy.visit('/dashboard/invoices');
      cy.contains('tr', name, { timeout: 25000 }).should('contain.text', '$220');
      cy.contains('tr', name).contains('button', /^\s*send\s*$/i).click();

      // ── Customer, on a phone: open the invoice from the email's link ───────
      cy.wait('@invoiceEmail', { timeout: 30000 }).then(({ request, response }) => {
        expect(response.statusCode, `invoice email: ${JSON.stringify(response.body)}`).to.eq(200);
        cy.viewport(...PHONE);
        cy.visit(new URL(request.body.invoiceLink).pathname);
      });
      cy.get('body', { timeout: 30000 }).should(($body) => {
        expect(seen($body)).to.contain(TOTAL);
        expect(seen($body)).to.contain('E2E line item');
        expect(seen($body), 'invoice page in the wrong language').not.to.contain(other.invoice.balanceDue);
      });
      fitsScreen('invoice page');

      // ── Cleanup: invoice, quote, customer ──────────────────────────────────
      cy.viewport(...LAPTOP);
      cy.visit('/dashboard/invoices');
      cy.contains('tr', name, { timeout: 25000 }).contains('button', /^\s*delete\s*$/i).click();
      cy.contains('tr', name, { timeout: 20000 }).should('not.exist');
      cy.visit('/dashboard/quotes');
      // An accepted quote cannot be deleted, so take it back to draft first
      cy.contains('tr', name, { timeout: 25000 }).find('select').select('Draft');
      cy.contains('tr', name).contains('button', /^\s*delete\s*$/i, { timeout: 20000 }).click();
      cy.contains('tr', name, { timeout: 20000 }).should('not.exist');
      cy.visit('/dashboard/customers');
      cy.searchCustomers(name);
      cy.contains(name).should('be.visible');
      cy.contains('button', /^\s*delete\s*$/i).click();
      cy.contains(name).should('not.exist');
    });
  });
});
