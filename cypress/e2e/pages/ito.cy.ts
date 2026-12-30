/// <reference types="cypress" />

/**
 * The ITO list, on stubbed `ito/list` and `assets/list` answers: the states
 * under test (a non-KLV price, a sold-out offering, an open whitelist, an
 * ended offering, a failed request) do not reliably exist on a live network.
 */

const ROW = '[data-testid^="table-row-"]';
const AVAILABILITY = '[data-testid="ito-availability"]';
const LOAD_ERROR = '[data-testid="ito-load-error"]';

const now = Math.floor(Date.now() / 1000);

const asset = (assetId: string, precision: number, assetType = 'Fungible') => ({
  assetId,
  precision,
  name: `${assetId.split('-')[0]} Project`,
  ticker: assetId.split('-')[0],
  assetType,
  logo: '',
  verified: false,
});

const assets = [
  asset('OPEN-1AAA', 2),
  asset('STBL-2BBB', 6),
  asset('FULL-3CCC', 0, 'NonFungible'),
  asset('LIST-4DDD', 0),
  asset('DONE-5EEE', 0),
  asset('SOON-6FFF', 0),
  asset('KLV', 6),
  asset('USDX-9ZZZ', 7),
];

const klvPack = (price: number) => ({
  key: 'KLV',
  packs: [{ amount: 100, price }],
});

const activeItos = [
  {
    assetId: 'OPEN-1AAA',
    isActive: true,
    maxAmount: 1_000_000,
    mintedAmount: 2_500,
    packData: [klvPack(1_000)],
  },
  {
    assetId: 'STBL-2BBB',
    isActive: true,
    maxAmount: 5_000_000_000,
    mintedAmount: 1_250_000_000,
    packData: [
      { key: 'USDX-9ZZZ', packs: [{ amount: 1_000_000, price: 500_000 }] },
    ],
  },
  {
    assetId: 'FULL-3CCC',
    isActive: true,
    maxAmount: 10_000,
    mintedAmount: 10_000,
    packData: [klvPack(2_000_000)],
  },
  {
    assetId: 'LIST-4DDD',
    isActive: true,
    maxAmount: 500,
    mintedAmount: 20,
    isWhitelistActive: true,
    whitelistStartTime: now - 100,
    whitelistEndTime: now + 86_400,
    whitelistInfo: [{ address: 'klv1notthiswallet', limit: 1 }],
    packData: [klvPack(3_000_000)],
  },
  {
    assetId: 'SOON-6FFF',
    isActive: true,
    startTime: now + 86_400,
    maxAmount: 500,
    mintedAmount: 0,
    packData: [klvPack(1_000_000)],
  },
];

const endedItos = [
  {
    assetId: 'DONE-5EEE',
    isActive: true,
    maxAmount: 100,
    mintedAmount: 40,
    endTime: now - 86_400,
    packData: [klvPack(1_000_000)],
  },
];

const listBody = (itos: unknown[]) => ({
  data: { itos },
  pagination: {
    self: 1,
    next: 1,
    previous: 1,
    perPage: 10,
    totalPages: 1,
    totalRecords: itos.length,
  },
  error: '',
  code: 'successful',
});

const stubAssets = () =>
  cy.intercept('GET', '**/assets/list?*asset=*', {
    data: { assets },
    pagination: {},
    error: '',
  });

const stubLists = (active: unknown[] = activeItos) => {
  cy.intercept('GET', '**/ito/list?*active=false*', listBody(endedItos)).as(
    'endedList',
  );
  cy.intercept('GET', '**/ito/list?*active=true*', listBody(active)).as(
    'activeList',
  );
};

/**
 * Everything in the row of one offering. The shared table puts the row's test
 * id on each cell (and, below the row layout, on the card), so this resolves
 * the id from the cell holding the asset and then takes every element with it.
 */
const inRow = (assetId: string, selector: string) =>
  cy
    .contains(ROW, assetId)
    .invoke('attr', 'data-testid')
    .then(rowId => cy.get(`[data-testid="${rowId}"]`).find(selector));

const missingInRow = (assetId: string, selector: string) =>
  cy
    .contains(ROW, assetId)
    .invoke('attr', 'data-testid')
    .then(rowId =>
      cy.get(`[data-testid="${rowId}"] ${selector}`).should('not.exist'),
    );

