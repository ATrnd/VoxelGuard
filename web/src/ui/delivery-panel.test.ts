/**
 * The panel as a thing on a page.
 *
 * @vitest-environment happy-dom
 *
 * The view model and the renderer are tested on their own, so these are about
 * the DOM, the focus and the events — and about the three claims no pure test
 * can reach: that Download is a link the server names rather than a file this
 * page builds, that the panel keeps what it is showing when the card is cleared
 * underneath it, and that a report arriving late cannot land under another
 * order's proof.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { ReportTextResult } from '../shared/index';

import { DOWNLOADED_MS } from './delivery-panel-maths';
import {
  COPY_LABEL,
  COULD_NOT_LOAD_LINE,
  DOWNLOAD_LABEL,
  DOWNLOADED_LABEL,
  FINISH_LABEL,
  LOADING_LINE,
  TRY_AGAIN_LABEL,
} from './delivery-panel-view';
import {
  createDeliveryPanel,
  type DeliveryPanel,
  type DeliveryPanelSnapshot,
  type FinishOutcome,
} from './delivery-panel';

const HASH = '236f50b62e5596c9c83ab490b93460550026bf1e5d17c10db119cafd897a01ce';
const VIEW = `http://127.0.0.1:8787/delivery/view?delivery=ord-7`;
const DOWNLOAD = `http://127.0.0.1:8787/delivery/download?delivery=ord-7`;
const REPORT = '# Market data report\n\n## In short (AI-written)\n\nEUDemo held steady.\n';

const SNAPSHOT: DeliveryPanelSnapshot = Object.freeze({
  serviceName: 'Market data report',
  proof: Object.freeze([
    Object.freeze({
      key: 'paid' as const,
      label: 'Paid',
      value: '0.25 EUDemo',
      link: null,
      copy: null,
    }),
    Object.freeze({
      key: 'transaction' as const,
      label: 'Transaction',
      value: '236f50…01ce',
      link: Object.freeze({
        label: 'View payment ↗',
        url: `https://ccdexplorer.io/testnet/transaction/${HASH}`,
      }),
      copy: null,
    }),
    Object.freeze({
      key: 'agent' as const,
      label: 'Delivered by',
      value: 'Agent #1309',
      link: null,
      copy: null,
    }),
    Object.freeze({
      key: 'order' as const,
      label: 'Order',
      value: 'ord-7',
      link: null,
      copy: 'ord-7',
    }),
  ]),
  viewHandle: VIEW,
  downloadHandle: DOWNLOAD,
});

let panel: DeliveryPanel | null = null;
let reads: string[] = [];
let finishes = 0;
let answer: ReportTextResult = { markdown: REPORT };
let finishOutcome: FinishOutcome = { finished: true };
let closed: string[] = [];
let finished = 0;

/** Let every already-resolved promise settle. Works under fake timers too. */
async function flush(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
}

function build(): DeliveryPanel {
  const next = createDeliveryPanel({
    ports: {
      readReport: (handle: string): Promise<ReportTextResult> => {
        reads.push(handle);

        return Promise.resolve(answer);
      },
      finishRound: (): FinishOutcome => {
        finishes += 1;

        return finishOutcome;
      },
      onClosed: (reason): void => {
        closed.push(reason);
      },
      onFinished: (): void => {
        finished += 1;
      },
    },
  });

  panel = next;

  return next;
}

async function opened(): Promise<HTMLElement> {
  const next = build();
  next.open(SNAPSHOT);
  await flush();

  return document.querySelector('.vg-dp') as HTMLElement;
}

function buttonFor(action: string): HTMLElement | null {
  return document.querySelector(`[data-action="${action}"]`);
}

function focusables(): HTMLElement[] {
  const root = document.querySelector('.vg-dp');

  return root === null ? [] : [...root.querySelectorAll<HTMLElement>('a[href], button')];
}

function press(key: string, shiftKey = false): void {
  document.dispatchEvent(new KeyboardEvent('keydown', { key, shiftKey, bubbles: true }));
}

