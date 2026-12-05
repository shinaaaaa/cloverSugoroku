/**
 * @file src/audio/bgmPatterns.ts
 * @description
 * 『CloverSugoroku』の4モードBGM（lounge / hype / shop / boss）の16小節（256ステップ）楽曲スコア定義。
 * - 『Buckshot Roulette』直系の「ズン・ドコ」4つ打ちキック＆ウラ拍オクターブ・スラップベース
 * - 16bit ドリアン・ファンク／マイナーペンタトニックのキャッチーなチップチューン・リフ
 * - 4小節・8小節・16小節単位のコード進行変化とドラムフィルで単調さを完全排除
 * - comboIntensity (0.0〜1.0) に連動するコード追従型16分/32分ドーパミン・アルペジエーター
 */

import type { PulseDuty } from './synthPrimitives';

export type ActiveBgmMode = 'lounge' | 'hype' | 'shop' | 'boss';

export interface BassStepEvent {
  readonly midi: number;
  readonly gateSteps: number;
  readonly accent: boolean;
  readonly slapPop: boolean;
  readonly velocity: number;
}

export interface LeadStepEvent {
  readonly midi: number;
  readonly gateSteps: number;
  readonly duty: PulseDuty;
  readonly velocity: number;
  readonly slideFromMidi?: number;
  readonly vibrato?: boolean;
  readonly octaveDouble?: boolean;
}

export interface ChordStepEvent {
  readonly notes: readonly number[];
  readonly gateSteps: number;
  readonly style: 'funk_stab' | 'lounge_pad' | 'boss_hit';
  readonly velocity: number;
}

export interface StepSchedulePlan {
  readonly kickVelocity: number; // 0 なら休符
  readonly snareVelocity: number;
  readonly snareGhost: boolean;
  readonly hatVelocity: number;
  readonly hatOpen: boolean;
  readonly bass?: BassStepEvent;
  readonly lead?: LeadStepEvent;
  readonly chord?: ChordStepEvent;
  /** 16分表のアルペジオノート（comboIntensity に応じて発音） */
  readonly arpPrimaryMidi?: number;
  /** 高倍率時（32分音符分割）の裏アルペジオノート */
  readonly arpSubMidi?: number;
  /** そのトラック固有のベースライン最低アルペジオ強度加算 */
  readonly baseArpFloor: number;
}

export interface TrackConfig {
  readonly bpm: number;
  readonly totalSteps: number; // 256 steps = 16 bars
  readonly filterCutoffHz: number;
  readonly filterQ: number;
  readonly kickMode: 'club' | 'muffled' | 'boss';
  readonly bassGrit: 'funk' | 'shop' | 'acid_boss';
}

export const TRACK_CONFIGS: Readonly<Record<ActiveBgmMode, TrackConfig>> = {
  lounge: {
    bpm: 130,
    totalSteps: 256,
    filterCutoffHz: 17500,
    filterQ: 0.8,
    kickMode: 'club',
    bassGrit: 'funk',
  },
  hype: {
    bpm: 134,
    totalSteps: 256,
    filterCutoffHz: 19500,
    filterQ: 1.0,
    kickMode: 'club',
    bassGrit: 'funk',
  },
  shop: {
    bpm: 118,
    totalSteps: 256,
    // Buckshot Roulette のクラブ控え室風ローパスフィルター！重低音ズンドコと甘いコードが溶け合う
    filterCutoffHz: 840,
    filterQ: 2.6,
    kickMode: 'muffled',
    bassGrit: 'shop',
  },
  boss: {
    bpm: 140,
    totalSteps: 256,
    filterCutoffHz: 18500,
    filterQ: 1.3,
    kickMode: 'boss',
    bassGrit: 'acid_boss',
  },
};

interface BarHarmony {
  readonly root: number; // Bass root MIDI (around F2=41)
  readonly chordNotes: readonly number[]; // Stab/Pad chord MIDI (around F4=65)
  readonly arpPool: readonly number[]; // High sparkle arp pool (around F5=77..F6=89)
}

