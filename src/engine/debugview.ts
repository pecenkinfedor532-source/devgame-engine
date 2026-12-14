/**
 * DevGame Engine — Debug view (F1).
 *
 * The engine-wide debug overlay, toggled with F1 at any time (editor or
 * play mode). Layers, all on by default:
 *
 *   grid     tile grid over the visible map area
 *   hitboxes 1px body outlines, gold when grounded
 *   vectors   velocity arrows from each body's center
 *   info      fps, tick time, body states in a corner panel
 */

import { Color } from './palette';
import { SDL_Renderer } from './renderer';
import { SDL_EventType, type SDL_Event } from './events';
import type { TileMap } from './tilemap';
import type { RigidBody } from './physics';

export interface DebugStats {
  fps: number;
  tickMs: number;
  bodies: number;
  extra: string[];
}

export class DebugView {
  visible = false;
  layers = { grid: true, hitboxes: true, vectors: true, info: true };
  stats: DebugStats = { fps: 0, tickMs: 0, bodies: 0, extra: [] };

  /**
   * Feed one event; returns true when the event was consumed (F1 toggle).
   * Call before letting your own code see the event.
   */
  HandleEvent(event: SDL_Event): boolean {
    if (
      event.type === SDL_EventType.SDL_EVENT_KEY_DOWN &&
      event.scancode === 'F1' &&
      !event.repeat
    ) {
      this.visible = !this.visible;
      return true;
    }
    return false;
  }

  /** Draw the overlay. World layers respect the camera; info is screen-space. */
  Render(ren: SDL_Renderer, map: TileMap, bodies: RigidBody[]): void {
    if (!this.visible) return;

    const ts = map.tileSize;
    const cam = ren.camera;

    if (this.layers.grid) {
      ren.SetRenderDrawColor([Color.SLATE, 90]);
      const right = cam.x + ren.window.w;
      const bottom = cam.y + ren.window.h;
      const gx0 = Math.floor(cam.x / ts) * ts;
      for (let gx = gx0; gx <= right; gx += ts) {
        ren.RenderLine(gx, cam.y, gx, bottom);
      }
      const gy0 = Math.floor(cam.y / ts) * ts;
      for (let gy = gy0; gy <= bottom; gy += ts) {
        ren.RenderLine(cam.x, gy, right, gy);
      }
    }

    if (this.layers.hitboxes) {
      for (const b of bodies) {
        ren.SetRenderDrawColor(b.onGround ? Color.GOLD : Color.ROSE);
        ren.RenderRect(b.x, b.y, b.w, b.h);
      }
    }

    if (this.layers.vectors) {
      for (const b of bodies) {
        const cx = b.x + b.w / 2;
        const cy = b.y + b.h / 2;
        ren.SetRenderDrawColor(Color.SKY);
        // velocity scaled 1:8 px for readability
        ren.RenderLine(cx, cy, cx + b.vx / 8, cy + b.vy / 8);
        ren.SetRenderDrawColor(Color.BONE);
        ren.RenderPoint(cx, cy);
      }
    }

    if (this.layers.info) {
      const lines = [
        'DEBUG VIEW  F1',
        `FPS ${this.stats.fps.toFixed(0)}  TICK ${this.stats.tickMs.toFixed(1)}MS`,
        `BODIES ${this.stats.bodies}`,
        ...this.stats.extra,
      ];
      const w = Math.max(...lines.map((l) => ren.TextWidth(l))) + 8;
      const h = lines.length * 8 + 8;
      ren.SetRenderDrawColor([Color.INK, 200]);
      ren.RenderScreenFillRect(4, 4, w, h);
      ren.SetRenderDrawColor(Color.GOLD);
      ren.RenderScreenRect(4, 4, w, h);
      ren.SetRenderDrawColor(Color.BONE);
      let ty = 8;
      for (const line of lines) {
        ren.RenderText(line, 8, ty);
        ty += 8;
      }
    }
  }
}