beforeEach(() => {
  reads = [];
  finishes = 0;
  closed = [];
  finished = 0;
  answer = { markdown: REPORT };
  finishOutcome = { finished: true };
  document.body.replaceChildren();
});

afterEach(() => {
  panel?.dispose();
  panel = null;
  vi.useRealTimers();
});

describe('opening it', () => {
  it('draws the service`s own name and the DELIVERED pill', async () => {
    const root = await opened();

    expect(root.querySelector('.vg-dp__heading')?.textContent).toBe('Market data report');
    expect(root.querySelector('.vg-dp__pill')?.textContent).toBe('DELIVERED');
  });

  it('draws the proof block it was given, line for line', async () => {
    const root = await opened();
    const lines = [...root.querySelectorAll('.vg-dp__proof-line')].map((line) => [
      line.querySelector('.vg-dp__proof-label')?.textContent,
      line.querySelector('.vg-dp__proof-value')?.textContent,
    ]);

    expect(lines).toEqual([
      ['Paid', '0.25 EUDemo'],
      ['Transaction', '236f50…01ce'],
      ['Delivered by', 'Agent #1309'],
      ['Order', 'ord-7'],
    ]);
  });

  it('links the transaction to the explorer without granting it this page', async () => {
    const root = await opened();
    const link = root.querySelector('.vg-dp__link') as HTMLAnchorElement;

    expect(link.textContent).toBe('View payment ↗');
    expect(link.href).toBe(`https://ccdexplorer.io/testnet/transaction/${HASH}`);
    expect(link.rel).toContain('noopener');
    expect(link.rel).toContain('noreferrer');
  });

  it('offers Copy on the order line and nowhere else', async () => {
    const root = await opened();
    const copies = [...root.querySelectorAll('.vg-dp__copy')];

    expect(copies).toHaveLength(1);
    expect(copies[0]?.textContent).toBe(COPY_LABEL);
    expect(copies[0]?.closest('.vg-dp__proof-line')?.getAttribute('data-proof')).toBe('order');
  });

  it('reads the report through its port, from the handle it was given', async () => {
    await opened();

    expect(reads).toEqual([VIEW]);
  });

  it('renders the report as nodes once it arrives', async () => {
    const root = await opened();

    expect(root.querySelector('.vg-dp__report h1')?.textContent).toBe('Market data report');
    expect(root.querySelector('.vg-dp__report h2')?.textContent).toBe('In short (AI-written)');
    expect(root.querySelector('.vg-dp__report p')?.textContent).toBe('EUDemo held steady.');
  });

  it('waits with the loading line and a dot before the report arrives', () => {
    const next = build();
    next.open(SNAPSHOT);

    const root = document.querySelector('.vg-dp') as HTMLElement;

    expect(root.querySelector('.vg-dp__waiting')?.textContent).toContain(LOADING_LINE);
    expect(root.querySelector('.vg-dp__dot')).not.toBeNull();
  });

  it('writes every figure it needs onto the element, so the stylesheet holds none', async () => {
    const root = await opened();

    expect(root.style.getPropertyValue('--vg-dp-width')).toBe('440px');
    expect(root.style.getPropertyValue('--vg-dp-entrance-ms')).toBe('220ms');
    expect(root.style.getPropertyValue('--vg-dp-exit-ms')).toBe('150ms');
    expect(root.style.getPropertyValue('--vg-dp-reduced-motion-ms')).toBe('1ms');
  });

  it('refuses to open twice, so one order cannot sit under another`s proof', async () => {
    const next = build();

    expect(next.open(SNAPSHOT)).toBe(true);
    expect(next.open(SNAPSHOT)).toBe(false);
    await flush();
    expect(document.querySelectorAll('.vg-dp')).toHaveLength(1);
  });
});

