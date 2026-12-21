import React, { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { ThemeProvider } from 'styled-components';
import { toast } from 'react-toastify';
import theme from '@/styles/theme';
import { useContract } from '@/contexts/contract';
import * as exporter from '@/utils/multisign/export';
import MultisignJSONModal, { COPY_BLOCKED_MESSAGE } from '..';

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

jest.mock('@/contexts/contract', () => ({ useContract: jest.fn() }));

jest.mock('react-toastify', () => ({
  toast: { success: jest.fn(), error: jest.fn() },
}));

jest.mock('@/utils/multisign/export', () => ({
  ...jest.requireActual('@/utils/multisign/export'),
  isMobileDevice: jest.fn(),
  canShareMultisignFile: jest.fn(),
  copyMultisignJSON: jest.fn(),
  shareMultisignFile: jest.fn(),
  downloadMultisignFile: jest.fn(),
}));

const mocked = exporter as jest.Mocked<typeof exporter>;
const file = exporter.buildMultisignExport('abc123', { Nonce: 7 }, ['c2ln']);
const setMultisignExport = jest.fn();

let root: Root;
let container: HTMLDivElement;

const parentMouseDown = jest.fn();

const renderModal = (exportFile: exporter.IMultisignExport | null = file) => {
  (useContract as jest.Mock).mockReturnValue({
    multisignExport: exportFile,
    setMultisignExport,
  });
  act(() => {
    root.render(
      <ThemeProvider theme={theme}>
        <div onMouseDown={parentMouseDown}>
          <MultisignJSONModal />
        </div>
      </ThemeProvider>,
    );
  });
};

const buttons = () =>
  Array.from(
    document.body.querySelectorAll('button:not([aria-label="Close"])'),
  ).map(b => b.textContent);

const click = async (label: string) => {
  const button = Array.from(document.body.querySelectorAll('button')).find(
    b => b.textContent === label,
  );
  if (!button) throw new Error(`no button ${label}`);
  await act(async () => {
    button.click();
  });
};

beforeEach(() => {
  jest.clearAllMocks();
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  jest.restoreAllMocks();
  act(() => root.unmount());
  container.remove();
});

describe('MultisignJSONModal', () => {
  it('renders nothing without an export', () => {
    renderModal(null);
    expect(container.firstElementChild?.innerHTML).toBe('');
    expect(document.body.querySelector('[role="dialog"]')).toBeNull();
  });

  it('renders in document.body, outside the element it is mounted in', () => {
    mocked.isMobileDevice.mockReturnValue(false);
    renderModal();

    const dialog = document.body.querySelector('[role="dialog"]');
    expect(dialog).not.toBeNull();
    expect(container.contains(dialog)).toBe(false);
  });

  it('shows the JSON with Copy, Share and Download on a phone that can share files', () => {
    mocked.isMobileDevice.mockReturnValue(true);
    mocked.canShareMultisignFile.mockReturnValue(true);
    renderModal();

    expect(document.body.querySelector('pre')?.textContent).toBe(file.text);
    expect(document.body.textContent).toContain('1 signature)');
    expect(buttons()).toEqual(['Copy JSON', 'Share file', 'Download file']);
  });

  it('offers Copy and Download on a phone that cannot share files', () => {
    mocked.isMobileDevice.mockReturnValue(true);
    mocked.canShareMultisignFile.mockReturnValue(false);
    renderModal();

    expect(buttons()).toEqual(['Copy JSON', 'Download file']);
  });

  it('offers Copy and Download on a desktop, never Share', () => {
    mocked.isMobileDevice.mockReturnValue(false);
    mocked.canShareMultisignFile.mockReturnValue(true);
    renderModal();

    expect(buttons()).toEqual(['Copy JSON', 'Download file']);
  });

  it('counts several signatures in the plural', () => {
    mocked.isMobileDevice.mockReturnValue(false);
    renderModal(exporter.buildMultisignExport('abc123', {}, ['a', 'b']));

    expect(document.body.textContent).toContain('(2 signatures)');
  });

  it('still reports a blocked copy when the page gives no selection', async () => {
    mocked.isMobileDevice.mockReturnValue(true);
    mocked.canShareMultisignFile.mockReturnValue(false);
    mocked.copyMultisignJSON.mockResolvedValue(false);
    jest.spyOn(window, 'getSelection').mockReturnValue(null);
    renderModal();

    await click('Copy JSON');

    expect(toast.error).toHaveBeenCalledWith(COPY_BLOCKED_MESSAGE);
  });

  it('says the transaction is not signed when it has no signatures', () => {
    mocked.isMobileDevice.mockReturnValue(false);
    renderModal(exporter.buildMultisignExport('abc123', { Nonce: 7 }, []));

    expect(document.body.textContent).toContain(
      'Not signed yet (0 signatures)',
    );
  });

  it('confirms a copy on the button and in a toast', async () => {
    mocked.isMobileDevice.mockReturnValue(true);
    mocked.canShareMultisignFile.mockReturnValue(false);
    mocked.copyMultisignJSON.mockResolvedValue(true);
    renderModal();

    await click('Copy JSON');

    expect(mocked.copyMultisignJSON).toHaveBeenCalledWith(file.text);
    expect(buttons()).toEqual(['✓ Copied', 'Download file']);
    expect(toast.success).toHaveBeenCalledWith('JSON copied to clipboard');
  });

  it('selects the JSON and says so when the clipboard is blocked', async () => {
    mocked.isMobileDevice.mockReturnValue(true);
    mocked.canShareMultisignFile.mockReturnValue(false);
    mocked.copyMultisignJSON.mockResolvedValue(false);
    renderModal();

    await click('Copy JSON');

    expect(window.getSelection()?.toString()).toBe(file.text);
    expect(buttons()).toEqual(['Copy JSON', 'Download file']);
    expect(toast.error).toHaveBeenCalledWith(COPY_BLOCKED_MESSAGE);
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('stays quiet when the user cancels the share sheet', async () => {
    mocked.isMobileDevice.mockReturnValue(true);
    mocked.canShareMultisignFile.mockReturnValue(true);
    mocked.shareMultisignFile.mockResolvedValue('cancelled');
    renderModal();

    await click('Share file');

    expect(mocked.shareMultisignFile).toHaveBeenCalledWith(file);
    expect(toast.error).not.toHaveBeenCalled();
  });

  it('reports a share that failed', async () => {
    mocked.isMobileDevice.mockReturnValue(true);
    mocked.canShareMultisignFile.mockReturnValue(true);
    mocked.shareMultisignFile.mockResolvedValue('failed');
    renderModal();

    await click('Share file');

    expect(toast.error).toHaveBeenCalledWith(
      'Sharing failed. Download or copy the JSON instead.',
    );
  });

  it('downloads from the button on a desktop', async () => {
    mocked.isMobileDevice.mockReturnValue(false);
    renderModal();

    await click('Download file');

    expect(mocked.downloadMultisignFile).toHaveBeenCalledWith(file);
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('downloads from the button on a phone', async () => {
    mocked.isMobileDevice.mockReturnValue(true);
    mocked.canShareMultisignFile.mockReturnValue(false);
    renderModal();

    await click('Download file');

    expect(mocked.downloadMultisignFile).toHaveBeenCalledWith(file);
  });

  it('closes from the backdrop but not from inside the dialog', () => {
    mocked.isMobileDevice.mockReturnValue(false);
    renderModal();
    const dialog = document.body.querySelector('[role="dialog"]')!;
    const down = () => new MouseEvent('mousedown', { bubbles: true });

    act(() => {
      dialog.dispatchEvent(down());
    });
    expect(setMultisignExport).not.toHaveBeenCalled();

    act(() => {
      dialog.parentElement!.dispatchEvent(down());
    });
    expect(setMultisignExport).toHaveBeenCalledWith(null);
    expect(parentMouseDown).not.toHaveBeenCalled();
  });

  it('closes from a focusable close button', () => {
    mocked.isMobileDevice.mockReturnValue(false);
    renderModal();
    const close = document.body.querySelector('button[aria-label="Close"]');

    act(() => {
      (close as HTMLButtonElement).click();
    });

    expect(close?.tagName).toBe('BUTTON');
    expect(setMultisignExport).toHaveBeenCalledWith(null);
  });

  it('focuses Copy on open and closes on Escape', () => {
    mocked.isMobileDevice.mockReturnValue(false);
    renderModal();

    expect(document.activeElement?.textContent).toBe('Copy JSON');
    act(() => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    });
    expect(setMultisignExport).not.toHaveBeenCalled();
    act(() => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    expect(setMultisignExport).toHaveBeenCalledWith(null);
  });

  it('locks page scrolling while open and restores it on close', () => {
    mocked.isMobileDevice.mockReturnValue(false);
    document.body.style.overflow = 'auto';
    try {
      renderModal();
      expect(document.body.style.overflow).toBe('hidden');

      renderModal(null);
      expect(document.body.style.overflow).toBe('auto');
    } finally {
      document.body.style.overflow = '';
    }
  });

  it('returns focus to the element that had it before opening', () => {
    mocked.isMobileDevice.mockReturnValue(false);
    const opener = document.createElement('button');
    document.body.appendChild(opener);
    opener.focus();

    try {
      renderModal();
      expect(document.activeElement).not.toBe(opener);
      renderModal(null);

      expect(document.activeElement).toBe(opener);
    } finally {
      opener.remove();
    }
  });

  it('keeps Tab inside the dialog in both directions', () => {
    mocked.isMobileDevice.mockReturnValue(false);
    renderModal();
    const all = Array.from(
      document.body.querySelectorAll<HTMLButtonElement>(
        '[role="dialog"] button',
      ),
    );
    const first = all[0];
    const last = all[all.length - 1];
    const tab = (shiftKey: boolean) => {
      const event = new KeyboardEvent('keydown', {
        key: 'Tab',
        shiftKey,
        cancelable: true,
      });
      act(() => {
        document.dispatchEvent(event);
      });
      return event.defaultPrevented;
    };

    last.focus();
    expect(tab(false)).toBe(true);
    expect(document.activeElement).toBe(first);

    expect(tab(true)).toBe(true);
    expect(document.activeElement).toBe(last);

    all[1].focus();
    expect(tab(false)).toBe(false);
    expect(document.activeElement).toBe(all[1]);
  });

  it('keeps keys pressed in the dialog away from document listeners underneath', () => {
    mocked.isMobileDevice.mockReturnValue(false);
    const underneath = jest.fn((e: KeyboardEvent) => e.preventDefault());
    document.addEventListener('keydown', underneath);
    try {
      renderModal();
      const enter = new KeyboardEvent('keydown', {
        key: 'Enter',
        bubbles: true,
        cancelable: true,
      });

      act(() => {
        document.activeElement!.dispatchEvent(enter);
      });

      expect(underneath).not.toHaveBeenCalled();
      expect(enter.defaultPrevented).toBe(false);
    } finally {
      document.removeEventListener('keydown', underneath);
    }
  });

  it('leaves keys pressed outside the dialog to the page', () => {
    mocked.isMobileDevice.mockReturnValue(false);
    const underneath = jest.fn();
    const outside = document.createElement('input');
    document.body.appendChild(outside);
    document.addEventListener('keydown', underneath);
    try {
      renderModal();

      act(() => {
        outside.dispatchEvent(
          new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }),
        );
      });

      expect(underneath).toHaveBeenCalledTimes(1);
    } finally {
      document.removeEventListener('keydown', underneath);
      outside.remove();
    }
  });

  it('stops listening for Escape once the export is gone', () => {
    mocked.isMobileDevice.mockReturnValue(false);
    renderModal();
    renderModal(null);

    act(() => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    expect(setMultisignExport).not.toHaveBeenCalled();
  });

  it('shows Copy JSON again for the next export after a copy', async () => {
    mocked.isMobileDevice.mockReturnValue(false);
    mocked.copyMultisignJSON.mockResolvedValue(true);
    renderModal();
    await click('Copy JSON');
    expect(buttons()).toContain('✓ Copied');

    renderModal(null);
    renderModal(exporter.buildMultisignExport('def456', {}, ['c2ln']));

    expect(buttons()).toEqual(['Copy JSON', 'Download file']);
  });
});
