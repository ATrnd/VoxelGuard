/**
 * The light rig.
 *
 * Every colour, intensity and position is from
 * `docs/visual-spec/01-scene-camera-lighting.md`. Nothing here casts a shadow
 * and nothing here is attached to the camera, both on the brief's instruction:
 * the rig is fixed to the world, so moving the camera changes what is lit, not
 * how.
 *
 * Lighting is physically based. The point light's intensity is in candela with
 * decay 2, which is three's own behaviour and needs no flag —
 * `useLegacyLights` was removed in r165, before either the brief's 0.169 or the
 * installed 0.187, so the two versions light this rig identically.
 *
 * Lights need no renderer, so unlike the rest of the scene this module is
 * tested rather than only looked at.
 */

import { DirectionalLight, HemisphereLight, PointLight } from 'three';

import { HOVER_LIGHT_INTENSITY, easeHoverIntensity } from './camera-limits';

export const FILL_SKY_COLOUR = 0xffffff;
export const FILL_GROUND_COLOUR = 0x20222a;
export const FILL_INTENSITY = 0.7;

export const KEY_COLOUR = 0xffffff;
export const KEY_INTENSITY = 1;
export const KEY_POSITION = { x: 8, y: 16, z: 10 } as const;

export const RIM_COLOUR = 0xffffff;
export const RIM_INTENSITY = 0.35;
export const RIM_POSITION = { x: -10, y: 6, z: -6 } as const;

export const HOVER_COLOUR = 0xc8ffe0;
export const HOVER_POSITION = { x: 0, y: 30.2, z: 10 } as const;
export const HOVER_DISTANCE = 140;
export const HOVER_DECAY = 2;

export interface LightRig {
  /** Hemisphere fill: white sky over a dark ground tone. */
  readonly fill: HemisphereLight;
  /** The key light, front-right and above, aimed at the origin. */
  readonly key: DirectionalLight;
  /** The weak rim light, back-left, aimed at the origin. */
  readonly rim: DirectionalLight;
  /**
   * The gate's hover light. Built dark, and left that way by this change: the
   * gate is not in the scene yet, so there is nothing to hover over. The ease
   * exists now so that the change which adds the gate adds a caller, not a
   * light.
   */
  readonly hover: PointLight;
}

export function createLightRig(): LightRig {
  const fill = new HemisphereLight(FILL_SKY_COLOUR, FILL_GROUND_COLOUR, FILL_INTENSITY);
  // Up is +y. three's hemisphere light already points that way, but the brief
  // states it, so it is set rather than assumed.
  fill.position.set(0, 1, 0);

  // Both directional lights aim at the origin. Their targets are left out of
  // the scene graph deliberately: a target that is never added keeps the
  // identity matrix, which is the origin — exactly where the brief aims them.
  // Moving either aim later means adding the target to the scene as well.
  const key = new DirectionalLight(KEY_COLOUR, KEY_INTENSITY);
  key.position.set(KEY_POSITION.x, KEY_POSITION.y, KEY_POSITION.z);
  key.target.position.set(0, 0, 0);

  const rim = new DirectionalLight(RIM_COLOUR, RIM_INTENSITY);
  rim.position.set(RIM_POSITION.x, RIM_POSITION.y, RIM_POSITION.z);
  rim.target.position.set(0, 0, 0);

  const hover = new PointLight(HOVER_COLOUR, 0, HOVER_DISTANCE, HOVER_DECAY);
  hover.position.set(HOVER_POSITION.x, HOVER_POSITION.y, HOVER_POSITION.z);

  // Shadows are off everywhere, set rather than left at three's default, so
  // that turning one on later is a visible change to this line.
  for (const light of [fill, key, rim, hover]) {
    light.castShadow = false;
  }

  return { fill, key, rim, hover };
}

/**
 * Advance the hover light one frame toward where it was asked to be.
 *
 * `dt` is in seconds. Returns the light's intensity after the step, so a caller
 * can tell at rest from arriving without reaching into the light.
 */
export function stepHoverLight(rig: LightRig, on: boolean, dt: number): number {
  const target = on ? HOVER_LIGHT_INTENSITY : 0;
  rig.hover.intensity = easeHoverIntensity(rig.hover.intensity, target, dt);
  return rig.hover.intensity;
}