// ============================================================================
// 1. LOUNGE (BPM 130) — F Dorian Funk × Industrial Club Zundoko
// ============================================================================
// 16小節構成:
// Bar 0-3 (Sec A): Fm9 -> Fm9 -> Bb13 -> AbMaj7 / C7#9
// Bar 4-7 (Sec A'): Fm9 -> Fm9 -> Bb13 -> DbMaj7 -> C7#9 (フィル)
// Bar 8-11 (Sec B - サビ展開): Bbm9 -> Eb13 -> AbMaj9 -> DbMaj9 / C7alt
// Bar 12-15 (Sec B' - クライマックス): Bbm9 -> Cm7 -> DbMaj7 -> Ddim7 -> C7#9
const LOUNGE_BARS: readonly BarHarmony[] = [
  // Bars 0-3
  { root: 41, chordNotes: [65, 68, 72, 75, 79], arpPool: [77, 80, 84, 87, 91, 89] }, // Fm9
  { root: 41, chordNotes: [65, 68, 74, 75, 79], arpPool: [77, 80, 86, 87, 91, 89] }, // Fm6/9 (Dorian D!)
  { root: 46, chordNotes: [65, 68, 70, 74, 79], arpPool: [77, 82, 86, 89, 91, 94] }, // Bb13
  { root: 48, chordNotes: [64, 67, 70, 75], arpPool: [76, 79, 82, 87, 91, 88] },     // C7#9
  // Bars 4-7
  { root: 41, chordNotes: [65, 68, 72, 75, 79], arpPool: [77, 80, 84, 87, 91, 89] }, // Fm9
  { root: 41, chordNotes: [65, 68, 74, 75, 79], arpPool: [77, 80, 86, 87, 91, 96] }, // Fm6/9
  { root: 49, chordNotes: [65, 68, 72, 75], arpPool: [77, 80, 84, 87, 89, 92] },     // DbMaj9
  { root: 48, chordNotes: [64, 67, 70, 75], arpPool: [76, 79, 84, 87, 91, 96] },     // C7#9 turnaround
  // Bars 8-11 (Bridge / Chorus lift)
  { root: 46, chordNotes: [65, 68, 70, 73, 77], arpPool: [77, 82, 85, 89, 92, 94] }, // Bbm9
  { root: 39, chordNotes: [63, 67, 70, 73, 77], arpPool: [75, 79, 82, 87, 89, 91] }, // Eb9sus/Eb13
  { root: 44, chordNotes: [63, 67, 68, 72, 75], arpPool: [75, 80, 84, 87, 91, 92] }, // AbMaj9
  { root: 48, chordNotes: [64, 68, 70, 75], arpPool: [76, 80, 84, 87, 91, 94] },     // C7b13#9
  // Bars 12-15 (Climactic funk climb)
  { root: 46, chordNotes: [65, 68, 70, 74, 79], arpPool: [77, 82, 86, 89, 91, 94] }, // Bb13
  { root: 48, chordNotes: [63, 67, 70, 74], arpPool: [79, 82, 84, 87, 91, 94] },     // Cm9
  { root: 49, chordNotes: [65, 68, 72, 75], arpPool: [80, 84, 87, 89, 92, 96] },     // DbMaj9
  { root: 50, chordNotes: [65, 68, 71, 74], arpPool: [77, 80, 83, 86, 89, 95] },     // Ddim7 -> E/F pickup
];

type RiffNote = readonly [step: number, midi: number, gate: number, duty: PulseDuty, slideFrom?: number, vib?: boolean];

