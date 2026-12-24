/**
 * TC-LANG-01 — a Spanish-speaking customer gets Spanish quotes, invoices and
 * reminder texts.
 *
 * Creates a customer with "Language / Idioma" = Español, then checks:
 *   1. the customer page shows the language and a Spanish appointment-reminder
 *      preview (the exact text the reminder cron sends, rendered from the same
 *      messages/es/customer-sms.json),
 *   2. the public quote page (/quote/[id]) renders in Spanish,
 *   3. the public invoice page (/invoice/[id]) renders in Spanish.
 *
 * NOTHING IS SENT. The quote is only saved and moved to "Sent" with the row
 * status dropdown (a DB-only update, same as TC-QUOTE-02); the invoice is
 * "Mark Paid", whose fire-and-forget receipt request is intercepted and
 * stubbed here so no receipt email or text leaves the sandbox. The customer
 * has an @example.com address and no phone.
 *
 * Expected Spanish/English strings are read from messages/{es,en}/*.json, so
 * a reworded translation doesn't break the spec — but a page that falls back
 * to English does. Self-cleans (quote, invoice, customer).
 *
 * Skips unless E2E_EMAIL / E2E_PASSWORD are set (same as the other authed specs).
 */

const hasCreds = !!Cypress.env('E2E_EMAIL') && !!Cypress.env('E2E_PASSWORD');

const SPANISH_MONTH = /\d{1,2} de (enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre) de \d{4}/;

/**
 * The text a person actually sees. NOT $body.text(): that also returns the
 * contents of <script> tags, and Next.js inlines the page's whole translation
 * bundle in one — so "Cotización no encontrada" is "in the page" even when the
 * quote renders perfectly, and an English string could hide there too.
 */
function visibleText($body) {
  return $body[0].innerText || '';
}

/** Every button label plus the visible text, so a failure says what WAS shown. */
function describePage($body) {
  const buttons = [...$body.find('button')].map((b) => b.innerText.trim()).filter(Boolean);
  return `Buttons: [${buttons.join(' | ')}]. Text: "${visibleText($body).replace(/\s+/g, ' ').trim().slice(0, 400)}"`;
}

