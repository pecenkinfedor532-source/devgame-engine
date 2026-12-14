/**
 * DevGame Engine — Forge16 retro palette.
 *
 * A hand-tuned 16-color dark-first palette in the spirit of classic 16-bit
 * palettes. All rendering goes through these 16 colors; index 0 is the
 * background ink. `rgba()` converts an index (or [index, alpha]) to a CSS
 * color string usable by the renderer.
 */

export const Palette16 = [
  '#0E0C14', // 0  INK    near-black background
  '#231E2E', // 1  COAL   deep shadow
  '#443C5C', // 2  SLATE  dark violet-gray
  '#6A637F', // 3  STEEL  mid gray-violet
  '#8A4B3C', // 4  RUST   dark brick
  '#C46A3F', // 5  COPPER warm brown-orange
  '#3E6B35', // 6  MOSS   dark green
  '#6FAE4C', // 7  LEAF   bright green
  '#3B6EA5', // 8  RIVER  mid blue
  '#79C1E8', // 9  SKY    light blue
  '#B8E6F0', // 10 FROST  pale cyan
  '#7A4D9E', // 11 VIOLET purple
  '#B06BB3', // 12 PLUM   light purple
  '#D95763', // 13 ROSE    red-pink (player, danger)
  '#E2B93B', // 14 GOLD   coin yellow (UI accents)
  '#F2EAD8', // 15 BONE   off-white (text, highlights)
] as const;

export type PaletteIndex = number; // 0..15

/** Named indices for readable engine code. */
export const Color = {
  INK: 0, COAL: 1, SLATE: 2, STEEL: 3, RUST: 4, COPPER: 5,
  MOSS: 6, LEAF: 7, RIVER: 8, SKY: 9, FROST: 10, VIOLET: 11,
  PLUM: 12, ROSE: 13, GOLD: 14, BONE: 15,
} as const;

const HEX_OPAQUE = Palette16.map((h) => `${h}ff`);

/**
 * Convert a palette index (or [index, alpha 0..255]) into a CSS color.
 * Out-of-range indices clamp, so a bad index never throws mid-frame.
 */
export function rgba(color: PaletteIndex | [PaletteIndex, number]): string {
  if (Array.isArray(color)) {
    const [idx, a] = color;
    const hex = Palette16[Math.max(0, Math.min(15, idx | 0))];
    const alpha = Math.max(0, Math.min(255, a | 0));
    return `${hex}${alpha.toString(16).padStart(2, '0')}`;
  }
  return HEX_OPAQUE[Math.max(0, Math.min(15, color | 0))];
}
