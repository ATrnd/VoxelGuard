/**
 * A scroll gesture over a piece of interface is not a camera move.
 *
 * Its own module, with no DOM built and no stylesheet imported, so the agent
 * card, the service window and the delivery panel can all use it without any of
 * them importing another's CSS.
 *
 * **Why it exists at all, given that it guards nothing today.** `OrbitControls`
 * is attached to the renderer's canvas (`scene/game-scene.ts`), and all three of
 * these are mounted outside it — so a wheel over them already cannot reach the
 * camera. That is a fact about **where they happen to be mounted**, not a rule:
 * each of the three takes a `host` option, and a caller that mounted one inside
 * the scene's own element would quietly hand scroll gestures to whatever
 * listened above it. Attaching this makes the claim a property of the component
 * rather than of its placement, and makes it assertable without a browser.
 *
 * **It never calls `preventDefault`.** The default behaviour of a wheel over a
 * scrollable box is the scrolling we want; cancelling it is how a panel ends up
 * refusing to scroll at all. Only the travelling is stopped.
 */

/** Stop a scroll gesture here. Propagation only — never the default. */
export function keepScrollInside(event: Event): void {
  event.stopPropagation();
}

/** The gestures that would otherwise reach a camera. */
export const SCROLL_EVENTS = ['wheel', 'touchmove'] as const;

/**
 * Hold every scroll gesture inside `element`, and answer how to stop.
 *
 * Returns a teardown rather than relying on the node being removed, because two
 * of the three callers keep their element across openings.
 */
export function guardScrolling(element: HTMLElement): () => void {
  for (const name of SCROLL_EVENTS) {
    element.addEventListener(name, keepScrollInside);
  }

  return () => {
    for (const name of SCROLL_EVENTS) {
      element.removeEventListener(name, keepScrollInside);
    }
  };
}