describe('focus', () => {
  it('lands on the heading when the panel opens', async () => {
    const root = await opened();

    expect(document.activeElement).toBe(root.querySelector('.vg-dp__heading'));
  });

  it('goes back to what opened it when the panel closes', async () => {
    const opener = document.createElement('button');
    document.body.append(opener);
    opener.focus();

    const next = build();
    next.open(SNAPSHOT);
    await flush();
    next.close();

    expect(document.activeElement).toBe(opener);
  });

  it('stays inside the panel when tabbing forward off the end', async () => {
    await opened();
    const ring = focusables();
    ring[ring.length - 1]?.focus();

    press('Tab');

    expect(document.activeElement).toBe(ring[0]);
  });

  it('stays inside the panel when tabbing backward off the front', async () => {
    await opened();
    const ring = focusables();
    ring[0]?.focus();

    press('Tab', true);

    expect(document.activeElement).toBe(ring[ring.length - 1]);
  });

  it('puts the × last in the ring, because it is positioned rather than placed', async () => {
    await opened();
    const ring = focusables();

    expect(ring[ring.length - 1]?.getAttribute('data-action')).toBe('close');
  });
});

describe('closing is not finishing', () => {
  it('closes on Escape and ends no round', async () => {
    await opened();

    press('Escape');

    expect(document.querySelector('.vg-dp')).toBeNull();
    expect(finishes).toBe(0);
    expect(closed).toEqual(['escape']);
  });

  it('closes on × and ends no round', async () => {
    await opened();

    buttonFor('close')?.click();

    expect(document.querySelector('.vg-dp')).toBeNull();
    expect(finishes).toBe(0);
    expect(closed).toEqual(['close-button']);
  });

  it('can be opened again afterwards, which is what Open report does', async () => {
    const next = build();
    next.open(SNAPSHOT);
    await flush();
    next.close();

    expect(next.open(SNAPSHOT)).toBe(true);
    await flush();
    expect(document.querySelector('.vg-dp__heading')?.textContent).toBe('Market data report');
  });

  it('stops answering the keyboard once it is closed', async () => {
    await opened();
    press('Escape');

    expect(() => {
      press('Escape');
      press('Tab');
    }).not.toThrow();
    expect(closed).toEqual(['escape']);
  });
});

describe('finishing the round', () => {
  it('ends the round once and closes the panel', async () => {
    await opened();

    buttonFor('finish')?.click();

    expect(finishes).toBe(1);
    expect(finished).toBe(1);
    expect(document.querySelector('.vg-dp')).toBeNull();
    expect(closed).toEqual(['finished']);
  });

  it('ends it once per press, even if the press lands twice', async () => {
    await opened();
    const button = buttonFor('finish');

    button?.click();
    button?.click();

    expect(finishes).toBe(1);
  });

  it('stays open and says so when the round refuses to end', async () => {
    finishOutcome = { finished: false, reason: 'a payment is still running' };
    const root = await opened();

    buttonFor('finish')?.click();

    expect(document.querySelector('.vg-dp')).not.toBeNull();
    expect(root.querySelector('.vg-dp__refusal')?.textContent).toBe('a payment is still running');
    expect(finished).toBe(0);
  });

  it('keeps the report on screen through a refusal', async () => {
    finishOutcome = { finished: false, reason: 'not yet' };
    const root = await opened();

    buttonFor('finish')?.click();

    expect(root.querySelector('.vg-dp__report h1')?.textContent).toBe('Market data report');
  });

  it('is the primary control, and Download is not', async () => {
    await opened();

    expect(buttonFor('finish')?.className).toContain('vg-dp__button--primary');
    expect(buttonFor('download')?.className).toContain('vg-dp__button--secondary');
  });

  it('says Finish round', async () => {
    await opened();

    expect(buttonFor('finish')?.textContent).toBe(FINISH_LABEL);
  });
});

/**
 * Download is the server's own file. The header it already sends is what saves
 * it, so the panel's whole job here is to point at the right address and name
 * nothing.
 */