const LOUNGE_RIFFS: Readonly<Record<number, readonly RiffNote[]>> = {
  // Bar 0: キャッチーなFドリアン・ファンクフック
  0: [
    [0, 77, 2, '25', 76], [3, 80, 2, '25'], [6, 84, 2, '25'],
    [8, 86, 2, '12.5', 84], [10, 84, 2, '25'], [13, 80, 2, '25'], [15, 77, 1, '12.5'],
  ],
  // Bar 1: シンコペーション応答フレーズ
  1: [
    [2, 77, 2, '25'], [4, 79, 2, '25'], [6, 80, 3, '25', 79, true],
    [10, 84, 2, '12.5'], [12, 87, 3, '25', 86, true],
  ],
  // Bar 2: Bb13 ブルージー・ペンタフレーズ
  2: [
    [0, 82, 2, '25', 80], [3, 86, 2, '25'], [6, 89, 2, '12.5'],
    [9, 87, 2, '25'], [11, 86, 2, '25'], [14, 84, 2, '25'],
  ],
  // Bar 3: C7#9 ジミヘンコード風キメ＆クロマチックラン
  3: [
    [0, 87, 3, '12.5', 86, true], [4, 84, 2, '25'], [6, 82, 2, '25'],
    [8, 79, 2, '25'], [11, 76, 2, '12.5'], [13, 77, 1, '12.5'], [14, 79, 1, '12.5'], [15, 80, 1, '12.5'],
  ],
  // Bar 4: 2周目は高域オクターブ装飾入り
  4: [
    [0, 89, 2, '12.5', 87], [3, 84, 2, '25'], [6, 80, 2, '25'],
    [8, 86, 2, '12.5', 84], [10, 84, 2, '25'], [13, 87, 3, '25', 86, true],
  ],
  5: [
    [2, 84, 2, '25'], [4, 86, 2, '12.5'], [6, 87, 2, '25'],
    [8, 89, 3, '25', 87, true], [12, 84, 2, '12.5'], [14, 80, 2, '25'],
  ],
  6: [
    [0, 84, 3, '50', undefined, true], [4, 87, 2, '25'], [6, 89, 3, '25', 87, true],
    [10, 92, 2, '12.5'], [12, 89, 2, '25'], [14, 87, 2, '25'],
  ],
  7: [
    [0, 88, 3, '12.5', 87, true], [4, 87, 2, '12.5'], [6, 84, 2, '12.5'],
    [8, 82, 1, '12.5'], [9, 84, 1, '12.5'], [10, 87, 1, '12.5'], [11, 88, 1, '12.5'],
    [12, 89, 2, '25'], [14, 91, 2, '12.5'],
  ],
  // Bars 8-11: メロディアス＆疾走感あるBメロ展開
  8: [
    [0, 89, 4, '50', 87, true], [6, 85, 2, '25'], [8, 89, 3, '25'],
    [12, 92, 2, '12.5', 91], [14, 89, 2, '25'],
  ],
  9: [
    [0, 87, 4, '50', 85, true], [6, 82, 2, '25'], [8, 87, 3, '25'],
    [12, 89, 2, '12.5'], [14, 91, 2, '25'],
  ],
  10: [
    [0, 92, 3, '50', 91, true], [4, 89, 2, '25'], [6, 87, 2, '25'],
    [8, 84, 3, '25', undefined, true], [12, 87, 2, '12.5'], [14, 89, 2, '25'],
  ],
  11: [
    [0, 88, 2, '25'], [2, 91, 2, '12.5'], [4, 88, 2, '25'], [6, 84, 2, '25'],
    [8, 82, 2, '25'], [10, 79, 2, '25'], [12, 76, 4, '50', undefined, true],
  ],
  // Bars 12-15: 上昇コードクライマックス
  12: [
    [0, 77, 2, '25'], [2, 82, 2, '25'], [4, 86, 3, '25', 84, true],
    [8, 89, 2, '12.5'], [10, 86, 2, '25'], [12, 89, 4, '25', undefined, true],
  ],
  13: [
    [0, 79, 2, '25'], [2, 84, 2, '25'], [4, 87, 3, '25', 86, true],
    [8, 91, 2, '12.5'], [10, 87, 2, '25'], [12, 91, 4, '25', undefined, true],
  ],
  14: [
    [0, 80, 2, '25'], [2, 84, 2, '25'], [4, 89, 3, '12.5', 87, true],
    [8, 92, 2, '12.5'], [10, 89, 2, '25'], [12, 96, 4, '12.5', 94, true],
  ],
  15: [
    [0, 95, 2, '12.5'], [2, 92, 2, '12.5'], [4, 89, 2, '12.5'], [6, 86, 2, '12.5'],
    [8, 83, 2, '12.5'], [10, 80, 2, '12.5'], [12, 88, 2, '25'], [14, 89, 2, '25'],
  ],
};

