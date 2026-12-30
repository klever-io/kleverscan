/// <reference types="cypress" />

/**
 * Proposal detail E2E. The page loads its proposal in getServerSideProps, which
 * cy.intercept cannot stub, so these tests resolve a real proposal number from
 * the list API at runtime and assert on structure only. The voters table is
 * fetched in the browser and is stubbed from fixtures.
 */

const API_BASE =
  Cypress.expose('DEFAULT_API_HOST') || 'https://api.testnet.klever.org';
const API_VERSION = Cypress.expose('DEFAULT_API_VERSION') || 'v1.0';

const REQUEST_TIMEOUT = 20000;
// Above the worst client load: four 10s request timeouts plus 7s of retry delay.
const SETTLE_TIMEOUT = 60000;
const ROW_VIEWPORT: [number, number] = [1400, 900];
const OVERVIEW = '[aria-label="Overview"]';
const VOTES = '[aria-label="Votes"]';
const VOTERS = '[aria-label="Voters"]';
const VOTE_FILTER = '[data-testid="filter-vote-type"]';
const SKELETON = '[data-testid="skeleton"]';
const CARD_FAILURE = 'main [role="alert"], section [role="alert"]';

const OVERVIEW_LABELS = [
  'Proposal',
  'Status',
  'Proposer',
  'Hash',
  'Created epoch',
  'Ending epoch',
  'Current epoch',
  'Parameters',
  'Description',
];

const backoff = (): Cypress.Chainable<void> =>
  cy.then(() => Cypress.Promise.delay(3000) as unknown as void);

const requestProposalList = (
  status: string,
  retriesLeft = 5,
): Cypress.Chainable<Cypress.Response<any>> =>
  cy
    .request({
      url: `${API_BASE}/${API_VERSION}/proposals/list`,
      qs: { status, limit: 1, page: 1 },
      failOnStatusCode: false,
      timeout: REQUEST_TIMEOUT,
    })
    .then(res => {
      // Full suite can 429 the shared API; back off and retry.
      if (res.status === 429 && retriesLeft > 0) {
        return backoff().then(() =>
          requestProposalList(status, retriesLeft - 1),
        );
      }
      return cy.wrap(res);
    });

/** Resolves to the first proposal id for the status, or null when there is none. */
const firstProposalId = (status: string): Cypress.Chainable<number | null> =>
  requestProposalList(status).then(res => {
    expect(res.status, `proposals/list ${status || 'any'} HTTP status`).to.eq(
      200,
    );
    const id = res.body?.data?.proposals?.[0]?.proposalId;
    return cy.wrap(typeof id === 'number' ? id : null);
  });

type PageState = 'loaded' | 'failed' | 'pending';

// The skeleton shows the same labels and "Your total staked" as a loaded
// proposal; only a loaded one shows its number and has no skeleton left.
const pageState = ($body: JQuery<HTMLElement>): PageState => {
  const $overview = $body.find(OVERVIEW);
  const failed =
    $body.find(CARD_FAILURE).length > 0 ||
    $body.find('h1').text().includes('Page not found');
  if (failed) return 'failed';
  const loaded =
    $body.find('h1').text().includes('Proposals Details') &&
    $overview.length === 1 &&
    $overview.find(SKELETON).length === 0 &&
    /#\d/.test($overview.text());
  return loaded ? 'loaded' : 'pending';
};

/** A 429 or an outage renders a 404 or the card failure, so both are retried. */
const visitProposal = (id: number, retriesLeft = 3): void => {
  cy.visit(`/proposal/${id}`, { timeout: 60000, failOnStatusCode: false });
  // Waits out the skeleton: the browser retries a failed server-side fetch.
  cy.get('body', { timeout: SETTLE_TIMEOUT })
    .should($body => {
      expect(pageState($body), 'proposal page state').not.to.eq('pending');
    })
    .then($body => {
      if (pageState($body) === 'loaded') return;
      if (retriesLeft <= 0) {
        throw new Error(
          `Proposal page did not load for #${id} after retries (likely API 429 / notFound)`,
        );
      }
      backoff().then(() => visitProposal(id, retriesLeft - 1));
    });
};

