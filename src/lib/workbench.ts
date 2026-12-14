/**
 * DevGame Workbench — the app layer that drives the engine.
 *
 * One canvas, two modes:
 *   edit — paint tiles / fill / stamp rects / pick / move spawn, pan camera
 *   play — test-run the level with the engine's character controller
 *
 * The workbench uses ONLY the public engine API (SDL_Init, SDL_Run,
 * SDL_PollEvent batch, World, TileMap, CharacterController, DebugView) —
 * it doubles as the reference consumer of the engine.
 */

import {
  SDL_Init,
  SDL_Quit,
  SDL_CreateWindow,
  SDL_CreateRenderer,
  SDL_Run,
  SDL_GetKeyboard,
  SDL_GetMouseState,
  type SDL_Window,
  type SDL_RunHandle,
  type SDL_Event,
  SDL_EventType,
  SDL_Scancode,
} from '@/engine/sdl';
import { SDL_Renderer } from '@/engine/renderer';
import { Color } from '@/engine/palette';
import { TileType, TileMap } from '@/engine/tilemap';
import { World, SDL_CreateBody, type RigidBody } from '@/engine/physics';
import { CharacterController, type CharacterInput } from '@/engine/character';
import { DebugView } from '@/engine/debugview';
import {
  CreateLevel,
  SerializeLevel,
  DeserializeLevel,
  CloneLevel,
  type LevelDoc,
} from '@/engine/level';

export type EditorTool = 'pen' | 'erase' | 'fill' | 'rect' | 'pick' | 'spawn';
export type WorkbenchMode = 'edit' | 'play';

const LOGICAL_W = 480;
const LOGICAL_H = 270;
const FIXED_STEP = 1 / 60;
const STORAGE_KEY = 'devgame.level.v1';

export interface WorkbenchStatus {
  mode: WorkbenchMode;
  tool: EditorTool;
  brush: TileType;
  levelName: string;
  cols: number;
  rows: number;
  gravity: number;
  cursorCol: number | null;
  cursorRow: number | null;
  cameraX: number;
  cameraY: number;
  fps: number;
  debug: boolean;
  player: { x: number; y: number; vx: number; vy: number; onGround: boolean } | null;
  hasSavedLevel: boolean;
}

/** Deterministic 32-bit hash for speckles/stars (no Math.random in render). */
function hash2(x: number, y: number): number {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}

export class Workbench {
  level: LevelDoc;
  private map: TileMap;
  private world: World;
  private window: SDL_Window | null = null;
  private renderer: SDL_Renderer | null = null;
  private runHandle: SDL_RunHandle | null = null;
  private debug = new DebugView();

  mode: WorkbenchMode = 'edit';
  tool: EditorTool = 'pen';
  brush: TileType = TileType.TILE_SOLID;

  private camera = { x: 0, y: 0 };
  private hover: { col: number; row: number } | null = null;
  private painting = false;
  private panDrag: { x: number; y: number; camX: number; camY: number } | null = null;
  private rectDrag: { col: number; row: number } | null = null;
  private acc = 0;

  // play state
  private player: RigidBody | null = null;
  private controller = new CharacterController();
  private respawnTimer = 0;

  // stats + autosave
  private fps = 60;
  private lastEmit = 0;
  private lastEdit = -1;
  onStatus: ((status: WorkbenchStatus) => void) | null = null;

  constructor(level?: LevelDoc) {
    this.level = level ?? CreateLevel('untitled-1');
    this.map = TileMap.FromLevel(this.level);
    this.world = new World(this.level.gravity);
  }

  // ---------------------------------------------------------------- lifecycle

  attach(canvas: HTMLCanvasElement): void {
    SDL_Init();
    this.window = SDL_CreateWindow('DevGame Workbench', LOGICAL_W, LOGICAL_H, canvas);
    this.renderer = SDL_CreateRenderer(this.window);
    this.camera.x = this.clampCamX(this.level.spawn.col * this.level.tileSize - LOGICAL_W / 2);
    this.camera.y = this.clampCamY(this.level.spawn.row * this.level.tileSize - LOGICAL_H / 2);
    canvas.style.cursor = 'crosshair';
    this.runHandle = SDL_Run((dt, events) => this.frame(dt, events));
  }

