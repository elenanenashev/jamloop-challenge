import { test, TestInfo } from "@playwright/test";

/**
 * Seeded randomness for test data: random enough to vary inputs between runs,
 * reproducible enough to replay a failure with TEST_SEED=<seed>.
 */
export interface Rng {
  /** Float in [0, 1). */
  next(): number;
  /** Whole number in [min, max], both inclusive. */
  int(min: number, max: number): number;
  pick<T>(items: readonly T[]): T;
  /** Non-empty random subset of min..max items, kept in the order of `items`. */
  sample<T>(items: readonly T[], min?: number, max?: number): T[];
}

/** mulberry32: a tiny 32-bit PRNG, good enough for test data. */
export function createRng(seed: number): Rng {
  let state = seed >>> 0;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (min: number, max: number) => min + Math.floor(next() * (max - min + 1));

  return {
    next,
    int,
    pick<T>(items: readonly T[]): T {
      if (items.length === 0) throw new Error("pick() needs a non-empty array");
      return items[int(0, items.length - 1)];
    },
    sample<T>(items: readonly T[], min = 1, max = items.length): T[] {
      if (items.length === 0) throw new Error("sample() needs a non-empty array");
      const count = int(Math.max(1, min), Math.min(max, items.length));
      // Partial Fisher-Yates over indexes, then restore the original order.
      const indexes = items.map((_, i) => i);
      for (let i = 0; i < count; i++) {
        const j = int(i, indexes.length - 1);
        [indexes[i], indexes[j]] = [indexes[j], indexes[i]];
      }
      return indexes
        .slice(0, count)
        .sort((a, b) => a - b)
        .map((i) => items[i]);
    },
  };
}

/**
 * A non-empty subset of `items` that differs from `current`: drawn from the items not in
 * `current`, or (if `current` already holds everything) a strict subset. Keeps `items` order.
 */
export function differentSubset<T>(rng: Rng, items: readonly T[], current: readonly T[]): T[] {
  const others = items.filter((item) => !current.includes(item));
  return others.length > 0 ? rng.sample(others) : rng.sample(items, 1, items.length - 1);
}

/** FNV-1a 32-bit string hash. */
export function hashString(value: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/**
 * The run's base seed. playwright.config.ts sets TEST_SEED once in the runner process
 * when it isn't given, and workers inherit it, so every worker sees the same seed.
 */
export function baseSeed(): number {
  const raw = process.env.TEST_SEED;
  if (!raw) throw new Error("TEST_SEED is not set; playwright.config.ts should set it");
  return /^\d+$/.test(raw) ? Number(raw) >>> 0 : hashString(raw);
}

const rngs = new WeakMap<TestInfo, Rng>();

/**
 * RNG for the current test, derived from the base seed and the test's title path.
 * A test gets the same data whatever worker or order it runs in (and on retries).
 * Calls within one test share a single RNG, so the sequence is stable.
 * The seed is recorded as an annotation (HTML report) and a text attachment
 * (printed under the test in failure output).
 */
export function rngForTest(testInfo: TestInfo = test.info()): Rng {
  const existing = rngs.get(testInfo);
  if (existing) return existing;

  const seed = process.env.TEST_SEED ?? "";
  const rng = createRng(hashString(`${baseSeed()}:${testInfo.titlePath.join(" › ")}`));
  testInfo.annotations.push({ type: "seed", description: `TEST_SEED=${seed}` });
  testInfo.attachments.push({
    name: "seed",
    contentType: "text/plain",
    body: Buffer.from(`Replay this test's data with TEST_SEED=${seed}`),
  });
  rngs.set(testInfo, rng);
  return rng;
}
