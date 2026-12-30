/// <reference types="cypress" />

/**
 * Marketplaces E2E: the list page is fully stubbed. The detail page loads its
 * facts in getServerSideProps (Node, not interceptable), so it visits a
 * marketplace resolved from the live API and stubs only the client calls.
 */

const DESKTOP_VIEWPORT: [number, number] = [1440, 900];
const PHONE_VIEWPORT: [number, number] = [390, 844];
const ROW_SELECTOR = '[data-testid^="table-row-"]';
// One per row: the shared table puts table-row-<i> on every cell.
const NAME_LINK = '[data-testid="marketplace-link"]';
const ORDER_LINK = '[data-testid="order-nft-link"]';
const LISTINGS_TIMEOUT = { timeout: 15000 };

const BECH32 = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l';

/** Synthetic klv1 address, 62 chars, unique per seed. */
const addressFor = (seed: number): string =>
  `klv1${Array.from({ length: 58 }, (_, i) => BECH32[(i * (seed + 1) + seed) % 32]).join('')}`;

const idFor = (seed: number): string =>
  `${seed.toString(16).padStart(2, '0')}c0ffee1234ab`.padEnd(16, 'f');

interface IStubMarketplace {
  id: string;
  name: string;
  ownerAddress: string;
  referralAddress: string;
  referralPercentage?: number;
  assets: null;
}

const marketplace = (
  seed: number,
  name: string,
  overrides: Partial<IStubMarketplace> = {},
): IStubMarketplace => ({
  id: idFor(seed),
  name,
  ownerAddress: addressFor(seed),
  referralAddress: addressFor(seed),
  assets: null,
  ...overrides,
});

const paginationFor = (
  page: number,
  totalPages: number,
  totalRecords: number,
  perPage = 10,
) => ({
  self: page,
  next: Math.min(page + 1, totalPages),
  previous: Math.max(page - 1, 1),
  perPage,
  totalPages,
  totalRecords,
});

const listBody = (
  marketplaces: IStubMarketplace[],
  pagination = paginationFor(1, 1, marketplaces.length),
) => ({
  data: { marketplaces },
  pagination,
  error: '',
  code: 'successful',
});

const countBody = (totalRecords: number) => ({
  data: { orders: [] },
  pagination: paginationFor(1, totalRecords, totalRecords, 1),
  error: '',
  code: 'successful',
});

const failure = { statusCode: 500, body: { error: 'stubbed failure' } };

/** One synthetic open order per count, all for the given marketplace. */
const openOrdersFor = (perId: Record<string, number>) =>
  Object.entries(perId).flatMap(([marketplaceId, count]) =>
    Array.from({ length: count }, (_, index) => ({
      orderId: `order-${marketplaceId}-${index}`,
      marketplaceId,
      status: 'created',
    })),
  );

const openBody = (perId: Record<string, number>) => {
  const orders = openOrdersFor(perId);
  return {
    data: { orders },
    pagination: paginationFor(1, 1, orders.length, 100),
    error: '',
    code: 'successful',
  };
};

interface IListStubs {
  /** Answers the table call; receives the requested page and limit. */
  table: (page: number, limit: number) => object;
  tableFailure?: boolean;
  total?: number;
  totalFailure?: boolean;
  perId?: Record<string, number>;
}

/**
 * The list page asks marketplaces/list for the table (page 1, limit 100) and for the
 * summary count (limit=1, no page), and orders/list once for every open order.
 */
const stubListApis = ({
  table,
  tableFailure = false,
  total = 137,
  totalFailure = false,
  perId = {},
}: IListStubs): void => {
  cy.intercept('GET', '**/v1.0/marketplaces/list*', req => {
    const params = new URL(req.url).searchParams;
    if (!params.has('page')) {
      req.alias = 'marketplacesCount';
      req.reply(
        totalFailure ? failure : { statusCode: 200, body: countBody(total) },
      );
      return;
    }
    req.alias = 'marketplacesTable';
    req.reply(
      tableFailure
        ? failure
        : {
            statusCode: 200,
            body: table(
              Number(params.get('page')),
              Number(params.get('limit')),
            ),
          },
    );
  });

  cy.intercept('GET', '**/v1.0/marketplaces/orders/list*', req => {
    req.alias = 'openListings';
    req.reply({ statusCode: 200, body: openBody(perId) });
  });
};

const visitList = (): void => {
  cy.visit('/marketplaces');
};

const searchOf = (interception: { request: { url: string } }) =>
  new URL(interception.request.url).searchParams;

const assertNoHorizontalScroll = (): void => {
  cy.window().then(win => {
    expect(win.document.documentElement.scrollWidth).to.be.at.most(
      win.innerWidth,
    );
  });
};

