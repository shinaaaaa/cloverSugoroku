import {
  GAME_RULES_CONSTANTS,
  type ConsumableInstance,
  type DiceDefinition,
  type DiceInstance,
  type EngineStepResult,
  type GameDataRegistry,
  type GameState,
  type RoundModifier,
  type TileDefId,
  type TileInstance,
} from '../types/game';
import {
  createEngineContext,
  createFreshTileInstance,
  finalizeContextState,
  getRoundProgressionConfig,
  nextInstanceId,
  transitionPhase,
  type EngineContext,
} from './context';
import { runHook } from './hookRunner';
import { createSeededRng, hashSeedToUint32 } from './rng';

const DEFAULT_STARTING_COINS = 30;
const DEFAULT_STARTING_TICKETS = 3;

function createDefaultFallbackDie(): DiceDefinition {
  return {
    id: 'dice_fallback_d6',
    name: '基本ダイス',
    description: '1〜6の標準ダイス',
    rarity: 'common',
    shopTicketPrice: 3,
    sellCoinValue: 20,
    iconKey: 'dice',
    tags: [],
    defaultFaces: [1, 2, 3, 4, 5, 6].map((steps, faceIndex) => ({
      faceIndex,
      steps,
      faceType: 'normal',
    })),
  };
}

export function instantiateDie(
  instanceId: string,
  def: DiceDefinition,
): DiceInstance {
  return {
    instanceId,
    definitionId: def.id,
    faces: def.defaultFaces.map((f, idx) => ({
      ...f,
      faceIndex: idx,
    })),
  };
}

export function pickBossModifier(
  ctx: EngineContext,
  roundNumber: number,
): RoundModifier | undefined {
  const modifiers = Object.values(ctx.registry.roundModifiers);
  if (modifiers.length === 0) return undefined;
  const idx = (ctx.rng.nextInt(0, modifiers.length - 1) + roundNumber) % modifiers.length;
  return modifiers[idx];
}

/**
 * 新規ランの初期状態を生成し、`ON_RUN_START` を評価して返す。
 */
