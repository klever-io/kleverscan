// `contractDetails` comes from a shared link, so anything but a JSON object
// string reads as no details at all.
export const parseContractDetails = (raw: unknown): Record<string, unknown> => {
  if (typeof raw !== 'string') return {};

  try {
    const parsed: unknown = JSON.parse(raw);
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed))
      return {};

    return parsed as Record<string, unknown>;
  } catch {
    return {};
  }
};
