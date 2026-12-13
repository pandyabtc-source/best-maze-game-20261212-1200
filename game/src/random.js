// Deterministic seeded pseudo-random number generator (Mulberry32).

export function normalizeSeed(raw) {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    const n = (Math.floor(raw) >>> 0);
    return n === 0 ? 1 : n;
  }
  if (typeof raw === 'string' && raw.trim() !== '') {
    const trimmed = raw.trim();
    if (/^-?\d+$/.test(trimmed)) {
      const parsed = (Number.parseInt(trimmed, 10) >>> 0);
      return parsed === 0 ? 1 : parsed;
    }
    // FNV-1a 32-bit hash for arbitrary string seeds
    let hash = 2166136261 >>> 0;
    for (let i = 0; i < trimmed.length; i += 1) {
      hash ^= trimmed.charCodeAt(i);
      hash = Math.imul(hash, 16777619) >>> 0;
    }
    return hash === 0 ? 1 : hash;
  }
  return generateRandomSeed();
}

export function generateRandomSeed() {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    const val = (buf[0] % 999999) + 1;
    return val;
  }
  return Math.floor(Math.random() * 999999) + 1;
}

export function deriveLevelSeed(baseSeed, level) {
  const s = normalizeSeed(baseSeed);
  if (level <= 1) return s;
  let mixed = (s ^ Math.imul(level, 2654435761)) >>> 0;
  mixed ^= mixed >>> 16;
  mixed = Math.imul(mixed, 2246822507) >>> 0;
  mixed ^= mixed >>> 13;
  return mixed === 0 ? level : mixed;
}

export function createRng(seedValue) {
  const seed = normalizeSeed(seedValue);
  let state = seed >>> 0;

  function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  function int(min, max) {
    if (max <= min) return min;
    return min + Math.floor(next() * (max - min + 1));
  }

  function pick(items) {
    if (!items || items.length === 0) return undefined;
    return items[Math.floor(next() * items.length)];
  }

  function shuffle(items) {
    const copy = items.slice();
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.floor(next() * (i + 1));
      const tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }

  function chance(probability) {
    return next() < probability;
  }

  return {
    seed,
    next,
    int,
    pick,
    shuffle,
    chance,
  };
}
