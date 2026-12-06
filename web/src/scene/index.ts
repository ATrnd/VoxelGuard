/**
 * What the scene layer offers the page.
 *
 * Deliberately narrow. `eslint.config.mjs` forbids three to every layer but
 * this one and `assets`, so everything published here speaks in plain numbers:
 * the composition root can build the view and read a pose back without ever
 * importing three itself.
 */

export { BACKGROUND_COLOUR, createGameScene } from './game-scene';
export type { CanvasPoint, GameScene, GameSceneOptions, ScenePoint, ScenePose } from './game-scene';
// The gate's state, which is three strings. The page needs the name to say
// which one it means; it needs nothing else about the gate.
export type { GateState } from './gate-maths';
// One agent as the scene draws it: an id, a slot, a look, a marker colour and
// two booleans. Plain values throughout, so the page can hand a cast over
// without meeting three — and the look arrives already decided, because what a
// verdict means is the game's business and drawing it is this layer's.
export type { AgentSceneState } from './agent-robots';
