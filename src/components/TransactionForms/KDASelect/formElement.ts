import { createContext } from 'react';

// The queue item of the form around an asset picker. Without a provider (a
// wizard) the picker works on the selected item.
export const FormElementIdContext = createContext<number | undefined>(
  undefined,
);
