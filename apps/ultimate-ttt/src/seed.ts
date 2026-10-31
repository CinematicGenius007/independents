/**
 * Deterministic randomness for rules that need it.
 *
 * Nothing in the engine may call `Math.random` or read the clock: every browser
 * folding the same log, and every later replay of a match, has to reach the
 * same board. Seeded helpers live here so a room can turn its code into the
 * same starting position everywhere.
 */

/** FNV-1a, 32-bit. Stable across machines and versions of the language. */
export function hashSeed(text: string): number {
  let hash = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  return hash >>> 0
}

/** Mulberry32: small, fast, and good enough to scatter a few starting locks. */
export function makeRng(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
