/// <reference types="cypress" />

const ADDRESS =
  'klv1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpgm89z';

const FEE_TEXT = /^\d+\.\d{6}\s+KLV$/;

interface IVisitOptions {
  query?: string;
  stubClipboard?: boolean;
}

const visitCreateTransaction = ({
  query = '',
  stubClipboard = false,
}: IVisitOptions = {}) => {
  cy.intercept('GET', '**/network/network-parameters*', {
    fixture: 'create_transaction_network_parameters.json',
  }).as('networkParams');
  cy.intercept('GET', /\/address\//, {
    body: {
      data: { account: { permissions: [] } },
      error: '',
      code: 'successful',
    },
  }).as('address');

  cy.visit(`/create-transaction${query}`, {
    onBeforeLoad(win) {
      win.localStorage.setItem('connectWallet', 'seen');
      if (stubClipboard) {
        cy.stub(win.navigator.clipboard, 'writeText')
          .as('writeText')
          .resolves();
        Object.defineProperty(win.navigator, 'share', {
          value: undefined,
          configurable: true,
        });
      }
    },
  });

  cy.wait('@networkParams');
  cy.get('form').should('have.length.at.least', 1);
  cy.contains('[role="status"]', 'Loading form').should('not.exist');
  cy.get('[aria-label="Calculating fee"]').should('not.exist');
};

const summaryCard = () => cy.contains('Estimated fees').parent();

const typeSelectControl = () =>
  cy
    .contains('Transaction type')
    .parent()
    .find('.react-select__control')
    .filter(':visible')
    .first();

const advancedHeader = () =>
  cy.contains('button[aria-expanded]', 'Advanced options');

const toggleSwitch = (label: string) =>
  cy.get(`input[aria-label="${label}"]`).click({ force: true });

