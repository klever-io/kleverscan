import getTransaction from '@/services/requests/transaction';

// How a broadcast fails when no answer of the node came back: the request did
// not get through, timed out, or returned something that is not the node's JSON.
const NO_ANSWER =
  /failed to fetch|network ?error|network request failed|load failed|timeout|timed out|aborted|socket hang up|econn|bad gateway|gateway time|service unavailable|unexpected token|unexpected end of|not valid json|unknown error/i;

const SDK_PREFIX = /^(?:failed to broadcast transactions:\s*)+/i;

const messageOf = (error: unknown): string => {
  if (error instanceof Error) return error.message;
  return typeof error === 'string' ? error : '';
};

// True when the failure does not prove the node refused the transaction: it
// may be in the pool, and a second send would pay twice.
export const broadcastUnproven = (error: unknown): boolean => {
  const reason = messageOf(error).replace(SDK_PREFIX, '').trim();
  return reason === '' || NO_ANSWER.test(reason);
};

export const MAY_HAVE_BEEN_SENT =
  'The transaction may have been sent. Check your account before sending it again.';

const wasBroadcast = async (hash?: string): Promise<boolean> => {
  if (!hash) return false;
  try {
    const found = await getTransaction(hash);
    return !found?.error && found?.data?.transaction?.hash === hash;
  } catch {
    return false;
  }
};

// The hashes of a broadcast, or undefined when it may have been sent: no
// answer came back and the transaction is not found by its hash.
export const broadcastOnce = async (
  broadcast: () => Promise<string[]>,
  hash?: string,
): Promise<string[] | undefined> => {
  try {
    return await broadcast();
  } catch (e) {
    if (!broadcastUnproven(e)) throw e;
    console.warn(`%c ${e}`, 'color: red');
    return (await wasBroadcast(hash)) ? [hash as string] : undefined;
  }
};
