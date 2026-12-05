import type { IndividualDieRoll, RollComboType } from '../types/game';

/**
 * ワイルドダイスが標準ダイス目（1〜6）または自身の出目として振る舞う場合に
 * 合計ちょうど targetSum（7）を達成できるか判定する。
 */
function canAchieveTargetSum(
  nonWildSum: number,
  wildSteps: readonly number[],
  targetSum: number
): boolean {
  if (wildSteps.length === 0) {
    return nonWildSum === targetSum;
  }

  let reachableSums = new Set<number>([nonWildSum]);
  for (const ownStep of wildSteps) {
    const candidates = new Set<number>([1, 2, 3, 4, 5, 6, ownStep]);
    const nextSums = new Set<number>();
    for (const current of reachableSums) {
      for (const add of candidates) {
        nextSums.add(current + add);
      }
    }
    reachableSums = nextSums;
  }

  return reachableSums.has(targetSum);
}

/**
 * 3個以上の連番（例: 2-3-4）が成立するか判定する（ワイルド面の補完対応）。
 */
function hasThreeStraight(
  nonWildSteps: readonly number[],
  wildCount: number,
  totalDice: number
): boolean {
  if (totalDice < 3) {
    return false;
  }
  if (wildCount >= 3) {
    return true;
  }

  const uniqueNonWild = new Set<number>(nonWildSteps);
  let minStart = 1;
  let maxStart = 4;

  if (nonWildSteps.length > 0) {
    const minVal = Math.min(...nonWildSteps);
    const maxVal = Math.max(...nonWildSteps);
    minStart = Math.min(1, minVal - 2);
    maxStart = Math.max(4, maxVal);
  }

  for (let start = minStart; start <= maxStart; start++) {
    // ワイルド補完を使う場合は正の出目連番（1始まり以上）または実際の非ワイルド最小値以上に制限
    if (start < 1 && !uniqueNonWild.has(start)) {
      continue;
    }
    let missing = 0;
    for (let offset = 0; offset < 3; offset++) {
      if (!uniqueNonWild.has(start + offset)) {
        missing++;
      }
    }
    if (missing <= wildCount) {
      return true;
    }
  }

  return false;
}

/**
 * 個別ダイスのロール結果配列から成立しているすべての役（`RollComboType[]`）を判定する。
 * `face.faceType === 'wild'` の面は有利な役成立を補助するワイルドとして扱う。
 */
export function detectRollCombos(
  rolls: readonly IndividualDieRoll[]
): RollComboType[] {
  const totalDice = rolls.length;
  if (totalDice === 0) {
    return [];
  }

  const nonWildSteps: number[] = [];
  const wildSteps: number[] = [];

  for (const roll of rolls) {
    if (roll.face.faceType === 'wild') {
      wildSteps.push(roll.effectiveSteps);
    } else {
      nonWildSteps.push(roll.effectiveSteps);
    }
  }

  const wildCount = wildSteps.length;
  const freqMap = new Map<number, number>();
  let maxNonWildFreq = 0;

  for (const step of nonWildSteps) {
    const nextCount = (freqMap.get(step) ?? 0) + 1;
    freqMap.set(step, nextCount);
    if (nextCount > maxNonWildFreq) {
      maxNonWildFreq = nextCount;
    }
  }

  const maxAlignedCount =
    nonWildSteps.length > 0 ? maxNonWildFreq + wildCount : wildCount;

  const combos: RollComboType[] = [];

  // 1. pair（2個以上一致）
  if (totalDice >= 2 && maxAlignedCount >= 2) {
    combos.push('pair');
  }

  // 2. triple（3個以上一致）
  if (totalDice >= 3 && maxAlignedCount >= 3) {
    combos.push('triple');
  }

  // 3. straight（3個連番）
  if (hasThreeStraight(nonWildSteps, wildCount, totalDice)) {
    combos.push('straight');
  }

  // 4. lucky_seven（出目合計ちょうど7）
  const rawActualSum = rolls.reduce((sum, r) => sum + r.effectiveSteps, 0);
  const nonWildSum = nonWildSteps.reduce((sum, s) => sum + s, 0);
  if (
    rawActualSum === 7 ||
    canAchieveTargetSum(nonWildSum, wildSteps, 7)
  ) {
    combos.push('lucky_seven');
  }

  // 5. snake_eyes（1のゾロ目：ダイス2個以上で1が2個以上）
  const onesCount = freqMap.get(1) ?? 0;
  if (totalDice >= 2 && onesCount + wildCount >= 2) {
    combos.push('snake_eyes');
  }

  // 6. all_even（ダイス2個以上ですべて偶数）
  if (
    totalDice >= 2 &&
    nonWildSteps.every((step) => Math.abs(step) % 2 === 0)
  ) {
    combos.push('all_even');
  }

  // 7. all_odd（ダイス2個以上ですべて奇数）
  if (
    totalDice >= 2 &&
    nonWildSteps.every((step) => Math.abs(step) % 2 === 1)
  ) {
    combos.push('all_odd');
  }

  return combos;
}