// ============================================================================
// 2. HYPE (BPM 134) — G Dorian Full-Throttle Dopamine Slot Fever (+2転調で脳汁爆発)
// ============================================================================
const HYPE_RIFFS: Readonly<Record<number, readonly RiffNote[]>> = {
  0: [
    [0, 79, 1, '12.5'], [1, 82, 1, '12.5'], [2, 86, 2, '25', 85], [4, 89, 2, '12.5'],
    [6, 88, 2, '25'], [8, 86, 2, '25'], [10, 91, 2, '12.5', 89], [13, 86, 2, '25'], [15, 82, 1, '12.5'],
  ],
  1: [
    [0, 79, 2, '25'], [2, 86, 2, '12.5'], [4, 88, 2, '25'], [6, 89, 2, '12.5'],
    [8, 91, 3, '25', 89, true], [12, 94, 2, '12.5'], [14, 91, 2, '25'],
  ],
  2: [
    [0, 84, 2, '25', 82], [2, 88, 2, '12.5'], [4, 91, 2, '25'], [6, 93, 2, '12.5'],
    [8, 91, 2, '25'], [10, 88, 2, '25'], [12, 86, 2, '12.5'], [14, 84, 2, '25'],
  ],
  3: [
    [0, 89, 2, '12.5', 88], [2, 86, 2, '25'], [4, 84, 2, '12.5'], [6, 81, 2, '25'],
    [8, 78, 1, '12.5'], [9, 81, 1, '12.5'], [10, 84, 1, '12.5'], [11, 86, 1, '12.5'],
    [12, 89, 2, '25'], [14, 90, 2, '12.5'],
  ],
};

// ============================================================================
// 3. SHOP (BPM 118) — Backroom Club Muffled Sub Groove × Cool Electro-Jazz Chords
// ============================================================================
const SHOP_BARS: readonly BarHarmony[] = [
  { root: 41, chordNotes: [60, 65, 68, 72, 75], arpPool: [72, 75, 79, 80, 84, 87] }, // Fm9
  { root: 41, chordNotes: [60, 65, 68, 74, 75], arpPool: [74, 75, 79, 80, 84, 86] }, // Fm6/9
  { root: 49, chordNotes: [60, 65, 68, 72, 75], arpPool: [72, 75, 77, 80, 84, 87] }, // DbMaj9
  { root: 48, chordNotes: [60, 64, 67, 70, 75], arpPool: [70, 75, 76, 79, 82, 87] }, // C7#9
  { root: 46, chordNotes: [61, 65, 68, 70, 73], arpPool: [73, 77, 80, 82, 85, 89] }, // Bbm9
  { root: 39, chordNotes: [63, 67, 70, 73, 77], arpPool: [75, 77, 79, 82, 85, 87] }, // Eb9
  { root: 44, chordNotes: [63, 67, 68, 72, 75], arpPool: [72, 75, 79, 80, 84, 87] }, // AbMaj9
  { root: 43, chordNotes: [62, 65, 68, 71, 74], arpPool: [71, 74, 77, 80, 83, 86] }, // G7b9b5 -> Fm9
];

const SHOP_LICKS: Readonly<Record<number, readonly RiffNote[]>> = {
  1: [[6, 79, 3, '50', 77, true], [11, 75, 3, '50'], [14, 72, 2, '25']],
  3: [[4, 76, 2, '50'], [7, 79, 3, '50', undefined, true], [12, 75, 4, '50', undefined, true]],
  5: [[2, 77, 2, '50'], [6, 82, 4, '50', 80, true], [12, 79, 3, '50']],
  7: [[0, 80, 3, '50'], [4, 77, 3, '50'], [8, 74, 3, '50'], [12, 76, 4, '50', undefined, true]],
};

// ============================================================================
// 4. BOSS (BPM 140) — Aggressive Acid/Industrial Phrygian-Dominant Overdrive
// ============================================================================
const BOSS_BARS: readonly BarHarmony[] = [
  { root: 41, chordNotes: [65, 68, 72, 77], arpPool: [77, 80, 84, 88, 89, 92] },     // Fm(Maj7) / F Phryg
  { root: 42, chordNotes: [66, 70, 73, 78], arpPool: [78, 82, 85, 89, 90, 94] },     // GbMaj7#11 (Phrygian bII!)
  { root: 41, chordNotes: [65, 68, 72, 77], arpPool: [77, 80, 84, 89, 92, 96] },     // Fm
  { root: 48, chordNotes: [64, 68, 70, 76], arpPool: [76, 79, 82, 85, 88, 91] },     // C7b9 (Harmonic minor V7)
];

