/**
 * DevGame Engine — Tile map.
 *
 * A level is a grid of 16px tiles. Three collidable tile kinds power the
 * platformer feel:
 *
 *   TILE_SOLID   walls and floors — full AABB collision
 *   TILE_ONEWAY  platform planks — collide only from above, can be dropped
 *                through with Down (+Jump)
 *   TILE_ICE     solid, but the character controller reads it and switches
 *                to slippery friction
 */

import type { LevelDoc } from './level';

export const TileType = {
  TILE_EMPTY: 0,
  TILE_SOLID: 1,
  TILE_ONEWAY: 2,
  TILE_ICE: 3,
} as const;
export type TileType = (typeof TileType)[keyof typeof TileType];

/** Number of distinct collidable tile kinds (for editor palettes). */
export const TILE_KINDS: TileType[] = [
  TileType.TILE_EMPTY,
  TileType.TILE_SOLID,
  TileType.TILE_ONEWAY,
  TileType.TILE_ICE,
];

export class TileMap {
  readonly cols: number;
  readonly rows: number;
  readonly tileSize: number;
  readonly tiles: Uint8Array;

  constructor(cols: number, rows: number, tileSize = 16) {
    this.cols = Math.max(1, cols | 0);
    this.rows = Math.max(1, rows | 0);
    this.tileSize = tileSize;
    this.tiles = new Uint8Array(this.cols * this.rows);
  }

  static FromLevel(level: LevelDoc): TileMap {
    const map = new TileMap(level.cols, level.rows, level.tileSize);
    for (let i = 0; i < map.tiles.length && i < level.tiles.length; i++) {
      map.tiles[i] = level.tiles[i] & 0xff;
    }
    return map;
  }

  InBounds(col: number, row: number): boolean {
    return col >= 0 && row >= 0 && col < this.cols && row < this.rows;
  }

  /** Read a tile; outside the map counts as SOLID so bodies stay in bounds. */
  GetTile(col: number, row: number): TileType {
    if (!this.InBounds(col, row)) return TileType.TILE_SOLID;
    return this.tiles[row * this.cols + col] as TileType;
  }

  /** Write a tile (editor). Out-of-bounds writes are ignored. */
  SetTile(col: number, row: number, type: TileType): void {
    if (!this.InBounds(col, row)) return;
    this.tiles[row * this.cols + col] = type;
  }

  /** World pixel X to tile column. */
  ColAt(px: number): number {
    return Math.floor(px / this.tileSize);
  }

  /** World pixel Y to tile row. */
  RowAt(py: number): number {
    return Math.floor(py / this.tileSize);
  }

  /** Full-solid collision test (one-way platforms are NOT solid here). */
  IsSolidAt(col: number, row: number): boolean {
    return this.GetTile(col, row) === TileType.TILE_SOLID || this.GetTile(col, row) === TileType.TILE_ICE;
  }

  /** The tile directly under a point (feet probe). */
  TileBelow(px: number, py: number): TileType {
    return this.GetTile(this.ColAt(px), this.RowAt(py) + 1);
  }

  /** Resize keeping existing tiles anchored at the top-left (editor). */
  Resize(cols: number, rows: number): TileMap {
    const next = new TileMap(cols, rows, this.tileSize);
    for (let r = 0; r < Math.min(this.rows, next.rows); r++) {
      for (let c = 0; c < Math.min(this.cols, next.cols); c++) {
        next.tiles[r * next.cols + c] = this.tiles[r * this.cols + c];
      }
    }
    return next;
  }
}
