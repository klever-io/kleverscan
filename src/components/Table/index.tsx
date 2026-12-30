import { PropsWithChildren } from 'react';
import { useMobile } from '@/contexts/mobile';
import { DoubleRow } from '@/styles/common';
import { IPaginatedResponse, IRowSection } from '@/types/index';
import { setQueryAndRouter } from '@/utils';
import { useDidUpdateEffect } from '@/utils/hooks';
import { normalizePageParam, processRowSectionsLayout } from '@/utils/table';
import { useBelowWidth } from '@/utils/viewport';
import { useRouter } from 'next/router';
import React, { useEffect, useState } from 'react';
import { BsFillArrowUpCircleFill } from 'react-icons/bs';
import { IoReloadSharp } from 'react-icons/io5';
import { MdArrowDownward } from 'react-icons/md';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import Pagination from '../Pagination';
import { PaginationContainer } from '../Pagination/styles';
import Skeleton from '../Skeleton';
import Tooltip from '../Tooltip';
import ExportButton from './ExportButton';
import {
  BackTopButton,
  ContainerView,
  EmptyRow,
  ExportContainer,
  FloatContainer,
  HeaderItem,
  HeaderSortButton,
  IoReloadSharpWrapper,
  ItemContainer,
  LimitContainer,
  TableControls,
  LimitItems,
  MobileCardItem,
  MobileHeader,
  RetryContainer,
  TableBody,
  TableContainer,
  TableRow,
  TableRowProps,
  TableEmptyData,
} from './styles';

export interface ITable<TCard = Record<string, never>> {
  type:
    | 'transactions'
    | 'blocks'
    | 'accounts'
    | 'assets'
    | 'transactionDetail'
    | 'buckets'
    | 'accounts'
    | 'assetsPage'
    | 'holders'
    | 'validators'
    | 'validator'
    | 'nodes'
    | 'networkParams'
    | 'proposals'
    | 'votes'
    | 'delegations'
    | 'nfts'
    | 'validatorsList'
    | 'rewards'
    | 'marketplaces'
    | 'launchPad'
    | 'smartContracts'
    | 'smartContractsInvokes';

  header: string[];
  rowSections: (item: any) => IRowSection[];
  dataName?: string;
  request: (page: number, limit: number) => Promise<IPaginatedResponse>;
  interval?: number;
  intervalController?: React.Dispatch<React.SetStateAction<number>>;
  showLimit?: boolean;
  Filters?: React.FC;
  /** Rendered beside Items per page rather than with the filters, for a
   *  control that acts on the table itself. An element, not a component:
   *  a component built per render is a new type each time and remounts. */
  TableControl?: React.ReactNode;
  smaller?: boolean;
  showPagination?: boolean;
  refreshKey?: number;
  /**
   * Opt-in clickable column headers that switch the API sort field
   * (descending only). Labels must match `header` entries exactly.
   */
  sortableColumns?: string[];
  activeSortColumn?: string;
  onSortColumn?: (column: string) => void;
  /**
   * Opt-in replacement for the generic labeled card on mobile and tablet.
   * `item` is `any` for the same reason `rowSections` above is: this table
   * serves every list on the site and the row type differs per caller.
   */
  MobileCard?: React.ComponentType<{ item: any; index: number } & TCard>;
  /**
   * Extra props for MobileCard, on top of `item` and `index`. Passing them
   * here keeps the component type stable: a card built as a closure per
   * render remounts every row and restarts its animations mid-scroll. The
   * generic ties the two together, so a card whose props are missing from
   * the bag fails to compile rather than at render time.
   */
  mobileCardProps?: TCard;
  /**
   * Opt-in for tables whose rows are a single line: the loading placeholder
   * then draws one line per cell too, instead of the two-line default that
   * suits tables stacking a value over a label.
   */
  singleLineSkeleton?: boolean;
  /** Column indexes whose loading bar hugs the right edge, matching a skin
   *  that right-aligns those cells; default all-left, as unskinned tables. */
  rightAlignedSkeletonColumns?: number[];
  /** Loading twin of `MobileCard`, drawn `limit` times while pending and
   *  cards are shown; without it the generic loading rows stand in. */
  MobileCardSkeleton?: React.ComponentType<{ index: number }>;
  /** Width of the single loading bar per column (index = column); a column it
   *  does not cover keeps the default widths. */
  skeletonWidths?: string[];
  /**
   * Viewport width under which the rows render as `MobileCard` instead of as
   * table rows, for a table whose row needs more width than the shared tablet
   * breakpoint gives it. Without it the switch happens at that breakpoint, as
   * it always did. The caller's stylesheet has to move with it: the loading
   * rows and the table's own surface still read the shared breakpoint from
   * CSS, which JS cannot see.
   */
  cardBreakpoint?: number;
  /**
   * False while the caller cannot answer `request` yet, for a filter it
   * resolves client-side against a second query. The table then holds its
   * loading rows instead of running the request: answering unfiltered painted
   * a full page of rows, and an unfiltered record count, under a filtered URL
   * for as long as that second query took (measured 393ms to 579ms, and 1.6s
   * on a throttled connection).
   */
  requestReady?: boolean;
  /** Shown instead of the generic empty state when the request succeeded with
   *  no rows; a failed request keeps the generic text and its Retry. */
  emptyMessage?: string;
}