  detach(): void {
    this.runHandle?.stop();
    this.runHandle = null;
    this.window = null;
    this.renderer = null;
    SDL_Quit();
  }

  // ------------------------------------------------------------------ main loop

  private frame(dt: number, events: SDL_Event[]): void {
    if (!this.renderer) return;

    const t0 = performance.now();
    for (const event of events) {
      if (this.debug.HandleEvent(event)) continue;
      if (this.mode === 'edit') this.editEvent(event);
      else this.playEvent(event);
    }

    // fixed-step simulation
    this.acc += dt;
    let steps = 0;
    while (this.acc >= FIXED_STEP && steps < 5) {
      this.tick(FIXED_STEP);
      this.acc -= FIXED_STEP;
      steps += 1;
    }
    if (steps === 5) this.acc = 0;

    this.render();
    const tickMs = performance.now() - t0;

    // smoothed fps
    const instant = 1 / Math.max(1e-4, dt);
    this.fps = this.fps * 0.92 + instant * 0.08;
    this.debug.stats.fps = this.fps;
    this.debug.stats.tickMs = tickMs;

    this.emitStatus();
  }

  private tick(step: number): void {
    if (this.mode === 'play' && this.player) {
      const kb = SDL_GetKeyboard();
      const input: CharacterInput = {
        left: kb.down(SDL_Scancode.SDL_SCANCODE_A) || kb.down(SDL_Scancode.SDL_SCANCODE_LEFT),
        right: kb.down(SDL_Scancode.SDL_SCANCODE_D) || kb.down(SDL_Scancode.SDL_SCANCODE_RIGHT),
        down: kb.down(SDL_Scancode.SDL_SCANCODE_S) || kb.down(SDL_Scancode.SDL_SCANCODE_DOWN),
        jumpHeld:
          kb.down(SDL_Scancode.SDL_SCANCODE_SPACE) ||
          kb.down(SDL_Scancode.SDL_SCANCODE_W) ||
          kb.down(SDL_Scancode.SDL_SCANCODE_UP),
        jumpPressed:
          kb.pressed(SDL_Scancode.SDL_SCANCODE_SPACE) ||
          kb.pressed(SDL_Scancode.SDL_SCANCODE_W) ||
          kb.pressed(SDL_Scancode.SDL_SCANCODE_UP),
      };
      this.controller.Update(this.player, this.world, this.map, input, step);

      const fellOut = this.player.y > this.level.rows * this.level.tileSize + 64;
      if (fellOut && this.respawnTimer <= 0) {
        this.respawnTimer = 0.5;
      }
      if (this.respawnTimer > 0) {
        this.respawnTimer -= step;
        if (this.respawnTimer <= 0) this.spawnPlayer();
      }

      this.debug.stats.bodies = 1;
      this.debug.stats.extra = [
        `PLAYER X${this.player.x.toFixed(0)} Y${this.player.y.toFixed(0)}`,
        `VX ${this.player.vx.toFixed(0)} VY ${this.player.vy.toFixed(0)}`,
        this.player.onGround ? `GROUND ${tileName(this.player.groundTile)}` : 'AIRBORNE',
        this.player.dropTimer > 0 ? 'DROPPING' : '',
      ].filter(Boolean);
    } else {
      this.debug.stats.bodies = 0;
      this.debug.stats.extra = [`MAP ${this.level.cols}X${this.level.rows}`, `CAM ${this.camera.x.toFixed(0)},${this.camera.y.toFixed(0)}`];
    }

    // debounced autosave (2 s after the last edit)
    if (this.lastEdit > 0 && performance.now() - this.lastEdit > 2000) {
      this.saveLocal();
      this.lastEdit = -1;
    }
  }

  // -------------------------------------------------------------------- events