describe('ITO list', () => {
  it('lists the offerings under the page title', () => {
    stubAssets();
    stubLists();
    cy.visit('/ito');
    cy.wait('@activeList');

    cy.get('h1').contains('ITOs').should('be.visible');
    cy.get(ROW).should('have.length.at.least', activeItos.length);
    cy.get('[data-testid="ito-summary-active"]').should(
      'have.text',
      String(activeItos.length),
    );
  });

  // The card below 1100px and the table above it render different DOM, so
  // the row checks run in both.
  [
    { layout: 'card', width: 800 },
    { layout: 'table', width: 1280 },
  ].forEach(({ layout, width }) => {
    describe(`in the ${layout} layout`, () => {
      beforeEach(() => cy.viewport(width, 800));

      it('prices an offering in the currency it sells in', () => {
        stubAssets();
        stubLists();
        cy.visit('/ito');
        cy.wait('@activeList');

        inRow('STBL-2BBB', '[data-testid="ito-price"]').should(
          'contain',
          '0.05 USDX',
        );
        // 1,000 raw at KLV precision 6: below what a two-decimal format keeps.
        inRow('OPEN-1AAA', '[data-testid="ito-price"]').should(
          'contain',
          '0.001 KLV',
        );
      });

      it('marks a sold-out offering and offers the asset page instead of buying', () => {
        stubAssets();
        stubLists();
        cy.visit('/ito');
        cy.wait('@activeList');

        inRow('FULL-3CCC', AVAILABILITY).should(
          'have.attr',
          'data-availability',
          'soldOut',
        );
        inRow('FULL-3CCC', '[data-testid="ito-view-asset"]')
          .should('have.attr', 'href')
          .and('include', '/asset/FULL-3CCC');
        missingInRow('FULL-3CCC', '[data-testid="ito-participate"]');
        inRow('OPEN-1AAA', '[data-testid="ito-participate"]').should(
          'be.visible',
        );
      });

      it('marks an offering that has not started and offers no way to buy', () => {
        stubAssets();
        stubLists();
        cy.visit('/ito');
        cy.wait('@activeList');

        inRow('SOON-6FFF', AVAILABILITY).should(
          'have.attr',
          'data-availability',
          'upcoming',
        );
        inRow('SOON-6FFF', '[data-testid="ito-view-asset"]').should(
          'be.visible',
        );
        missingInRow('SOON-6FFF', '[data-testid="ito-participate"]');
      });

      it('shows an open whitelist as whitelist only', () => {
        stubAssets();
        stubLists();
        cy.visit('/ito');
        cy.wait('@activeList');

        inRow('LIST-4DDD', AVAILABILITY).should(
          'have.attr',
          'data-availability',
          'whitelist',
        );
        inRow('OPEN-1AAA', AVAILABILITY).should(
          'have.attr',
          'data-availability',
          'public',
        );
      });
    });
  });

  it('shows ended offerings from the URL, without a way to buy', () => {
    stubAssets();
    stubLists();
    cy.visit('/ito?status=ended');
    cy.wait('@endedList');

    inRow('DONE-5EEE', AVAILABILITY).should(
      'have.attr',
      'data-availability',
      'ended',
    );
    missingInRow('DONE-5EEE', '[data-testid="ito-participate"]');
    cy.contains(ROW, 'OPEN-1AAA').should('not.exist');
  });

  it('says so when the list cannot be loaded', () => {
    stubAssets();
    cy.intercept('GET', '**/ito/list?*', {
      statusCode: 500,
      body: { data: null, error: 'internal error', code: 'internal_error' },
    }).as('failedList');
    cy.visit('/ito');
    cy.wait('@failedList');

    cy.get(LOAD_ERROR, { timeout: 60000 }).should('be.visible');
    cy.get('[data-testid="table-empty"]').should('not.be.visible');

    // The summary retries once on its own; wait for that before the stubs
    // switch, so the card is missing because it failed.
    cy.get('@failedList.all', { timeout: 20000 }).should(
      'have.length.at.least',
      5,
    );
    cy.get('[data-testid="ito-summary"]').should('not.exist');

    stubLists();
    cy.contains('button', 'Try again').click();
    cy.wait('@activeList');

    cy.contains(ROW, 'OPEN-1AAA').should('exist');
    cy.get('[data-testid="ito-summary"]').should('be.visible');
    cy.get(LOAD_ERROR).should('not.exist');
  });

  it('shows an empty list as empty, not as a failure', () => {
    stubAssets();
    stubLists([]);
    cy.visit('/ito');
    cy.wait('@activeList');

    cy.get('[data-testid="table-empty"]').should('be.visible');
    cy.get(LOAD_ERROR).should('not.exist');
  });
});
