import theme from '@/styles/theme';
import { screen } from '@testing-library/dom';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import userEvent from '@testing-library/user-event';
import { FormProvider, useForm } from 'react-hook-form';
import { ThemeProvider } from 'styled-components';
import { URIsSection } from '../CustomForms/CreateAsset/URIsSection';
import RemoveButton from '../RemoveButton';

jest.mock('@/contexts/contract/multicontract', () => ({
  useMulticontract: () => ({ isMultiContract: false }),
}));
jest.mock('next/router', () => ({
  useRouter: () => ({ query: {}, push: jest.fn(), replace: jest.fn() }),
}));
jest.mock('@/utils', () => ({ setQueryAndRouter: jest.fn() }));

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | undefined;
let host: HTMLDivElement | undefined;

const render = (ui: React.ReactElement) => {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => root?.render(ui));
};

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
});

const Harness = ({ onSubmit }: { onSubmit: () => void }) => {
  const methods = useForm({
    defaultValues: { uris: [{ uri: 'a' }, { uri: 'b' }] },
  });
  return (
    <ThemeProvider theme={theme}>
      <FormProvider {...methods}>
        <form onSubmit={methods.handleSubmit(onSubmit)}>
          <URIsSection />
        </form>
      </FormProvider>
    </ThemeProvider>
  );
};

describe('RemoveButton', () => {
  it('is a named button that does not submit the form', async () => {
    const onSubmit = jest.fn();
    const onClick = jest.fn();
    render(
      <ThemeProvider theme={theme}>
        <form onSubmit={onSubmit}>
          <RemoveButton label="Remove signer 1" onClick={onClick} />
        </form>
      </ThemeProvider>,
    );
    const button = screen.getByRole('button', { name: 'Remove signer 1' });
    expect(button).toHaveAttribute('type', 'button');
    await userEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  // jsdom reads the rule, not the layout: the pixels need a browser.
  it('asks for a square of 40px at every width, without growing its row', () => {
    render(
      <ThemeProvider theme={theme}>
        <RemoveButton label="Remove signer 1" onClick={jest.fn()} />
      </ThemeProvider>,
    );
    const button = screen.getByRole('button', { name: 'Remove signer 1' });
    const className = button.className.split(' ').pop();
    const css = Array.from(document.querySelectorAll('style'))
      .map(style => style.textContent)
      .join('');
    const rule = css.slice(css.indexOf(`.${className}{`));
    const own = rule.slice(0, rule.indexOf('}'));

    expect(own).toContain('min-width:40px');
    expect(own).toContain('min-height:40px');
    expect(own).toContain('margin:calc((1.25rem - 40px) / 2)');
    expect(own).toContain('margin-left:auto');
    expect(css.slice(0, css.indexOf(`.${className}{`))).not.toContain('@media');
  });

  it('can be reached by tab and activated with the keyboard', async () => {
    const onClick = jest.fn();
    render(
      <ThemeProvider theme={theme}>
        <RemoveButton label="Remove signer 1" onClick={onClick} />
      </ThemeProvider>,
    );
    await userEvent.tab();
    expect(
      screen.getByRole('button', { name: 'Remove signer 1' }),
    ).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    await userEvent.keyboard(' ');
    expect(onClick).toHaveBeenCalledTimes(2);
  });

  it('removes its own row in a real section, by click and by key, without submitting', async () => {
    const onSubmit = jest.fn();
    render(<Harness onSubmit={onSubmit} />);
    expect(screen.getAllByRole('textbox')).toHaveLength(4);

    await userEvent.click(screen.getByRole('button', { name: 'Remove URI 2' }));
    expect(screen.getAllByRole('textbox')).toHaveLength(2);
    expect(
      screen.queryByRole('button', { name: 'Remove URI 2' }),
    ).not.toBeInTheDocument();

    screen.getByRole('button', { name: 'Remove URI 1' }).focus();
    await userEvent.keyboard('{Enter}');
    expect(screen.queryAllByRole('textbox')).toHaveLength(0);
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
