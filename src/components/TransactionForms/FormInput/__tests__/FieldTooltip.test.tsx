import theme from '@/styles/theme';
import { fireEvent, screen } from '@testing-library/dom';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { ThemeProvider } from 'styled-components';
import {
  placeTooltip,
  TooltipContainer,
  TooltipContent,
} from '../FieldTooltip';

const icon = (left: number, top: number) => ({
  left,
  top,
  bottom: top + 16,
  width: 16,
  height: 16,
});

describe('placeTooltip', () => {
  const bubble = { width: 200, height: 40 };

  it('sits above the icon, centred on it', () => {
    expect(placeTooltip(icon(500, 300), bubble, 1440)).toEqual({
      left: 408,
      top: 254,
    });
  });

  it('stays inside the left edge of the window', () => {
    expect(placeTooltip(icon(10, 300), bubble, 1440).left).toBe(8);
  });

  it('stays inside the right edge of the window', () => {
    expect(placeTooltip(icon(370, 300), bubble, 390).left).toBe(182);
  });

  it('goes below the icon when there is no room above', () => {
    expect(placeTooltip(icon(500, 20), bubble, 1440).top).toBe(42);
  });

  it('keeps to the left edge when it is wider than the window', () => {
    expect(
      placeTooltip(icon(100, 300), { width: 500, height: 40 }, 390),
    ).toEqual({ left: 8, top: 254 });
  });
});

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

describe('a field tooltip', () => {
  const onClick = jest.fn();

  let root: Root;
  let host: HTMLDivElement;

  const show = () => {
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    act(() =>
      root.render(
        <ThemeProvider theme={theme}>
          <form data-testid="form">
            <label>
              Amount
              <TooltipContainer onClick={onClick}>
                <svg data-testid="icon" />
                <TooltipContent>
                  <span>How much to send</span>
                </TooltipContent>
              </TooltipContainer>
            </label>
            <input name="amount" />
          </form>
        </ThemeProvider>,
      ),
    );
  };

  afterEach(() => {
    act(() => root.unmount());
    host.remove();
  });

  // React reads a hover from the pair of mouseover and mouseout.
  const enter = () => act(() => void fireEvent.mouseOver(anchor()));
  const leave = () => act(() => void fireEvent.mouseOut(anchor()));

  const anchor = () => screen.getByTestId('icon').parentElement as HTMLElement;

  it('shows nothing until the icon is hovered, and nothing after it is left', () => {
    show();
    expect(screen.queryByRole('tooltip')).toBeNull();

    enter();
    expect(screen.getByRole('tooltip')).toHaveTextContent('How much to send');

    leave();
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('shows its text outside the form, where it cannot move a field', () => {
    show();
    const form = screen.getByTestId('form');
    const closed = form.innerHTML;

    enter();

    const tip = screen.getByRole('tooltip');
    expect(form.contains(tip)).toBe(false);
    expect(tip.parentElement).toBe(document.body);
    // Only the link to the tip is new: no class or style of the form changed.
    expect(form.innerHTML.replace(/ aria-describedby="[^"]*"/, '')).toBe(
      closed,
    );
  });

  it('ties the icon to its text while it shows', () => {
    show();
    expect(anchor()).not.toHaveAttribute('aria-describedby');

    enter();

    expect(anchor()).toHaveAttribute(
      'aria-describedby',
      screen.getByRole('tooltip').id,
    );
  });

  it('hands a click on the icon to its own handler', () => {
    show();
    act(() => void fireEvent.click(screen.getByTestId('icon')));
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});
