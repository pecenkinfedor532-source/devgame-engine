/**
 * DevGame Engine — Event system (SDL3-style).
 *
 * Mirrors the flat `SDL_Event` union of SDL2/SDL3: one interface with a
 * `type` discriminator and optional payload fields. Events are pumped from
 * the browser DOM into an internal queue by `SDL_Init` and drained with
 * `SDL_PollEvent` / the batch returned by `SDL_Run`.
 */

/** Event type constants (SDL3 naming). */
export const SDL_EventType = {
  /** The user closed the app (window/tab wants to stop). */
  SDL_EVENT_QUIT: 0x100,
  SDL_EVENT_KEY_DOWN: 0x300,
  SDL_EVENT_KEY_UP: 0x301,
  SDL_EVENT_MOUSE_MOTION: 0x400,
  SDL_EVENT_MOUSE_BUTTON_DOWN: 0x401,
  SDL_EVENT_MOUSE_BUTTON_UP: 0x402,
  SDL_EVENT_WINDOW_RESIZED: 0x700,
} as const;

export type SDL_EventType = (typeof SDL_EventType)[keyof typeof SDL_EventType];

/**
 * A scancode identifies a physical key, independent of layout — exactly like
 * SDL_SCANCODE_*. Values are the browser `KeyboardEvent.code` strings, so
 * `SDL_SCANCODE_A` is the physical A position on any layout.
 */
export const SDL_Scancode = {
  SDL_SCANCODE_A: 'KeyA', SDL_SCANCODE_B: 'KeyB', SDL_SCANCODE_C: 'KeyC',
  SDL_SCANCODE_D: 'KeyD', SDL_SCANCODE_E: 'KeyE', SDL_SCANCODE_F: 'KeyF',
  SDL_SCANCODE_G: 'KeyG', SDL_SCANCODE_H: 'KeyH', SDL_SCANCODE_I: 'KeyI',
  SDL_SCANCODE_J: 'KeyJ', SDL_SCANCODE_K: 'KeyK', SDL_SCANCODE_L: 'KeyL',
  SDL_SCANCODE_M: 'KeyM', SDL_SCANCODE_N: 'KeyN', SDL_SCANCODE_O: 'KeyO',
  SDL_SCANCODE_P: 'KeyP', SDL_SCANCODE_Q: 'KeyQ', SDL_SCANCODE_R: 'KeyR',
  SDL_SCANCODE_S: 'KeyS', SDL_SCANCODE_T: 'KeyT', SDL_SCANCODE_U: 'KeyU',
  SDL_SCANCODE_V: 'KeyV', SDL_SCANCODE_W: 'KeyW', SDL_SCANCODE_X: 'KeyX',
  SDL_SCANCODE_Y: 'KeyY', SDL_SCANCODE_Z: 'KeyZ',
  SDL_SCANCODE_1: 'Digit1', SDL_SCANCODE_2: 'Digit2', SDL_SCANCODE_3: 'Digit3',
  SDL_SCANCODE_4: 'Digit4', SDL_SCANCODE_5: 'Digit5', SDL_SCANCODE_6: 'Digit6',
  SDL_SCANCODE_7: 'Digit7', SDL_SCANCODE_8: 'Digit8', SDL_SCANCODE_9: 'Digit9',
  SDL_SCANCODE_0: 'Digit0',
  SDL_SCANCODE_SPACE: 'Space',
  SDL_SCANCODE_RETURN: 'Enter', SDL_SCANCODE_ESCAPE: 'Escape',
  SDL_SCANCODE_BACKSPACE: 'Backspace', SDL_SCANCODE_TAB: 'Tab',
  SDL_SCANCODE_LCTRL: 'ControlLeft', SDL_SCANCODE_RCTRL: 'ControlRight',
  SDL_SCANCODE_LSHIFT: 'ShiftLeft', SDL_SCANCODE_RSHIFT: 'ShiftRight',
  SDL_SCANCODE_LALT: 'AltLeft', SDL_SCANCODE_RALT: 'AltRight',
  SDL_SCANCODE_UP: 'ArrowUp', SDL_SCANCODE_DOWN: 'ArrowDown',
  SDL_SCANCODE_LEFT: 'ArrowLeft', SDL_SCANCODE_RIGHT: 'ArrowRight',
  SDL_SCANCODE_F1: 'F1', SDL_SCANCODE_F2: 'F2', SDL_SCANCODE_F3: 'F3',
  SDL_SCANCODE_F4: 'F4', SDL_SCANCODE_F5: 'F5', SDL_SCANCODE_F6: 'F6',
} as const;

export type SDL_Scancode = (typeof SDL_Scancode)[keyof typeof SDL_Scancode];

/** Mouse button ids (SDL values). */
export const SDL_MouseButton = {
  SDL_BUTTON_LEFT: 0,
  SDL_BUTTON_MIDDLE: 1,
  SDL_BUTTON_RIGHT: 2,
} as const;

/**
 * SDL-style flat event. Fields are present depending on `type`.
 * Mouse coordinates are in logical backbuffer pixels.
 */
export interface SDL_Event {
  readonly type: SDL_EventType;
  /** SDL_EVENT_KEY_* */
  readonly scancode?: SDL_Scancode;
  /** Printable key label, e.g. "a" or "F1". */
  readonly key?: string;
  /** Auto-repeat (held key) — true for OS repeats. */
  readonly repeat?: boolean;
  /** SDL_EVENT_MOUSE_* — button index (0 left, 1 middle, 2 right). */
  readonly button?: number;
  /** Mouse position in logical pixels. */
  readonly x?: number;
  readonly y?: number;
  /** Motion deltas since last event, in logical pixels. */
  readonly dx?: number;
  readonly dy?: number;
}

/** SDL_Keysym analog attached to key events. */
export interface SDL_Keysym {
  scancode: SDL_Scancode;
  key: string;
  mod: number;
  down: boolean;
}

/** True when the event is one of the key events. */
export function SDL_IsKeyEvent(e: SDL_Event): boolean {
  return (
    e.type === SDL_EventType.SDL_EVENT_KEY_DOWN ||
    e.type === SDL_EventType.SDL_EVENT_KEY_UP
  );
}
