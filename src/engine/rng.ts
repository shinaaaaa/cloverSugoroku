import type { SeededRngView } from '../types/game';

/**
 * 内部ステート取得・復元機能を備えた決定論的PRNGコントローラ
 */
export interface SeededRngController extends SeededRngView {
  /** 現在の32bit符号なし整数ステートを返す（`GameState.rngState` 保存用） */
  getState(): number;
  /** 保存済みの32bit符号なし整数ステートを復元する */
  setState(nextState: number): void;
}

/**
 * 任意のシード文字列から決定論的な32bit符号なし整数初期ステートを生成する（FNV-1a + avalanche）
 */
export function hashSeedToUint32(seed: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  const result = h >>> 0;
  return result === 0 ? 0x6d2b79f5 : result;
}

/**
 * Mulberry32ベースの純粋シード乱数ジェネレータを生成する。
 *
 * @param seedOrState シード文字列または復元用 `rngState`（32bit整数）
 * @param luckProvider プレイヤーの実効Luck（数値または動的取得関数、省略時は 1.0）
 */
export function createSeededRng(
  seedOrState: string | number,
  luckProvider: number | (() => number) = 1.0
): SeededRngController {
  let state: number =
    typeof seedOrState === 'string'
      ? hashSeedToUint32(seedOrState)
      : (Math.trunc(seedOrState) >>> 0);

  const resolveEffectiveLuck = (): number => {
    const raw =
      typeof luckProvider === 'function' ? luckProvider() : luckProvider;
    return Number.isFinite(raw) ? Math.max(0, raw) : 1.0;
  };

  const nextFloat = (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  const nextInt = (min: number, max: number): number => {
    const lo = Math.ceil(Math.min(min, max));
    const hi = Math.floor(Math.max(min, max));
    if (hi <= lo) {
      return lo;
    }
    return lo + Math.floor(nextFloat() * (hi - lo + 1));
  };

  const rollChance = (
    baseProbability: number,
    luckMultiplier = 1.0
  ): boolean => {
    if (baseProbability <= 0) {
      return false;
    }
    const effectiveLuck = resolveEffectiveLuck();
    const mult = Number.isFinite(luckMultiplier)
      ? Math.max(0, luckMultiplier)
      : 1.0;
    const effectiveProb = Math.min(
      1,
      Math.max(0, baseProbability * effectiveLuck * mult)
    );
    const sample = nextFloat();
    return sample < effectiveProb;
  };

  const pickOne = <T>(items: readonly T[]): T | undefined => {
    if (items.length === 0) {
      return undefined;
    }
    const index = nextInt(0, items.length - 1);
    return items[index];
  };

  return {
    nextFloat,
    nextInt,
    rollChance,
    pickOne,
    getState: () => state >>> 0,
    setState: (nextState: number) => {
      state = Math.trunc(nextState) >>> 0;
    },
  };
}
