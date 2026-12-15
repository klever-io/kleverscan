import {
  CheckSubmitError,
  fetchJob,
  fetchWalletChecks,
  submitCheck,
} from '../index';

describe('contractValidator service — paid match-check', () => {
  const ADDRESS = 'klv1contract';

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('submitCheck', () => {
    const WALLET = 'klv1wallet';
    const params = (overrides = {}) => ({
      contractAddress: ADDRESS,
      file: new File(['zip'], 'project.zip', { type: 'application/zip' }),
      fileSha256Hex: 'f'.repeat(64),
      kscVersion: '0.45.0',
      rustVersion: '1.78.0',
      wasmOptVersion: '',
      paymentTxHash: 'a'.repeat(64),
      walletAddress: WALLET,
      signature: 'c2ln',
      ...overrides,
    });
    const okFetch = () => {
      const fetchMock = jest.fn().mockResolvedValue({
        ok: true,
        status: 202,
        json: async () => ({ jobId: 5, message: 'check queued' }),
      });
      global.fetch = fetchMock as unknown as typeof fetch;
      return fetchMock;
    };
    const queryOf = (url: string) => new URL(url, 'http://x').searchParams;

    it('POSTs the form with the wallet headers and returns the job id', async () => {
      const fetchMock = okFetch();

      const res = await submitCheck(params());

      expect(res).toEqual({ jobId: 5, message: 'check queued' });
      const [url, options] = fetchMock.mock.calls[0];
      expect(url.split('?')[0]).toBe(
        `/api/contract-validator/${ADDRESS}/check`,
      );
      expect(options.method).toBe('POST');
      expect(options.headers).toEqual({
        'X-Wallet-Address': WALLET,
        'X-Wallet-Signature': 'c2ln',
      });

      const body = options.body as FormData;
      expect(body.get('ksc_version')).toBe('0.45.0');
      expect(body.get('rust_version')).toBe('1.78.0');
      expect(body.get('payment_tx_hash')).toBe('a'.repeat(64));
      expect(body.get('file')).toBeInstanceOf(File);
      expect(body.get('file_sha256')).toBeNull();
    });

    it('sends every signed value in the query with the same value as the form', async () => {
      const fetchMock = okFetch();

      await submitCheck(params({ wasmOptVersion: '116' }));

      const [url, options] = fetchMock.mock.calls[0];
      const query = queryOf(url);
      const body = options.body as FormData;
      for (const key of [
        'payment_tx_hash',
        'ksc_version',
        'rust_version',
        'wasm_opt_version',
      ]) {
        expect(query.get(key)).toBe(body.get(key));
      }
      expect(query.get('wasm_opt_version')).toBe('116');
      expect(query.get('file_sha256')).toBe('f'.repeat(64));
    });

    it('omits empty optional versions from both the form and the query', async () => {
      const fetchMock = okFetch();

      await submitCheck(params({ rustVersion: '', wasmOptVersion: '' }));

      const [url, options] = fetchMock.mock.calls[0];
      const body = options.body as FormData;
      expect(body.get('rust_version')).toBeNull();
      expect(body.get('wasm_opt_version')).toBeNull();
      expect(queryOf(url).has('rust_version')).toBe(false);
      expect(queryOf(url).has('wasm_opt_version')).toBe(false);
    });

    it('throws a CheckSubmitError with the upstream message and status', async () => {
      global.fetch = jest.fn().mockResolvedValue({
        ok: false,
        status: 403,
        json: async () => ({ message: 'payment was sent by another wallet' }),
        headers: { get: () => null },
      }) as unknown as typeof fetch;

      const error = await submitCheck(params()).catch(e => e);

      expect(error).toBeInstanceOf(CheckSubmitError);
      expect(error.message).toBe('payment was sent by another wallet');
      expect(error.status).toBe(403);
      expect(error.detail).toBeUndefined();
      expect(error.retryAfterSeconds).toBeUndefined();
    });

    it('keeps the reason a 400 gives in its error field', async () => {
      global.fetch = jest.fn().mockResolvedValue({
        ok: false,
        status: 400,
        json: async () => ({
          message: 'invalid project',
          error:
            'Cargo.toml contains local path dependencies; use registry (crates.io) versions instead',
        }),
        headers: { get: () => null },
      }) as unknown as typeof fetch;

      const error = await submitCheck(params()).catch(e => e);

      expect(error.status).toBe(400);
      expect(error.message).toBe('invalid project');
      expect(error.detail).toBe(
        'Cargo.toml contains local path dependencies; use registry (crates.io) versions instead',
      );
    });

    it('reads the wait of a 429 from the body', async () => {
      global.fetch = jest.fn().mockResolvedValue({
        ok: false,
        status: 429,
        json: async () => ({ message: 'rate limited', retryAfterSeconds: 90 }),
        headers: { get: () => '30' },
      }) as unknown as typeof fetch;

      const error = await submitCheck(params()).catch(e => e);

      expect(error.status).toBe(429);
      expect(error.retryAfterSeconds).toBe(90);
    });

    it('falls back to the Retry-After header of a 429', async () => {
      global.fetch = jest.fn().mockResolvedValue({
        ok: false,
        status: 429,
        json: async () => ({ message: 'rate limited' }),
        headers: {
          get: (name: string) => (name === 'Retry-After' ? '30' : null),
        },
      }) as unknown as typeof fetch;

      const error = await submitCheck(params()).catch(e => e);

      expect(error.retryAfterSeconds).toBe(30);
    });
  });

  describe('fetchJob', () => {
    it('fetches a job by id and returns it directly', async () => {
      const job = { id: 9, status: 'completed', matched: true };
      const fetchMock = jest.fn().mockResolvedValue({
        ok: true,
        json: async () => job,
      });
      global.fetch = fetchMock as unknown as typeof fetch;

      const res = await fetchJob(ADDRESS, 9);
      expect(res).toEqual(job);
      expect(fetchMock.mock.calls[0][0]).toBe(
        `/api/contract-validator/${ADDRESS}/jobs/9`,
      );
    });

    it('throws when the response is not ok', async () => {
      global.fetch = jest.fn().mockResolvedValue({
        ok: false,
        json: async () => ({}),
      }) as unknown as typeof fetch;

      await expect(fetchJob(ADDRESS, 9)).rejects.toThrow('Failed to fetch job');
    });
  });

  describe('fetchWalletChecks', () => {
    const WALLET = 'klv1wallet';

    it('returns the checks array for a wallet', async () => {
      const checks = [{ id: 2, status: 'completed', matched: false }];
      const fetchMock = jest.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ checks }),
      });
      global.fetch = fetchMock as unknown as typeof fetch;

      const res = await fetchWalletChecks(WALLET);
      expect(res).toEqual(checks);
      expect(fetchMock.mock.calls[0][0]).toBe(
        `/api/contract-validator/wallet/${WALLET}/checks`,
      );
    });

    it('returns an empty array when checks is absent', async () => {
      global.fetch = jest.fn().mockResolvedValue({
        ok: true,
        json: async () => ({}),
      }) as unknown as typeof fetch;

      await expect(fetchWalletChecks(WALLET)).resolves.toEqual([]);
    });

    it('throws when the response is not ok', async () => {
      global.fetch = jest.fn().mockResolvedValue({
        ok: false,
        json: async () => ({}),
      }) as unknown as typeof fetch;

      await expect(fetchWalletChecks(WALLET)).rejects.toThrow(
        'Failed to fetch validation history',
      );
    });
  });
});
