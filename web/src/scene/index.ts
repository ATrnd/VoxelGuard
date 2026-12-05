/**
 * What the scene layer offers the page.
 *
 * Deliberately narrow. `eslint.config.mjs` forbids three to every layer but
 * this one and `assets`, so everything published here speaks in plain numbers:
 * the composition root can build the view and read a pose back without ever
 * importing three itself.
 */

export { BACKGROUND_COLOUR, createGameScene } from './game-scene';
export type { GameScene, GameSceneOptions, ScenePoint, ScenePose } from './game-scene';
