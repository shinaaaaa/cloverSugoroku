import {
  GAME_RULES_CONSTANTS,
  type DiceFace,
  type GameDataRegistry,
  type GameHookType,
  type GamePhase,
  type GameState,
  type HookPayloadMap,
  type IndividualDieRoll,
  type PresentationEvent,
  type RollComboType,
  type RollResult,
  type RoundProgressionConfig,
  type SeededRngView,
  type TileDefId,
  type TileInstance,
  type TileInstanceId,
} from '../types/game';
import { createSeededRng, type SeededRngController } from './rng';

/** ロール中のみ保持される一時集計ワーク状態 */
export interface ActiveRollContext {
  individualRolls: IndividualDieRoll[];
  rawTotalSteps: number;
  signedSteps: number;
  combos: RollComboType[];
  /** 一時ダイスの定義引き当て用（ダイスID -> 面一覧） */
  diceFacesByInstanceId: Record<string, readonly DiceFace[]>;
}

/** 移動ループ中のみ保持される一時ワーク状態 */
export interface ActiveMovementContext {
  totalSteps: number;
  direction: 1 | -1;
  abortedByWarp: boolean;
}

/** フック評価スタックフレーム（`RETRIGGER_RELIC` 用） */
export interface ActiveHookFrame<H extends GameHookType = GameHookType> {
  readonly hook: H;
  readonly payload: HookPayloadMap[H];
}

/**
 * 1回の `dispatch` / `createInitialState` 実行中のみ利用されるエンジン実行コンテキスト。
 * `ctx.state` は常に新しいイミュータブル参照に差し替えられ、シリアライズ可能に保たれる。
 */
export interface EngineContext {
  state: GameState;
  readonly events: PresentationEvent[];
  readonly registry: GameDataRegistry;
  readonly rng: SeededRngController;
  coinsGainedThisTurn: number;
  currentTileInstanceId?: TileInstanceId;
  currentTileTriggerReason?: 'pass' | 'land' | 'retrigger' | 'adjacent';
  activeRoll?: ActiveRollContext;
  activeMovement?: ActiveMovementContext;
  readonly hookStack: ActiveHookFrame[];
  idSeq: number;
}

/** 標準ノルマ推移フォールバックテーブル（GAME_RULES.md 準拠） */
const DEFAULT_ROUND_PROGRESSION: readonly RoundProgressionConfig[] = [
  { roundNumber: 1, targetCoins: 65, baseMaxRolls: 5, clearRewardTickets: 1, isBossRound: false },
  { roundNumber: 2, targetCoins: 220, baseMaxRolls: 5, clearRewardTickets: 1, isBossRound: false },
  { roundNumber: 3, targetCoins: 680, baseMaxRolls: 5, clearRewardTickets: 2, isBossRound: true },
  { roundNumber: 4, targetCoins: 2100, baseMaxRolls: 5, clearRewardTickets: 1, isBossRound: false },
  { roundNumber: 5, targetCoins: 6400, baseMaxRolls: 5, clearRewardTickets: 1, isBossRound: false },
  { roundNumber: 6, targetCoins: 20000, baseMaxRolls: 5, clearRewardTickets: 2, isBossRound: true },
  { roundNumber: 7, targetCoins: 62000, baseMaxRolls: 5, clearRewardTickets: 1, isBossRound: false },
  { roundNumber: 8, targetCoins: 190000, baseMaxRolls: 5, clearRewardTickets: 3, isBossRound: true },
];

/** 浮動小数点誤差を丸めるヘルパー */
export function roundFloat(value: number): number {
  return Math.round(value * 10000) / 10000;
}

/** プレイヤーの現在実効Luckを算出する */
export function getEffectivePlayerLuck(state: Readonly<GameState>): number {
  const { baseLuck, turnLuckBonus, roundLuckBonus } = state.player;
  return Math.max(0, roundFloat(baseLuck + turnLuckBonus + roundLuckBonus));
}

/** EngineContext を生成する */
export function createEngineContext(
  state: GameState,
  registry: GameDataRegistry
): EngineContext {
  const ctx: EngineContext = {
    state,
    events: [],
    registry,
    rng: createSeededRng(state.rngState, () => getEffectivePlayerLuck(ctx.state)),
    coinsGainedThisTurn: 0,
    hookStack: [],
    idSeq: 0,
  };
  return ctx;
}

/** Hook / Consumable へ渡す読み取り専用 RNG ビュー */
export function getRngView(ctx: EngineContext): SeededRngView {
  return {
    nextFloat: () => ctx.rng.nextFloat(),
    nextInt: (min, max) => ctx.rng.nextInt(min, max),
    rollChance: (baseProb, luckMult) => ctx.rng.rollChance(baseProb, luckMult),
    pickOne: (items) => ctx.rng.pickOne(items),
  };
}

/** 終了時に `rngState` を `GameState` へ同期する */
export function finalizeContextState(ctx: EngineContext): GameState {
  const latestRngState = ctx.rng.getState();
  if (ctx.state.rngState !== latestRngState) {
    ctx.state = {
      ...ctx.state,
      rngState: latestRngState,
    };
  }
  return ctx.state;
}

