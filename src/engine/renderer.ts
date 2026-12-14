/**
 * DevGame Engine — SDL_Renderer (2D, palette-index color, low-res backbuffer).
 *
 * Design mirrors SDL2/SDL3 render API but paints palette-index colors onto a
 * fixed logical-resolution canvas. The canvas backing store IS the
 * backbuffer; the DOM/CSS upscales it with `image-rendering: pixelated`, so
 * one logical pixel is always one chunky on-screen pixel.
 *
 * `SDL_RenderPresent()` exists for API fidelity but is a flush no-op: the
 * browser composites the upscale directly.
 *
 * Two coordinate spaces, SDL-style:
 *  - world ops (`RenderFillRect` etc.): translated by the camera.
 *  - screen ops (`RenderScreen*`, `RenderText`): raw backbuffer pixels.
 */

import { rgba, type PaletteIndex } from './palette';

/** 4x5 bitmap font (MSB of each row-nibble = leftmost pixel). */
const FONT: Record<string, [number, number, number, number, number]> = {
  A: [6, 9, 15, 9, 9], B: [14, 9, 14, 9, 14], C: [7, 8, 8, 8, 7],
  D: [14, 9, 9, 9, 14], E: [15, 8, 14, 8, 15], F: [15, 8, 14, 8, 8],
  G: [7, 8, 11, 9, 7], H: [9, 9, 15, 9, 9], I: [14, 6, 6, 6, 14],
  J: [3, 1, 1, 9, 6], K: [9, 10, 12, 10, 9], L: [8, 8, 8, 8, 15],
  M: [9, 15, 15, 9, 9], N: [9, 13, 11, 9, 9], O: [6, 9, 9, 9, 6],
  P: [14, 9, 14, 8, 8], Q: [6, 9, 9, 10, 5], R: [14, 9, 14, 10, 9],
  S: [7, 8, 6, 1, 14], T: [15, 6, 6, 6, 6], U: [9, 9, 9, 9, 6],
  V: [9, 9, 9, 6, 6], W: [9, 9, 9, 15, 6], X: [9, 9, 6, 9, 9],
  Y: [9, 9, 6, 6, 6], Z: [15, 1, 6, 8, 15],
  '0': [6, 9, 11, 9, 6], '1': [2, 6, 2, 2, 7], '2': [14, 1, 6, 8, 15],
  '3': [14, 1, 6, 1, 14], '4': [9, 9, 15, 1, 1], '5': [15, 8, 14, 1, 14],
  '6': [7, 8, 14, 9, 6], '7': [15, 1, 2, 4, 4], '8': [6, 9, 6, 9, 6],
  '9': [6, 9, 7, 1, 14],
  ' ': [0, 0, 0, 0, 0], '.': [0, 0, 0, 0, 6], ',': [0, 0, 0, 2, 4],
  ':': [0, 6, 0, 6, 0], ';': [0, 6, 0, 2, 4], '!': [6, 6, 6, 0, 6],
  '?': [14, 1, 6, 0, 4], '-': [0, 0, 6, 0, 0], '+': [0, 6, 15, 6, 0],
  '=': [0, 15, 0, 15, 0], '_': [0, 0, 0, 0, 15], '/': [1, 2, 6, 4, 8],
  '(': [2, 4, 4, 4, 2], ')': [4, 2, 2, 2, 4], '[': [14, 8, 8, 8, 14],
  ']': [14, 2, 2, 2, 14], '<': [2, 4, 8, 4, 2], '>': [8, 4, 2, 4, 8],
  "'": [2, 4, 0, 0, 0], '"': [10, 10, 0, 0, 0], '%': [9, 1, 6, 8, 9],
  '*': [4, 6, 14, 6, 4], '#': [6, 15, 6, 15, 6],
};

/** Glyph cell size of the built-in font, in pixels. */
export const FONT_W = 4;
export const FONT_H = 5;
/** Horizontal advance between glyphs (1px gap included). */
export const FONT_ADVANCE = 5;

export interface SDL_Camera {
  /** World-space point displayed at the backbuffer's top-left. */
  x: number;
  y: number;
}

export class SDL_Renderer {
  readonly ctx: CanvasRenderingContext2D;
  readonly window: { w: number; h: number };
  camera: SDL_Camera = { x: 0, y: 0 };
  private color: PaletteIndex | [PaletteIndex, number] = 0;

  constructor(canvas: HTMLCanvasElement, logicalW: number, logicalH: number) {
    canvas.width = logicalW;
    canvas.height = logicalH;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('SDL_CreateRenderer: 2D context unavailable');
    ctx.imageSmoothingEnabled = false;
    this.ctx = ctx;
    this.window = { w: logicalW, h: logicalH };
  }

  /** SDL_SetRenderDrawColor — palette index or [index, alpha]. */
  SetRenderDrawColor(color: PaletteIndex | [PaletteIndex, number]): void {
    this.color = color;
    this.ctx.fillStyle = rgba(color);
    this.ctx.strokeStyle = rgba(color);
  }

  /** SDL_RenderClear — fill the whole backbuffer (ignores camera). */
  RenderClear(color?: PaletteIndex | [PaletteIndex, number]): void {
    const prev = this.ctx.fillStyle;
    if (color !== undefined) this.ctx.fillStyle = rgba(color);
    this.ctx.fillRect(0, 0, this.window.w, this.window.h);
    if (color !== undefined) this.ctx.fillStyle = prev;
  }

