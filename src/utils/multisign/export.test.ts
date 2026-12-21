import {
  buildMultisignExport,
  canShareMultisignFile,
  copyMultisignJSON,
  downloadMultisignFile,
  isMobileDevice,
  REVOKE_DELAY_MS,
  shareMultisignFile,
} from './export';

const file = buildMultisignExport('abc123', { Nonce: 7 }, ['c2ln']);

const setNavigator = (props: Record<string, unknown>) => {
  for (const [key, value] of Object.entries(props)) {
    Object.defineProperty(navigator, key, { value, configurable: true });
  }
};

afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
  setNavigator({
    canShare: undefined,
    share: undefined,
    clipboard: undefined,
    maxTouchPoints: undefined,
  });
});

describe('buildMultisignExport', () => {
  it('names the file after the hash and counts the signatures', () => {
    expect(file.fileName).toBe('multisign-abc123.json');
    expect(file.signatures).toBe(1);
    expect(JSON.parse(file.text)).toEqual({
      RawData: { Nonce: 7 },
      Signature: ['c2ln'],
    });
  });
});

describe('isMobileDevice', () => {
  it('is true for an iPhone user agent', () => {
    jest
      .spyOn(navigator, 'userAgent', 'get')
      .mockReturnValue(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)',
      );
    expect(isMobileDevice()).toBe(true);
  });

  it('is true for an iPad that reports a Mac user agent', () => {
    jest
      .spyOn(navigator, 'userAgent', 'get')
      .mockReturnValue('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)');
    setNavigator({ maxTouchPoints: 5 });
    expect(isMobileDevice()).toBe(true);
  });

  it('is false for a desktop user agent', () => {
    jest
      .spyOn(navigator, 'userAgent', 'get')
      .mockReturnValue('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)');
    setNavigator({ maxTouchPoints: 0 });
    expect(isMobileDevice()).toBe(false);
  });
});

describe('canShareMultisignFile', () => {
  it('is false when the browser has no share API', () => {
    expect(canShareMultisignFile(file)).toBe(false);
  });

  it('is false outside a browser', () => {
    const original = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
    Object.defineProperty(globalThis, 'navigator', {
      value: undefined,
      configurable: true,
    });
    try {
      expect(canShareMultisignFile(file)).toBe(false);
    } finally {
      Object.defineProperty(globalThis, 'navigator', original!);
    }
  });

  it('is false when canShare exists without share', () => {
    setNavigator({ canShare: jest.fn(() => true) });
    expect(canShareMultisignFile(file)).toBe(false);
  });

  it('is false when the browser refuses files', () => {
    setNavigator({ canShare: jest.fn(() => false), share: jest.fn() });
    expect(canShareMultisignFile(file)).toBe(false);
  });

  it('is false when canShare throws', () => {
    setNavigator({
      canShare: jest.fn(() => {
        throw new TypeError('no files');
      }),
      share: jest.fn(),
    });
    expect(canShareMultisignFile(file)).toBe(false);
  });

  it('is true when the browser accepts the file', () => {
    const canShare = jest.fn(() => true);
    setNavigator({ canShare, share: jest.fn() });
    expect(canShareMultisignFile(file)).toBe(true);
    expect(canShare.mock.calls[0][0].files[0].name).toBe(
      'multisign-abc123.json',
    );
  });

  it('is false on Android even when canShare accepts the file', () => {
    jest
      .spyOn(navigator, 'userAgent', 'get')
      .mockReturnValue('Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/131');
    setNavigator({ canShare: jest.fn(() => true), share: jest.fn() });
    expect(canShareMultisignFile(file)).toBe(false);
  });
});

describe('shareMultisignFile', () => {
  it('reports shared when the share sheet completes', async () => {
    setNavigator({ share: jest.fn().mockResolvedValue(undefined) });
    expect(await shareMultisignFile(file)).toBe('shared');
  });

  it('reports cancelled when the user closes the share sheet', async () => {
    const abort = Object.assign(new Error('closed'), { name: 'AbortError' });
    setNavigator({ share: jest.fn().mockRejectedValue(abort) });
    expect(await shareMultisignFile(file)).toBe('cancelled');
  });

  it('reports failed for any other error', async () => {
    const denied = Object.assign(new Error('no'), { name: 'NotAllowedError' });
    setNavigator({ share: jest.fn().mockRejectedValue(denied) });
    expect(await shareMultisignFile(file)).toBe('failed');
  });
});

describe('copyMultisignJSON', () => {
  it('is true when the clipboard accepts the text', async () => {
    const writeText = jest.fn().mockResolvedValue(undefined);
    setNavigator({ clipboard: { writeText } });
    expect(await copyMultisignJSON(file.text)).toBe(true);
    expect(writeText).toHaveBeenCalledWith(file.text);
  });

  it('is false when the clipboard refuses', async () => {
    setNavigator({
      clipboard: { writeText: jest.fn().mockRejectedValue(new Error('no')) },
    });
    expect(await copyMultisignJSON(file.text)).toBe(false);
  });

  it('is false when there is no clipboard API', async () => {
    expect(await copyMultisignJSON(file.text)).toBe(false);
  });
});

describe('downloadMultisignFile', () => {
  beforeEach(() => {
    Object.assign(URL, {
      createObjectURL: jest.fn(() => 'blob:mock'),
      revokeObjectURL: jest.fn(),
    });
  });

  it('downloads under the file name and keeps the URL alive until the delay', () => {
    jest.useFakeTimers();
    let name = '';
    jest
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(function (this: HTMLAnchorElement) {
        name = this.download;
      });

    downloadMultisignFile(file);

    expect(name).toBe('multisign-abc123.json');
    expect(URL.revokeObjectURL).not.toHaveBeenCalled();
    jest.advanceTimersByTime(REVOKE_DELAY_MS);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:mock');
  });
});
