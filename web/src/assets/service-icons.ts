/**
 * The four service icons, as the markup `docs/visual-spec/03b-service-window.md`
 * delivered them.
 *
 * The brief's Values section refers to a combined `03b-icons.svg`. There is no
 * such file: four separate drawings were delivered and the brief's own file list
 * names them, so the four are the authority and the sprite phrasing is stale.
 *
 * Every presentation attribute — `fill`, `stroke`, `stroke-width`,
 * `stroke-linecap`, `stroke-linejoin` — sits on the root `<svg>` and not on the
 * paths, so the paths alone render nothing. The markup is therefore kept whole
 * rather than reduced to a list of `d` strings, and `?raw` is what keeps this
 * module and the file on disk from ever disagreeing.
 *
 * Nothing here touches the DOM. The window parses the markup and adds the
 * attributes that are about the page rather than the drawing — `aria-hidden`,
 * because a card's name already says what it is.
 */

import ageIcon from './service-age.svg?raw';
import dataIcon from './service-data.svg?raw';
import productIcon from './service-product.svg?raw';
import travelIcon from './service-travel.svg?raw';

/** Which drawing a card shows. */
export type ServiceIconName = 'age' | 'data' | 'product' | 'travel';

export const SERVICE_ICON_NAMES: readonly ServiceIconName[] = Object.freeze([
  'age',
  'data',
  'product',
  'travel',
]);

/** The drawing's own markup, byte-for-byte as the brief delivered it. */
export const SERVICE_ICONS: Readonly<Record<ServiceIconName, string>> = Object.freeze({
  age: ageIcon,
  data: dataIcon,
  product: productIcon,
  travel: travelIcon,
});

/**
 * The square the drawings are drawn in, and the stroke they share.
 *
 * Read by the test rather than by the renderer: the markup carries these
 * itself, and these constants are how the test says what the markup must keep.
 */
export const SERVICE_ICON_VIEW_BOX = '0 0 24 24';
export const SERVICE_ICON_STROKE_WIDTH = '1.6';

/** How many paths each drawing is made of, so a truncated copy fails loudly. */
export const SERVICE_ICON_PATH_COUNTS: Readonly<Record<ServiceIconName, number>> = Object.freeze({
  age: 5,
  data: 4,
  product: 4,
  travel: 4,
});