describe('downloading the report', () => {
  it('is a link to that order`s download path', async () => {
    await opened();
    const link = buttonFor('download') as HTMLAnchorElement;

    expect(link.tagName).toBe('A');
    expect(link.href).toBe(DOWNLOAD);
    expect(link.textContent).toBe(DOWNLOAD_LABEL);
  });

  it('names no filename of its own, and sets no download attribute', async () => {
    await opened();
    const link = buttonFor('download') as HTMLAnchorElement;

    expect(link.hasAttribute('download')).toBe(false);
    expect(document.querySelector('.vg-dp')?.outerHTML ?? '').not.toContain('voxel-guard-report');
  });

  it('reads Downloaded ✓ for 1500 ms and then goes back', async () => {
    vi.useFakeTimers();
    await opened();

    buttonFor('download')?.click();
    expect(buttonFor('download')?.textContent).toBe(DOWNLOADED_LABEL);

    vi.advanceTimersByTime(DOWNLOADED_MS - 1);
    expect(buttonFor('download')?.textContent).toBe(DOWNLOADED_LABEL);

    vi.advanceTimersByTime(1);
    expect(buttonFor('download')?.textContent).toBe(DOWNLOAD_LABEL);
  });

  it('keeps the report and the proof on screen while it says Downloaded', async () => {
    vi.useFakeTimers();
    const root = await opened();

    buttonFor('download')?.click();

    expect(root.querySelector('.vg-dp__report h1')?.textContent).toBe('Market data report');
    expect(root.querySelectorAll('.vg-dp__proof-line')).toHaveLength(4);
  });

  it('leaves nothing pending when the panel is disposed mid-timer', async () => {
    vi.useFakeTimers();
    const next = build();
    next.open(SNAPSHOT);
    await flush();

    // Counted as a difference rather than against zero: happy-dom's
    // `requestAnimationFrame` is a timer too, and the panel asks for one frame
    // when it opens so the slide actually runs.
    const before = vi.getTimerCount();
    buttonFor('download')?.click();
    expect(vi.getTimerCount()).toBe(before + 1);

    next.dispose();

    expect(vi.getTimerCount()).toBe(before);
    expect(() => {
      vi.advanceTimersByTime(DOWNLOADED_MS * 2);
    }).not.toThrow();
    expect(document.querySelector('.vg-dp')).toBeNull();
  });
});

describe('copying the order reference', () => {
  it('puts exactly the reference on the clipboard, and says so for 1500 ms', async () => {
    vi.useFakeTimers();
    const writeText = vi.fn(() => Promise.resolve());
    vi.stubGlobal('navigator', { clipboard: { writeText } });

    await opened();
    const copy = document.querySelector('.vg-dp__copy') as HTMLElement;
    copy.click();
    await flush();

    expect(writeText).toHaveBeenCalledWith('ord-7');
    expect(copy.textContent).toBe('Copied ✓');

    vi.advanceTimersByTime(DOWNLOADED_MS);
    expect(copy.textContent).toBe(COPY_LABEL);
  });

  it('selects the reference instead when there is no clipboard to write to', async () => {
    vi.stubGlobal('navigator', {});

    await opened();
    const copy = document.querySelector('.vg-dp__copy') as HTMLElement;
    copy.click();
    await flush();

    expect(copy.textContent).toBe(COPY_LABEL);
    expect(window.getSelection()?.toString()).toBe('ord-7');
  });

  it('does not claim it copied when the clipboard refused', async () => {
    const writeText = vi.fn(() => Promise.reject(new Error('denied')));
    vi.stubGlobal('navigator', { clipboard: { writeText } });

    await opened();
    const copy = document.querySelector('.vg-dp__copy') as HTMLElement;
    copy.click();
    await flush();

    expect(copy.textContent).toBe(COPY_LABEL);
  });
});