  private sx(worldX: number): number {
    return Math.round(worldX - this.camera.x);
  }

  private sy(worldY: number): number {
    return Math.round(worldY - this.camera.y);
  }

  /** SDL_RenderFillRect (world) — solid rectangle. */
  RenderFillRect(x: number, y: number, w: number, h: number): void {
    this.ctx.fillRect(this.sx(x), this.sy(y), Math.round(w), Math.round(h));
  }

  /** SDL_RenderRect (world) — 1px outline. */
  RenderRect(x: number, y: number, w: number, h: number): void {
    const px = this.sx(x);
    const py = this.sy(y);
    const pw = Math.round(w);
    const ph = Math.round(h);
    this.ctx.fillRect(px, py, pw, 1);
    if (ph > 1) this.ctx.fillRect(px, py + ph - 1, pw, 1);
    if (pw > 1) {
      this.ctx.fillRect(px, py, 1, ph);
      this.ctx.fillRect(px + pw - 1, py, 1, ph);
    }
  }

  /** SDL_RenderLine (world) — axis-aligned or diagonal 1px line. */
  RenderLine(x1: number, y1: number, x2: number, y2: number): void {
    const ax = this.sx(x1);
    const ay = this.sy(y1);
    const bx = this.sx(x2);
    const by = this.sy(y2);
    // Bresenham-ish dense line for chunky retro feel.
    const dx = Math.abs(bx - ax);
    const dy = Math.abs(by - ay);
    const sx = ax < bx ? 1 : -1;
    const sy = ay < by ? 1 : -1;
    let err = dx - dy;
    let cx = ax;
    let cy = ay;
    for (;;) {
      this.ctx.fillRect(cx, cy, 1, 1);
      if (cx === bx && cy === by) break;
      const e2 = 2 * err;
      if (e2 > -dy) { err -= dy; cx += sx; }
      if (e2 < dx) { err += dx; cy += sy; }
    }
  }

  /** SDL_RenderPoint (world). */
  RenderPoint(x: number, y: number): void {
    this.ctx.fillRect(this.sx(x), this.sy(y), 1, 1);
  }

  // ---- screen-space ops (UI, HUD, debug overlays) ----

  RenderScreenFillRect(x: number, y: number, w: number, h: number): void {
    this.ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }

  RenderScreenRect(x: number, y: number, w: number, h: number): void {
    const px = Math.round(x);
    const py = Math.round(y);
    const pw = Math.round(w);
    const ph = Math.round(h);
    this.ctx.fillRect(px, py, pw, 1);
    if (ph > 1) this.ctx.fillRect(px, py + ph - 1, pw, 1);
    if (pw > 1) {
      this.ctx.fillRect(px, py, 1, ph);
      this.ctx.fillRect(px + pw - 1, py, 1, ph);
    }
  }

  RenderScreenLine(x1: number, y1: number, x2: number, y2: number): void {
    const ax = Math.round(x1);
    const ay = Math.round(y1);
    const bx = Math.round(x2);
    const by = Math.round(y2);
    const dx = Math.abs(bx - ax);
    const dy = Math.abs(by - ay);
    const sx = ax < bx ? 1 : -1;
    const sy = ay < by ? 1 : -1;
    let err = dx - dy;
    let cx = ax;
    let cy = ay;
    for (;;) {
      this.ctx.fillRect(cx, cy, 1, 1);
      if (cx === bx && cy === by) break;
      const e2 = 2 * err;
      if (e2 > -dy) { err -= dy; cx += sx; }
      if (e2 < dx) { err += dx; cy += sy; }
    }
  }

  // ---- bitmap font ----

  /** Width of a string in pixels at the given integer scale. */
  TextWidth(text: string, scale = 1): number {
    return text.length * FONT_ADVANCE * scale;
  }

  /**
   * SDL_RenderText — screen-space bitmap text (uppercase glyphs only;
   * lowercase is promoted). `scale` must be a positive integer.
   */
  RenderText(text: string, x: number, y: number, color?: PaletteIndex | [PaletteIndex, number], scale = 1): void {
    if (color !== undefined) this.SetRenderDrawColor(color);
    const str = text.toUpperCase();
    let cx = Math.round(x);
    const cy = Math.round(y);
    for (const ch of str) {
      const glyph = FONT[ch];
      if (glyph) {
        for (let row = 0; row < FONT_H; row++) {
          const bits = glyph[row];
          if (!bits) continue;
          for (let col = 0; col < FONT_W; col++) {
            if ((bits >> (FONT_W - 1 - col)) & 1) {
              this.ctx.fillRect(cx + col * scale, cy + row * scale, scale, scale);
            }
          }
        }
      }
      cx += FONT_ADVANCE * scale;
    }
  }

  /** World-space bitmap text (rarely needed; handy for in-world labels). */
  RenderTextWorld(text: string, worldX: number, worldY: number, color?: PaletteIndex | [PaletteIndex, number], scale = 1): void {
    this.RenderText(text, this.sx(worldX), this.sy(worldY), color, scale);
  }

  /** SDL_RenderPresent — flush no-op (the browser composites the upscale). */
  RenderPresent(): void {
    /* backbuffer is the canvas itself; nothing to blit */
  }
}
