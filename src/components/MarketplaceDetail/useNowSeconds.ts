import { useEffect, useState } from 'react';

const toSeconds = (): number => Math.floor(Date.now() / 1000);

export const useNowSeconds = (intervalMs: number): number => {
  const [nowSeconds, setNowSeconds] = useState(toSeconds);

  useEffect(() => {
    const id = setInterval(() => setNowSeconds(toSeconds()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);

  return nowSeconds;
};
