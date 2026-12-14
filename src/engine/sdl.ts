/**
 * DevGame Engine — SDL facade.
 *
 * The flat C-style API of SDL2/SDL3 mapped onto the browser:
 *
 *   SDL_Init()                attach the event pump (keyboard, mouse)
 *   SDL_CreateWindow(...)     bind a canvas at a logical pixel resolution
 *   SDL_CreateRenderer(...)   get a palette-index 2D renderer
 *   SDL_Run(frame)            the classic `while (running) { poll; update; render }`
 *   SDL_PollEvent()           pop one SDL_Event from the queue
 *   SDL_GetTicks()            ms since SDL_Init
 *
 * One engine instance per page (like one SDL app per process).
 */

import { SDL_KeyboardState } from './input';
import { SDL_Renderer } from './renderer';
import { SDL_EventType, SDL_Scancode, type SDL_Event } from './events';

export { SDL_EventType, SDL_Scancode } from './events';
export type { SDL_Event, SDL_Keysym, SDL_MouseButton } from './events';

export interface SDL_Window {
  readonly title: string;
  readonly canvas: HTMLCanvasElement;
  readonly w: number;
  readonly h: number;
}

export interface SDL_MouseState {
  x: number;
  y: number;
  left: boolean;
  middle: boolean;
  right: boolean;
}

export interface SDL_RunHandle {
  stop(): void;
}

const KEYS_TO_SWALLOW = new Set<string>([
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space',
  'F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'Backspace', 'Tab',
]);

let initialized = false;
let bootTime = 0;
let queue: SDL_Event[] = [];
const keyboard = new SDL_KeyboardState();
const mouse: SDL_MouseState = { x: 0, y: 0, left: false, middle: false, right: false };
let detachFns: Array<() => void> = [];
let activeCanvas: HTMLCanvasElement | null = null;

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

/** Convert a canvas mouse event into logical backbuffer coords. */
function toLogical(e: MouseEvent): { x: number; y: number } {
  const canvas = activeCanvas;
  if (!canvas) return { x: 0, y: 0 };
  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / Math.max(1, rect.width);
  const scaleY = canvas.height / Math.max(1, rect.height);
  const x = (e.clientX - rect.left) * scaleX;
  const y = (e.clientY - rect.top) * scaleY;
  return {
    x: Math.max(0, Math.min(canvas.width - 1, Math.round(x))),
    y: Math.max(0, Math.min(canvas.height - 1, Math.round(y))),
  };
}

/** SDL_Init — attach the DOM event pump. Call once per page. */
export function SDL_Init(): boolean {
  if (initialized) return true;
  initialized = true;
  bootTime = performance.now();
  queue = [];

  const onKeyDown = (e: KeyboardEvent) => {
    if (isTypingTarget(e.target)) return; // let React inputs keep their keys
    if (KEYS_TO_SWALLOW.has(e.code)) e.preventDefault();
    const scancode = (Object.values(SDL_Scancode) as string[]).includes(e.code)
      ? (e.code as SDL_Scancode)
      : undefined;
    if (scancode) {
      keyboard.setKey(scancode, true, e.repeat);
      queue.push({
        type: SDL_EventType.SDL_EVENT_KEY_DOWN,
        scancode,
        key: e.key,
        repeat: e.repeat,
      });
    }
  };

  const onKeyUp = (e: KeyboardEvent) => {
    if (isTypingTarget(e.target)) return;
    const scancode = (Object.values(SDL_Scancode) as string[]).includes(e.code)
      ? (e.code as SDL_Scancode)
      : undefined;
    if (scancode) {
      keyboard.setKey(scancode, false, false);
      queue.push({
        type: SDL_EventType.SDL_EVENT_KEY_UP,
        scancode,
        key: e.key,
        repeat: false,
      });
    }
  };

  const onBlur = () => keyboard.reset();

  const onMouseMove = (e: MouseEvent) => {
    const { x, y } = toLogical(e);
    const dx = x - mouse.x;
    const dy = y - mouse.y;
    mouse.x = x;
    mouse.y = y;
    queue.push({ type: SDL_EventType.SDL_EVENT_MOUSE_MOTION, x, y, dx, dy });
  };

  const onMouseDown = (e: MouseEvent) => {
    if (activeCanvas && e.target !== activeCanvas && isTypingTarget(e.target)) return;
    const { x, y } = toLogical(e);
    mouse.x = x;
    mouse.y = y;
    if (e.button === 0) mouse.left = true;
    if (e.button === 1) mouse.middle = true;
    if (e.button === 2) mouse.right = true;
    queue.push({ type: SDL_EventType.SDL_EVENT_MOUSE_BUTTON_DOWN, button: e.button, x, y });
  };

  const onMouseUp = (e: MouseEvent) => {
    if (e.button === 0) mouse.left = false;
    if (e.button === 1) mouse.middle = false;
    if (e.button === 2) mouse.right = false;
    queue.push({ type: SDL_EventType.SDL_EVENT_MOUSE_BUTTON_UP, button: e.button, x: mouse.x, y: mouse.y });
  };

  const onContext = (e: Event) => e.preventDefault();

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  window.addEventListener('mousemove', onMouseMove);
  window.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);
  window.addEventListener('contextmenu', onContext);

  detachFns = [
    () => window.removeEventListener('keydown', onKeyDown),
    () => window.removeEventListener('keyup', onKeyUp),
    () => window.removeEventListener('blur', onBlur),
    () => window.removeEventListener('mousemove', onMouseMove),
    () => window.removeEventListener('mousedown', onMouseDown),
    () => window.removeEventListener('mouseup', onMouseUp),
    () => window.removeEventListener('contextmenu', onContext),
  ];
  return true;
}