  private editEvent(event: SDL_Event): void {
    if (event.type === SDL_EventType.SDL_EVENT_MOUSE_MOTION) {
      this.updateHover(event.x, event.y);
      if (this.panDrag) {
        const mouse = SDL_GetMouseState();
        this.camera.x = this.panDrag.camX - (mouse.x - this.panDrag.x);
        this.camera.y = this.panDrag.camY - (mouse.y - this.panDrag.y);
        this.clampCamera();
      } else if (this.painting && (this.tool === 'pen' || this.tool === 'erase')) {
        this.paintAtCursor();
      }
    } else if (event.type === SDL_EventType.SDL_EVENT_MOUSE_BUTTON_DOWN) {
      if (event.button === 1) {
        // middle button or space+left: pan
        this.beginPan();
      } else if (event.button === 2) {
        // right button: quick erase
        this.paintTileAtCursor(TileType.TILE_EMPTY);
        this.painting = true;
      } else if (event.button === 0) {
        this.canvasClick();
      }
    } else if (event.type === SDL_EventType.SDL_EVENT_MOUSE_BUTTON_UP) {
      if (event.button === 1) this.panDrag = null;
      if (event.button === 0 || event.button === 2) {
        if (this.tool === 'rect' && this.rectDrag && this.hover) {
          this.stampRect(this.rectDrag, this.hover);
        }
        this.rectDrag = null;
        this.painting = false;
      }
    } else if (event.type === SDL_EventType.SDL_EVENT_KEY_DOWN) {
      const kb = SDL_GetKeyboard();
      if (kb.down(SDL_Scancode.SDL_SCANCODE_SPACE) && event.scancode === SDL_Scancode.SDL_SCANCODE_SPACE) {
        this.beginPan();
      }
    }
  }

  private playEvent(event: SDL_Event): void {
    if (
      event.type === SDL_EventType.SDL_EVENT_KEY_DOWN &&
      event.scancode === SDL_Scancode.SDL_SCANCODE_ESCAPE
    ) {
      this.stopPlay();
    }
  }

  private beginPan(): void {
    const mouse = SDL_GetMouseState();
    this.panDrag = { x: mouse.x, y: mouse.y, camX: this.camera.x, camY: this.camera.y };
  }

  private updateHover(logicalX?: number, logicalY?: number): void {
    const mouse = SDL_GetMouseState();
    const mx = logicalX ?? mouse.x;
    const my = logicalY ?? mouse.y;
    const wx = mx + this.camera.x;
    const wy = my + this.camera.y;
    const col = Math.floor(wx / this.level.tileSize);
    const row = Math.floor(wy / this.level.tileSize);
    this.hover = col >= 0 && row >= 0 && col < this.level.cols && row < this.level.rows
      ? { col, row }
      : null;
  }

  private canvasClick(): void {
    if (!this.hover) return;
    switch (this.tool) {
      case 'pen':
        this.paintTileAtCursor(this.brush);
        this.painting = true;
        break;
      case 'erase':
        this.paintTileAtCursor(TileType.TILE_EMPTY);
        this.painting = true;
        break;
      case 'fill':
        this.floodFill(this.hover.col, this.hover.row, this.brush);
        break;
      case 'rect':
        this.rectDrag = { col: this.hover.col, row: this.hover.row };
        break;
      case 'pick':
        this.brush = this.map.GetTile(this.hover.col, this.hover.row);
        this.emitStatus(true);
        break;
      case 'spawn':
        this.level.spawn = { col: this.hover.col, row: this.hover.row };
        this.markEdited();
        break;
    }
  }

  private paintAtCursor(): void {
    if (this.hover) {
      this.paintTileAtCursor(this.tool === 'erase' ? TileType.TILE_EMPTY : this.brush);
    }
  }

  private paintTileAtCursor(tile: TileType): void {
    if (!this.hover) return;
    const { col, row } = this.hover;
    if (this.map.GetTile(col, row) !== tile) {
      this.map.SetTile(col, row, tile);
      this.level.tiles[row * this.level.cols + col] = tile;
      this.markEdited();
    }
  }

