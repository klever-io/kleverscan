/**
 * @jest-environment node
 */
import { ROW_LAYOUT_MIN_WIDTH, belowWidth } from '@/components/DataList/layout';
import theme from '@/styles/theme';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { ServerStyleSheet, ThemeProvider } from 'styled-components';
import { ProposalsTableWrapper } from '../styles';

const generatedCss = () => {
  const sheet = new ServerStyleSheet();
  try {
    renderToString(
      sheet.collectStyles(
        <ThemeProvider theme={theme}>
          <ProposalsTableWrapper />
        </ThemeProvider>,
      ),
    );
    return sheet.getStyleTags();
  } finally {
    sheet.seal();
  }
};

/** The media prelude of every at-rule whose block contains `marker`. */
const queriesAround = (css: string, marker: string): string[] => {
  const found: string[] = [];
  let from = css.indexOf('@media');
  while (from !== -1) {
    const open = css.indexOf('{', from);
    let depth = 1;
    let end = open + 1;
    while (depth > 0 && end < css.length) {
      depth += css[end] === '{' ? 1 : css[end] === '}' ? -1 : 0;
      end += 1;
    }
    if (css.slice(open, end).includes(marker)) {
      found.push(css.slice(from, open).replace(/\s+/g, ''));
    }
    from = css.indexOf('@media', open);
  }
  return found;
};

describe('proposals loading card rules', () => {
  it('binds the skeleton bar rule to the below-row-width query only', () => {
    const queries = queriesAround(
      generatedCss(),
      `[data-testid='skeleton']>span`,
    );
    expect(queries).toEqual([
      `@mediascreenand(max-width:${belowWidth(ROW_LAYOUT_MIN_WIDTH)})`,
    ]);
  });

  it('never scopes the loading card rules to the tablet width', () => {
    const queries = queriesAround(
      generatedCss(),
      'grid-template-columns:repeat(4',
    );
    expect(queries.join('')).not.toContain(theme.breakpoints.tablet);
  });
});