const BOSS_RIFFS: Readonly<Record<number, readonly RiffNote[]>> = {
  0: [
    [0, 77, 1, '12.5'], [1, 77, 1, '12.5'], [2, 89, 2, '25', 88],
    [4, 78, 2, '12.5'], [6, 77, 2, '25'], [8, 84, 2, '12.5'],
    [10, 80, 2, '25'], [12, 78, 2, '12.5'], [14, 77, 2, '25'],
  ],
  1: [
    [0, 78, 2, '25'], [2, 82, 2, '12.5'], [4, 85, 2, '25'], [6, 90, 2, '12.5', 89],
    [8, 89, 2, '25'], [10, 85, 2, '12.5'], [12, 82, 2, '25'], [14, 78, 2, '12.5'],
  ],
  2: [
    [0, 89, 2, '25', 88], [3, 89, 2, '12.5'], [6, 92, 2, '25', 91],
    [8, 89, 2, '12.5'], [10, 84, 2, '25'], [12, 80, 2, '12.5'], [14, 78, 2, '25'],
  ],
  3: [
    [0, 88, 2, '12.5'], [2, 85, 2, '12.5'], [4, 82, 2, '12.5'], [6, 79, 2, '12.5'],
    [8, 76, 1, '12.5'], [9, 79, 1, '12.5'], [10, 82, 1, '12.5'], [11, 85, 1, '12.5'],
    [12, 88, 2, '25'], [14, 91, 2, '12.5', 88],
  ],
};

/**
 * 指定された BGM モードと 0..255 のステップインデックスから、
 * その16分音符ステップで鳴らすべき全パートの発音プランを決定論的に返す。
 */
export function evaluateTrackStep(
  mode: ActiveBgmMode,
  rawStep: number,
  comboIntensity: number
): StepSchedulePlan {
  const step = ((rawStep % 256) + 256) % 256;
  const bar = Math.floor(step / 16); // 0..15
  const s = step % 16;               // 0..15 within bar
  const isTurnaroundBar = bar % 4 === 3;
  const isMajorFillBar = bar === 7 || bar === 15;

  if (mode === 'shop') {
    return evaluateShopStep(bar, s, comboIntensity);
  }
  if (mode === 'boss') {
    return evaluateBossStep(bar, s, isTurnaroundBar, isMajorFillBar, comboIntensity);
  }
  if (mode === 'hype') {
    return evaluateLoungeOrHypeStep(true, bar, s, isTurnaroundBar, isMajorFillBar, comboIntensity);
  }
  return evaluateLoungeOrHypeStep(false, bar, s, isTurnaroundBar, isMajorFillBar, comboIntensity);
}

/**
 * Lounge (BPM 130, F Dorian) / Hype (BPM 134, G Dorian) 共通の
 * 「ズンドコ4つ打ち × オクターブスラップ・ファンク × 16bitチップリフ」評価器
 */
