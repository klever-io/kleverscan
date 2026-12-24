import type { NextRouter } from 'next/router';

// Takes what a popup left in the URL out again and keeps the page its own
// keys. A shallow replace without scroll: the page behind must not move.
export const clearContractQuery = (router: NextRouter): void => {
  const { contract, contractDetails, ...rest } = router.query;
  if (contract === undefined && contractDetails === undefined) return;

  router.query = rest;
  router.replace({ pathname: router.pathname, query: rest }, undefined, {
    shallow: true,
    scroll: false,
  });
};
