/**
 * The portal wall's plane, its material and its two uniforms that change.
 *
 * A `ShaderMaterial` and a `PlaneGeometry` need no WebGL context, so everything
 * except what the GPU draws is checked here. The brief's values were measured
 * through a library that supplies its own defaults, and this codebase has none,
 * so each setting is asserted rather than assumed — a blend factor or a depth
 * write left alone would look almost right and be wrong.
 */

import {
  AddEquation,
  Color,
  CustomBlending,
  DoubleSide,
  OneFactor,
  PlaneGeometry,
  ShaderMaterial,
  SrcAlphaFactor,
  Vector2,
} from 'three';
import { describe, expect, it, vi } from 'vitest';

import { createGatePortal } from './gate-portal';
import {
  PORTAL_OPACITY,
  PORTAL_RENDER_ORDER,
  portalColourLinear,
  portalTime,
  type GateState,
} from './gate-maths';
import { GRID_RENDER_ORDER } from './grid-maths';

function materialOf(portal: ReturnType<typeof createGatePortal>): ShaderMaterial {
  return portal.mesh.material as ShaderMaterial;
}

function uniform(portal: ReturnType<typeof createGatePortal>, name: string): { value: unknown } {
  const found = materialOf(portal).uniforms[name];
  if (found === undefined) {
    throw new Error(`the portal has no ${name} uniform`);
  }

  return found;
}

describe('the portal plane', () => {
  it('is 224 × 244 voxels, one segment each way', () => {
    const portal = createGatePortal();
    const geometry = portal.mesh.geometry as PlaneGeometry;

    expect(geometry).toBeInstanceOf(PlaneGeometry);
    expect(geometry.parameters.width).toBeCloseTo(35.84, 10);
    expect(geometry.parameters.height).toBeCloseTo(39.04, 10);
    // One segment: every variation across the wall is in the shader, not in
    // the mesh.
    expect(geometry.parameters.widthSegments).toBe(1);
    expect(geometry.parameters.heightSegments).toBe(1);

    portal.dispose();
  });

  it('stands at (0, 19.52, 0) facing +z with no rotation at all', () => {
    const portal = createGatePortal();

    expect(portal.mesh.position.x).toBe(0);
    expect(portal.mesh.position.y).toBeCloseTo(19.52, 10);
    expect(portal.mesh.position.z).toBe(0);
    // `PlaneGeometry` is built in the XY plane facing +z, which is the way the
    // brief wants it — so any rotation here would be a mistake, not a choice.
    expect(portal.mesh.rotation.x).toBe(0);
    expect(portal.mesh.rotation.y).toBe(0);
    expect(portal.mesh.rotation.z).toBe(0);
    // Its bottom edge sits on the floor.
    expect(portal.mesh.position.y - (portal.mesh.geometry as PlaneGeometry).parameters.height / 2) //
      .toBeCloseTo(0, 10);

    portal.dispose();
  });

  it('is drawn last, after the grid', () => {
    const portal = createGatePortal();

    expect(portal.mesh.renderOrder).toBe(PORTAL_RENDER_ORDER);
    expect(portal.mesh.renderOrder).toBe(10);
    expect(portal.mesh.renderOrder).toBeGreaterThan(GRID_RENDER_ORDER);

    portal.dispose();
  });
});

describe("the portal's material", () => {
  it('blends additively with the factors the brief names', () => {
    const portal = createGatePortal();
    const material = materialOf(portal);

    expect(material).toBeInstanceOf(ShaderMaterial);
    expect(material.transparent).toBe(true);
    // Source × SRC_ALPHA + destination × ONE, written out rather than taken
    // from `AdditiveBlending`: the preset is the same on colour and differs on
    // alpha, and the brief names factors.
    expect(material.blending).toBe(CustomBlending);
    expect(material.blendEquation).toBe(AddEquation);
    expect(material.blendSrc).toBe(SrcAlphaFactor);
    expect(material.blendDst).toBe(OneFactor);
    expect(material.blendEquationAlpha).toBe(AddEquation);
    expect(material.blendSrcAlpha).toBe(SrcAlphaFactor);
    expect(material.blendDstAlpha).toBe(OneFactor);

    portal.dispose();
  });

  it('tests depth and writes none', () => {
    const portal = createGatePortal();
    const material = materialOf(portal);

    // Tested, so the gate's own boxes hide the wall behind them. Not written,
    // so the wall hides neither the floor nor the far pillar — which is what
    // "the floor and the back of the gate stay visible through it" means.
    expect(material.depthTest).toBe(true);
    expect(material.depthWrite).toBe(false);

    portal.dispose();
  });

  it('is unlit, two-sided, and exempt from tone mapping', () => {
    const portal = createGatePortal();
    const material = materialOf(portal);

    expect(material.side).toBe(DoubleSide);
    expect(material.toneMapped).toBe(false);
    expect(material.fog).toBe(false);
    expect(material.lights).toBe(false);

    portal.dispose();
  });

  it('takes its size and its opacity from the maths module', () => {
    const portal = createGatePortal();

    expect(uniform(portal, 'uOpacity').value).toBe(PORTAL_OPACITY);
    expect(uniform(portal, 'uOpacity').value).toBe(0.75);
    expect(uniform(portal, 'uSize').value).toEqual(new Vector2(224, 244));

    portal.dispose();
  });
});

