# DevGame Engine

An SDL3-style 2D platformer game engine, written in pure TypeScript and running in the browser. The classic SDL workflow — `SDL_Init`, `SDL_CreateWindow`, `SDL_CreateRenderer`, `SDL_Run` — mapped onto a `<canvas>`, complete with chunky pixels, a 16-color palette, AABB tile physics, a character controller with coyote time, and a built-in level editor.

## Quick start

```bash
git clone https://github.com/pecenkinfedor532-source/devgame-engine.git
cd devgame-engine
bun install
bun run dev
```

Then open http://localhost:3000. npm/pnpm/yarn also work — use `npm install` + `npm run dev` if you don't have bun.

The app boots into the **workbench**: an editor on one tab, the engine API docs on the other.

## What's inside

```
src/
  engine/         the engine core — framework-free, React-free
    sdl.ts        SDL_Init / SDL_CreateWindow / SDL_Run facade + event pump
    events.ts     flat SDL_Event union + SDL_Scancode physical keys
    input.ts      keyboard state (down / pressed / released)
    renderer.ts   palette renderer, camera, 4x5 bitmap font
    palette.ts    Forge16 16-color palette
    physics.ts    AABB rigid bodies vs. tile map
    tilemap.ts    TILE_SOLID / TILE_ONEWAY / TILE_ICE
    character.ts  coyote time, jump buffer, drop-through
    debugview.ts  F1 debug overlay
    level.ts      level JSON (de)serialization
    index.ts      public API barrel
  lib/            workbench shell (editor + test play driver)
  components/     React chrome (tool rail, inspector, docs)
  app/            Next.js App Router pages
```

The engine is deliberately decoupled from React: `src/engine/` imports nothing from the app and can be lifted into any TypeScript project as-is.

## The engine in 20 lines

```ts
import { SDL_Init, SDL_CreateWindow, SDL_CreateRenderer, SDL_Run, Color } from '@/engine';

SDL_Init();
const win = SDL_CreateWindow('My Game', 480, 270, canvas);
const ren = SDL_CreateRenderer(win);

SDL_Run((dt, events) => {
  ren.SetRenderDrawColor(Color.INK);
  ren.RenderClear();
  // ...update + draw your world...
});
```

## Controls (test play)

| Key | Action |
| --- | --- |
| A / D or arrow keys | Move |
| Space / W | Jump (release early for a shorter hop) |
| S + Space | Drop through one-way platforms |
| F1 | Debug overlay — grid, hitboxes, velocity vectors |
| ESC | Back to the editor |
| Middle-drag / Space+drag | Pan the camera (edit mode) |

## Level format

Levels are plain JSON — a row-major tile array, a spawn tile, and gravity:

```json
{
  "format": 1,
  "name": "frost-ridge",
  "cols": 40,
  "rows": 23,
  "tileSize": 16,
  "gravity": 1400,
  "spawn": { "col": 2, "row": 20 },
  "tiles": [1,1,1,0,0,0,2,2,0,0,3,3,0,0,1,1]
}
```

Tiles: `0` EMPTY · `1` SOLID · `2` ONEWAY · `3` ICE

The editor saves, loads, imports and exports exactly this format — your game can ship levels as data files.

## Stack

- Next.js 16 (App Router, Turbopack) · React 19 · Tailwind 4 · TypeScript strict
- 480×270 logical backbuffer, upscaled with `image-rendering: pixelated`
- 60 Hz fixed-step simulation with render decoupled from the frame rate

The in-app **DOCS** tab has runnable examples of every subsystem.