  private stampRect(a: { col: number; row: number }, b: { col: number; row: number }): void {
    const c0 = Math.max(0, Math.min(a.col, b.col));
    const c1 = Math.min(this.level.cols - 1, Math.max(a.col, b.col));
    const r0 = Math.max(0, Math.min(a.row, b.row));
    const r1 = Math.min(this.level.rows - 1, Math.max(a.row, b.row));
    const tile = this.tool === 'erase' ? TileType.TILE_EMPTY : this.brush;
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        this.map.SetTile(c, r, tile);
        this.level.tiles[r * this.level.cols + c] = tile;
      }
    }
    this.markEdited();
  }

  private floodFill(col: number, row: number, tile: TileType): void {
    const target = this.map.GetTile(col, row);
    if (target === tile) return;
    const stack = [[col, row]];
    let guard = 0;
    while (stack.length && guard < 100000) {
      const [c, r] = stack.pop() as [number, number];
      if (!this.map.InBounds(c, r)) continue;
      if (this.map.GetTile(c, r) !== target) continue;
      this.map.SetTile(c, r, tile);
      this.level.tiles[r * this.level.cols + c] = tile;
      stack.push([c + 1, r], [c - 1, r], [c, r + 1], [c, r - 1]);
      guard += 1;
    }
    this.markEdited();
  }

  private markEdited(): void {
    this.lastEdit = performance.now();
  }

  // ---------------------------------------------------------------- play mode

  startPlay(): void {
    if (this.mode === 'play') return;
    this.mode = 'play';
    this.spawnPlayer();
  }

  stopPlay(): void {
    if (this.mode === 'edit') return;
    this.mode = 'edit';
    this.player = null;
    this.emitStatus(true);
  }

  private spawnPlayer(): void {
    const ts = this.level.tileSize;
    const w = 10;
    const h = 14;
    this.player = SDL_CreateBody(
      this.level.spawn.col * ts + (ts - w) / 2,
      (this.level.spawn.row + 1) * ts - h,
      w,
      h,
    );
    this.player.maxFall = 460;
    this.respawnTimer = 0;
  }

  // ------------------------------------------------------------------ rendering

  private render(): void {
    const ren = this.renderer;
    if (!ren) return;

    if (this.mode === 'play' && this.player) {
      ren.camera.x = this.clampCamX(this.player.x + this.player.w / 2 - LOGICAL_W / 2);
      ren.camera.y = this.clampCamY(this.player.y + this.player.h / 2 - LOGICAL_H / 2);
    } else {
      ren.camera.x = this.camera.x;
      ren.camera.y = this.camera.y;
    }

    ren.SetRenderDrawColor(Color.INK);
    ren.RenderClear();
    this.drawStars(ren);

    this.drawTiles(ren);

    if (this.mode === 'play' && this.player) {
      this.drawSpawnMarker(ren);
      this.drawPlayer(ren, this.player);
    } else {
      this.drawSpawnMarker(ren);
      this.drawEditorChrome(ren);
    }

    this.debug.Render(ren, this.map, this.player ? [this.player] : []);

    if (this.mode === 'play') {
      ren.SetRenderDrawColor(Color.GOLD);
      ren.RenderText('PLAY  ESC=EDIT', LOGICAL_W - 4 - ren.TextWidth('PLAY  ESC=EDIT'), 4);
    }
  }

  private drawStars(ren: SDL_Renderer): void {
    const cam = ren.camera;
    for (let i = 0; i < 64; i++) {
      const h = hash2(i * 7, 11);
      const bx = h % LOGICAL_W;
      const by = (h >>> 8) % LOGICAL_H;
      const bright = (h >>> 20) & 3;
      let sx = (bx - Math.round(cam.x * 0.4)) % LOGICAL_W;
      let sy = (by - Math.round(cam.y * 0.4)) % LOGICAL_H;
      if (sx < 0) sx += LOGICAL_W;
      if (sy < 0) sy += LOGICAL_H;
      if (bright === 0) continue; // sparse
      ren.SetRenderDrawColor(bright === 3 ? Color.STEEL : Color.SLATE);
      ren.RenderScreenFillRect(sx, sy, bright === 3 ? 2 : 1, bright === 3 ? 2 : 1);
    }
  }

  private drawTiles(ren: SDL_Renderer): void {
    const map = this.map;
    const ts = map.tileSize;
    const cam = ren.camera;
    const c0 = Math.max(0, Math.floor(cam.x / ts) - 1);
    const c1 = Math.min(map.cols - 1, Math.floor((cam.x + LOGICAL_W) / ts) + 1);
    const r0 = Math.max(0, Math.floor(cam.y / ts) - 1);
    const r1 = Math.min(map.rows - 1, Math.floor((cam.y + LOGICAL_H) / ts) + 1);

    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const tile = map.GetTile(c, r);
        if (tile === TileType.TILE_EMPTY) continue;
        this.drawTile(ren, c, r, tile);
      }
    }
  }

  private drawTile(ren: SDL_Renderer, c: number, r: number, tile: TileType): void {
    const ts = this.level.tileSize;
    const x = c * ts;
    const y = r * ts;
    const h = hash2(c, r);

    switch (tile) {
      case TileType.TILE_SOLID: {
        ren.SetRenderDrawColor(Color.SLATE);
        ren.RenderFillRect(x, y, ts, ts);
        // exposed-edge lighting
        const above = this.map.GetTile(c, r - 1);
        const below = this.map.GetTile(c, r + 1);
        const left = this.map.GetTile(c - 1, r);
        const right = this.map.GetTile(c + 1, r);
        if (above !== TileType.TILE_SOLID && above !== TileType.TILE_ICE) {
          ren.SetRenderDrawColor(Color.STEEL);
          ren.RenderFillRect(x, y, ts, 2);
        }
        if (left !== TileType.TILE_SOLID && left !== TileType.TILE_ICE) {
          ren.SetRenderDrawColor(Color.STEEL);
          ren.RenderFillRect(x, y, 2, ts);
        }
        if (below !== TileType.TILE_SOLID && below !== TileType.TILE_ICE) {
          ren.SetRenderDrawColor(Color.COAL);
          ren.RenderFillRect(x, y + ts - 2, ts, 2);
        }
        if (right !== TileType.TILE_SOLID && right !== TileType.TILE_ICE) {
          ren.SetRenderDrawColor(Color.COAL);
          ren.RenderFillRect(x + ts - 2, y, 2, ts);
        }
        // deterministic speckle
        ren.SetRenderDrawColor(Color.COAL);
        const sx = x + 2 + (h % (ts - 4));
        const sy = y + 3 + ((h >>> 8) % (ts - 6));
        ren.RenderFillRect(sx, sy, 2, 1);
        break;
      }
      case TileType.TILE_ONEWAY: {
        ren.SetRenderDrawColor(Color.LEAF);
        ren.RenderFillRect(x, y, ts, 4);
        ren.SetRenderDrawColor(Color.MOSS);
        ren.RenderFillRect(x, y + 4, ts, 2);
        // end caps when the plank terminates
        if (this.map.GetTile(c - 1, r) !== TileType.TILE_ONEWAY) {
          ren.SetRenderDrawColor(Color.COPPER);
          ren.RenderFillRect(x, y, 2, 6);
        }
        if (this.map.GetTile(c + 1, r) !== TileType.TILE_ONEWAY) {
          ren.SetRenderDrawColor(Color.COPPER);
          ren.RenderFillRect(x + ts - 2, y, 2, 6);
        }
        break;
      }
      case TileType.TILE_ICE: {
        ren.SetRenderDrawColor(Color.RIVER);
        ren.RenderFillRect(x, y, ts, ts);
        ren.SetRenderDrawColor(Color.FROST);
        // diagonal sheen
        ren.RenderFillRect(x + 2, y + 2, 4, 1);
        ren.RenderFillRect(x + 3, y + 3, 4, 1);
        ren.RenderFillRect(x + 9, y + 9, 4, 1);
        if (h & 1) {
          ren.RenderFillRect(x + 11, y + 4, 1, 1);
          ren.RenderFillRect(x + 12, y + 5, 1, 1);
        }
        const below = this.map.GetTile(c, r + 1);
        if (below !== TileType.TILE_ICE && below !== TileType.TILE_SOLID) {
          ren.SetRenderDrawColor(Color.RIVER);
          ren.RenderFillRect(x, y + ts - 1, ts, 1);
        }
        break;
      }
    }
  }

  private drawSpawnMarker(ren: SDL_Renderer): void {
    const ts = this.level.tileSize;
    const x = this.level.spawn.col * ts;
    const y = this.level.spawn.row * ts;
    ren.SetRenderDrawColor([Color.GOLD, 140]);
    ren.RenderRect(x, y, ts, ts);
    ren.SetRenderDrawColor(Color.GOLD);
    ren.RenderTextWorld('SPAWN', x + 1, y + ts - 7, [Color.GOLD, 200]);
  }

  private drawPlayer(ren: SDL_Renderer, p: RigidBody): void {
    ren.SetRenderDrawColor(Color.ROSE);
    ren.RenderFillRect(p.x, p.y, p.w, p.h);
    // hair strip
    ren.SetRenderDrawColor(Color.RUST);
    ren.RenderFillRect(p.x, p.y, p.w, 2);
    // eyes track facing
    const eyeX = this.controller.facing > 0 ? p.x + p.w - 4 : p.x + 1;
    ren.SetRenderDrawColor(Color.BONE);
    ren.RenderFillRect(eyeX, p.y + 3, 2, 2);
    // feet
    ren.SetRenderDrawColor(Color.COAL);
    ren.RenderFillRect(p.x + 1, p.y + p.h - 2, p.w - 2, 2);
    if (p.dropTimer > 0) {
      // blink while dropping through
      if (Math.floor(p.dropTimer * 16) % 2 === 0) {
        ren.SetRenderDrawColor([Color.ROSE, 120]);
        ren.RenderRect(p.x, p.y, p.w, p.h);
      }
    }
  }

  private drawEditorChrome(ren: SDL_Renderer): void {
    // brush cursor + rect preview
    if (this.hover) {
      const ts = this.level.tileSize;
      const x = this.hover.col * ts;
      const y = this.hover.row * ts;
      ren.SetRenderDrawColor(Color.BONE);
      ren.RenderRect(x, y, ts, ts);
      if (this.tool === 'rect' && this.rectDrag) {
        const rx = Math.min(this.rectDrag.col, this.hover.col) * ts;
        const ry = Math.min(this.rectDrag.row, this.hover.row) * ts;
        const rw = (Math.abs(this.rectDrag.col - this.hover.col) + 1) * ts;
        const rh = (Math.abs(this.rectDrag.row - this.hover.row) + 1) * ts;
        ren.SetRenderDrawColor(Color.GOLD);
        ren.RenderRect(rx, ry, rw, rh);
      }
    }
  }

  // ---------------------------------------------------------------- camera utils

  private clampCamX(x: number): number {
    const levelW = this.level.cols * this.level.tileSize;
    const lo = Math.min(0, (LOGICAL_W - levelW) / 2);
    const hi = Math.max(lo, levelW - LOGICAL_W);
    return Math.max(lo, Math.min(hi, x));
  }

  private clampCamY(y: number): number {
    const levelH = this.level.rows * this.level.tileSize;
    const lo = Math.min(0, (LOGICAL_H - levelH) / 2);
    const hi = Math.max(lo, levelH - LOGICAL_H);
    return Math.max(lo, Math.min(hi, y));
  }

  private clampCamera(): void {
    this.camera.x = this.clampCamX(this.camera.x);
    this.camera.y = this.clampCamY(this.camera.y);
  }

  // ---------------------------------------------------------------- public API

  setTool(tool: EditorTool): void {
    if (this.mode === 'play') this.stopPlay();
    this.tool = tool;
    this.emitStatus(true);
  }

  setBrush(tile: TileType): void {
    this.brush = tile;
    this.emitStatus(true);
  }

  setLevelField(field: 'name' | 'gravity' | 'cols' | 'rows', value: string | number): void {
    if (field === 'name' && typeof value === 'string') {
      this.level.name = value.slice(0, 48) || 'untitled-1';
      this.emitStatus(true);
      return;
    }
    if (field === 'gravity' && typeof value === 'number') {
      this.level.gravity = Math.max(0, Math.min(5000, value));
      this.world.gravity = this.level.gravity;
      this.emitStatus(true);
      return;
    }
    if ((field === 'cols' || field === 'rows') && typeof value === 'number') {
      this.stopPlay();
      const cols = field === 'cols' ? Math.max(8, Math.min(200, Math.floor(value))) : this.level.cols;
      const rows = field === 'rows' ? Math.max(8, Math.min(120, Math.floor(value))) : this.level.rows;
      const resized = this.map.Resize(cols, rows);
      const tiles = new Array<number>(cols * rows).fill(TileType.TILE_EMPTY);
      for (let r = 0; r < Math.min(rows, this.level.rows); r++) {
        for (let c = 0; c < Math.min(cols, this.level.cols); c++) {
          tiles[r * cols + c] = resized.tiles[r * cols + c];
        }
      }
      this.level.cols = cols;
      this.level.rows = rows;
      this.level.tiles = tiles;
      this.map = resized;
      this.level.spawn.col = Math.min(this.level.spawn.col, cols - 1);
      this.level.spawn.row = Math.min(this.level.spawn.row, rows - 1);
      this.clampCamera();
      this.markEdited();
      this.emitStatus(true);
    }
  }

  newLevel(name?: string, cols = 40, rows = 23): void {
    this.level = CreateLevel(name ?? 'untitled-1', cols, rows);
    this.reloadFromLevel();
  }

  importJSON(text: string): boolean {
    const parsed = DeserializeLevel(text);
    if (!parsed) return false;
    this.level = parsed;
    this.reloadFromLevel();
    return true;
  }

  exportJSON(): string {
    return SerializeLevel(this.level);
  }

  private reloadFromLevel(): void {
    this.stopPlay();
    this.map = TileMap.FromLevel(this.level);
    this.world = new World(this.level.gravity);
    this.camera = { x: 0, y: 0 };
    this.camera.x = this.clampCamX(this.level.spawn.col * this.level.tileSize - LOGICAL_W / 2);
    this.camera.y = this.clampCamY(this.level.spawn.row * this.level.tileSize - LOGICAL_H / 2);
    this.markEdited();
    this.emitStatus(true);
  }

  cloneLevel(): void {
    this.level = CloneLevel(this.level);
    this.reloadFromLevel();
  }

  saveLocal(): void {
    try {
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(STORAGE_KEY, SerializeLevel(this.level));
      }
    } catch {
      /* storage unavailable — ignore */
    }
    this.emitStatus(true);
  }

  loadLocal(): boolean {
    try {
      if (typeof window === 'undefined') return false;
      const text = window.localStorage.getItem(STORAGE_KEY);
      if (!text) return false;
      return this.importJSON(text);
    } catch {
      return false;
    }
  }

  hasLocalLevel(): boolean {
    try {
      return typeof window !== 'undefined' && !!window.localStorage.getItem(STORAGE_KEY);
    } catch {
      return false;
    }
  }

  get debugVisible(): boolean {
    return this.debug.visible;
  }

  private emitStatus(force = false): void {
    const now = performance.now();
    if (!force && now - this.lastEmit < 250) return;
    this.lastEmit = now;
    this.onStatus?.({
      mode: this.mode,
      tool: this.tool,
      brush: this.brush,
      levelName: this.level.name,
      cols: this.level.cols,
      rows: this.level.rows,
      gravity: this.level.gravity,
      cursorCol: this.hover ? this.hover.col : null,
      cursorRow: this.hover ? this.hover.row : null,
      cameraX: this.renderer?.camera.x ?? this.camera.x,
      cameraY: this.renderer?.camera.y ?? this.camera.y,
      fps: this.fps,
      debug: this.debug.visible,
      player: this.player
        ? {
            x: this.player.x,
            y: this.player.y,
            vx: this.player.vx,
            vy: this.player.vy,
            onGround: this.player.onGround,
          }
        : null,
      hasSavedLevel: this.hasLocalLevel(),
    });
  }
}

function tileName(tile: TileType): string {
  switch (tile) {
    case TileType.TILE_SOLID: return 'SOLID';
    case TileType.TILE_ONEWAY: return 'ONE-WAY';
    case TileType.TILE_ICE: return 'ICE';
    default: return 'EMPTY';
  }
}