/** 既存ステート内の全インスタンスIDと衝突しない決定論的IDを発行する */
export function nextInstanceId(ctx: EngineContext, prefix: string): string {
  const existingIds = new Set<string>();
  for (const t of ctx.state.board.tiles) existingIds.add(t.instanceId);
  for (const r of ctx.state.player.relics) existingIds.add(r.instanceId);
  for (const d of ctx.state.player.equippedDice) existingIds.add(d.instanceId);
  for (const c of ctx.state.player.consumables) existingIds.add(c.instanceId);
  if (ctx.state.shop) {
    for (const o of ctx.state.shop.offers) existingIds.add(o.offerId);
  }

  while (true) {
    ctx.idSeq += 1;
    const token = ctx.rng.nextInt(0x10000, 0xfffff).toString(36);
    const candidate = `${prefix}_r${ctx.state.round.roundNumber}t${ctx.state.round.turnNumberInRound}_${ctx.idSeq}_${token}`;
    if (!existingIds.has(candidate)) {
      return candidate;
    }
  }
}

/** フェーズ遷移と `PHASE_CHANGED` イベント発行を行う */
export function transitionPhase(ctx: EngineContext, nextPhase: GamePhase): void {
  const prevPhase = ctx.state.phase;
  if (prevPhase === nextPhase) {
    return;
  }
  ctx.state = {
    ...ctx.state,
    phase: nextPhase,
  };
  ctx.events.push({
    type: 'PHASE_CHANGED',
    from: prevPhase,
    to: nextPhase,
  });
}

/** ActiveRollContext から不変の RollResult スナップショットを生成する */
export function buildRollResultFromActive(active: ActiveRollContext): RollResult {
  const direction: 1 | -1 = active.signedSteps < 0 ? -1 : 1;
  const finalTotalSteps = Math.abs(active.signedSteps);
  return {
    individualRolls: active.individualRolls.map((r) => ({
      ...r,
      face: { ...r.face },
    })),
    rawTotalSteps: active.rawTotalSteps,
    finalTotalSteps,
    combos: [...active.combos],
    direction,
  };
}

/** 新しい初期状態の TileInstance を生成する */
export function createFreshTileInstance(
  instanceId: TileInstanceId,
  definitionId: TileDefId,
  index: number
): TileInstance {
  return {
    instanceId,
    definitionId,
    index,
    level: 1,
    permanentBonusCoins: 0,
    permanentBonusMult: 0,
    charges: 0,
    passCount: 0,
    landCount: 0,
    modifiers: [],
    state: {},
  };
}

/** 破壊時などのフォールバック基本コインマス定義IDを取得する */
export function getFallbackBasicCoinTileDefId(registry: GameDataRegistry): TileDefId {
  const layoutSlot1 = registry.initialBoardLayout[1];
  if (
    layoutSlot1 &&
    registry.tiles[layoutSlot1] &&
    !registry.tiles[layoutSlot1].isOverwriteProtected
  ) {
    return layoutSlot1;
  }

  const allTileDefs = Object.values(registry.tiles);
  const coinTile = allTileDefs.find(
    (t) => t.category === 'coin' && !t.isOverwriteProtected
  );
  if (coinTile) {
    return coinTile.id;
  }

  const anyUnprotected = allTileDefs.find((t) => !t.isOverwriteProtected);
  if (anyUnprotected) {
    return anyUnprotected.id;
  }

  return registry.initialBoardLayout[0] ?? allTileDefs[0]?.id ?? 'basic_coin';
}

/**
 * 指定ラウンドの設定を返す。
 * 9R以降で `registry.roundProgression` に未定義の場合は前ラウンド目標 × 2.4（百単位丸め）で自動計算する。
 */
export function getRoundProgressionConfig(
  registry: GameDataRegistry,
  roundNumber: number,
  previousTargetCoins?: number
): RoundProgressionConfig {
  const explicit = registry.roundProgression.find(
    (cfg) => cfg.roundNumber === roundNumber
  );
  if (explicit) {
    return explicit;
  }

  const fallback = DEFAULT_ROUND_PROGRESSION.find(
    (cfg) => cfg.roundNumber === roundNumber
  );
  if (fallback) {
    return fallback;
  }

  // Endless mode (Round 9+)
  let basePrev = previousTargetCoins;
  if (basePrev === undefined || basePrev <= 0) {
    // Round 8 を基準に段階計算
    const r8 =
      registry.roundProgression.find(
        (cfg) => cfg.roundNumber === GAME_RULES_CONSTANTS.STANDARD_FINAL_ROUND
      )?.targetCoins ?? 28000;
    let cur = r8;
    for (
      let r = GAME_RULES_CONSTANTS.STANDARD_FINAL_ROUND + 1;
      r < roundNumber;
      r++
    ) {
      cur = Math.max(100, Math.round((cur * 2.4) / 100) * 100);
    }
    basePrev = cur;
  }

  const endlessTarget = Math.max(100, Math.round((basePrev * 2.4) / 100) * 100);
  const isBossRound =
    GAME_RULES_CONSTANTS.BOSS_ROUND_NUMBERS.includes(roundNumber) ||
    (roundNumber > GAME_RULES_CONSTANTS.STANDARD_FINAL_ROUND &&
      roundNumber % 3 === 0);

  return {
    roundNumber,
    targetCoins: endlessTarget,
    baseMaxRolls: GAME_RULES_CONSTANTS.BASE_ROLLS_PER_ROUND,
    clearRewardTickets: 5,
    isBossRound,
  };
}
