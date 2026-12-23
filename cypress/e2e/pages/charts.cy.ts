/// <reference types="cypress" />

// Every request is stubbed: the page asks two routes per period, and the
// testnet proxy this suite runs against in CI rate-limits tightly.
const DAY = 24 * 60 * 60 * 1000;
// A pinned clock: the real one could cross UTC midnight during a run.
const NOW = Date.UTC(2026, 0, 15, 12);
const TODAY = Math.floor(NOW / DAY) * DAY;

const stats = (days: number) => ({
  data: {
    block_stats_by_day: Array.from({ length: days + 1 }, (_, index) => ({
      date: TODAY - index * DAY,
      totalMinted: 600_000_000_000,
      totalBurned: 150_000_000_000,
      totalBlockRewards: 300_000_000_000,
      totalTxRewards: 30_000_000_000,
      totalStakingRewards: 300_000_000_000,
      totalKappsFees: 20_000_000_000,
    })),
  },
  error: '',
});

// The day in progress carries a count that must never reach the page.
const counts = (days: number) => ({
  data: {
    number_by_day: Array.from({ length: days + 1 }, (_, index) => ({
      key: TODAY - index * DAY,
      doc_count: index === 0 ? 999_999 : 100,
    })),
  },
  error: '',
});

const stub = () => {
  cy.clock(NOW, ['Date']);
  cy.intercept('GET', '**/block/statistics-by-day/*', request => {
    const days = Number(request.url.split('/').pop());
    request.reply(stats(days));
  }).as('stats');
  cy.intercept('GET', '**/transaction/list/count/*', request => {
    const days = Number(request.url.split('/').pop()) - 1;
    request.reply(counts(days));
  }).as('counts');
};

describe('Charts Page', () => {
  it('shows the summary and four charts over completed days', () => {
    stub();
    cy.visit('/charts');
    cy.wait(['@stats', '@counts']);

    cy.get('[data-testid="charts-tile-transactions"]')
      .should('contain', '3,000')
      .and('contain', '100 per day');
    cy.get('[data-testid="charts-tile-net"]').should('contain', '13.5 M KLV');
    cy.get('section[data-testid^="chart-"]').should('have.length', 4);
    cy.get('section[data-testid="chart-transactions"]')
      .find('.recharts-area-curve')
      .should('exist');
    cy.get('section[data-testid="chart-pools"]')
      .find('.recharts-line-curve')
      .should('have.length', 2);
  });

  it('switches the period for the whole page and keeps it in the URL', () => {
    stub();
    cy.visit('/charts');
    cy.wait(['@stats', '@counts']);

    cy.contains('button', '7D').click();
    cy.wait('@stats')
      .its('request.url')
      .should('match', /by-day\/7$/);
    cy.location('search').should('eq', '?period=7');
    cy.get('[data-testid="charts-tile-transactions"]')
      .should('contain', 'Transactions (7D)')
      .and('contain', '700');

    cy.contains('button', '30D').click();
    cy.location('search').should('eq', '');
  });

  it('opens on the period in the URL and ignores a value it does not offer', () => {
    stub();
    cy.visit('/charts?period=90');
    cy.wait('@stats')
      .its('request.url')
      .should('match', /by-day\/90$/);
    cy.contains('button', '90D').should('have.attr', 'aria-pressed', 'true');

    cy.visit('/charts?period=Infinity');
    cy.wait('@stats')
      .its('request.url')
      .should('match', /by-day\/30$/);
    cy.contains('button', '30D').should('have.attr', 'aria-pressed', 'true');
  });

  it('says a chart failed to load and recovers on retry', () => {
    let fail = true;
    cy.clock(NOW, ['Date']);
    cy.intercept('GET', '**/block/statistics-by-day/*', request => {
      if (fail) request.reply({ statusCode: 500, body: { error: 'down' } });
      else request.reply(stats(30));
    }).as('stats');
    cy.intercept('GET', '**/transaction/list/count/*', request => {
      request.reply(counts(30));
    }).as('counts');

    cy.visit('/charts');
    // api.get tries three times before the page is told.
    cy.wait(['@stats', '@stats', '@stats', '@counts']);

    cy.get('section[data-testid="chart-pools"]')
      .should('contain', 'This chart could not be loaded.')
      .find('.recharts-line-curve')
      .should('not.exist');
    cy.get('section[data-testid="chart-transactions"]')
      .find('.recharts-area-curve')
      .should('exist');

    cy.then(() => {
      fail = false;
    });
    cy.get('section[data-testid="chart-pools"]')
      .contains('button', 'Try again')
      .click();
    cy.wait('@stats');
    cy.get('section[data-testid="chart-pools"]')
      .find('.recharts-line-curve')
      .should('have.length', 2);
    cy.get('[data-testid="charts-tile-minted"]').should('contain', '18 M KLV');
  });
});
