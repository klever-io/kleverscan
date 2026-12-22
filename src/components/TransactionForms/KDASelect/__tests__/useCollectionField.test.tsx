import { fireEvent, screen } from '@testing-library/dom';
import React, { act, useEffect } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { FormProvider, useForm, useFormContext } from 'react-hook-form';
import { useCollectionField } from '../useCollectionField';

const Picker = ({ required }: { required?: boolean }) => {
  const {
    register,
    formState: { errors },
  } = useFormContext();
  useCollectionField(register, required);

  return <span data-testid="error">{String(errors.collection?.message)}</span>;
};

// Like Contract: the parent resets the form in an effect that runs after the
// picker's own mount effect.
const Form = ({
  defaultValues,
  required,
  onSubmit,
}: {
  defaultValues: Record<string, unknown>;
  required?: boolean;
  onSubmit: (data: unknown) => void;
}) => {
  const methods = useForm({ mode: 'all', defaultValues });

  useEffect(() => {
    methods.reset(defaultValues);
  }, [defaultValues]);

  return (
    <FormProvider {...methods}>
      <form onSubmit={methods.handleSubmit(onSubmit)}>
        <Picker required={required} />
        <button
          type="button"
          onClick={() => {
            methods.reset({});
            methods.setValue('collection', undefined);
          }}
        >
          clear
        </button>
        <button
          type="button"
          onClick={() => methods.setValue('collection', 'TST-AAAA')}
        >
          pick
        </button>
        <button type="submit">send</button>
      </form>
    </FormProvider>
  );
};

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let container: HTMLDivElement;

const render = async (ui: React.ReactElement) => {
  await act(async () => {
    root.render(ui);
  });
};

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const click = async (name: string) => {
  await act(async () => {
    fireEvent.click(screen.getByText(name));
  });
};

const NO_ASSET = { amount: 1.5 };
const EMPTY_ASSET = { amount: 1.5, collection: '' };
const PICKED = { amount: 1.5, collection: 'KLV' };

describe('useCollectionField', () => {
  it.each([
    ['missing', NO_ASSET],
    ['an empty string', EMPTY_ASSET],
  ])('blocks submit when a required asset is %s', async (_label, defaults) => {
    const onSubmit = jest.fn();
    await render(
      <Form defaultValues={defaults} required onSubmit={onSubmit} />,
    );

    await click('send');

    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByTestId('error').textContent).toBe(
      'This field is required',
    );
  });

  it('lets a required asset that is picked through', async () => {
    const onSubmit = jest.fn();
    await render(<Form defaultValues={PICKED} required onSubmit={onSubmit} />);

    await click('send');

    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit.mock.calls[0][0]).toEqual(PICKED);
  });

  it('lets an empty asset through when the form does not require one', async () => {
    const onSubmit = jest.fn();
    await render(<Form defaultValues={NO_ASSET} onSubmit={onSubmit} />);

    await click('send');

    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('blocks again after the form is cleared, and passes once picked', async () => {
    const onSubmit = jest.fn();
    await render(<Form defaultValues={PICKED} required onSubmit={onSubmit} />);

    await click('clear');
    await click('send');
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByTestId('error').textContent).toBe(
      'This field is required',
    );

    await click('pick');
    await click('send');
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ collection: 'TST-AAAA' });
  });
});
