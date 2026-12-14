/**
 * DevGame Engine — Character controller.
 *
 * Turns raw keyboard state into platformer movement on a RigidBody:
 * run with acceleration/friction, jump with coyote time + input buffering,
 * variable jump height (release to cut), and Down(+Jump) to drop through
 * one-way platforms. All timing is in seconds so it is framerate-independent.
 */

import { TileType, type TileMap } from './tilemap';
import { World, type RigidBody } from './physics';

export interface CharacterConfig {
  /** Ground acceleration, px/s^2. */
  moveAccel: number;
  /** Max run speed, px/s. */
  maxSpeed: number;
  /** Deceleration on ground when idle, px/s^2. */
  groundFriction: number;
  /** Deceleration while airborne and idle, px/s^2. */
  airFriction: number;
  /** Deceleration while standing on TILE_ICE, px/s^2. */
  iceFriction: number;
  /** Instant launch velocity on jump (negative = up), px/s. */
  jumpVelocity: number;
  /** Grace period after leaving ground where a jump still counts, s. */
  coyoteTime: number;
  /** How long a jump press is remembered before landing, s. */
  jumpBuffer: number;
  /** Multiplier applied to upward vy when the key is released early. */
  jumpCutMultiplier: number;
  /** One-way immunity granted when dropping through, s. */
  dropCooldown: number;
}

/** SDL_DefaultCharacterConfig analog — tuned for a 16px tile size. */
export const SDL_DefaultCharacterConfig: CharacterConfig = {
  moveAccel: 2000,
  maxSpeed: 200,
  groundFriction: 1800,
  airFriction: 260,
  iceFriction: 140,
  jumpVelocity: -380,
  coyoteTime: 0.09,
  jumpBuffer: 0.12,
  jumpCutMultiplier: 0.45,
  dropCooldown: 0.25,
};

/** Per-tick input. `jumpPressed` is an edge (just went down this tick). */
export interface CharacterInput {
  left: boolean;
  right: boolean;
  down: boolean;
  jumpHeld: boolean;
  jumpPressed: boolean;
}

export function SDL_ZeroInput(): CharacterInput {
  return { left: false, right: false, down: false, jumpHeld: false, jumpPressed: false };
}

export class CharacterController {
  readonly config: CharacterConfig;
  /** Facing for rendering: 1 = right, -1 = left. */
  facing = 1;
  coyoteTimer = 0;
  jumpBufferTimer = 0;
  private jumpCutDone = false;

  constructor(config: CharacterConfig = { ...SDL_DefaultCharacterConfig }) {
    this.config = config;
  }

  /** True while standing on a one-way platform. */
  get onOneWay(): boolean {
    return this.standingTile === TileType.TILE_ONEWAY;
  }

  private standingTile: TileType = TileType.TILE_EMPTY;

  /**
   * Apply input to a body and step it through the world for `dt`.
   * Call exactly once per fixed tick.
   */
  Update(body: RigidBody, world: World, map: TileMap, input: CharacterInput, dt: number): void {
    const cfg = this.config;

    // --- timers ---
    if (input.jumpPressed) this.jumpBufferTimer = cfg.jumpBuffer;
    this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
    this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    if (body.onGround) {
      this.coyoteTimer = cfg.coyoteTime;
      this.standingTile = body.groundTile;
    } else {
      this.standingTile = TileType.TILE_EMPTY;
    }

    // --- drop through one-way platforms: Down + Jump (or hold Down 0.2 s) ---
    const standingOnlyOnOneWay = body.onGround && body.groundTile === TileType.TILE_ONEWAY;
    if (standingOnlyOnOneWay && input.down && (input.jumpPressed || this.downHeldFor > 0.2)) {
      body.dropTimer = cfg.dropCooldown;
      this.jumpBufferTimer = 0;
      this.downHeldFor = 0;
    }
    this.downHeldFor = input.down ? this.downHeldFor + dt : 0;

    // --- jump (buffered + coyote) ---
    const canJump = body.onGround || this.coyoteTimer > 0;
    if (this.jumpBufferTimer > 0 && canJump && body.dropTimer <= 0) {
      body.vy = cfg.jumpVelocity;
      body.onGround = false;
      this.coyoteTimer = 0;
      this.jumpBufferTimer = 0;
      this.jumpCutDone = false;
    }

    // --- variable jump height ---
    if (!input.jumpHeld && body.vy < 0 && !this.jumpCutDone) {
      body.vy *= cfg.jumpCutMultiplier;
      this.jumpCutDone = true;
    }

    // --- horizontal movement ---
    const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    if (dir !== 0) {
      this.facing = dir;
      body.vx += dir * cfg.moveAccel * dt;
      if (Math.abs(body.vx) > cfg.maxSpeed) body.vx = cfg.maxSpeed * Math.sign(body.vx);
    } else {
      // friction toward zero — surface dependent
      let friction = cfg.airFriction;
      if (body.onGround) {
        friction = body.groundTile === TileType.TILE_ICE ? cfg.iceFriction : cfg.groundFriction;
      }
      const decel = friction * dt;
      if (Math.abs(body.vx) <= decel) body.vx = 0;
      else body.vx -= Math.sign(body.vx) * decel;
    }

    // --- physics integration + tile collision ---
    world.MoveBody(body, map, dt);
  }

  private downHeldFor = 0;
}
