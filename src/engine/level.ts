/**
 * DevGame Engine — Level document (JSON).
 *
 * A level is plain data, serializable to JSON and versioned:
 *
 *   {
 *     "format": 1,
 *     "name": "My Level",
 *     "cols": 40, "rows": 23, "tileSize": 16,
 *     "gravity": 1400,
 *     "spawn": { "col": 3, "row": 18 },
 *     "tiles": [1,1,1,0,0,2,2,0,0,3,...]   // rows*cols entries, row-major
 *   }
 *
 * Tile values: 0 EMPTY, 1 SOLID, 2 ONEWAY, 3 ICE (see TileType).
 */

import { TileType } from './tilemap';

export interface LevelSpawn {
  /** Tile coordinates of the player's feet. */
  col: number;
  row: number;
}

export interface LevelDoc {
  /** Serialization format version. */
  format: 1;
  name: string;
  cols: number;
  rows: number;
  tileSize: number;
  /** Gravity in px/s^2 — live-editable in the inspector. */
  gravity: number;
  spawn: LevelSpawn;
  /** Row-major tile array with cols*rows entries. */
  tiles: number[];
}

export const LEVEL_FORMAT = 1;

/** Blank level — flat starter canvas so the editor is never confusing. */
export function CreateLevel(name: string, cols = 40, rows = 23): LevelDoc {
  const tiles = new Array<number>(cols * rows).fill(TileType.TILE_EMPTY);

  // ground bed
  for (let c = 0; c < cols; c++) {
    tiles[(rows - 2) * cols + c] = TileType.TILE_SOLID;
    tiles[(rows - 1) * cols + c] = TileType.TILE_SOLID;
  }
  // side walls
  for (let r = 0; r < rows; r++) {
    tiles[r * cols] = TileType.TILE_SOLID;
    tiles[r * cols + cols - 1] = TileType.TILE_SOLID;
  }
  // one leafy one-way plank + an icy stretch, so tile kinds are self-evident
  for (let c = 8; c <= 13; c++) tiles[(rows - 6) * cols + c] = TileType.TILE_ONEWAY;
  for (let c = 16; c <= 19; c++) tiles[(rows - 4) * cols + c] = TileType.TILE_ICE;

  return {
    format: LEVEL_FORMAT,
    name,
    cols,
    rows,
    tileSize: 16,
    gravity: 1400,
    spawn: { col: 2, row: rows - 3 },
    tiles,
  };
}

/** Serialize to pretty JSON (editor "Save"). */
export function SerializeLevel(level: LevelDoc): string {
  return JSON.stringify(level, null, 2);
}

/** Clamp helper. */
function clampInt(v: unknown, min: number, max: number, fallback: number): number {
  const n = typeof v === 'number' && Number.isFinite(v) ? Math.floor(v) : fallback;
  return Math.max(min, Math.min(max, n));
}

/** Parse + validate JSON text into a LevelDoc; returns null when unusable. */
export function DeserializeLevel(json: string): LevelDoc | null {
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    return null;
  }
  if (typeof data !== 'object' || data === null) return null;
  const raw = data as Record<string, unknown>;
  if (raw.format !== LEVEL_FORMAT) return null;
  const cols = clampInt(raw.cols, 8, 200, 40);
  const rows = clampInt(raw.rows, 8, 120, 23);
  const tileSize = clampInt(raw.tileSize, 8, 64, 16);
  const gravity = typeof raw.gravity === 'number' && Number.isFinite(raw.gravity)
    ? Math.max(0, Math.min(5000, raw.gravity))
    : 1400;

  const tiles = new Array<number>(cols * rows).fill(TileType.TILE_EMPTY);
  if (Array.isArray(raw.tiles)) {
    for (let i = 0; i < tiles.length && i < (raw.tiles as unknown[]).length; i++) {
      const t = (raw.tiles as number[])[i];
      if (t === TileType.TILE_SOLID || t === TileType.TILE_ONEWAY || t === TileType.TILE_ICE) {
        tiles[i] = t;
      }
    }
  }

  const spawnRaw = (raw.spawn ?? {}) as Record<string, unknown>;
  const spawn = {
    col: clampInt(spawnRaw.col, 0, cols - 1, 2),
    row: clampInt(spawnRaw.row, 0, rows - 1, rows - 3),
  };

  return {
    format: LEVEL_FORMAT,
    name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.slice(0, 48) : 'Imported Level',
    cols,
    rows,
    tileSize,
    gravity,
    spawn,
    tiles,
  };
}

/** Deep copy a level (editor "Duplicate"). */
export function CloneLevel(level: LevelDoc): LevelDoc {
  return {
    ...level,
    spawn: { ...level.spawn },
    tiles: [...level.tiles],
  };
}
