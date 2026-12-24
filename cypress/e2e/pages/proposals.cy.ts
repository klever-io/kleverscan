/// <reference types="cypress" />

/**
 * Proposals list E2E: every request the page makes is stubbed from fixtures
 * under cypress/fixtures/proposals, so nothing depends on chain data or on
 * the shared API's rate limit.
 */

const ROW_SELECTOR = '[data-testid^="table-row-"]';
const LINK_SELECTOR = '[data-testid="proposal-link"]';
const STATUS_FILTER = '[data-testid="filter-proposal-status"]';
const APPROVAL_FILL = '[data-testid="approval-fill"]';
const REQUEST_TIMEOUT = 20000;

/** Cypress defaults to 1000px, which renders the card layout. */
const CARD_VIEWPORT: [number, number] = [1000, 660];
const ROW_VIEWPORT: [number, number] = [1400, 900];

const COUNTS: Record<string, number> = {
  total: 12,
  ActiveProposal: 2,
  ApprovedProposal: 7,
  DeniedProposal: 3,
};

const EXPLANATION = 'The committee is made up of KFI holders';

type Mode = 'ok' | 'error';
interface IStubOptions {
  rows?: Mode | 'empty';
  counts?: Mode;
  params?: Mode;
}

const envelope = (data: unknown, pagination: unknown) => ({
  data,
  pagination,
  error: '',
  code: 'successful',
});

const failure = {
  data: null,
  error: 'stubbed failure',
  code: 'internal_error',
};

/**
 * Row requests get an alias per status and page (`rows_all_p1`,
 * `rows_ApprovedProposal_p1`), so a wait can only be satisfied by the request
 * it is about. Count requests are the `limit=1` calls of the summary.
 */
const stubProposalApis = ({
  rows = 'ok',
  counts = 'ok',
  params = 'ok',
}: IStubOptions = {}): void => {
  cy.fixture('proposals/list-page1').then(page1 => {
    cy.fixture('proposals/list-page2').then(page2 => {
      cy.fixture('proposals/network-parameters').then(parameters => {
        cy.intercept('GET', '**/proposals/list*', req => {
          const url = new URL(req.url);
          const status = url.searchParams.get('status') ?? '';
          const page = url.searchParams.get('page') ?? '1';

          if (url.searchParams.get('limit') === '1') {
            req.alias = status ? `count_${status}` : 'count_total';
            if (counts === 'error') {
              return req.reply({ statusCode: 500, body: failure });
            }
            return req.reply({
              statusCode: 200,
              body: envelope(
                { proposals: [] },
                { totalRecords: COUNTS[status || 'total'] },
              ),
            });
          }

          req.alias = `rows_${status || 'all'}_p${page}`;
          if (rows === 'error') {
            return req.reply({ statusCode: 500, body: failure });
          }
          if (rows === 'empty') {
            return req.reply({
              statusCode: 200,
              body: envelope(
                { proposals: [] },
                { totalPages: 0, totalRecords: 0 },
              ),
            });
          }
          if (status) {
            const matching = page1.data.proposals.filter(
              (proposal: { proposalStatus: string }) =>
                proposal.proposalStatus === status,
            );
            return req.reply({
              statusCode: 200,
              body: envelope({ proposals: matching }, page1.pagination),
            });
          }
          return req.reply({
            statusCode: 200,
            body: page === '2' ? page2 : page1,
          });
        });

        cy.intercept('GET', '**/network/network-parameters*', req => {
          if (params === 'error') {
            return req.reply({ statusCode: 500, body: failure });
          }
          return req.reply({ statusCode: 200, body: parameters });
        }).as('networkParams');
      });
    });
  });
};

const searchParamOf = (requestUrl: string, name: string): string | null =>
  new URL(requestUrl).searchParams.get(name);