describe('Create Transaction page', () => {
  it('loads with the default form and fee summary', () => {
    visitCreateTransaction();

    cy.contains('h1', 'Create Transaction').should('be.visible');
    cy.contains(
      'Pick a transaction type, fill in the form and press Create Transaction.',
    ).should('be.visible');
    cy.contains('Transaction type').should('be.visible');
    cy.get('.react-select__single-value')
      .first()
      .should('have.text', 'Transfer');
    cy.contains('Transfer assets to another wallet.').should('be.visible');
    cy.contains('KApp fee').should('be.visible');
    cy.get('form').should('have.length', 1);

    summaryCard().within(() => {
      cy.contains('span', 'KApp fee')
        .next('b')
        .invoke('text')
        .should('match', FEE_TEXT);
      cy.contains('span', 'Bandwidth fee')
        .next('b')
        .invoke('text')
        .should('match', FEE_TEXT);
      cy.contains('span', 'Total')
        .next('b')
        .invoke('text')
        .should('match', FEE_TEXT);
      cy.get('button').should('have.length', 1);
      cy.get('button').filter(':visible').should('have.length', 1);
      cy.contains('button', 'Connect wallet').should('be.visible');
    });
    summaryCard().should('not.contain.text', 'NaN');
    // The wallet library polls about 4.5s for the extension before it reports "not installed".
    cy.contains('Your wallet is not connected.', { timeout: 10000 }).should(
      'be.visible',
    );
  });

  [390, 768, 1024, 1025, 1440].forEach(width => {
    it(`has no horizontal scroll at ${width}px`, () => {
      cy.viewport(width, 900);
      visitCreateTransaction();

      cy.document().then(doc => {
        expect(doc.documentElement.scrollWidth).to.be.at.most(
          doc.documentElement.clientWidth,
        );
      });
    });
  });

  it('places the summary beside the form at 1440px', () => {
    cy.viewport(1440, 900);
    visitCreateTransaction();

    cy.get('form')
      .first()
      .then($form => {
        const form = $form[0].getBoundingClientRect();
        summaryCard().then($summary => {
          const summary = $summary[0].getBoundingClientRect();
          expect(summary.left).to.be.at.least(form.right - 1);
        });
      });
  });

  it('places the summary below the form at 1024px', () => {
    cy.viewport(1024, 900);
    visitCreateTransaction();

    cy.get('form')
      .first()
      .then($form => {
        const form = $form[0].getBoundingClientRect();
        summaryCard().then($summary => {
          const summary = $summary[0].getBoundingClientRect();
          expect(summary.top).to.be.at.least(form.bottom - 1);
        });
      });
  });

  it('switches the form when another type is picked', () => {
    visitCreateTransaction();

    typeSelectControl().click();
    cy.contains('.react-select__option', 'Set Account Name').click();

    cy.contains('Set a new name for the current account.').should('be.visible');
    cy.get('input[name="name"]').should('exist');
    cy.get('input[name="receiver"]').should('not.exist');
    cy.url().should('include', 'contract=SetAccountNameContract');
  });

  it('preselects the type from the contract query', () => {
    visitCreateTransaction({ query: '?contract=FreezeContract' });

    cy.get('.react-select__single-value').first().should('have.text', 'Freeze');
    cy.contains('Freeze a chosen amount of an asset or collection.').should(
      'be.visible',
    );
  });

  it('prefills the transfer form from contractDetails', () => {
    const details = encodeURIComponent(
      JSON.stringify({ amount: 1.5, receiver: ADDRESS }),
    );
    visitCreateTransaction({
      query: `?contract=TransferContract&contractDetails=${details}`,
    });

    cy.get('input[name="amount"]').should('have.value', '1.5');
    cy.get('input[name="receiver"]').should('have.value', ADDRESS);
  });

  it('renders the empty form for a malformed contractDetails', () => {
    visitCreateTransaction({
      query: '?contract=TransferContract&contractDetails=%7Bnot-json',
    });

    cy.get('form').should('have.length', 1);
    cy.get('input[name="amount"]').should('have.value', '');
    cy.get('input[name="receiver"]').should('have.value', '');
    cy.contains('Application error').should('not.exist');
    cy.get('nextjs-portal').should('not.exist');
  });

  it('clears the typed values with Clear form', () => {
    visitCreateTransaction();

    cy.get('input[name="amount"]').type('2');
    cy.get('input[name="receiver"]').type(ADDRESS);
    cy.get('input[name="amount"]').should('have.value', '2');
    cy.get('input[name="receiver"]').should('have.value', ADDRESS);

    cy.contains('button', 'Clear form').click();

    cy.get('input[name="amount"]').should('have.value', '');
    cy.get('input[name="receiver"]').should('have.value', '');
  });

  it('copies a share link carrying the type and the amount', () => {
    visitCreateTransaction({ stubClipboard: true });

    cy.get('input[name="amount"]').type('1.5');
    cy.contains('button', 'Share link').click();

    cy.get('@writeText').should('have.been.calledOnce');
    cy.get('@writeText').then(stub => {
      const copied = String(
        (stub as unknown as sinon.SinonStub).firstCall.args[0],
      );
      const url = new URL(copied);
      expect(url.searchParams.get('contract')).to.eq('TransferContract');
      const details = JSON.parse(
        url.searchParams.get('contractDetails') || '{}',
      );
      expect(details.amount).to.eq(1.5);
    });
  });

  it('toggles the advanced options disclosure', () => {
    visitCreateTransaction();

    advancedHeader().should('have.attr', 'aria-expanded', 'false');
    advancedHeader().click();
    advancedHeader().should('have.attr', 'aria-expanded', 'true');
    cy.contains('Asset to pay fees with').should('be.visible');
    advancedHeader().click();
    advancedHeader().should('have.attr', 'aria-expanded', 'false');
    cy.contains('Asset to pay fees with').should('not.exist');
  });

  it('builds and edits a queue in multiple transactions mode', () => {
    visitCreateTransaction();

    advancedHeader().click();
    toggleSwitch('Multiple transactions in one');

    cy.contains('Queue (1)').should('be.visible');
    cy.contains('+ Add transaction').should('be.visible');
    summaryCard()
      .contains('button', 'Broadcast queue (1)')
      .should('be.visible');

    cy.contains('+ Add transaction').click();
    cy.contains('Queue (2)').should('be.visible');
    cy.get('form').should('have.length', 2);
    cy.get('form:visible').should('have.length', 1);
    summaryCard()
      .contains('button', 'Broadcast queue (2)')
      .should('be.visible');

    cy.get('button[aria-pressed]').should('have.length', 2);
    cy.get('button[aria-pressed]').eq(0).click();
    cy.get('button[aria-pressed]')
      .eq(0)
      .should('have.attr', 'aria-pressed', 'true');
    cy.get('form').eq(0).should('be.visible');
    cy.get('form').eq(1).should('not.be.visible');

    cy.get('button[aria-pressed]').eq(1).click();
    cy.get('button[aria-pressed]')
      .eq(1)
      .should('have.attr', 'aria-pressed', 'true');
    cy.get('form').eq(1).should('be.visible');
    cy.get('form').eq(0).should('not.be.visible');

    cy.get('button[aria-label^="Remove transaction 2"]').click();
    cy.contains('Queue (1)').should('be.visible');
    cy.get('form').should('have.length', 1);
    summaryCard()
      .contains('button', 'Broadcast queue (1)')
      .should('be.visible');
    cy.get('button[aria-label^="Remove transaction"]').should('not.exist');
  });

  it('shows a required error on an untouched receiver field after blur', () => {
    visitCreateTransaction();

    cy.get('input[name="receiver"]').focus();
    cy.get('input[name="receiver"]').blur();

    cy.contains('This field is required').should('be.visible');
  });

  it('opens the advanced options from the keyboard', () => {
    visitCreateTransaction();

    cy.contains('button', 'Metadata').focus();
    cy.realPress('Tab');
    cy.focused().should('contain.text', 'Advanced options');
    cy.focused().should('have.attr', 'aria-expanded', 'false');
    cy.realPress('Enter');
    advancedHeader().should('have.attr', 'aria-expanded', 'true');
  });
});
