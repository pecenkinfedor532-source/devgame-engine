/**
 * DevGame Engine — public API barrel.
 *
 * Everything an app needs to boot a window, pump events, render retro
 * pixels, and simulate a platformer:
 *
 *   SDL_Init() -> SDL_CreateWindow() -> SDL_CreateRenderer()
 *   SDL_Run((dt, events) => { ... })        // classic SDL main loop
 *
 * See the in-app Docs tab for runnable examples of every subsystem.
 */

export * from './sdl';
export * from './events';
export * from './input';
export * from './renderer';
export * from './palette';
export * from './physics';
export * from './tilemap';
export * from './character';
export * from './debugview';
export * from './level';

export const ENGINE_NAME = 'DevGame Engine';
export const ENGINE_VERSION = '0.1.0';
export const ENGINE_API = 'SDL3-style, TypeScript';