function evaluateLoungeOrHypeStep(
  isHype: boolean,
  bar: number,
  s: number,
  isTurnaroundBar: boolean,
  isMajorFillBar: boolean,
  comboIntensity: number
): StepSchedulePlan {
  const transpose = isHype ? 2 : 0; // Hypeは+2半音（Gドリアン）で一気に高揚感を上げる
  const harmony = LOUNGE_BARS[bar % LOUNGE_BARS.length];
  const root = harmony.root + transpose;

  // --- 1. 4つ打ちインダストリアルキック（「ズン・ドコ」の「ズン」） ---
  let kickVelocity = 0;
  if (s % 4 === 0) {
    kickVelocity = s === 0 ? 1.05 : 0.96;
  } else if (isTurnaroundBar && s === 14) {
    kickVelocity = 0.82; // 4小節目の裏キックピックアップ
  } else if (isHype && bar % 2 === 1 && s === 11) {
    kickVelocity = 0.75; // Hype時のシンコペーション・ダブルキック
  }

  // --- 2. ファンク・スネア＆ハンドクラップ ---
  let snareVelocity = 0;
  let snareGhost = false;
  if (s === 4 || s === 12) {
    snareVelocity = isHype ? 1.05 : 0.95;
  } else if (isMajorFillBar && s >= 13) {
    // 8小節・16小節末尾のタタタッ！スネアロールフィル
    snareVelocity = 0.65 + (s - 13) * 0.16;
    snareGhost = s === 13;
  } else if (s === 7 || s === 9 || (isTurnaroundBar && s === 15)) {
    // ファンク特有の16分ゴーストノート
    snareVelocity = 0.42;
    snareGhost = true;
  }

  // --- 3. 16分シンコペーション・ハイハット（ウラ拍オープンハットで「チッ・チー・チッ・チー」の疾走感） ---
  let hatVelocity = 0;
  let hatOpen = false;
  if (s % 4 === 2) {
    hatVelocity = isHype ? 0.92 : 0.82;
    hatOpen = true; // 8分ウラでオープンハイハット！ズンドコ感倍増
  } else if (s % 2 === 1) {
    hatVelocity = 0.48;
  } else if (s % 4 === 0) {
    hatVelocity = 0.35;
  }

  // --- 4. ゴリゴリの歪みFM/ノコギリ波スラップ・ファンクベース（「ズン・ドコ」の核！） ---
  // s=0,4,8,12 で低音ルート「ズン」、s=2,6,10,14 で1オクターブ上のスラップ「ドコッ！」＋16分シンコペーション
  let bass: BassStepEvent | undefined;
  if (s === 0 || s === 8) {
    bass = { midi: root, gateSteps: 1.5, accent: false, slapPop: false, velocity: 0.92 };
  } else if (s === 2 || s === 6 || s === 10) {
    // キック裏のオクターブスラップ（「ドコ！」）
    bass = { midi: root + 12, gateSteps: 1.4, accent: true, slapPop: true, velocity: 1.0 };
  } else if (s === 3 && bar % 2 === 0) {
    // 16分ゴーストプル
    bass = { midi: root + 10, gateSteps: 0.8, accent: false, slapPop: true, velocity: 0.72 };
  } else if (s === 4) {
    bass = { midi: root, gateSteps: 1.2, accent: false, slapPop: false, velocity: 0.84 };
  } else if (s === 7) {
    // 3拍目食いのファンキー・アプローチノート（短7度）
    bass = { midi: root + 10, gateSteps: 0.9, accent: true, slapPop: false, velocity: 0.86 };
  } else if (s === 11 && (isHype || bar % 2 === 1)) {
    bass = { midi: root + 7, gateSteps: 0.9, accent: false, slapPop: true, velocity: 0.8 };
  } else if (s >= 13 && isTurnaroundBar) {
    // ターンアラウンドのクロマチック・スラップ駆け上がり (Eb -> E -> F)
    const walkOffset = s === 13 ? 10 : s === 14 ? 11 : 12;
    bass = { midi: root + walkOffset, gateSteps: 0.95, accent: true, slapPop: s === 15, velocity: 0.95 };
  } else if (s === 14) {
    bass = { midi: root + 12, gateSteps: 1.3, accent: true, slapPop: true, velocity: 0.96 };
  } else if (s === 15) {
    bass = { midi: root + 10, gateSteps: 0.85, accent: false, slapPop: false, velocity: 0.75 };
  }

  // --- 5. ファンキー・チップブラス・カッティングコード ---
  let chord: ChordStepEvent | undefined;
  const shiftedChord = harmony.chordNotes.map((n) => n + transpose);
  if (s === 0 && bar >= 8) {
    // Bセクションは頭拍にも華やかなブラスヒット
    chord = { notes: shiftedChord, gateSteps: 2.2, style: 'funk_stab', velocity: 0.78 };
  } else if (s === 3 || s === 10) {
    // ファンク定石の16分ウラ・チャッ！カッティング
    chord = { notes: shiftedChord, gateSteps: 1.3, style: 'funk_stab', velocity: isHype ? 0.82 : 0.68 };
  } else if (isTurnaroundBar && s === 12) {
    chord = { notes: shiftedChord, gateSteps: 2.5, style: 'funk_stab', velocity: 0.85 };
  }

  // --- 6. 16bit パルス・チップチューン・メロディリフ ---
  let lead: LeadStepEvent | undefined;
  const riffSource = isHype && bar < 8 ? HYPE_RIFFS[bar % 4] : LOUNGE_RIFFS[bar];
  if (riffSource) {
    const found = riffSource.find((entry) => entry[0] === s);
    if (found) {
      const [, rawMidi, gateSteps, duty, rawSlide, vibrato] = found;
      lead = {
        midi: rawMidi + transpose,
        gateSteps,
        duty,
        velocity: isHype ? 0.92 : 0.84,
        slideFromMidi: rawSlide !== undefined ? rawSlide + transpose : undefined,
        vibrato,
        octaveDouble: isHype || bar >= 12 || comboIntensity >= 0.55,
      };
    }
  }

  // --- 7. コンボ連動ドーパミン・チップアルペジエーター ---
  const pool = harmony.arpPool;
  const arpIdxA = (s * 2 + (bar % 3)) % pool.length;
  const arpIdxB = (s * 2 + 1 + (bar % 3)) % pool.length;
  const octaveBoost = comboIntensity > 0.8 && s % 4 === 2 ? 12 : 0;

  return {
    kickVelocity,
    snareVelocity,
    snareGhost,
    hatVelocity,
    hatOpen,
    bass,
    lead,
    chord,
    arpPrimaryMidi: pool[arpIdxA] + transpose,
    arpSubMidi: pool[arpIdxB] + transpose + octaveBoost,
    baseArpFloor: isHype ? 0.38 : 0.0,
  };
}

