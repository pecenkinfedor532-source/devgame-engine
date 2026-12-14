/**
 * DevGame Engine — Keyboard state (SDL_GetKeyboardState style).
 *
 * The engine keeps a physical-key snapshot updated from the event pump.
 * `down()` tells you if a scancode is held; `pressed()` / `released()` are
 * edge queries valid for the duration of one tick — `SDL_Run` clears them
 * automatically at the end of each frame.
 */

import { SDL_Scancode, type SDL_Scancode as Scancode } from './events';

const GAME_KEYS = new Set<string>(Object.values(SDL_Scancode));

export class SDL_KeyboardState {
  private held = new Set<Scancode>();
  private pressedThisTick = new Set<Scancode>();
  private releasedThisTick = new Set<Scancode>();

  /** Called by the event pump. `down=true` for SDL_EVENT_KEY_DOWN. */
  setKey(scancode: Scancode, down: boolean, repeat: boolean): void {
    if (down) {
      this.held.add(scancode);
      if (!repeat) this.pressedThisTick.add(scancode);
    } else {
      this.held.delete(scancode);
      this.releasedThisTick.add(scancode);
    }
  }

  /** Key is currently held? */
  down(scancode: Scancode): boolean {
    return this.held.has(scancode);
  }

  /** Key went down during this tick? (edge) */
  pressed(scancode: Scancode): boolean {
    return this.pressedThisTick.has(scancode);
  }

  /** Key came up during this tick? (edge) */
  released(scancode: Scancode): boolean {
    return this.releasedThisTick.has(scancode);
  }

  /** SDL_GetKeyboardState() snapshot: list of held scancodes. */
  snapshot(): Scancode[] {
    return [...this.held];
  }

  /** True when the browser key is one of the engine-known scancodes. */
  static isGameKey(code: string): boolean {
    return GAME_KEYS.has(code);
  }

  /** Clear edge sets. Called by SDL_Run after each frame. */
  endTick(): void {
    this.pressedThisTick.clear();
    this.releasedThisTick.clear();
  }

  /** Drop all state (window lost focus, app paused). */
  reset(): void {
    this.held.clear();
    this.pressedThisTick.clear();
    this.releasedThisTick.clear();
  }
}