(hasCreds ? describe : describe.skip)('TC-LANG-01: Spanish customer', () => {
  let es;
  let en;

  before(() => {
    cy.readFile('messages/es/misc.json').then((m) => { es = m.misc; });
    cy.readFile('messages/en/misc.json').then((m) => { en = m.misc; });
  });

  beforeEach(() => {
    cy.login();
  });

  it('creates a Spanish customer and sees Spanish reminder, quote and invoice text', () => {
    const uid = `e2e-${Date.now()}-${Cypress._.random(1e9)}`;
    const name = `E2E Español ${uid}`;

    // ── 1. Create the customer with Language / Idioma = Español ──────────────
    cy.visit('/dashboard/customers');
    cy.contains('button', /add (your first )?customer/i, { timeout: 20000 }).first().click();
    cy.contains(/Add New Customer/i, { timeout: 10000 }).should('be.visible');
    cy.get('.fixed.inset-0').within(() => {
      cy.get('input[type="text"]').first().should('not.be.disabled').clear().type(name);
      cy.get('input[type="email"]').first().clear().type(`${uid}@example.com`);
      cy.contains('label', 'Language / Idioma').should('be.visible');
      cy.get('[data-testid="customer-language"]').select('es').should('have.value', 'es');
      cy.contains('button', /save customer/i).click();
    });
    cy.contains(name, { timeout: 20000 }).should('exist');

    // ── 2. Customer page: language + Spanish reminder text ───────────────────
    cy.contains('a', name).first().click();
    cy.location('pathname', { timeout: 25000 }).should('match', /\/dashboard\/customers\/[0-9a-f-]{36}/);
    cy.get('[data-testid="customer-language-display"]', { timeout: 20000 })
      .should('contain.text', 'Español')
      .and('not.contain.text', 'company default');
    cy.get('[data-testid="customer-reminder-preview"]')
      .should('have.attr', 'lang', 'es')
      .invoke('text')
      .should((text) => {
        expect(text).to.match(/^Recordatorio: Tu cita de /);
        expect(text).to.contain('es mañana');
        expect(text).to.contain('¡Te esperamos!');
        expect(text).not.to.match(/Reminder|See you then/);
        // Spanish date and time formatting (es-US), not English.
        expect(text).to.match(/\((lunes|martes|miércoles|jueves|viernes|sábado|domingo), \d{1,2} de /);
        expect(text).to.contain('9:00 a.m.');
      });

    // ── 3. Quote: save (no send), mark Sent, open the public page ────────────
    cy.visit('/dashboard/quotes');
    cy.contains('button', /new quote/i, { timeout: 20000 }).click();
    cy.contains(/quick quote/i, { timeout: 10000 }).click();
    cy.get('.fixed.inset-0', { timeout: 10000 }).within(() => {
      cy.get('select').first().should('not.be.disabled').select(name);
      cy.get('input[placeholder="Description"]').first().clear().type('Corte de césped');
      cy.get('input[placeholder="Qty"]').first().type('{selectall}1').should('have.value', '1');
      cy.get('input[placeholder="Price"]').first().type('{selectall}1234.5').should('have.value', '1234.5');
      cy.get('input[aria-label="Tax rate percent"]').type('{selectall}0').should('have.value', '0');
      // "Save Quote" only — NOT "Save & Send".
      cy.contains('button', /^\s*save quote\s*$/i).click();
    });
    cy.contains('tr', name, { timeout: 40000 }).within(() => {
      cy.get('select').select('Sent');
    });
    cy.contains('tr', name)
      .find('a[href*="/quote/"]')
      .invoke('attr', 'href')
      .then((href) => {
        cy.visit(href);
        cy.get('body', { timeout: 30000 }).should(($body) => {
          const text = visibleText($body);
          if (text.includes(en.quote.quoteNotFound) || text.includes(es.quote.quoteNotFound)) {
            throw new Error(`Public quote page shows "not found". ${describePage($body)}`);
          }
          expect(text, describePage($body)).to.contain(es.quote.quoteNumber);
          expect(text, 'quote page fell back to English').not.to.contain(en.quote.quoteNumber);
          expect(text, 'money in es-US').to.contain('$1,234.50');
        });
      });

    // ── 4. Invoice: save (no send), Mark Paid (receipt stubbed), open it ─────
    let invoiceId;
    // Mark Paid fires a receipt email/text through this endpoint: stub it so
    // nothing is sent, and take the invoice id from the request.
    cy.intercept('POST', '**/api/invoice/receipt*', (req) => {
      invoiceId = req.body.invoiceId;
      req.reply({ statusCode: 200, body: { ok: true, stubbedByCypress: true } });
    }).as('receipt');

    cy.visit('/dashboard/invoices');
    cy.contains('button', /new invoice/i, { timeout: 20000 }).click();
    cy.get('.fixed.inset-0', { timeout: 10000 }).within(() => {
      cy.get('select').first().should('not.be.disabled').select(name);
      cy.get('input[placeholder="Description"]').first().clear().type('Corte de césped');
      cy.get('input[placeholder="Qty"]').first().type('{selectall}1').should('have.value', '1');
      cy.get('input[placeholder="Price"]').first().type('{selectall}100').should('have.value', '100');
      cy.contains('button', /^\s*save invoice\s*$/i).click();
    });
    cy.contains('tr', name, { timeout: 40000 }).within(() => {
      cy.contains('button', /^\s*mark paid\s*$/i).click();
    });
    cy.wait('@receipt').then(() => {
      expect(invoiceId, 'invoice id from the (stubbed) receipt request').to.match(/^[0-9a-f-]{36}$/);
      cy.visit(`/invoice/${invoiceId}`);
      cy.get('body', { timeout: 30000 }).should(($body) => {
        const text = visibleText($body);
        if (text.includes(en.invoice.invoiceNotFound) || text.includes(es.invoice.invoiceNotFound)) {
          throw new Error(`Public invoice page shows "not found". ${describePage($body)}`);
        }
        expect(text, describePage($body)).to.contain(es.invoice.paymentReceived);
        expect(text, 'invoice page fell back to English').not.to.contain(en.invoice.paymentReceived);
        expect(text, 'dates in es-US').to.match(SPANISH_MONTH);
      });
    });

    // ── Cleanup: quote, invoice, then the customer ───────────────────────────
    cy.on('window:confirm', () => true);
    cy.visit('/dashboard/quotes');
    cy.contains('tr', name, { timeout: 25000 }).within(() => {
      cy.contains('button', /^\s*delete\s*$/i).click();
    });
    cy.contains('tr', name).should('not.exist');

    cy.visit('/dashboard/invoices');
    cy.contains('tr', name, { timeout: 25000 }).within(() => {
      cy.contains('button', /^\s*delete\s*$/i).click();
    });
    cy.contains('tr', name).should('not.exist');

    cy.visit('/dashboard/customers');
    cy.searchCustomers(name);
    cy.contains(name).should('be.visible');
    cy.contains('button', /^\s*delete\s*$/i).click();
    cy.contains(name).should('not.exist');
  });
});
