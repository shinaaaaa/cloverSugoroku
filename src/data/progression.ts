import {
  GAME_RULES_CONSTANTS,
  type ConsumableDefId,
  type DiceDefId,
  type RoundProgressionConfig,
  type TileDefId,
} from '../types/game';

/** ラン開始時の初期所持コイン（0から開始） */
export const INITIAL_PLAYER_COINS = 0;

/** ラン開始時の初期所持クローバーチケット */
export const INITIAL_PLAYER_TICKETS = 2;

/** タイル破壊時などの戻し先（空き床） */
export const DEFAULT_BASIC_COIN_TILE_ID: TileDefId = 'tile_dusty_floor';

/** スタート兼PAYDAYマスの固定ID（index 0 専用） */
export const START_PAYDAY_TILE_ID: TileDefId = 'tile_start_payday';

/**
 * 標準ノルマ推移テーブル（Round 1〜8）
 * シナジーと盤面圧縮を組まなければ中盤以降で確実に破綻する急勾配設計。
 */
export const roundProgression: readonly RoundProgressionConfig[] = [
  {
    roundNumber: 1,
    targetCoins: 65,
    baseMaxRolls: GAME_RULES_CONSTANTS.BASE_ROLLS_PER_ROUND,
    clearRewardTickets: 1,
    isBossRound: false,
  },
  {
    roundNumber: 2,
    targetCoins: 220,
    baseMaxRolls: GAME_RULES_CONSTANTS.BASE_ROLLS_PER_ROUND,
    clearRewardTickets: 1,
    isBossRound: false,
  },
  {
    roundNumber: 3,
    targetCoins: 680,
    baseMaxRolls: GAME_RULES_CONSTANTS.BASE_ROLLS_PER_ROUND,
    clearRewardTickets: 2,
    isBossRound: true,
  },
  {
    roundNumber: 4,
    targetCoins: 2100,
    baseMaxRolls: GAME_RULES_CONSTANTS.BASE_ROLLS_PER_ROUND,
    clearRewardTickets: 1,
    isBossRound: false,
  },
  {
    roundNumber: 5,
    targetCoins: 6400,
    baseMaxRolls: GAME_RULES_CONSTANTS.BASE_ROLLS_PER_ROUND,
    clearRewardTickets: 1,
    isBossRound: false,
  },
  {
    roundNumber: 6,
    targetCoins: 20000,
    baseMaxRolls: GAME_RULES_CONSTANTS.BASE_ROLLS_PER_ROUND,
    clearRewardTickets: 2,
    isBossRound: true,
  },
  {
    roundNumber: 7,
    targetCoins: 62000,
    baseMaxRolls: GAME_RULES_CONSTANTS.BASE_ROLLS_PER_ROUND,
    clearRewardTickets: 1,
    isBossRound: false,
  },
  {
    roundNumber: 8,
    targetCoins: 190000,
    baseMaxRolls: GAME_RULES_CONSTANTS.BASE_ROLLS_PER_ROUND,
    clearRewardTickets: 3,
    isBossRound: true,
  },
] as const;

export function getRoundProgressionForRound(
  roundNumber: number,
): RoundProgressionConfig {
  const clamped = Math.max(1, Math.floor(roundNumber));
  const preset = roundProgression.find((cfg) => cfg.roundNumber === clamped);
  if (preset) {
    return preset;
  }

  let target = roundProgression[roundProgression.length - 1].targetCoins;
  for (let r = GAME_RULES_CONSTANTS.STANDARD_FINAL_ROUND + 1; r <= clamped; r++) {
    target = Math.round((target * 2.8) / 100) * 100;
  }

  const isEndlessBoss =
    (clamped - GAME_RULES_CONSTANTS.STANDARD_FINAL_ROUND) % 3 === 0;
  return {
    roundNumber: clamped,
    targetCoins: target,
    baseMaxRolls: GAME_RULES_CONSTANTS.BASE_ROLLS_PER_ROUND,
    clearRewardTickets: 2,
    isBossRound: isEndlessBoss,
  };
}

/**
 * 初期盤面（24マス）：空き床8マス＋純粋ハザード4マスを含み、無策ロールではジリ貧になる構成
 */
export const initialBoardLayout: readonly TileDefId[] = [
  'tile_start_payday',      // 0: スタート
  'tile_dusty_floor',       // 1: 空き床 (+4)
  'tile_coin_pouch',        // 2: 小銭 (+14)
  'tile_dusty_floor',       // 3: 空き床 (+4)
  'tile_chloe_kettle',      // 4: 電気ケトル
  'tile_tax_trap',          // 5: 徴税マス (純ダメージ)
  'tile_mult_altar',        // 6: 倍率印 (+0.5xのみ)
  'tile_lucky_seven_vault', // 7: 7番金庫
  'tile_dusty_floor',       // 8: 空き床 (+4)
  'tile_boost_coil',        // 9: 加速バネ (+3歩)
  'tile_mold_stain',        // 10: 湿気た床 (倍率半減)
  'tile_mini_slot',         // 11: スロット
  'tile_chloe_low_table',   // 12: クロエの座卓
  'tile_dusty_floor',       // 13: 空き床 (+4)
  'tile_clover_patch',      // 14: クローバー鉢
  'tile_chloe_boombox',     // 15: 古いラジカセ
  'tile_tax_trap',          // 16: 徴税マス (純ダメージ)
  'tile_dusty_floor',       // 17: 空き床 (+4)
  'tile_coin_pouch',        // 18: 小銭 (+14)
  'tile_dusty_floor',       // 19: 空き床 (+4)
  'tile_mold_stain',        // 20: 湿気た床 (倍率半減)
  'tile_dusty_floor',       // 21: 空き床 (+4)
  'tile_piggy_bank',        // 22: 豚の貯金箱
  'tile_dusty_floor',       // 23: 空き床 (+4)
] as const;

export const initialDiceLoadout: readonly DiceDefId[] = ['dice_standard'] as const;

export const initialConsumables: readonly ConsumableDefId[] = [
  'cons_clover_tea',
] as const;