describe('a report that will not load', () => {
  it('says so without suggesting the payment failed, and offers Try again', async () => {
    answer = { failed: 'the report could not be reached' };
    const root = await opened();

    expect(root.querySelector('.vg-dp__problem')?.textContent).toBe(COULD_NOT_LOAD_LINE);
    expect(buttonFor('try-again')?.textContent).toBe(TRY_AGAIN_LABEL);
  });

  it('keeps the proof block, which is the part that is still true', async () => {
    answer = { failed: 'nope' };
    const root = await opened();

    expect(root.querySelectorAll('.vg-dp__proof-line')).toHaveLength(4);
  });

  it('reads the report again on Try again, and pays for nothing', async () => {
    answer = { failed: 'nope' };
    const root = await opened();

    answer = { markdown: REPORT };
    buttonFor('try-again')?.click();
    await flush();

    expect(reads).toEqual([VIEW, VIEW]);
    expect(root.querySelector('.vg-dp__report h1')?.textContent).toBe('Market data report');
  });

  it('offers no Try again once it has the report', async () => {
    await opened();

    expect(buttonFor('try-again')).toBeNull();
  });

  it('still offers Download and Finish round, because neither waits for the view', async () => {
    answer = { failed: 'nope' };
    await opened();

    expect(buttonFor('download')).not.toBeNull();
    expect(buttonFor('finish')).not.toBeNull();
  });
});

/**
 * A late answer belongs to an opening that has gone. Drawing it would put one
 * order's report under another order's proof — the exact shape of mistake this
 * project has paid for before.
 */
describe('a report that arrives too late', () => {
  it('is not drawn after the panel was closed', async () => {
    // A holder rather than a `let`: TypeScript cannot see an assignment made
    // inside a promise executor, so a bare variable narrows to `null` and the
    // call below would not compile.
    const slot: { resolve?: (result: ReportTextResult) => void } = {};
    const next = createDeliveryPanel({
      ports: {
        readReport: (): Promise<ReportTextResult> =>
          new Promise((resolve) => {
            slot.resolve = resolve;
          }),
        finishRound: (): FinishOutcome => ({ finished: true }),
      },
    });
    panel = next;

    next.open(SNAPSHOT);
    next.close();
    slot.resolve?.({ markdown: REPORT });
    await flush();

    expect(document.querySelector('.vg-dp')).toBeNull();
  });

  it('is not drawn under the next order`s proof', async () => {
    const releases: ((result: ReportTextResult) => void)[] = [];
    const next = createDeliveryPanel({
      ports: {
        readReport: (): Promise<ReportTextResult> =>
          new Promise((resolve) => {
            releases.push(resolve);
          }),
        finishRound: (): FinishOutcome => ({ finished: true }),
      },
    });
    panel = next;

    next.open(SNAPSHOT);
    next.close();
    next.open({ ...SNAPSHOT, serviceName: 'Market data report' });

    releases[0]?.({ markdown: '# The first order\n' });
    await flush();

    expect(document.querySelector('.vg-dp__report')).toBeNull();
    expect(document.querySelector('.vg-dp__waiting')).not.toBeNull();

    releases[1]?.({ markdown: '# The second order\n' });
    await flush();

    expect(document.querySelector('.vg-dp__report h1')?.textContent).toBe('The second order');
  });
});

describe('a hostile report, in the real panel', () => {
  it('puts no script, image, iframe or anchor into the report body', async () => {
    answer = {
      markdown:
        '<script>globalThis.__panelOwned = true;</script>\n\n[a link](https://evil.example)\n',
    };
    const root = await opened();
    const report = root.querySelector('.vg-dp__report') as HTMLElement;

    expect(report.querySelector('script')).toBeNull();
    expect(report.querySelector('a')).toBeNull();
    expect(report.querySelector('img')).toBeNull();
    expect(report.textContent).toContain('<script>');
    expect(report.textContent).not.toContain('evil.example');
    expect((globalThis as Record<string, unknown>)['__panelOwned']).toBeUndefined();
  });

  it('leaves the proof block`s own link the only link in the panel', async () => {
    answer = { markdown: '[a link](https://evil.example)\n' };
    const root = await opened();
    const links = [...root.querySelectorAll('a')];

    expect(links).toHaveLength(2);
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      `https://ccdexplorer.io/testnet/transaction/${HASH}`,
      DOWNLOAD,
    ]);
  });
});