/** Floor for a loading bar, so a narrow column gets a placeholder rather than
 *  a sliver. Below the 58px the narrowest column measured while loading. */
const SKELETON_MIN_WIDTH = '2rem';

const onErrorHandler = () => {
  return {
    onError: (err: unknown): void => {
      console.error(err);
    },
    retry: 3,
  };
};

const Table = <TCard,>({
  type,
  header,
  rowSections,
  request,
  dataName,
  interval,
  intervalController,
  Filters,
  TableControl,
  smaller = false,
  showLimit = true,
  showPagination = true,
  refreshKey,
  sortableColumns,
  activeSortColumn,
  onSortColumn,
  MobileCard,
  mobileCardProps,
  singleLineSkeleton = false,
  rightAlignedSkeletonColumns = [],
  MobileCardSkeleton,
  skeletonWidths,
  cardBreakpoint,
  requestReady = true,
  emptyMessage,
}: PropsWithChildren<ITable<TCard>>) => {
  const router = useRouter();
  const { isMobile, isTablet } = useMobile();
  // One answer for every layout decision below, so the header, the loading
  // rows and the loaded rows cannot each pick a different one.
  const showCards = useBelowWidth(cardBreakpoint) || isMobile || isTablet;
  const limits = [10, 20, 50];
  // The contract form keeps its draft in the URL; it does not affect the list.
  const {
    contract: _contract,
    contractDetails: _contractDetails,
    ...listQuery
  } = router.query ?? {};
  const [scrollTop, setScrollTop] = useState<boolean>(false);

  const tableRef = React.useRef<HTMLDivElement>(null);

  // Clamped where they enter and used everywhere below, request included: the
  // API answers 500 "invalid pagination parameter" for a raw `3.5`, and the
  // loading render's `Array(limit)` RangeError lands server-side as a 500.
  const page = normalizePageParam(router.query?.page, 1);
  const limit = normalizePageParam(router.query?.limit, 10, 100);

  const tableRequest = async (page: number, limit: number): Promise<any> => {
    let responseFormatted = {};
    try {
      const response = await request(page, limit);
      if (!response.error && dataName) {
        responseFormatted = {
          items: response.data[dataName],
          totalPages: response?.pagination?.totalPages,
          perPage: response?.pagination?.perPage,
        };
        return responseFormatted;
      }

      return { items: [], totalPages: 0, perPage: 0, failed: true };
    } catch (error) {
      // React Query rejects an undefined result outright ("data is
      // undefined") instead of storing it, so a failed request would land the
      // table in an error state; an empty page shows the empty state.
      console.error(error);
      return { items: [], totalPages: 0, perPage: 0, failed: true };
    }
  };

  const {
    data: response,
    isLoading,
    isFetching,
    isPlaceholderData,
    refetch,
  } = useQuery({
    queryKey: [
      dataName || 'items',
      JSON.stringify(listQuery),
      router.pathname,
      refreshKey,
    ],

    queryFn: () => tableRequest(page, limit),

    // Keep the current rows on screen while the next page loads. Swapping
    // them for placeholders and back made paging flicker.
    placeholderData: keepPreviousData,

    // Re-shows just-read rows on a step out and back (a round trip costs about
    // a second). Only lists with rows: failures arrive as empty successes.
    staleTime: query =>
      (query.state.data as { items?: unknown[] } | undefined)?.items?.length
        ? 10_000
        : 0,

    enabled: requestReady,

    ...onErrorHandler(),
  });

  /* `enabled: false` reports isLoading false, not true, so without this the
     held state would fall through to the empty state instead of the rows. */
  const pending = isLoading || !requestReady;
  const showCustomEmpty = !!emptyMessage && !response?.failed;

  /* Manual triggers pierce `enabled`: react-query's refetch() fetches a
     disabled query too, so the refresh icon and the page-change effect ran
     the request inside the hold window and painted what the hold exists to
     prevent. Every manual trigger goes through here, the render-gated retry
     included, so nothing enforces the hold from a distance. */
  const refetchWhenReady = (): void => {
    if (requestReady) refetch();
  };

  const props: TableRowProps = {
    pathname: router.pathname,
    haveData: response?.items?.length,
  };

  useEffect(() => {
    const handleScroll = () => {
      setScrollTop(window.scrollY > (tableRef.current?.offsetTop || 100));
    };

    window.addEventListener('scroll', handleScroll);

    return () => {
      window.removeEventListener('scroll', handleScroll);
    };
  }, []);

  useDidUpdateEffect(() => {
    if (page !== 1 && intervalController) {
      intervalController(0);
    }
    refetchWhenReady();
  }, [page]);

  useEffect(() => {
    if (interval) {
      const intervalId = setInterval(() => {
        refetchWhenReady();
      }, interval);
      return () => clearInterval(intervalId);
    }
    /* requestReady in the deps on purpose: the callback closes over it, and
       without the re-run a hold that arrives after mount kept polling through
       the stale closure. */
  }, [interval, limit, requestReady]);

  const handleScrollTop = () => {
    window.scrollTo({
      top: (tableRef.current?.offsetTop || 100) - 100,
    });
  };

  return (
    <TableContainer>
      {(showLimit || Filters) && (
        <FloatContainer>
          {Filters && <Filters />}
          {showLimit ? (
            <TableControls>
              {TableControl}
              <LimitContainer>
                <span>Items per page</span>
                <LimitItems>
                  {limits?.map(value => (
                    <ItemContainer
                      key={value}
                      onClick={() => {
                        // No refetch: the router write changes the query key,
                        // and a call from this closure re-requested the old
                        // limit first (measured: two requests per click).
                        setQueryAndRouter(
                          {
                            ...router.query,
                            limit: value.toString(),
                            page: '1',
                          },
                          router,
                        );
                      }}
                      active={value === limit}
                    >
                      {value}
                    </ItemContainer>
                  ))}
                </LimitItems>
              </LimitContainer>

              <ExportContainer>
                <Tooltip
                  msg="Refresh"
                  Component={() => (
                    <IoReloadSharpWrapper $loading={isFetching}>
                      <IoReloadSharp size={22} onClick={refetchWhenReady} />
                    </IoReloadSharpWrapper>
                  )}
                />

                {dataName === 'transactions' && (
                  <ExportButton
                    items={response?.items}
                    tableRequest={tableRequest}
                    // `perPage` as the API applied it: it caps a page at 100,
                    // so multiplying by the asked-for limit halves the export.
                    totalRecords={
                      response?.totalPages * (response?.perPage || limit) ||
                      10000
                    }
                  />
                )}
              </ExportContainer>
            </TableControls>
          ) : null}
        </FloatContainer>
      )}
      <ContainerView ref={tableRef}>
        <TableBody
          smaller={smaller}
          data-testid="table-body"
          $stale={isFetching && isPlaceholderData}
        >
          {/* The header stays while fetching: dropping it made the table lose
              its height and snap back once the rows arrived. */}
          {!showCards &&
            (pending || (response?.items && response.items.length !== 0)) && (
              <TableRow data-testid="table-header">
                {header?.map((item, index) => (
                  <HeaderItem
                    key={JSON.stringify(item)}
                    smaller={smaller}
                    totalColumns={header.length}
                    currentColumn={index}
                    dynamicWidth={rowSections(item)?.[index]?.width}
                    maxWidth={rowSections(item)?.[index]?.maxWidth}
                  >
                    {sortableColumns?.includes(item) && onSortColumn ? (
                      <HeaderSortButton
                        type="button"
                        $active={item === activeSortColumn}
                        onClick={() => onSortColumn(item)}
                        aria-label={
                          item === activeSortColumn
                            ? `Sorted by ${item}, descending`
                            : `Sort by ${item}, descending`
                        }
                      >
                        {item}
                        <MdArrowDownward size={12} />
                      </HeaderSortButton>
                    ) : (
                      item
                    )}
                  </HeaderItem>
                ))}
              </TableRow>
            )}

          {pending && showCards && MobileCardSkeleton && (
            <>
              {Array.from({ length: limit }, (_, index) => (
                <MobileCardSkeleton key={String(index)} index={index} />
              ))}
            </>
          )}
          {pending && !(showCards && MobileCardSkeleton) && (
            <>
              {Array(limit)
                .fill(limit)
                .map((_, index) => (
                  <TableRow key={String(index)}>
                    {header?.map((item, index2) => {
                      return (
                        <MobileCardItem
                          isAssets={type === 'assets' || type === 'proposals'}
                          isRightAligned={showCards}
                          key={String(index2) + String(index)}
                          columnSpan={2}
                          isLastRow={index === limit - 1}
                          dynamicWidth={rowSections(item)?.[index2]?.width}
                          maxWidth={rowSections(item)?.[index2]?.maxWidth}
                          smaller={smaller}
                        >
                          <DoubleRow {...props}>
                            {/* A block inside a column flex, so the cell's
                                text-align does not reach it; the skin decides
                                per column which edge the bar hugs. The floor
                                is for narrow columns: the proposals table has
                                one 58px wide while loading, where a bare 30%
                                is an 8px sliver that reads as an artefact. */}
                            {!singleLineSkeleton && (
                              <Skeleton
                                width={index2 === 0 ? '40%' : '30%'}
                                containerCustomStyles={{
                                  minWidth: SKELETON_MIN_WIDTH,
                                  ...(rightAlignedSkeletonColumns.includes(
                                    index2,
                                  )
                                    ? { marginLeft: 'auto' }
                                    : {}),
                                }}
                              />
                            )}
                            <Skeleton
                              width={
                                skeletonWidths?.[index2] ??
                                (index2 === 0 ? '70%' : '40%')
                              }
                              containerCustomStyles={{
                                minWidth: SKELETON_MIN_WIDTH,
                                ...(rightAlignedSkeletonColumns.includes(index2)
                                  ? { marginLeft: 'auto' }
                                  : {}),
                              }}
                            />
                          </DoubleRow>
                        </MobileCardItem>
                      );
                    })}
                  </TableRow>
                ))}
            </>
          )}
          {/* Held along with everything else: a hold that arrives AFTER a
              successful load (the version join dropping away mid-session)
              otherwise painted these cached rows underneath the skeletons. */}
          {!pending &&
            response?.items &&
            response?.items?.length > 0 &&
            response?.items?.map((item: any, index: number) => {
              let spanCount = 0;
              const isLastRow = index === response?.items?.length - 1;

              if (showCards && MobileCard) {
                return (
                  <MobileCard
                    key={JSON.stringify(item)}
                    {...(mobileCardProps as TCard)}
                    item={item}
                    index={index}
                  />
                );
              }

              return (
                <TableRow
                  key={JSON.stringify(item)}
                  {...props}
                  rowSections={true}
                >
                  {rowSections &&
                    rowSections(item)?.map(
                      ({ element, span, width, maxWidth }, index2) => {
                        const [updatedSpanCount, isRightAligned] =
                          processRowSectionsLayout(spanCount, span);
                        spanCount = updatedSpanCount;

                        return (
                          <MobileCardItem
                            isAssets={type === 'assets' || type === 'proposals'}
                            isRightAligned={showCards && isRightAligned}
                            key={String(index2) + String(index)}
                            columnSpan={span}
                            isLastRow={isLastRow}
                            dynamicWidth={width}
                            maxWidth={maxWidth}
                            smaller={smaller}
                            totalColumns={header.length}
                            currentColumn={index2}
                            data-testid={`table-row-${index}`}
                          >
                            {showCards ? (
                              <MobileHeader>{header[index2]}</MobileHeader>
                            ) : null}
                            {/* Called, not mounted as a component type: the
                                builder returns a fresh arrow per render, and
                                as a type that remounted every cell, dropping
                                focus and cell state (#697). */}
                            {element({ $smaller: smaller })}
                          </MobileCardItem>
                        );
                      },
                    )}
                </TableRow>
              );
            })}

          {!isFetching &&
            requestReady &&
            (!response?.items || response?.items?.length === 0) && (
              <TableEmptyData>
                {showCustomEmpty ? null : (
                  <RetryContainer
                    onClick={refetchWhenReady}
                    $loading={isFetching}
                  >
                    <span>Retry</span>
                    <IoReloadSharp size={20} />
                  </RetryContainer>
                )}
                <EmptyRow {...props} data-testid="table-empty">
                  <p>
                    {showCustomEmpty
                      ? emptyMessage
                      : 'Oops! Apparently no data here.'}
                  </p>
                </EmptyRow>
              </TableEmptyData>
            )}
        </TableBody>
        <BackTopButton onClick={handleScrollTop} isHidden={scrollTop}>
          <BsFillArrowUpCircleFill />
        </BackTopButton>
      </ContainerView>
      {showPagination &&
        !pending &&
        typeof response?.totalPages === 'number' &&
        response?.totalPages > 1 && (
          <PaginationContainer>
            <Pagination
              tableRef={tableRef}
              count={response?.totalPages}
              page={page}
              onPaginate={page => {
                setQueryAndRouter(
                  { ...router.query, page: page.toString() },
                  router,
                );
              }}
            />
          </PaginationContainer>
        )}
    </TableContainer>
  );
};

export default Table;