/**
 * Shop (BPM 118) — 『Buckshot Roulette』の壁越しクラブ重低音＋お洒落なチップエレピコード
 */
function evaluateShopStep(
  bar: number,
  s: number,
  comboIntensity: number
): StepSchedulePlan {
  const harmony = SHOP_BARS[bar % SHOP_BARS.length];
  const root = harmony.root;

  // 重くタイトな4つ打ちサブキック
  const kickVelocity = s % 4 === 0 ? 0.92 : bar % 4 === 3 && s === 14 ? 0.68 : 0;
  // 控えめでタイトなリム／クラップ
  const snareVelocity = s === 4 || s === 12 ? 0.62 : s === 15 && bar % 2 === 1 ? 0.32 : 0;
  const snareGhost = s === 15;

  // フィルター越しにチリチリ鳴るクラブハイハット
  const hatOpen = s === 6 || s === 14;
  const hatVelocity = hatOpen ? 0.55 : s % 2 === 0 ? 0.32 : 0.2;

  // 深くうねるズンドコ・サブベース
  let bass: BassStepEvent | undefined;
  if (s === 0) {
    bass = { midi: root, gateSteps: 2.0, accent: false, slapPop: false, velocity: 0.9 };
  } else if (s === 2 || s === 6 || s === 10 || s === 14) {
    bass = {
      midi: s === 10 ? root + 7 : root + 12,
      gateSteps: 1.5,
      accent: true,
      slapPop: false,
      velocity: 0.88,
    };
  } else if (s === 8) {
    bass = { midi: root, gateSteps: 1.8, accent: false, slapPop: false, velocity: 0.85 };
  } else if (s === 15 && bar % 2 === 1) {
    bass = { midi: root + 10, gateSteps: 0.9, accent: true, slapPop: false, velocity: 0.78 };
  }

  // 浮遊感のあるお洒落なマイナー9thコードパッド＆シンコペーション
  let chord: ChordStepEvent | undefined;
  if (s === 0) {
    chord = { notes: harmony.chordNotes, gateSteps: 6.5, style: 'lounge_pad', velocity: 0.82 };
  } else if (s === 10) {
    chord = { notes: harmony.chordNotes, gateSteps: 4.5, style: 'lounge_pad', velocity: 0.68 };
  }

  // クールな深夜のカジノバー風チップベル・リック（奇数小節のみ空間を活かして鳴らす）
  let lead: LeadStepEvent | undefined;
  const lick = SHOP_LICKS[bar % 8];
  if (lick) {
    const found = lick.find((entry) => entry[0] === s);
    if (found) {
      const [, midi, gateSteps, duty, slideFromMidi, vibrato] = found;
      lead = {
        midi,
        gateSteps,
        duty,
        velocity: 0.72,
        slideFromMidi,
        vibrato,
        octaveDouble: false,
      };
    }
  }

  const pool = harmony.arpPool;
  return {
    kickVelocity,
    snareVelocity,
    snareGhost,
    hatVelocity,
    hatOpen,
    bass,
    lead,
    chord,
    arpPrimaryMidi: pool[s % pool.length],
    arpSubMidi: pool[(s + 2) % pool.length],
    baseArpFloor: comboIntensity > 0 ? 0.1 : 0.0,
  };
}

