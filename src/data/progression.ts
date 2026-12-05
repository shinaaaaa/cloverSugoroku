import {
  GAME_RULES_CONSTANTS,
  type ConsumableDefId,
  type DiceDefId,
  type RoundProgressionConfig,
  type TileDefId,
} from '../types/game';

/** ラン開始時の初期所持コイン */
export const INITIAL_PLAYER_COINS = 30;

/** ラン開始時の初期所持クローバーチケット */
export const INITIAL_PLAYER_TICKETS = 3;

/** 基本コインマスのデフォルトID（タイル破壊時の戻し先等） */
export const DEFAULT_BASIC_COIN_TILE_ID: TileDefId = 'tile_coin_pouch';

/** スタート兼PAYDAYマスの固定ID（index 0 専用） */
export const START_PAYDAY_TILE_ID: TileDefId = 'tile_start_payday';

/**
 * 標準ノルマ推移テーブル（Round 1〜8）
 * GAME_RULES.md の仕様テーブルに完全準拠
 */
export const roundProgression: readonly RoundProgressionConfig[] = [
  {
    roundNumber: 1,
    targetCoins: 100,
    baseMaxRolls: GAME_RULES_CONSTANTS.BASE_ROLLS_PER_ROUND,
    clearRewardTickets: 3,
    isBossRound: false,
  },
  {
    roundNumber: 2,
    targetCoins: 240,
    baseMaxRolls: GAME_RULES_CONSTANTS.BASE_ROLLS_PER_ROUND,
    clearRewardTickets: 3,
    isBossRound: false,
  },
  {
    roundNumber: 3,
    targetCoins: 550,
    baseMaxRolls: GAME_RULES_CONSTANTS.BASE_ROLLS_PER_ROUND,
    clearRewardTickets: 5,
    isBossRound: true,
  },
  {
    roundNumber: 4,
    targetCoins: 1200,
    baseMaxRolls: GAME_RULES_CONSTANTS.BASE_ROLLS_PER_ROUND,
    clearRewardTickets: 3,
    isBossRound: false,
  },
  {
    roundNumber: 5,
    targetCoins: 2600,
    baseMaxRolls: GAME_RULES_CONSTANTS.BASE_ROLLS_PER_ROUND,
    clearRewardTickets: 3,
    isBossRound: false,
  },
  {
    roundNumber: 6,
    targetCoins: 5800,
    baseMaxRolls: GAME_RULES_CONSTANTS.BASE_ROLLS_PER_ROUND,
    clearRewardTickets: 5,
    isBossRound: true,
  },
  {
    roundNumber: 7,
    targetCoins: 12500,
    baseMaxRolls: GAME_RULES_CONSTANTS.BASE_ROLLS_PER_ROUND,
    clearRewardTickets: 3,
    isBossRound: false,
  },
  {
    roundNumber: 8,
    targetCoins: 28000,
    baseMaxRolls: GAME_RULES_CONSTANTS.BASE_ROLLS_PER_ROUND,
    clearRewardTickets: 6,
    isBossRound: true,
  },
] as const;

/**
 * 任意のラウンド番号（第9ラウンド以降のエンドレスモード含む）の進行設定を算出するヘルパー
 * Round 9以降は前ラウンド目標 × 2.4（百単位丸め）、3ラウンド周期でボス発生
 */
export function getRoundProgressionForRound(roundNumber: number): RoundProgressionConfig {
  const clamped = Math.max(1, Math.floor(roundNumber));
  const preset = roundProgression.find((cfg) => cfg.roundNumber === clamped);
  if (preset) {
    return preset;
  }

  let target = roundProgression[roundProgression.length - 1].targetCoins;
  for (let r = GAME_RULES_CONSTANTS.STANDARD_FINAL_ROUND + 1; r <= clamped; r++) {
    target = Math.round((target * 2.4) / 100) * 100;
  }

  const isEndlessBoss = (clamped - GAME_RULES_CONSTANTS.STANDARD_FINAL_ROUND) % 3 === 0;
  return {
    roundNumber: clamped,
    targetCoins: target,
    baseMaxRolls: GAME_RULES_CONSTANTS.BASE_ROLLS_PER_ROUND,
    clearRewardTickets: 5,
    isBossRound: isEndlessBoss,
  };
}

/**
 * 新規ラン開始時の初期盤面レイアウト（長さ24固定）
 * - index 0: スタート兼PAYDAYマス（上書き保護）
 * - index 7: ラッキーセブン金庫（7番配置シナジー）
 * - index 21: 加速コイル（+3歩加速で index 0 ぴったり停止＝PERFECT PAYDAY が狙える導線！）
 * - 基本コインマス（tile_coin_pouch）を適度に散りばめ、ドラフトやショップでの上書き育成余地を確保
 */
export const initialBoardLayout: readonly TileDefId[] = [
  'tile_start_payday',      // 0: スタート / PAYDAY（固定保護）
  'tile_coin_pouch',        // 1: 小銭ポーチ
  'tile_clover_patch',      // 2: 四つ葉の群生地
  'tile_toll_gate',         // 3: ネオン通行ゲート（通過発動）
  'tile_chloe_kettle',      // 4: 電気ケトル（クローバー茶補充）
  'tile_mult_altar',        // 5: 倍率の祭壇
  'tile_piggy_bank',        // 6: 成長豚の貯金箱（通過蓄積）
  'tile_lucky_seven_vault', // 7: ラッキーセブン金庫（7番特等席！）
  'tile_tax_trap',          // 8: 徴税トラップ（軽いハザード①）
  'tile_boost_coil',        // 9: 加速コイル（+3歩ブースト）
  'tile_coin_pouch',        // 10: 小銭ポーチ
  'tile_mini_slot',         // 11: ミニスロット
  'tile_chloe_low_table',   // 12: クロエの座卓（成長＋倍率）
  'tile_shady_dealer',      // 13: 怪しいディーラー（3択イベント）
  'tile_clover_patch',      // 14: 四つ葉の群生地
  'tile_chloe_boombox',     // 15: 古いラジカセ（通過グルーヴ強化）
  'tile_coin_pouch',        // 16: 小銭ポーチ
  'tile_mult_altar',        // 17: 倍率の祭壇
  'tile_tax_trap',          // 18: 徴税トラップ（軽いハザード②）
  'tile_dice_forge_anvil',  // 19: 鍛冶屋の金床
  'tile_coin_pouch',        // 20: 小銭ポーチ
  'tile_boost_coil',        // 21: 加速コイル（+3歩でスタートぴったり停止！）
  'tile_piggy_bank',        // 22: 成長豚の貯金箱
  'tile_gold_bullion',      // 23: 金塊の山
] as const;

/** 新規ラン開始時の初期装備ダイス（基本1D6が1個） */
export const initialDiceLoadout: readonly DiceDefId[] = ['dice_standard'] as const;

/** 新規ラン開始時の初期消費アイテム（ぬるめのクローバー茶＋重心操作ダイス） */
export const initialConsumables: readonly ConsumableDefId[] = [
  'cons_clover_tea',
  'cons_loaded_dice',
] as const;
