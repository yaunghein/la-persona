// Evenly spread hues; `.avatar-tint` in main.css turns one into colors.
const AVATAR_HUES = [25, 55, 85, 145, 185, 235, 275, 330];

/** Same seed, same hue, on every screen. */
export function avatarHue(seed: string) {
  // FNV-1a plus a final mix, so seeds that differ by one character spread out.
  let hash = 2166136261;
  for (const char of seed) {
    hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  }
  hash = Math.imul(hash ^ (hash >>> 15), 2246822507);
  hash ^= hash >>> 13;
  return AVATAR_HUES[(hash >>> 0) % AVATAR_HUES.length]!;
}