/**
 * Boss (BPM 140) — 攻撃的な303アシッド/インダストリアル・テクノ × 高速フリジアン・チップチューン
 */
function evaluateBossStep(
  bar: number,
  s: number,
  isTurnaroundBar: boolean,
  isMajorFillBar: boolean,
  comboIntensity: number
): StepSchedulePlan {
  const harmony = BOSS_BARS[bar % BOSS_BARS.length];
  const root = harmony.root;

  // 容赦ないインダストリアル4つ打ち＋終盤ダブルキック連打
  let kickVelocity = 0;
  if (s % 4 === 0) {
    kickVelocity = 1.1;
  } else if (isMajorFillBar && (s === 10 || s === 12 || s === 14)) {
    kickVelocity = 0.95;
  } else if (isTurnaroundBar && s === 14) {
    kickVelocity = 0.9;
  }

  // 鋭利なインダストリアル・スネア
  let snareVelocity = 0;
  let snareGhost = false;
  if (s === 4 || s === 12) {
    snareVelocity = 1.08;
  } else if (isMajorFillBar && s >= 12) {
    snareVelocity = 0.85 + (s - 12) * 0.08;
  } else if (s === 7 || s === 15) {
    snareVelocity = 0.5;
    snareGhost = true;
  }

  // 16分フルドライブ・ハイハット
  const hatOpen = s % 4 === 2;
  const hatVelocity = hatOpen ? 0.95 : 0.58;

  // 16分フル疾走アシッド・オクターブベース（ローリングズンドコ！）
  const isOffbeatOctave = s % 4 === 2;
  const isAcidAccent = isOffbeatOctave || s === 7 || s === 11 || s === 14;
  let bassMidi = root;
  if (isOffbeatOctave) {
    bassMidi = root + 12;
  } else if (s === 7 || s === 15) {
    bassMidi = root + 1; // フリジアンの不穏な短2度 (F -> Gb)!
  } else if (s === 11) {
    bassMidi = root + 7;
  } else if (s === 14 && isTurnaroundBar) {
    bassMidi = root + 11; // 導音 E -> F
  }

  const bass: BassStepEvent = {
    midi: bassMidi,
    gateSteps: isAcidAccent ? 1.15 : 0.85,
    accent: isAcidAccent,
    slapPop: isOffbeatOctave,
    velocity: isAcidAccent ? 1.02 : 0.84,
  };

  // 緊迫感のあるオーケストラヒット風ノコギリ波スタブ
  let chord: ChordStepEvent | undefined;
  if (s === 0 || (bar >= 8 && s === 6) || (isTurnaroundBar && s === 12)) {
    chord = {
      notes: harmony.chordNotes,
      gateSteps: s === 0 ? 2.0 : 1.5,
      style: 'boss_hit',
      velocity: 0.88,
    };
  }

  // 高速16bitボス・シュレッドリフ（後半8小節は1オクターブダブルでさらに激化！）
  let lead: LeadStepEvent | undefined;
  const riff = BOSS_RIFFS[bar % 4];
  const found = riff?.find((entry) => entry[0] === s);
  if (found) {
    const [, rawMidi, gateSteps, duty, slideFromMidi, vibrato] = found;
    const bossLift = bar >= 8 && s < 8 ? 12 : 0;
    lead = {
      midi: rawMidi + bossLift > 96 ? rawMidi : rawMidi + bossLift,
      gateSteps,
      duty,
      velocity: 0.94,
      slideFromMidi,
      vibrato,
      octaveDouble: bar >= 4 || comboIntensity >= 0.3,
    };
  }

  const pool = harmony.arpPool;
  return {
    kickVelocity,
    snareVelocity,
    snareGhost,
    hatVelocity,
    hatOpen,
    bass,
    lead,
    chord,
    arpPrimaryMidi: pool[(s * 2) % pool.length],
    arpSubMidi: pool[(s * 2 + 3) % pool.length],
    baseArpFloor: 0.28, // ボス戦は常時うっすら高速パルスアルペジオが疾走！
  };
}
