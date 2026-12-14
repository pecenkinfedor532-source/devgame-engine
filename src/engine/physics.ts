/**
 * DevGame Engine — Physics: AABB rigid bodies + tile collision.
 *
 * Move order is the classic platformer sequence:
 *   1. integrate gravity (vy clamped to maxFall — no tunneling)
 *   2. horizontal move, resolve SOLID overlaps (X axis first)
 *   3. vertical move, resolve SOLID + ONEWAY overlaps
 *
 * Movement per tick is always < tileSize (speeds are clamped), so a
 * post-move overlap resolve is exact — no swept boxes needed.
 *
 * One-way platforms collide only when the body is moving down AND its
 * bottom was above the platform top before the move, and only while
 * `dropTimer` is zero (press Down to drop through).
 */

import { TileType, type TileMap } from './tilemap';

/** Small separation kept from resolved surfaces so we never re-collide. */
const SEPARATION = 0.01;
/** Bias used when computing which tile rows/cols an AABB spans. */
const SPAN_EPS = 0.001;

export interface RigidBody {
  /** Top-left position, world pixels. */
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
  /** 0 = weightless (no gravity), 1 = normal. */
  gravityScale: number;
  /** Terminal falling speed, px/s. */
  maxFall: number;
  onGround: boolean;
  onCeiling: boolean;
  onWallLeft: boolean;
  onWallRight: boolean;
  /** Tile the body stands on (TILE_SOLID / TILE_ONEWAY / TILE_ICE). */
  groundTile: TileType;
  /** Seconds of one-way-platform immunity (Down to drop through). */
  dropTimer: number;
}

/** SDL_CreateBody analog — allocate a body struct at a position. */
export function SDL_CreateBody(x: number, y: number, w: number, h: number): RigidBody {
  return {
    x, y, w, h,
    vx: 0, vy: 0,
    gravityScale: 1,
    maxFall: 500,
    onGround: false, onCeiling: false, onWallLeft: false, onWallRight: false,
    groundTile: TileType.TILE_EMPTY,
    dropTimer: 0,
  };
}

export interface CollisionInfo {
  hitLeft: boolean;
  hitRight: boolean;
  hitCeiling: boolean;
  hitGround: boolean;
}

/** The physics world: gravity + tile collision resolution. */
export class World {
  /** Gravity in px/s^2. 1400 feels snappy with a 16px tile size. */
  gravity: number;

  constructor(gravity = 1400) {
    this.gravity = gravity;
  }

  /**
   * Integrate and collide one body against the tile map for `dt` seconds.
   * Mutates the body and returns which sides were hit this tick.
   */
  MoveBody(body: RigidBody, map: TileMap, dt: number): CollisionInfo {
    const info: CollisionInfo = { hitLeft: false, hitRight: false, hitCeiling: false, hitGround: false };

    // 1. gravity
    if (body.gravityScale !== 0) {
      body.vy += this.gravity * body.gravityScale * dt;
      if (body.vy > body.maxFall) body.vy = body.maxFall;
    }
    if (body.dropTimer > 0) body.dropTimer = Math.max(0, body.dropTimer - dt);

    body.onGround = false;
    body.onCeiling = false;
    body.onWallLeft = false;
    body.onWallRight = false;
    body.groundTile = TileType.TILE_EMPTY;

    // 2. horizontal
    this.moveX(body, map, body.vx * dt, info);

    // 3. vertical
    this.moveY(body, map, body.vy * dt, info);

    return info;
  }

  private moveX(body: RigidBody, map: TileMap, dx: number, info: CollisionInfo): void {
    if (dx === 0) return;
    body.x += dx;
    const ts = map.tileSize;
    const row0 = map.RowAt(body.y);
    const row1 = map.RowAt(body.y + body.h - SPAN_EPS);
    if (dx > 0) {
      const col = map.ColAt(body.x + body.w - SPAN_EPS);
      for (let r = row0; r <= row1; r++) {
        if (map.IsSolidAt(col, r)) {
          body.x = col * ts - body.w - SEPARATION;
          body.vx = 0;
          body.onWallRight = true;
          info.hitRight = true;
          return;
        }
      }
    } else {
      const col = map.ColAt(body.x);
      for (let r = row0; r <= row1; r++) {
        if (map.IsSolidAt(col, r)) {
          body.x = (col + 1) * ts + SEPARATION;
          body.vx = 0;
          body.onWallLeft = true;
          info.hitLeft = true;
          return;
        }
      }
    }
  }

  private moveY(body: RigidBody, map: TileMap, dy: number, info: CollisionInfo): void {
    if (dy === 0) return;
    const prevBottom = body.y + body.h;
    body.y += dy;
    const ts = map.tileSize;
    const col0 = map.ColAt(body.x);
    const col1 = map.ColAt(body.x + body.w - SPAN_EPS);

    if (dy > 0) {
      const row = map.RowAt(body.y + body.h - SPAN_EPS);
      for (let c = col0; c <= col1; c++) {
        const tile = map.GetTile(c, row);
        const solid = tile === TileType.TILE_SOLID || tile === TileType.TILE_ICE;
        const oneway =
          tile === TileType.TILE_ONEWAY &&
          body.dropTimer <= 0 &&
          prevBottom <= row * ts + 0.01;
        if (solid || oneway) {
          body.y = row * ts - body.h - SEPARATION;
          body.vy = 0;
          body.onGround = true;
          body.groundTile = tile;
          info.hitGround = true;
          return;
        }
      }
    } else {
      const row = map.RowAt(body.y);
      for (let c = col0; c <= col1; c++) {
        if (map.IsSolidAt(c, row)) {
          body.y = (row + 1) * ts + SEPARATION;
          body.vy = 0;
          body.onCeiling = true;
          info.hitCeiling = true;
          return;
        }
      }
    }
  }

  /** Is a world rect free of solid tiles? (spawn probe / editor checks.) */
  IsRectFree(map: TileMap, x: number, y: number, w: number, h: number): boolean {
    const c0 = map.ColAt(x);
    const c1 = map.ColAt(x + w - SPAN_EPS);
    const r0 = map.RowAt(y);
    const r1 = map.RowAt(y + h - SPAN_EPS);
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        if (map.IsSolidAt(c, r)) return false;
      }
    }
    return true;
  }
}
