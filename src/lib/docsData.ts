/**
 * Docs tab content — every snippet here mirrors the real engine API.
 * Sections render in order with copyable code blocks.
 */

export interface DocSection {
  id: string;
  title: string;
  blurb: string;
  code: string;
  table?: { head: string[]; rows: string[][] };
}

export const DOC_SECTIONS: DocSection[] = [
  {
    id: 'quickstart',
    title: 'Quick start — the SDL main loop',
    blurb:
      'Boot like SDL: init, create a window bound to a canvas, create a renderer, then run the classic poll/update/render loop. dt is clamped so background tabs never explode the simulation.',
    code: `import {
  SDL_Init, SDL_Quit, SDL_CreateWindow, SDL_CreateRenderer,
  SDL_Run, Color,
} from '@/engine';

SDL_Init();
const win = SDL_CreateWindow('My Game', 480, 270, canvas);
const ren = SDL_CreateRenderer(win);

const run = SDL_Run((dt, events) => {
  for (const e of events) {
    // your SDL_PollEvent-style event handling
  }

  ren.SetRenderDrawColor(Color.INK);
  ren.RenderClear();
  // ...draw your world...
  ren.RenderPresent();   // flush no-op: the canvas is the backbuffer
});

run.stop();   // SDL_Quit() when done`,
  },
  {
    id: 'events',
    title: 'Events & keyboard — SDL_Event, SDL_PollEvent',
    blurb:
      'One flat event struct with a type discriminator, exactly like SDL. Scancodes are physical keys (layout-independent). Edge queries: down / pressed / released.',
    code: `import { SDL_EventType, SDL_Scancode, SDL_GetKeyboard } from '@/engine';

SDL_Run((dt, events) => {
  for (const e of events) {
    switch (e.type) {
      case SDL_EventType.SDL_EVENT_KEY_DOWN:
        if (e.scancode === SDL_Scancode.SDL_SCANCODE_ESCAPE) running = false;
        break;
      case SDL_EventType.SDL_EVENT_MOUSE_BUTTON_DOWN:
        if (e.button === 0) shoot(e.x, e.y);   // logical pixel coords
        break;
    }
  }
});

const kb = SDL_GetKeyboard();
kb.down(SDL_Scancode.SDL_SCANCODE_D);        // held?
kb.pressed(SDL_Scancode.SDL_SCANCODE_SPACE); // went down this tick?
kb.released(SDL_Scancode.SDL_SCANCODE_W);    // came up this tick?`,
    table: {
      head: ['Event', 'Payload fields', 'Notes'],
      rows: [
        ['SDL_EVENT_KEY_DOWN / UP', 'scancode, key, repeat', 'repeat=true for OS auto-repeat'],
        ['SDL_EVENT_MOUSE_MOTION', 'x, y, dx, dy', 'logical backbuffer pixels'],
        ['SDL_EVENT_MOUSE_BUTTON_DOWN / UP', 'button, x, y', 'button: 0 left, 1 middle, 2 right'],
        ['SDL_EVENT_QUIT', '—', 'reserved for window teardown'],
        ['SDL_EVENT_WINDOW_RESIZED', '—', 'reserved for canvas resize'],
      ],
    },
  },
  {
    id: 'physics',
    title: 'Physics — bodies, gravity, tile collision',
    blurb:
      'AABB bodies vs. a tile map. Movement per tick is always below one tile (speeds are clamped) so a post-move overlap resolve is exact. Flags on the body tell you what it touched this tick.',
    code: `import { World, SDL_CreateBody } from '@/engine';
import { TileMap, TileType } from '@/engine';

const world = new World(1400);            // gravity px/s^2
const map = TileMap.FromLevel(level);    // or build your own

const crate = SDL_CreateBody(100, 40, 12, 12);
crate.gravityScale = 1;                  // 0 would be weightless
crate.maxFall = 500;

const info = world.MoveBody(crate, map, dt);
if (info.hitGround)  /* landed this tick */;
if (crate.onGround)   /* resting on a tile */;
if (crate.onWallLeft) /* pressed against a wall */;

// utility: is a spawn position clear?
world.IsRectFree(map, x, y, w, h);`,
    table: {
      head: ['Body flag', 'Meaning'],
      rows: [
        ['onGround / onCeiling', 'resting on a tile / bumped the ceiling this tick'],
        ['onWallLeft / onWallRight', 'resolved against a wall on that side'],
        ['groundTile', 'TILE_SOLID, TILE_ONEWAY or TILE_ICE under the feet'],
        ['dropTimer', 'seconds of one-way immunity (Down drops through)'],
      ],
    },
  },
  {
    id: 'character',
    title: 'Character controller — coyote time, buffers, drop-through',
    blurb:
      'The platformer feel: acceleration + surface friction, coyote time, jump buffering, variable jump height, and Down(+Jump) to drop through one-way planks. All timings in seconds — framerate independent.',
    code: `import { CharacterController, SDL_CreateBody } from '@/engine';

const hero = SDL_CreateBody(spawnX, spawnY, 10, 14);
const heroCtl = new CharacterController();  // SDL_DefaultCharacterConfig

// once per fixed tick (60 Hz):
heroCtl.Update(hero, world, map, {
  left: kb.down(SDL_Scancode.SDL_SCANCODE_A),
  right: kb.down(SDL_Scancode.SDL_SCANCODE_D),
  down: kb.down(SDL_Scancode.SDL_SCANCODE_S),
  jumpHeld: kb.down(SDL_Scancode.SDL_SCANCODE_SPACE),
  jumpPressed: kb.pressed(SDL_Scancode.SDL_SCANCODE_SPACE),
}, 1 / 60);

// tuning (defaults tuned for a 16px tile size):
const ctl = new CharacterController({
  ...SDL_DefaultCharacterConfig,
  jumpVelocity: -420,   // higher jumps
  iceFriction: 60,      // ice rinks from hell
});`,
    table: {
      head: ['Config knob', 'Default', 'Effect'],
      rows: [
        ['moveAccel / maxSpeed', '2000 / 200', 'run acceleration and top speed (px/s, px/s^2)'],
        ['groundFriction / airFriction', '1800 / 260', 'idle deceleration on ground vs air'],
        ['iceFriction', '140', 'deceleration standing on TILE_ICE'],
        ['jumpVelocity', '-380', 'launch speed; release early to cut height'],
        ['coyoteTime / jumpBuffer', '0.09 / 0.12 s', 'off-ledge grace / pre-landing press window'],
      ],
    },
  },
  {
    id: 'tiles',
    title: 'Tile map — solid, one-way, ice',
    blurb:
      'Three collidable kinds: full walls, drop-through planks, and slippery ice. Out-of-bounds reads as SOLID so bodies can never leave the level.',
    code: `import { TileMap, TileType } from '@/engine';

const map = new TileMap(40, 23, 16);     // cols, rows, tile size
map.SetTile(10, 20, TileType.TILE_SOLID);
map.SetTile(11, 20, TileType.TILE_ONEWAY);
map.SetTile(12, 20, TileType.TILE_ICE);

map.GetTile(10, 20);                    // -> TILE_SOLID
map.IsSolidAt(0, -1);                    // -> true (outside = solid)

// World.MoveBody handles the semantics:
//  TILE_SOLID   full collision, all sides
//  TILE_ONEWAY  collides only from above; Down+Jump drops through
//  TILE_ICE     solid + character switches to iceFriction`,
  },
  {
    id: 'renderer',
    title: 'Renderer — palette pixels, camera, bitmap font',
    blurb:
      'A fixed 16-color palette, 480x270 logical backbuffer upscaled with chunky pixels, and a built-in 4x5 bitmap font. World ops go through the camera; screen ops are raw HUD pixels.',
    code: `ren.SetRenderDrawColor(Color.ROSE);
ren.RenderFillRect(120, 80, 16, 16);      // world space (camera)
ren.RenderRect(120, 80, 16, 16);          // 1px outline
ren.RenderLine(0, 0, 480, 270);           // dense 1px line
ren.RenderText('HELLO', 8, 8, Color.GOLD); // 4x5 bitmap font
ren.RenderText('BIGGER', 8, 16, Color.BONE, 2); // scale 2

ren.SetCamera(player.x - 240, player.y - 135);  // world offset

// translucent drawing: [palette index, alpha 0-255]
ren.SetRenderDrawColor([Color.INK, 160]);
ren.RenderScreenFillRect(0, 0, 480, 24);  // HUD bar in screen space`,
    table: {
      head: ['Palette slot', 'Index', 'Palette slot', 'Index'],
      rows: [
        ['INK (bg)', '0', 'RIVER / SKY', '8 / 9'],
        ['COAL / SLATE / STEEL', '1 / 2 / 3', 'FROST (pale cyan)', '10'],
        ['RUST / COPPER', '4 / 5', 'VIOLET / PLUM', '11 / 12'],
        ['MOSS / LEAF', '6 / 7', 'ROSE / GOLD / BONE', '13 / 14 / 15'],
      ],
    },
  },
  {
    id: 'debug',
    title: 'Debug view — F1 overlay',
    blurb:
      'Engine-wide debug overlay: tile grid, body hitboxes (gold when grounded), velocity vectors, and a stats panel. Feed it events before your own handlers so F1 always works.',
    code: `const debug = new DebugView();

SDL_Run((dt, events) => {
  for (const e of events) {
    if (debug.HandleEvent(e)) continue;   // F1 toggled, swallow it
    // ...your handlers...
  }

  debug.stats.extra = ['SPAWN 3,18'];
  debug.Render(ren, map, [player]);        // respects the camera
});`,
    table: {
      head: ['Layer', 'Content'],
      rows: [
        ['grid', 'tile grid across the visible map area'],
        ['hitboxes', '1px body outlines — gold while grounded'],
        ['vectors', 'velocity arrows from each body center'],
        ['info', 'fps, tick ms, body count, status lines'],
      ],
    },
  },
  {
    id: 'level',
    title: 'Level JSON — the document format',
    blurb:
      'Levels are plain JSON: row-major tile array, spawn tile, gravity. The editor saves and loads exactly this format, so your game can ship levels as data files.',
    code: `{
  "format": 1,
  "name": "frost-ridge",
  "cols": 40,
  "rows": 23,
  "tileSize": 16,
  "gravity": 1400,
  "spawn": { "col": 2, "row": 20 },
  "tiles": [1,1,1,0,0,0,2,2,0,0,3,3,0,0,1,1,...]
}

// 0 EMPTY   1 SOLID   2 ONEWAY   3 ICE
import { DeserializeLevel, SerializeLevel } from '@/engine';
const level = DeserializeLevel(text);   // validated, or null
const json = SerializeLevel(level);     // pretty-printed`,
  },
];
