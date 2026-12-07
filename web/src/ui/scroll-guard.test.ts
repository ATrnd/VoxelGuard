/**
 * That a scroll gesture over a piece of interface never reaches the camera.
 *
 * @vitest-environment happy-dom
 *
 * `OrbitControls` is attached to the renderer's canvas, and `ui` may not import
 * `scene` at all — so what is stood in here is the **listener**, not the
 * controls: a handler on an element that plays the canvas's part, and the
 * question is whether a wheel over the panel, the card or the window ever
 * arrives at it.
 *
 * The thing being guarded is a real risk rather than an imagined one. All three
 * components take a `host`, and the reason a wheel cannot reach the camera today
 * is only that all three are mounted outside the canvas. These tests make it a
 * property of the components.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';

import { createAgentCard, type AgentCard } from './agent-card';
import { cardViewModel } from './agent-card-view';
import { createDeliveryPanel, type DeliveryPanel } from './delivery-panel';
import { createServiceWindow, type ServiceWindow } from './service-window';
import { guardScrolling, keepScrollInside, SCROLL_EVENTS } from './scroll-guard';

import {
  EUDEMO_DECIMALS,
  MARKET_DATA_REPORT_PRICE,
  toAgentId,
  toRegistryTokenId,
  type VerificationResult,
} from '../game/index';

const LEGIT = toAgentId('legit');

const PASSED: VerificationResult = Object.freeze({
  outcome: 'passed',
  role: 'legit',
  tokenId: toRegistryTokenId('1309'),
  checks: [],
  issues: [],
});

let card: AgentCard | null = null;
let panel: DeliveryPanel | null = null;
let serviceWindow: ServiceWindow | null = null;

afterEach(() => {
  card?.dispose();
  panel?.dispose();
  serviceWindow?.dispose();
  card = null;
  panel = null;
  serviceWindow = null;
  document.body.replaceChildren();
});

/**
 * The page, as the game page builds it: a camera element with the controls'
 * listener on it, and the interface mounted beside it on the body.
 */
function page() {
  document.body.replaceChildren();

  const scene = document.createElement('div');
  const canvas = document.createElement('canvas');
  scene.append(canvas);
  document.body.append(scene);

  const atTheCamera = vi.fn();
  const atTheDocument = vi.fn();

  for (const name of SCROLL_EVENTS) {
    canvas.addEventListener(name, atTheCamera);
    document.addEventListener(name, atTheDocument);
  }

  return {
    scene,
    canvas,
    atTheCamera,
    atTheDocument,
    done: () => {
      for (const name of SCROLL_EVENTS) {
        canvas.removeEventListener(name, atTheCamera);
        document.removeEventListener(name, atTheDocument);
      }
    },
  };
}

function scroll(target: Element, name: (typeof SCROLL_EVENTS)[number] = 'wheel'): Event {
  const event =
    name === 'wheel'
      ? new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: 120 })
      : new Event('touchmove', { bubbles: true, cancelable: true });

  target.dispatchEvent(event);

  return event;
}

describe('the guard itself', () => {
  it('stops the event travelling and never cancels it', () => {
    const host = document.createElement('div');
    document.body.append(host);
    guardScrolling(host);

    const event = scroll(host);

    // The default is the browser's own scrolling. Cancelling it is how a panel
    // ends up refusing to scroll at all.
    expect(event.defaultPrevented).toBe(false);
  });

  it('covers the wheel and the touch, which are the two that reach a camera', () => {
    expect([...SCROLL_EVENTS]).toEqual(['wheel', 'touchmove']);
  });

  it('can be taken off again', () => {
    const host = document.createElement('div');
    document.body.append(host);
    const stop = guardScrolling(host);
    stop();

    const seen = vi.fn();
    document.addEventListener('wheel', seen);
    scroll(host);
    document.removeEventListener('wheel', seen);

    expect(seen).toHaveBeenCalled();
  });

  it('cancels nothing when called directly either', () => {
    const event = new WheelEvent('wheel', { cancelable: true });
    keepScrollInside(event);

    expect(event.defaultPrevented).toBe(false);
  });
});