/** SDL_Quit — detach the pump and reset state. */
export function SDL_Quit(): void {
  detachFns.forEach((fn) => fn());
  detachFns = [];
  keyboard.reset();
  queue = [];
  initialized = false;
  activeCanvas = null;
}

export function SDL_IsInitialized(): boolean {
  return initialized;
}

/** SDL_CreateWindow — bind a canvas as the app window at logical resolution. */
export function SDL_CreateWindow(title: string, w: number, h: number, canvas: HTMLCanvasElement): SDL_Window {
  canvas.width = w;
  canvas.height = h;
  activeCanvas = canvas;
  return { title, canvas, w, h };
}

/** SDL_CreateRenderer — 2D renderer bound to a window's backbuffer. */
export function SDL_CreateRenderer(window: SDL_Window): SDL_Renderer {
  return new SDL_Renderer(window.canvas, window.w, window.h);
}

/** SDL_PollEvent — pop the next event, or null if the queue is empty. */
export function SDL_PollEvent(): SDL_Event | null {
  return queue.shift() ?? null;
}

/** SDL_PushEvent — inject an event (used by tests and the editor shell). */
export function SDL_PushEvent(event: SDL_Event): void {
  queue.push(event);
}

/** Drain every pending event as a batch (used by SDL_Run). */
export function SDL_PumpEvents(): SDL_Event[] {
  const drained = queue;
  queue = [];
  return drained;
}

/** SDL_GetTicks — milliseconds since SDL_Init. */
export function SDL_GetTicks(): number {
  return initialized ? performance.now() - bootTime : 0;
}

/** SDL_GetKeyboard — the keyboard state snapshot. */
export function SDL_GetKeyboard(): SDL_KeyboardState {
  return keyboard;
}

/** SDL_GetMouseState — current mouse position/buttons in logical pixels. */
export function SDL_GetMouseState(): SDL_MouseState {
  return { ...mouse };
}

/**
 * SDL_Run — the classic SDL main loop. `frame(dt, events)` runs once per
 * animation frame; `dt` is clamped seconds (max 1/20 s) so background tabs
 * don't explode the simulation. Keyboard edge states reset after each frame.
 */
export function SDL_Run(frame: (dt: number, events: SDL_Event[]) => void): SDL_RunHandle {
  let stopped = false;
  let last = performance.now();

  const tick = (now: number) => {
    if (stopped) return;
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    const events = SDL_PumpEvents();
    frame(dt, events);
    keyboard.endTick();
    requestAnimationFrame(tick);
  };

  requestAnimationFrame(tick);

  return {
    stop() {
      stopped = true;
    },
  };
}