describe("the portal's colour", () => {
  it('starts free, and holds the linear value the shader expects', () => {
    const portal = createGatePortal();
    const colour = uniform(portal, 'uColor').value as Color;
    const expected = portalColourLinear('free');

    // Linear in the uniform, because the shader re-encodes at the end.
    expect(colour.r).toBeCloseTo(expected.r, 6);
    expect(colour.g).toBeCloseTo(expected.g, 6);
    expect(colour.b).toBeCloseTo(expected.b, 6);
    expect(colour.getHex()).toBe(0x3ee07a);

    portal.dispose();
  });

  it('switches to amber the moment a round starts, with nothing in between', () => {
    const portal = createGatePortal();
    const colour = uniform(portal, 'uColor').value as Color;

    portal.setState('round-running');

    const running = portalColourLinear('round-running');
    expect(colour.r).toBeCloseTo(running.r, 6);
    expect(colour.g).toBeCloseTo(running.g, 6);
    expect(colour.b).toBeCloseTo(running.b, 6);
    expect(colour.getHex()).toBe(0xf5b041);

    // And back, just as abruptly. Decision 4: no tween, so one call is the
    // whole transition and there is no intermediate state to observe.
    portal.setState('free');
    expect(colour.getHex()).toBe(0x3ee07a);

    portal.dispose();
  });

  it('can be built already running, without passing through free', () => {
    const portal = createGatePortal('round-running');

    expect((uniform(portal, 'uColor').value as Color).getHex()).toBe(0xf5b041);

    portal.dispose();
  });

  it('stays green while the service window is open', () => {
    const portal = createGatePortal();
    const colour = uniform(portal, 'uColor').value as Color;

    portal.setState('service-window-open');

    // Spec 03b decision 10: the portal turning amber belongs to the round-flow
    // change. A window standing open is a question, not a round — so the busy
    // gate behind the dim is still a green one.
    expect(colour.getHex()).toBe(0x3ee07a);

    // Including on the way back out, which is the path a cancelled window takes.
    portal.setState('free');
    expect(colour.getHex()).toBe(0x3ee07a);

    portal.dispose();
  });

  it('refuses a state it has no colour for', () => {
    const portal = createGatePortal();

    expect(() => portal.setState('paused' as GateState)).toThrow(/no colour for state/);

    portal.dispose();
  });
});

describe("the portal's clock", () => {
  it('starts at zero and follows the maths module', () => {
    const portal = createGatePortal();

    expect(uniform(portal, 'uTime').value).toBe(0);

    portal.setElapsedSeconds(10);
    expect(uniform(portal, 'uTime').value).toBeCloseTo(12, 10);
    expect(uniform(portal, 'uTime').value).toBe(portalTime(10));

    portal.dispose();
  });

  it('wraps, so a page open for hours keeps its precision', () => {
    const portal = createGatePortal();

    portal.setElapsedSeconds(3600 + 10);
    expect(uniform(portal, 'uTime').value).toBeCloseTo(12, 10);

    portal.setElapsedSeconds(3599.9);
    expect(uniform(portal, 'uTime').value).toBeCloseTo(4319.88, 6);

    portal.dispose();
  });
});

describe('giving the portal up', () => {
  it('releases its geometry and its material', () => {
    const portal = createGatePortal();
    const geometry = vi.spyOn(portal.mesh.geometry, 'dispose');
    const material = vi.spyOn(materialOf(portal), 'dispose');

    portal.dispose();

    expect(geometry).toHaveBeenCalledTimes(1);
    expect(material).toHaveBeenCalledTimes(1);
  });

  it('shares nothing between two portals', () => {
    const first = createGatePortal();
    const second = createGatePortal();

    expect(first.mesh.geometry).not.toBe(second.mesh.geometry);
    expect(first.mesh.material).not.toBe(second.mesh.material);
    // Each owns its own colour object too, so switching one cannot change the
    // other.
    first.setState('round-running');
    expect((uniform(second, 'uColor').value as Color).getHex()).toBe(0x3ee07a);

    first.dispose();
    second.dispose();
  });
});
