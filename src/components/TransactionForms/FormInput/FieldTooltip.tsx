import React, {
  createContext,
  PropsWithChildren,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import styled from 'styled-components';

// Space kept to the icon and to the edge of the window, in px.
const GAP = 6;
const EDGE = 8;

interface ITooltipState {
  open: boolean;
  id: string;
  anchor: React.RefObject<HTMLDivElement | null>;
}

const TooltipState = createContext<ITooltipState | null>(null);

// Its size never changes on hover: a label that wraps would move its field.
const Anchor = styled.div`
  display: flex;
  position: relative;
  width: fit-content;
  user-select: none;

  > svg {
    align-self: center;
  }
`;

// Fixed to the window and outside the form: it cannot push or widen anything.
const Bubble = styled.div`
  position: fixed;
  z-index: 11;
  width: max-content;
  max-width: min(20rem, calc(100vw - ${EDGE * 2}px));
  padding: 0.4rem 0.5rem;
  border-radius: 0.2rem;
  font-size: 0.73rem;
  font-weight: 300;
  white-space: pre-line;
  color: ${props => props.theme.form.tooltip};
  background-color: ${props => props.theme.form.tooltipContainer};
  pointer-events: none;
`;

export interface IPlace {
  left: number;
  top: number;
}

interface IBox {
  left: number;
  top: number;
  bottom: number;
  width: number;
  height: number;
}

// Above the icon and centred on it, moved inside the window where it would
// leave it, and below the icon when there is no room above.
export const placeTooltip = (
  anchor: IBox,
  bubble: { width: number; height: number },
  windowWidth: number,
): IPlace => {
  const centred = anchor.left + anchor.width / 2 - bubble.width / 2;
  const furthest = Math.max(EDGE, windowWidth - bubble.width - EDGE);
  const above = anchor.top - GAP - bubble.height;

  return {
    left: Math.min(Math.max(centred, EDGE), furthest),
    top: above >= EDGE ? above : anchor.bottom + GAP,
  };
};

export const TooltipContainer: React.FC<
  PropsWithChildren<React.HTMLAttributes<HTMLDivElement>>
> = ({ children, onMouseEnter, onMouseLeave, ...rest }) => {
  const anchor = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const id = useId();
  const state = useMemo(() => ({ open, id, anchor }), [open, id]);

  // Shown on hover it holds no focus: Escape is heard on the document.
  useEffect(() => {
    if (!open) return;
    const dismiss = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('keydown', dismiss);
    return () => document.removeEventListener('keydown', dismiss);
  }, [open]);

  return (
    <TooltipState.Provider value={state}>
      <Anchor
        {...rest}
        ref={anchor}
        data-field-tooltip=""
        aria-describedby={open ? id : undefined}
        onMouseEnter={event => {
          setOpen(true);
          onMouseEnter?.(event);
        }}
        onMouseLeave={event => {
          setOpen(false);
          onMouseLeave?.(event);
        }}
      >
        {children}
      </Anchor>
    </TooltipState.Provider>
  );
};

export const TooltipContent: React.FC<PropsWithChildren> = ({ children }) => {
  const state = useContext(TooltipState);
  const bubble = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<IPlace>();
  const open = Boolean(state?.open);

  useLayoutEffect(() => {
    if (!open) return;
    const put = () => {
      const icon = state?.anchor.current?.getBoundingClientRect();
      const own = bubble.current?.getBoundingClientRect();
      if (!icon || !own) return;
      setPlace(placeTooltip(icon, own, document.documentElement.clientWidth));
    };
    put();
    // A scroll inside a popup does not bubble: listen in the capture phase.
    window.addEventListener('scroll', put, true);
    window.addEventListener('resize', put);
    return () => {
      window.removeEventListener('scroll', put, true);
      window.removeEventListener('resize', put);
    };
  }, [open]);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <Bubble
      ref={bubble}
      id={state?.id}
      role="tooltip"
      style={
        place
          ? { left: place.left, top: place.top }
          : { left: 0, top: 0, visibility: 'hidden' }
      }
    >
      {children}
    </Bubble>,
    document.body,
  );
};
