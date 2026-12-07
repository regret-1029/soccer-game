// random.js — tiny deterministic RNG (mulberry32) for Golden Boot Derby.
// The whole match is seeded, so the same seed + inputs always replay the
// same match. No Math.random anywhere in the simulation.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Pick a value in [min, max) from a seeded rng.
export function range(rng, min, max) {
  return min + rng() * (max - min);
}

// Clamp helper shared by the simulation and the renderer.
export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}