/** A page number button, excluding table cells and the summary tiles. */
const pageButton = (n: number) =>
  cy
    .get('span')
    .filter(
      (_, el) =>
        el.textContent === String(n) &&
        !el.closest('[data-testid="table-body"]') &&
        !el.closest('[data-testid="marketplaces-summary"]'),
    )
    .first();

describe('Marketplaces list page', () => {
  const rows = [
    marketplace(1, 'Alpha Market', { referralPercentage: 250 }),
    marketplace(2, 'Beta Market', { referralAddress: addressFor(9) }),
    marketplace(3, 'Gamma Market'),
  ];
  const perId = { [rows[0].id]: 3, [rows[2].id]: 11 };

  beforeEach(() => {
    cy.viewport(...DESKTOP_VIEWPORT);
  });

  it('renders the title, both summary figures and one row per marketplace', () => {
    stubListApis({ table: () => listBody(rows), total: 137, perId });
    visitList();
    cy.wait('@marketplacesTable', { timeout: 15000 });

    cy.get('h1').should('contain.text', 'Marketplaces');
    cy.get('[data-testid="marketplaces-summary"]', { timeout: 15000 })
      .should('contain.text', '137')
      .and('contain.text', '14');
    cy.get(NAME_LINK).should('have.length', rows.length);
    rows.forEach(row => cy.contains(ROW_SELECTOR, row.name));
  });

  it('shows every marketplace once across two pages when the API order changes', () => {
    const twelve = Array.from({ length: 12 }, (_, index) =>
      marketplace(index + 1, `Market ${index + 1}`),
    );
    let calls = 0;
    stubListApis({
      // Each answer comes back in the opposite order of the one before it.
      table: () => listBody(calls++ % 2 === 0 ? twelve : [...twelve].reverse()),
    });
    visitList();
    cy.wait('@marketplacesTable', { timeout: 15000 })
      .then(searchOf)
      .should(params => {
        expect(params.get('page')).to.eq('1');
        expect(params.get('limit')).to.eq('100');
      });
    cy.get(NAME_LINK).should('have.length', 10);
    twelve
      .slice(0, 10)
      .forEach(row =>
        cy.contains(ROW_SELECTOR, new RegExp(`${row.name}(?!\\d)`)),
      );

    pageButton(2).click();

    cy.wait('@marketplacesTable', { timeout: 15000 });
    cy.location('search').should('contain', 'page=2');
    cy.get(NAME_LINK).should('have.length', 2);
    cy.contains(ROW_SELECTOR, 'Market 11');
    cy.contains(ROW_SELECTOR, 'Market 12');
  });

  it('shows all rows on one page when 20 items per page is chosen', () => {
    const twelve = Array.from({ length: 12 }, (_, index) =>
      marketplace(index + 1, `Market ${index + 1}`),
    );
    stubListApis({ table: () => listBody(twelve) });
    visitList();
    cy.wait('@marketplacesTable', { timeout: 15000 });
    cy.get(NAME_LINK).should('have.length', 10);

    cy.contains('span', 'Items per page').parent().contains(/^20$/).click();

    cy.wait('@marketplacesTable', { timeout: 15000 });
    cy.location('search').should('contain', 'limit=20');
    cy.get(NAME_LINK).should('have.length', 12);
  });

  it('links the name to the marketplace and the owner to the account', () => {
    stubListApis({ table: () => listBody(rows) });
    visitList();
    cy.wait('@marketplacesTable', { timeout: 15000 });

    cy.get('[data-testid="table-row-0"]')
      .find('[data-testid="marketplace-link"]')
      .first()
      .should('have.attr', 'href', `/marketplace/${rows[0].id}`);
    cy.get('[data-testid="table-row-0"]')
      .find('[data-testid="marketplace-address-link"]')
      .first()
      .should('have.attr', 'href', `/account/${rows[0].ownerAddress}`);
  });

  it('badges the referral that equals the owner and not one that differs', () => {
    stubListApis({ table: () => listBody(rows) });
    visitList();
    cy.wait('@marketplacesTable', { timeout: 15000 });
    cy.get(NAME_LINK).should('have.length', rows.length);

    cy.get('[data-testid="table-row-0"]')
      .find('[data-testid="owner-badge"]')
      .should('exist');
    cy.get('[data-testid="table-row-1"]')
      .find('[data-testid="owner-badge"]')
      .should('not.exist');
  });

  it('shows 0% without a referral percentage and 2.5% for 250', () => {
    stubListApis({ table: () => listBody(rows) });
    visitList();
    cy.wait('@marketplacesTable', { timeout: 15000 });

    cy.get('[data-testid="table-row-0"]').contains(/^2\.5%$/);
    cy.get('[data-testid="table-row-2"]').contains(/^0%$/);
  });

  it('shows the active listings count per row, including 0', () => {
    stubListApis({ table: () => listBody(rows), perId });
    visitList();
    cy.wait('@marketplacesTable', { timeout: 15000 });

    cy.get('[data-testid="table-row-0"]').contains(/^3$/, LISTINGS_TIMEOUT);
    cy.get('[data-testid="table-row-1"]').contains(/^0$/, LISTINGS_TIMEOUT);
    cy.get('[data-testid="table-row-2"]').contains(/^11$/, LISTINGS_TIMEOUT);
  });

  it('makes exactly one orders/list request for the whole page', () => {
    stubListApis({ table: () => listBody(rows), perId });
    visitList();
    cy.wait('@marketplacesTable', { timeout: 15000 });

    cy.get('[data-testid="table-row-0"]').contains(/^3$/, LISTINGS_TIMEOUT);
    cy.get('[data-testid="table-row-1"]').contains(/^0$/, LISTINGS_TIMEOUT);
    cy.get('[data-testid="table-row-2"]').contains(/^11$/, LISTINGS_TIMEOUT);
    cy.get('@openListings.all').should('have.length', 1);
    cy.get('@openListings.all').then(calls => {
      const params = searchOf(calls[0] as never);
      expect(params.get('active')).to.eq('true');
      expect(params.get('status')).to.eq('created');
      expect(params.get('page')).to.eq('1');
      expect(params.get('limit')).to.eq('100');
      expect(params.has('id')).to.eq(false);
    });
  });

  it('shows the empty state for an empty list', () => {
    stubListApis({ table: () => listBody([], paginationFor(1, 0, 0)) });
    visitList();
    cy.wait('@marketplacesTable', { timeout: 15000 });

    cy.get('[data-testid="table-empty"]', { timeout: 15000 }).should('exist');
    cy.get(ROW_SELECTOR).should('not.exist');
  });

  it('shows the empty state when the list call fails', () => {
    stubListApis({ table: () => listBody(rows), tableFailure: true });
    visitList();
    cy.wait('@marketplacesTable', { timeout: 15000 });

    cy.get('[data-testid="table-empty"]', { timeout: 15000 }).should('exist');
  });

  it('keeps the summary card, with the empty marker, when its count fails', () => {
    stubListApis({ table: () => listBody(rows), totalFailure: true });
    visitList();
    cy.wait('@marketplacesCount', { timeout: 15000 });
    cy.wait('@marketplacesTable', { timeout: 15000 });

    cy.get('[data-testid="marketplaces-summary"]', { timeout: 15000 })
      .should('be.visible')
      .and('contain.text', '- -');
    cy.get(NAME_LINK).should('have.length', rows.length);
  });

  it('renders cards on a phone without horizontal scroll', () => {
    cy.viewport(...PHONE_VIEWPORT);
    stubListApis({ table: () => listBody(rows), perId });
    visitList();
    cy.wait('@marketplacesTable', { timeout: 15000 });

    cy.get('[data-testid="table-row-0"]', { timeout: 15000 })
      .should('be.visible')
      .and('contain.text', rows[0].id);
    cy.get('[data-testid="table-header"]').should('not.exist');
    assertNoHorizontalScroll();
  });
});

