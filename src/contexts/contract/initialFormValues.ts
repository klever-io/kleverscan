// The values a clicked button passes win over a draft left in the URL by an
// earlier form: otherwise order B opens with the id and amount of order A.
export const initialFormValues = (
  defaultValues: Record<string, unknown> | undefined,
  draft: unknown,
): Record<string, unknown> => {
  if (defaultValues) return { ...defaultValues };
  return JSON.parse((typeof draft === 'string' && draft) || '{}');
};