describe('Proposal Details Page', () => {
  let proposalId: number;

  before(() => {
    firstProposalId('').then(id => {
      expect(id, 'a proposal exists on the network').to.be.a('number');
      proposalId = id as number;
    });
  });

  beforeEach(() => {
    cy.viewport(...ROW_VIEWPORT);
  });

  it('renders the overview, the vote summary and the voters section', () => {
    visitProposal(proposalId);

    cy.get(OVERVIEW, { timeout: REQUEST_TIMEOUT })
      .invoke('text')
      .should(text => {
        let position = 0;
        OVERVIEW_LABELS.forEach(label => {
          const found = text.indexOf(label, position);
          expect(found, `"${label}" after position ${position}`).to.be.gte(0);
          position = found + label.length;
        });
      });

    cy.get(VOTES).within(() => {
      cy.get(SKELETON).should('not.exist');
      ['Total voted', 'Yes', 'No', 'To pass'].forEach(label => {
        cy.contains(label).should('exist');
      });
      cy.get('[data-testid="vote-bar"]').should('exist');
    });

    cy.get(VOTERS).within(() => {
      cy.get(VOTE_FILTER).should('exist');
      cy.get('[data-testid^="table-row-"], [data-testid="table-empty"]', {
        timeout: REQUEST_TIMEOUT,
      }).should('exist');
    });
  });

  describe('voters', () => {
    beforeEach(() => {
      cy.fixture('proposals/voters-yes').then(yes => {
        cy.fixture('proposals/voters-no').then(no => {
          cy.intercept('GET', `**/proposals/${proposalId}*`, req => {
            const url = new URL(req.url);
            // Anything without voter paging is the proposal itself; keep it real.
            if (!url.searchParams.has('pageVoters')) return;
            const choice = url.searchParams.get('voteType') === '1' ? no : yes;
            req.alias = choice === no ? 'votersNo' : 'votersYes';
            req.reply({
              statusCode: 200,
              body: {
                ...choice,
                data: {
                  proposal: { ...choice.data.proposal, proposalId },
                },
              },
            });
          });
        });
      });
    });

    it('lists the stubbed voters and requests the No votes when the filter changes', () => {
      visitProposal(proposalId);
      cy.wait('@votersYes', { timeout: REQUEST_TIMEOUT });

      cy.get('[data-testid="table-row-2"]', { timeout: REQUEST_TIMEOUT })
        .should('have.length', 5)
        .then($cells => {
          const address =
            'klv1voteryesthree' + 'q'.repeat(62 - 'klv1voteryesthree'.length);
          cy.wrap($cells.eq(0))
            .find('a')
            .should('have.attr', 'href', `/account/${address}`);
          cy.wrap($cells.eq(1)).should('contain.text', 'Yes');
          cy.wrap($cells.eq(2))
            .invoke('text')
            .should('match', /\d KFI$/);
          cy.wrap($cells.eq(3)).should('have.text', '5.000%');
          cy.wrap($cells.eq(4))
            .invoke('text')
            .should('match', /^\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}$/);
        });
      cy.get('[data-testid="table-row-0"]')
        .eq(3)
        .should('have.text', '25.000%');
      cy.get('[data-testid="table-row-3"]').should('not.exist');

      cy.get(`${VOTE_FILTER} [data-testid="selector"]`).click();
      cy.contains('[data-testid="selector-item"]', /^No$/).click();

      cy.wait('@votersNo')
        .its('request.url')
        .should(requestUrl => {
          expect(new URL(requestUrl).searchParams.get('voteType')).to.eq('1');
        });
      cy.location('search').should('include', 'vote=no');
      cy.location('search').should('not.include', 'page=');
      cy.location('pathname').should('include', `/proposal/${proposalId}`);
      cy.get('[data-testid="table-row-1"]', { timeout: REQUEST_TIMEOUT })
        .eq(1)
        .should('contain.text', 'No');
      cy.get('[data-testid="table-row-2"]').should('not.exist');
    });
  });

  describe('not found', () => {
    ['99999999', 'abc', '-1', '1.5'].forEach(segment => {
      it(`answers 404 for /proposal/${segment}`, () => {
        const url = `/proposal/${segment}`;
        cy.request({ url, failOnStatusCode: false })
          .its('status')
          .should('eq', 404);
        cy.visit(url, { failOnStatusCode: false });
        cy.get('h1', { timeout: REQUEST_TIMEOUT }).should(
          'contain.text',
          'Page not found!',
        );
      });
    });
  });

  describe('vote buttons', () => {
    it('hides the vote buttons for a proposal that is not active', function () {
      firstProposalId('DeniedProposal')
        .then(denied => {
          if (denied !== null) return cy.wrap(denied);
          return firstProposalId('ApprovedProposal');
        })
        .then(id => {
          if (id === null) {
            cy.log('No denied or approved proposal on this network');
            this.skip();
          }
          visitProposal(id as number);

          // Proof before the absences: the loaded proposal says it is closed.
          cy.get(OVERVIEW)
            .contains(/^(Denied|Approved)$/)
            .should('be.visible');
          cy.get(VOTES).find(SKELETON).should('not.exist');
          cy.contains('Your total staked', { timeout: REQUEST_TIMEOUT }).should(
            'be.visible',
          );
          cy.contains('Vote now').should('not.exist');
          cy.contains('button', 'Vote for').should('not.exist');
          cy.contains('button', 'Vote Against').should('not.exist');
        });
    });
  });
});