export function createInitialGameState(
  registry: GameDataRegistry,
  seed?: string,
): EngineStepResult {
  const effectiveSeed =
    seed && seed.trim().length > 0
      ? seed.trim()
      : `clover_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

  const initialRngState = hashSeedToUint32(effectiveSeed);
  const bootstrapRng = createSeededRng(initialRngState, 1.0);

  const allTileIds = Object.keys(registry.tiles);
  const startTileId: TileDefId =
    registry.initialBoardLayout[0] ??
    allTileIds.find((id) => registry.tiles[id]?.category === 'start') ??
    allTileIds[0] ??
    'tile_start_payday';
  const fallbackTileId: TileDefId =
    registry.initialBoardLayout[1] ??
    allTileIds.find((id) => !registry.tiles[id]?.isOverwriteProtected) ??
    startTileId;

  const boardTiles: TileInstance[] = [];
  for (let i = 0; i < GAME_RULES_CONSTANTS.BOARD_TILE_COUNT; i++) {
    const rawDefId =
      i === 0
        ? startTileId
        : registry.initialBoardLayout[i] ?? fallbackTileId;
    const resolvedDefId = registry.tiles[rawDefId] ? rawDefId : fallbackTileId;
    boardTiles.push(
      createFreshTileInstance(`tile_init_${i}`, resolvedDefId, i),
    );
  }

  const allDiceDefs = Object.values(registry.dice);
  const startingDiceIds =
    registry.initialDiceLoadout.length > 0
      ? registry.initialDiceLoadout.slice(
          0,
          GAME_RULES_CONSTANTS.MAX_EQUIPPED_DICE_LIMIT,
        )
      : allDiceDefs[0]
        ? [allDiceDefs[0].id]
        : [];

  const equippedDice: DiceInstance[] =
    startingDiceIds.length > 0
      ? startingDiceIds.map((defId, idx) => {
          const def =
            registry.dice[defId] ?? allDiceDefs[0] ?? createDefaultFallbackDie();
          return instantiateDie(`dice_init_${idx}`, def);
        })
      : [instantiateDie('dice_init_0', createDefaultFallbackDie())];

  const consumables: ConsumableInstance[] = registry.initialConsumables
    .filter((cid) => Boolean(registry.consumables[cid]))
    .slice(0, GAME_RULES_CONSTANTS.INITIAL_MAX_CONSUMABLE_SLOTS)
    .map((cid, idx) => ({
      instanceId: `cons_init_${idx}`,
      definitionId: cid,
    }));

  const round1Cfg = getRoundProgressionConfig(registry, 1);
  let activeMod: RoundModifier | undefined;
  if (round1Cfg.isBossRound) {
    const mods = Object.values(registry.roundModifiers);
    activeMod = bootstrapRng.pickOne(mods);
  }

  const baseState: GameState = {
    schemaVersion: 1,
    runId: `run_${bootstrapRng.nextInt(100000, 999999).toString(36)}`,
    seed: effectiveSeed,
    rngState: bootstrapRng.getState(),
    phase: 'ROUND_START',
    isEndlessMode: false,
    player: {
      positionIndex: 0,
      coins: DEFAULT_STARTING_COINS,
      tickets: DEFAULT_STARTING_TICKETS,
      interestRate: GAME_RULES_CONSTANTS.BASE_INTEREST_RATE,
      interestCap: GAME_RULES_CONSTANTS.BASE_INTEREST_CAP,
      baseLuck: 1.0,
      turnLuckBonus: 0,
      roundLuckBonus: 0,
      equippedDice,
      maxEquippedDice: GAME_RULES_CONSTANTS.MAX_EQUIPPED_DICE_LIMIT,
      relics: [],
      maxRelicSlots: GAME_RULES_CONSTANTS.INITIAL_MAX_RELIC_SLOTS,
      consumables,
      maxConsumableSlots: GAME_RULES_CONSTANTS.INITIAL_MAX_CONSUMABLE_SLOTS,
    },
    board: {
      tiles: boardTiles,
      totalLapsCompleted: 0,
      roundLapsCompleted: 0,
    },
    round: {
      roundNumber: round1Cfg.roundNumber,
      targetCoins: round1Cfg.targetCoins,
      rollsRemaining: round1Cfg.baseMaxRolls,
      maxRolls: round1Cfg.baseMaxRolls,
      turnNumberInRound: 0,
      turnMultiplier: 1.0,
      roundMultiplier: 1.0,
      temporaryDiceDefIds: [],
      activeModifier: activeMod,
      quotaWaived: false,
    },
    stats: {
      maxCoinsReached: DEFAULT_STARTING_COINS,
      totalCoinsEarned: 0,
      totalTicketsEarned: 0,
      totalRollsExecuted: 0,
      totalEarlyCashouts: 0,
      totalLapsCompleted: 0,
      highestSingleTurnCoins: 0,
      highestTurnMultiplier: 1.0,
      relicsTriggeredCount: 0,
    },
  };

  const ctx = createEngineContext(baseState, registry);
  runHook(ctx, 'ON_RUN_START', {});

  return {
    nextState: finalizeContextState(ctx),
    events: ctx.events,
  };
}

/**
 * ショップ退場後、次のラウンド（`roundNumber`）をセットアップして `ROUND_START` フェーズへ遷移する。
 * プレイヤーの盤面位置は前ラウンドからそのまま引き継ぐ。
 */
export function prepareNextRound(
  ctx: EngineContext,
  nextRoundNumber: number,
): void {
  const prevTarget = ctx.state.round.targetCoins;
  const cfg = getRoundProgressionConfig(ctx.registry, nextRoundNumber, prevTarget);
  const activeModifier = cfg.isBossRound
    ? pickBossModifier(ctx, nextRoundNumber)
    : undefined;

  const resetRelics = ctx.state.player.relics.map((r) => ({
    ...r,
    isDisabled: false,
    triggerCountThisTurn: 0,
    triggerCountThisRound: 0,
  }));

  const unlockedDice = ctx.state.player.equippedDice.map((d) => ({
    ...d,
    isLocked: false,
  }));

  ctx.state = {
    ...ctx.state,
    shop: undefined,
    rewardDraft: undefined,
    pendingChoice: undefined,
    player: {
      ...ctx.state.player,
      turnLuckBonus: 0,
      roundLuckBonus: 0,
      relics: resetRelics,
      equippedDice: unlockedDice,
    },
    board: {
      ...ctx.state.board,
      roundLapsCompleted: 0,
    },
    round: {
      roundNumber: nextRoundNumber,
      targetCoins: cfg.targetCoins,
      rollsRemaining: cfg.baseMaxRolls,
      maxRolls: cfg.baseMaxRolls,
      turnNumberInRound: 0,
      turnMultiplier: 1.0,
      roundMultiplier: 1.0,
      temporaryDiceDefIds: [],
      activeModifier,
      quotaWaived: false,
    },
  };

  nextInstanceId(ctx, 'rnd');
  transitionPhase(ctx, 'ROUND_START');
}