describe('Proposals Page', () => {
  beforeEach(() => {
    cy.viewport(...CARD_VIEWPORT);
  });

  describe('card layout', () => {
    beforeEach(() => {
      stubProposalApis();
      cy.visit('/proposals');
      cy.wait('@rows_all_p1', { timeout: REQUEST_TIMEOUT });
    });

    it('fills the summary tiles from the stubbed counts', () => {
      cy.get('[data-testid="proposals-summary"]', { timeout: REQUEST_TIMEOUT })
        .should('be.visible')
        .within(() => {
          cy.get('[data-testid="summary-tile-total"]').contains(/^12$/);
          cy.get('[data-testid="summary-tile-active"]').contains(/^2$/);
          cy.get('[data-testid="summary-tile-approved"]').contains(/^7$/);
          cy.get('[data-testid="summary-tile-denied"]').contains(/^3$/);
        });
    });

    it('renders one card per proposal, each linking to its detail page', () => {
      cy.get(ROW_SELECTOR, { timeout: REQUEST_TIMEOUT }).should(
        'have.length',
        5,
      );
      [25, 24, 23, 22, 21].forEach(id => {
        cy.get(`a${LINK_SELECTOR}[href="/proposal/${id}"]`).should('exist');
      });
    });

    it('opens the proposal from a click on the card itself', () => {
      // Inside the padding: the exact corner pixel lies outside the rounding.
      cy.get('[data-testid="table-row-1"]', { timeout: REQUEST_TIMEOUT }).then(
        $card => {
          const box = $card[0].getBoundingClientRect();
          cy.wrap($card).click(box.width - 6, box.height - 6);
        },
      );
      cy.location('pathname').should('eq', '/proposal/24');
    });

    it('still opens the account from the proposer address on a card', () => {
      cy.get('[data-testid="table-row-1"]', { timeout: REQUEST_TIMEOUT })
        .find('a[href^="/account/"]')
        .click();
      cy.location('pathname').should('match', /^\/account\/klv1/);
    });

    it('shows the number and the status on each card', () => {
      cy.get('[data-testid="table-row-0"]', { timeout: REQUEST_TIMEOUT })
        .should('contain.text', '#25')
        .and('contain.text', 'Active');
      cy.get('[data-testid="table-row-2"]')
        .should('contain.text', '#23')
        .and('contain.text', 'Denied');
    });
  });

  describe('row layout', () => {
    beforeEach(() => {
      cy.viewport(...ROW_VIEWPORT);
      stubProposalApis();
      cy.visit('/proposals');
      cy.wait('@rows_all_p1', { timeout: REQUEST_TIMEOUT });
    });

    it('shows the column headers in order', () => {
      cy.get('[data-testid="table-header"]', { timeout: REQUEST_TIMEOUT })
        .should('be.visible')
        .children()
        .should($headers => {
          expect(
            Array.from($headers).map(header => header.textContent),
          ).to.deep.eq([
            'Proposal',
            'Status',
            'Proposer',
            'Start epoch',
            'End epoch',
            'Yes votes',
            'Approval',
            'Parameters',
          ]);
        });
    });

    it('lays a row out in one cell per column', () => {
      const proposer =
        'klv1proposerone' + 'q'.repeat(62 - 'klv1proposerone'.length);
      cy.get('[data-testid="table-row-0"]', { timeout: REQUEST_TIMEOUT })
        .should('have.length', 8)
        .then($cells => {
          const cell = (index: number) => cy.wrap($cells.eq(index));
          cell(0).should('contain.text', '#25');
          cell(0)
            .find(LINK_SELECTOR)
            .should('have.attr', 'href', '/proposal/25');
          cell(1).should('contain.text', 'Active');
          cell(2)
            .find('a:not([data-testid="row-link"])')
            .should('have.attr', 'href', `/account/${proposer}`);
          cell(3).should('have.text', '300');
          // The list shows the last epoch of voting, one below the API value.
          cell(4).should('have.text', '310');
          cell(5).should('contain.text', '52 KFI');
          cell(6).should('contain.text', '52.00%');
          cell(7).should('contain.text', 'Block Rewards');
        });
    });

    it('opens the proposal from a click anywhere in the row', () => {
      // The end-epoch cell holds plain text only, so the click lands on the row.
      // Low in the cell: a link that only covers the text line would miss it.
      cy.get('[data-testid="table-row-1"]', { timeout: REQUEST_TIMEOUT })
        .eq(4)
        .then($cell => {
          const box = $cell[0].getBoundingClientRect();
          cy.wrap($cell).click(6, box.height - 6);
        });
      cy.location('pathname').should('eq', '/proposal/24');
    });

    it('still opens the account from the proposer address in a row', () => {
      cy.get('[data-testid="table-row-1"]', { timeout: REQUEST_TIMEOUT })
        .eq(2)
        .find('a:not([data-testid="row-link"])')
        .click();
      cy.location('pathname').should('match', /^\/account\/klv1/);
    });

    it('copies from the button beside the proposer without leaving the list', () => {
      cy.get('[data-testid="table-row-1"]', { timeout: REQUEST_TIMEOUT })
        .eq(2)
        .find('button')
        .click();
      // Give a wrongly triggered navigation the time to happen.
      cy.wait(500);
      cy.location('pathname').should('eq', '/proposals');
    });

    it('counts the extra parameters of a multi-parameter proposal', () => {
      cy.get('[data-testid="table-row-1"]', { timeout: REQUEST_TIMEOUT })
        .eq(7)
        .should('contain.text', 'Fee per Data Byte')
        .and('contain.text', '+1');
    });

    it('draws a wider approval fill for 52% than for 5%', () => {
      const fillOf = (row: number) =>
        cy.get(`[data-testid="table-row-${row}"]`).eq(6).find(APPROVAL_FILL);

      fillOf(2).should('have.attr', 'style').and('include', 'width: 5%');
      fillOf(0).should('have.attr', 'style').and('include', 'width: 52%');
      fillOf(0).should($wide => {
        const narrow = Cypress.$(
          `[data-testid="table-row-2"]:eq(6) ${APPROVAL_FILL}`,
        )[0];
        expect(narrow, 'fill of the 5% row').to.exist;
        expect($wide[0].getBoundingClientRect().width).to.be.greaterThan(
          narrow.getBoundingClientRect().width,
        );
      });
    });
  });

  describe('status filter', () => {
    beforeEach(() => {
      stubProposalApis();
    });

    it('requests the API status name and drops the page', () => {
      cy.visit('/proposals?page=2');
      cy.wait('@rows_all_p2', { timeout: REQUEST_TIMEOUT });
      cy.get(`a${LINK_SELECTOR}[href="/proposal/20"]`).should('exist');

      cy.get(`${STATUS_FILTER} [data-testid="selector"]`).click();
      cy.get('[data-testid="selector-item"]').contains('Approved').click();

      cy.wait('@rows_ApprovedProposal_p1')
        .its('request.url')
        .should(requestUrl => {
          expect(searchParamOf(requestUrl, 'status')).to.eq('ApprovedProposal');
        });
      cy.location('search')
        .should('include', 'status=ApprovedProposal')
        .and('not.include', 'page=');
      cy.get(LINK_SELECTOR).should('have.length', 2);
    });

    it('sends an empty status for an unknown value and shows All', () => {
      cy.visit('/proposals?status=bogus');
      cy.wait('@rows_all_p1', { timeout: REQUEST_TIMEOUT })
        .its('request.url')
        .should(requestUrl => {
          expect(searchParamOf(requestUrl, 'status') ?? '').to.eq('');
        });
      cy.get(LINK_SELECTOR).should('have.length', 5);
      cy.get(`${STATUS_FILTER} [data-testid="selector"]`).should(
        'contain.text',
        'All',
      );
    });
  });

  describe('tabs', () => {
    beforeEach(() => {
      stubProposalApis();
    });

    it('opens Network Parameters, dropping status and page, with no paging controls', () => {
      cy.visit('/proposals?status=ApprovedProposal&page=2');
      cy.wait('@rows_ApprovedProposal_p2', { timeout: REQUEST_TIMEOUT });
      // Both controls exist on the proposals tab, so their absence below means something.
      cy.contains('Items per page').should('exist');
      cy.get('[data-testid="tab-content-0"]')
        .contains('span', /^2$/)
        .should('exist');

      cy.get('[data-testid="tab"]').contains('Network Parameters').click();
      cy.wait('@networkParams', { timeout: REQUEST_TIMEOUT });

      cy.location('search')
        .should('include', 'tab=parameters')
        .and('not.include', 'status')
        .and('not.include', 'page');
      cy.contains(ROW_SELECTOR, 'Block Rewards', {
        timeout: REQUEST_TIMEOUT,
      })
        .should('contain.text', '#6')
        .and('contain.text', '2 KLV');
      cy.contains(ROW_SELECTOR, 'Max Epochs to Clear Unclaimed').should(
        'contain.text',
        '5 Epochs',
      );
      cy.get(ROW_SELECTOR).should('have.length', 4);
      cy.contains('Items per page').should('not.exist');
      cy.get('[data-testid="tab-content-1"]')
        .contains('span', /^2$/)
        .should('not.exist');
    });

    it('opens Network Parameters from the legacy label', () => {
      cy.visit('/proposals?tab=Network+Parameters');
      cy.wait('@networkParams', { timeout: REQUEST_TIMEOUT });
      cy.get('[data-testid="tab-content-1"]').should('exist');
      cy.contains(ROW_SELECTOR, 'Block Rewards', {
        timeout: REQUEST_TIMEOUT,
      }).should('exist');
    });

    it('opens Proposals for an unknown tab value', () => {
      cy.visit('/proposals?tab=nonsense');
      cy.wait('@rows_all_p1', { timeout: REQUEST_TIMEOUT });
      cy.get('[data-testid="tab-content-0"]').should('exist');
      cy.get(LINK_SELECTOR).should('have.length', 5);
    });
  });

  describe('pagination', () => {
    it('requests page 2 when page 2 is clicked', () => {
      stubProposalApis();
      cy.visit('/proposals');
      cy.wait('@rows_all_p1', { timeout: REQUEST_TIMEOUT });
      cy.get(`a${LINK_SELECTOR}[href="/proposal/25"]`).should('exist');

      cy.get('[data-testid="tab-content-0"]').contains('span', /^2$/).click();

      cy.wait('@rows_all_p2')
        .its('request.url')
        .should(requestUrl => {
          expect(searchParamOf(requestUrl, 'page')).to.eq('2');
        });
      cy.location('search').should('include', 'page=2');
      cy.get(`a${LINK_SELECTOR}[href="/proposal/20"]`).should('exist');
    });
  });

  describe('empty and failing requests', () => {
    it('shows the empty state for an empty list', () => {
      stubProposalApis({ rows: 'empty' });
      cy.visit('/proposals');
      cy.wait('@rows_all_p1', { timeout: REQUEST_TIMEOUT });

      cy.get('[data-testid="table-empty"]', {
        timeout: REQUEST_TIMEOUT,
      }).should('be.visible');
      cy.get(ROW_SELECTOR).should('not.exist');
    });

    it('survives a failed list request and keeps the summary text', () => {
      stubProposalApis({ rows: 'error' });
      cy.visit('/proposals');
      cy.wait('@rows_all_p1', { timeout: REQUEST_TIMEOUT });

      cy.get('[data-testid="table-empty"]', {
        timeout: REQUEST_TIMEOUT,
      }).should('be.visible');
      cy.contains('Retry').should('be.visible');
      cy.get(ROW_SELECTOR).should('not.exist');
      cy.get('h1').contains('Proposals').should('be.visible');
      cy.contains(EXPLANATION).should('be.visible');
    });

    it('shows -- in the tiles when only the summary counts fail', () => {
      stubProposalApis({ counts: 'error' });
      cy.visit('/proposals');
      cy.wait('@rows_all_p1', { timeout: REQUEST_TIMEOUT });
      cy.wait('@count_total', { timeout: REQUEST_TIMEOUT });

      cy.get(LINK_SELECTOR, { timeout: REQUEST_TIMEOUT }).should(
        'have.length',
        5,
      );
      cy.get('[data-testid="proposals-summary"]', {
        timeout: REQUEST_TIMEOUT,
      }).within(() => {
        ['total', 'active', 'approved', 'denied'].forEach(tile => {
          cy.get(`[data-testid="summary-tile-${tile}"]`).contains(/^--$/);
        });
        cy.contains(/^0$/).should('not.exist');
      });
    });

    it('shows the empty state when the parameters request fails', () => {
      stubProposalApis({ params: 'error' });
      cy.visit('/proposals?tab=parameters');
      cy.wait('@networkParams', { timeout: REQUEST_TIMEOUT });

      cy.get('[data-testid="table-empty"]', {
        timeout: REQUEST_TIMEOUT,
      }).should('be.visible');
      cy.get(ROW_SELECTOR).should('not.exist');
    });
  });
});
