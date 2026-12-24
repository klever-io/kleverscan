import { useEffect } from 'react';
import { UseFormRegister } from 'react-hook-form';

// Registered after every render: a form reset drops a field that was only
// registered on mount, and the required rule went with it.
export const useCollectionField = (
  register: UseFormRegister<any>,
  required?: boolean,
  refusal?: (value: unknown, formValues: any) => string | undefined,
): void => {
  useEffect(() => {
    register('collection', {
      required: {
        value: required || false,
        message: 'This field is required',
      },
      // The refusal of this render: it reads the picker as it is now.
      validate: (value, formValues) => refusal?.(value, formValues) || true,
    });
  });
};