describe('Marketplace detail page', () => {
  // getServerSideProps asks the live API for the facts, so resolve a real id.
  const API_BASE =
    Cypress.expose('DEFAULT_API_HOST') || 'https://api.testnet.klever.org';
  const API_VERSION = Cypress.expose('DEFAULT_API_VERSION') || 'v1.0';

  let marketplaceId: string | undefined;

  const requestMarketplaceId = (
    retriesLeft = 5,
  ): Cypress.Chainable<string | undefined> =>
    cy
      .request({
        url: `${API_BASE}/${API_VERSION}/marketplaces/list`,
        qs: { page: 1, limit: 1 },
        failOnStatusCode: false,
        timeout: 20000,
      })
      .then(res => {
        const id = res.body?.data?.marketplaces?.[0]?.id;
        if (typeof id !== 'string' && res.status === 429 && retriesLeft > 0) {
          cy.wait(2500);
          return requestMarketplaceId(retriesLeft - 1);
        }
        return cy.wrap(typeof id === 'string' ? id : undefined);
      });

  before(() => {
    requestMarketplaceId().then(id => {
      marketplaceId = id;
    });
  });

  // This suite needs testnet to answer: it skips, rather than fails, when
  // the live API returns no marketplace.
  beforeEach(function () {
    if (!marketplaceId) {
      cy.log('No marketplace available from the live API');
      this.skip();
    }
  });

  const nowSeconds = () => Math.floor(Date.now() / 1000);

  const orderFor = (
    seed: number,
    status: 'created' | 'fulfilled' | 'canceled',
    endTime: number,
    overrides: Record<string, unknown> = {},
  ) => ({
    orderId: `order-${seed}`,
    marketType: 'BuyItNow',
    marketplaceId,
    collectionId: 'TESTCOL-ABCD',
    assetId: String(100 + seed),
    currencyId: 'KLV',
    price: 5_000_000 * (seed + 1),
    reservePrice: 0,
    currentBidder: '',
    currentBid: 0,
    currentBuyOrderTxHash: '',
    endTime,
    status,
    buyOrders: null,
    orderTxHash: `${seed}`.padStart(64, 'a'),
    ownerAddress: addressFor(seed),
    ...overrides,
  });

  // Latest end time first, the order the API returns them in.
  const stubDetailApis = (withOrders = true): void => {
    const now = nowSeconds();
    const orders = withOrders
      ? [
          orderFor(0, 'created', now + 3 * 86400),
          orderFor(1, 'created', now + 2.5 * 86400, {
            marketType: 'Auction',
            price: 0,
            currentBid: 7_000_000,
            reservePrice: 2_000_000,
          }),
          orderFor(2, 'canceled', now + 2 * 86400),
          orderFor(3, 'fulfilled', now - 2 * 86400),
          orderFor(4, 'created', now - 3 * 86400),
        ]
      : [];
    cy.intercept('GET', '**/v1.0/marketplaces/orders/list*', req => {
      const params = new URL(req.url).searchParams;
      if (params.has('sortBy')) {
        req.alias = 'marketplaceOrders';
        req.reply({
          statusCode: 200,
          body: {
            data: { orders },
            pagination: paginationFor(1, 1, orders.length),
            error: '',
            code: 'successful',
          },
        });
        return;
      }
      req.alias = 'activeListings';
      req.reply({ statusCode: 200, body: countBody(1) });
    });
  };

  const visitDetail = (withOrders = true): void => {
    stubDetailApis(withOrders);
    cy.visit(`/marketplace/${marketplaceId}`);
    cy.wait('@marketplaceOrders', { timeout: 15000 });
  };

  it('shows the four order states and the buy action only on the open BuyItNow order', () => {
    cy.viewport(...DESKTOP_VIEWPORT);
    visitDetail();

    cy.get(ORDER_LINK, { timeout: 15000 }).should('have.length', 5);
    ['Open', 'Open', 'Canceled', 'Sold', 'Expired'].forEach((label, index) => {
      cy.get(`[data-testid="table-row-${index}"]`)
        .find('[data-testid="order-status"]')
        .should('have.text', label);
    });

    cy.get('[data-testid="order-buy"]').should('have.length', 1);
    cy.get('[data-testid="table-row-0"]')
      .find('[data-testid="order-buy"]')
      .should('exist');
    [1, 2, 3, 4].forEach(index => {
      cy.get(`[data-testid="table-row-${index}"]`)
        .find('[data-testid="order-buy"]')
        .should('not.exist');
    });
  });

  it('shows the bid and no buy control on an open auction', () => {
    cy.viewport(...DESKTOP_VIEWPORT);
    visitDetail();

    cy.get(ORDER_LINK, { timeout: 15000 }).should('have.length', 5);
    cy.get('[data-testid="table-row-1"]')
      .find('[data-testid="order-status"]')
      .should('have.text', 'Open');
    cy.get('[data-testid="table-row-1"]')
      .find('[data-testid="order-price"]')
      .should('contain.text', '7 KLV')
      .and('contain.text', 'Current bid');
    cy.get('[data-testid="table-row-1"]')
      .find('[data-testid="order-buy"]')
      .should('not.exist');
  });

  it('shows the empty marker in the ends cell of a canceled order with a future end', () => {
    cy.viewport(...DESKTOP_VIEWPORT);
    visitDetail();

    cy.get(ORDER_LINK, { timeout: 15000 }).should('have.length', 5);
    cy.get('[data-testid="table-row-2"]')
      .find('[data-testid="order-status"]')
      .should('have.text', 'Canceled');
    cy.get('[data-testid="table-row-2"]')
      .find('[data-testid="order-ends"]')
      .should('have.text', '- -');
  });

  it('says there are no sell orders, without a Retry control, for an empty marketplace', () => {
    cy.viewport(...DESKTOP_VIEWPORT);
    visitDetail(false);

    cy.get('[data-testid="table-empty"]', { timeout: 15000 })
      .should('contain.text', 'No sell orders yet')
      .and('not.contain.text', 'Oops');
    cy.contains('Retry').should('not.exist');
    cy.get(ORDER_LINK).should('not.exist');
  });

  it('renders order cards on a phone without horizontal scroll', () => {
    cy.viewport(...PHONE_VIEWPORT);
    visitDetail();

    cy.get('[data-testid="table-row-0"]', { timeout: 15000 }).should(
      'be.visible',
    );
    cy.get(ORDER_LINK).should('have.length', 5);
    cy.get('[data-testid="table-header"]').should('not.exist');
    assertNoHorizontalScroll();
  });
});