describe('the delivery panel', () => {
  function open() {
    panel = createDeliveryPanel({
      ports: {
        readReport: () => Promise.resolve({ markdown: '# Report\n\nA line.\n' }),
        finishRound: () => ({ finished: true }),
      },
    });
    panel.open({
      serviceName: 'Market data report',
      proof: [],
      viewHandle: 'http://127.0.0.1:8787/delivery/view?delivery=ord-1',
      downloadHandle: 'http://127.0.0.1:8787/delivery/download?delivery=ord-1',
    });

    return document.querySelector('.vg-dp') as HTMLElement;
  }

  it('keeps a wheel over it away from the camera', () => {
    const view = page();
    const root = open();

    scroll(root);

    expect(view.atTheCamera).not.toHaveBeenCalled();
    expect(view.atTheDocument).not.toHaveBeenCalled();
    view.done();
  });

  it('keeps a wheel over the report body away too, which is where it lands', async () => {
    const view = page();
    open();
    for (let i = 0; i < 6; i += 1) await Promise.resolve();

    const report = document.querySelector('.vg-dp__report');
    expect(report).not.toBeNull();
    scroll(report as Element);

    expect(view.atTheCamera).not.toHaveBeenCalled();
    expect(view.atTheDocument).not.toHaveBeenCalled();
    view.done();
  });

  it('keeps a touch over it away as well', () => {
    const view = page();
    const root = open();

    scroll(root, 'touchmove');

    expect(view.atTheCamera).not.toHaveBeenCalled();
    expect(view.atTheDocument).not.toHaveBeenCalled();
    view.done();
  });

  it('cancels neither, so the report still scrolls', () => {
    page();
    const root = open();

    expect(scroll(root).defaultPrevented).toBe(false);
    expect(scroll(root, 'touchmove').defaultPrevented).toBe(false);
  });

  /**
   * The case the guard is actually for: mounted **inside** the scene's own
   * element, where the event would otherwise travel up past the camera's
   * neighbours.
   */
  it('holds even when it is mounted inside the scene', () => {
    const view = page();
    panel = createDeliveryPanel({
      host: view.scene,
      ports: {
        readReport: () => Promise.resolve({ markdown: '# Report\n' }),
        finishRound: () => ({ finished: true }),
      },
    });
    panel.open({
      serviceName: 'Market data report',
      proof: [],
      viewHandle: 'http://127.0.0.1:8787/delivery/view?delivery=ord-1',
      downloadHandle: 'http://127.0.0.1:8787/delivery/download?delivery=ord-1',
    });

    scroll(document.querySelector('.vg-dp') as Element);

    expect(view.atTheDocument).not.toHaveBeenCalled();
    view.done();
  });
});

describe('the agent card', () => {
  it('keeps a wheel and a touch over it away from the camera', () => {
    const view = page();
    const host = document.createElement('div');
    document.body.append(host);
    card = createAgentCard({ host, reducedMotion: true });
    card.showFor(
      LEGIT,
      cardViewModel({
        slot: 0,
        claimed: true,
        offer: MARKET_DATA_REPORT_PRICE,
        decimals: EUDEMO_DECIMALS,
        phase: 'answered',
        result: PASSED,
      }),
    );

    scroll(card.element());
    scroll(card.element(), 'touchmove');

    expect(view.atTheCamera).not.toHaveBeenCalled();
    expect(view.atTheDocument).not.toHaveBeenCalled();
    view.done();
  });

  it('cancels neither', () => {
    page();
    const host = document.createElement('div');
    document.body.append(host);
    card = createAgentCard({ host, reducedMotion: true });

    expect(scroll(card.element()).defaultPrevented).toBe(false);
  });
});

describe('the service window', () => {
  it('keeps a wheel and a touch over it away from the camera', () => {
    const view = page();
    serviceWindow = createServiceWindow();
    serviceWindow.open();

    const backdrop = document.querySelector('.vg-sw-backdrop');
    expect(backdrop).not.toBeNull();

    scroll(backdrop as Element);
    scroll(backdrop as Element, 'touchmove');

    expect(view.atTheCamera).not.toHaveBeenCalled();
    expect(view.atTheDocument).not.toHaveBeenCalled();
    view.done();
  });

  it('keeps a wheel over the window itself away too', () => {
    const view = page();
    serviceWindow = createServiceWindow();
    serviceWindow.open();

    scroll(document.querySelector('.vg-sw-window') as Element);

    expect(view.atTheCamera).not.toHaveBeenCalled();
    expect(view.atTheDocument).not.toHaveBeenCalled();
    view.done();
  });

  it('cancels neither, so a scrollable window could still scroll', () => {
    page();
    serviceWindow = createServiceWindow();
    serviceWindow.open();

    expect(scroll(document.querySelector('.vg-sw-window') as Element).defaultPrevented).toBe(false);
  });
});

/**
 * And the control: a wheel over the scene **does** reach the camera. Without
 * this every assertion above could pass because the harness was wrong.
 */
describe('a wheel over the scene still reaches the camera', () => {
  it('arrives, so these tests are about something', () => {
    const view = page();

    scroll(view.canvas);

    expect(view.atTheCamera).toHaveBeenCalledTimes(1);
    view.done();
  });
});
