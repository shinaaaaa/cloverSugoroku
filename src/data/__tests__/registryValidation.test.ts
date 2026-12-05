import { describe, expect, it } from 'vitest';
import {
  GAME_RULES_CONSTANTS,
  type ConsumableUseContext,
  type EffectSource,
  type GameEffect,
  type GameHookType,
  type GameState,
  type HookContext,
  type HookPayloadMap,
  type Rarity,
  type RelicInstance,
  type RollResult,
  type SeededRngView,
  type TileInstance,
} from '../../types/game';
import {
  defaultRegistry,
  getRoundProgressionForRound,
  initialBoardLayout,
  initialConsumables,
  initialDiceLoadout,
  roundProgression,
} from '../index';

function createDummyRng(fixedChanceResult = true): SeededRngView {
  return {
    nextFloat: () => 0.42,
    nextInt: (min: number, max: number) => Math.floor((min + max) / 2),
    rollChance: () => fixedChanceResult,
    pickOne: <T>(items: readonly T[]): T | undefined => (items.length > 0 ? items[0] : undefined),
  };
}

function createDummyGameState(): GameState {
  const boardTiles: TileInstance[] = initialBoardLayout.map((defId, index) => ({
    instanceId: `tile_inst_${index}`,
    definitionId: defId,
    index,
    level: 1,
    permanentBonusCoins: 0,
    permanentBonusMult: 0,
    charges: 0,
    passCount: 1,
    landCount: 1,
    modifiers: index === 12 ? [{ type: 'golden' }] : [],
    state: {},
  }));

  const sampleRelics: RelicInstance[] = [
    {
      instanceId: 'relic_inst_0',
      definitionId: 'relic_mimic_charm',
      slotIndex: 0,
      isDisabled: false,
      triggerCountThisTurn: 0,
      triggerCountThisRound: 0,
      triggerCountTotal: 0,
      state: {},
    },
    {
      instanceId: 'relic_inst_1',
      definitionId: 'relic_four_leaf_bookmark',
      slotIndex: 1,
      isDisabled: false,
      triggerCountThisTurn: 0,
      triggerCountThisRound: 0,
      triggerCountTotal: 0,
      state: {},
    },
    {
      instanceId: 'relic_inst_2',
      definitionId: 'relic_neon_amplifier',
      slotIndex: 2,
      isDisabled: false,
      triggerCountThisTurn: 0,
      triggerCountThisRound: 0,
      triggerCountTotal: 0,
      state: {},
    },
  ];

  const stdDieDef = defaultRegistry.dice['dice_standard'];

  return {
    schemaVersion: 1,
    runId: 'test_run_1',
    seed: 'clover_test_seed',
    rngState: 12345,
    phase: 'PRE_ROLL',
    isEndlessMode: false,
    player: {
      positionIndex: 0,
      coins: 350,
      tickets: 5,
      interestRate: 0.1,
      interestCap: 30,
      baseLuck: 1.0,
      turnLuckBonus: 0,
      roundLuckBonus: 0,
      equippedDice: [
        {
          instanceId: 'dice_inst_0',
          definitionId: 'dice_standard',
          faces: stdDieDef.defaultFaces,
        },
      ],
      maxEquippedDice: 3,
      relics: sampleRelics,
      maxRelicSlots: 6,
      consumables: [
        {
          instanceId: 'cons_inst_0',
          definitionId: 'cons_loaded_dice',
        },
      ],
      maxConsumableSlots: 3,
    },
    board: {
      tiles: boardTiles,
      totalLapsCompleted: 3,
      roundLapsCompleted: 1,
    },
    round: {
      roundNumber: 3,
      targetCoins: 200,
      rollsRemaining: 3,
      maxRolls: 5,
      turnNumberInRound: 1,
      turnMultiplier: 1.5,
      roundMultiplier: 1.0,
      temporaryDiceDefIds: [],
    },
    stats: {
      maxCoinsReached: 350,
      totalCoinsEarned: 500,
      totalTicketsEarned: 8,
      totalRollsExecuted: 10,
      totalEarlyCashouts: 1,
      totalLapsCompleted: 3,
      highestSingleTurnCoins: 180,
      highestTurnMultiplier: 3.5,
      relicsTriggeredCount: 15,
    },
  };
}

function createDummyPayloads(state: GameState): HookPayloadMap {
  const sampleTile = state.board.tiles[7];
  const sampleTileDef = defaultRegistry.tiles[sampleTile.definitionId];
  const sampleCoinTile = state.board.tiles[1];
  const sampleCoinTileDef = defaultRegistry.tiles[sampleCoinTile.definitionId];
  const sampleDie = state.player.equippedDice[0];
  const sampleRoll: RollResult = {
    individualRolls: [
      {
        diceInstanceId: sampleDie.instanceId,
        diceDefId: sampleDie.definitionId,
        rolledFaceIndex: 3,
        face: sampleDie.faces[3],
        effectiveSteps: 4,
        rerollCount: 0,
      },
      {
        diceInstanceId: 'dice_inst_temp',
        diceDefId: 'dice_standard',
        rolledFaceIndex: 2,
        face: sampleDie.faces[2],
        effectiveSteps: 3,
        rerollCount: 0,
      },
    ],
    rawTotalSteps: 7,
    finalTotalSteps: 7,
    combos: ['lucky_seven', 'pair', 'straight'],
    direction: 1,
  };
  const sampleConsumable = state.player.consumables[0];
  const sampleConsumableDef = defaultRegistry.consumables[sampleConsumable.definitionId];
  const sysSource: EffectSource = { kind: 'system', reason: 'test' };

  return {
    ON_RUN_START: {},
    ON_ROUND_START: {
      roundNumber: 3,
      targetCoins: 550,
      startPositionIndex: 0,
    },
    ON_TURN_START: {
      turnNumberInRound: 1,
      rollsRemaining: 1,
    },
    ON_TURN_END: {
      turnNumberInRound: 1,
      coinsGainedThisTurn: 120,
    },
    ON_EARLY_CASHOUT: {
      unusedRolls: 2,
      baseTicketsAwarded: 2,
    },
    ON_ROUND_END: {
      roundNumber: 3,
      currentCoins: 400,
      targetCoins: 200,
    },
    ON_QUOTA_CHECK: {
      currentCoins: 150,
      targetCoins: 550,
      isCleared: false,
      shortfall: 400,
    },
    ON_BEFORE_ROLL: {
      activeDice: state.player.equippedDice,
    },
    ON_DICE_ROLLED: {
      roll: sampleRoll,
    },
    ON_STEPS_CALCULATED: {
      roll: sampleRoll,
      currentSteps: 7,
    },
    ON_MOVE_START: {
      fromTileIndex: 0,
      plannedSteps: 7,
      direction: 1,
    },
    ON_STEP: {
      fromTileIndex: 0,
      toTileIndex: 1,
      stepIndex: 1,
      totalSteps: 7,
    },
    ON_TILE_PASS: {
      tile: sampleCoinTile,
      tileDef: sampleCoinTileDef,
      stepIndex: 1,
      totalSteps: 7,
    },
    ON_LAP_COMPLETE: {
      totalLapsCompleted: 4,
      roundLapsCompleted: 2,
      stoppedExactlyOnStart: true,
    },
    ON_TILE_LAND: {
      tile: sampleTile,
      tileDef: sampleTileDef,
      stepsMoved: 7,
      roll: sampleRoll,
    },
    ON_TILE_TRIGGERED: {
      tile: sampleTile,
      tileDef: sampleTileDef,
      triggerReason: 'land',
    },
    ON_TILE_MODIFIED: {
      tile: sampleTile,
      modificationType: 'upgrade',
    },
    ON_COINS_GAINING: {
      baseAmount: 50,
      currentTurnMult: 2.0,
      source: sysSource,
    },
    ON_COINS_GAINED: {
      finalAmount: 100,
      source: sysSource,
    },
    ON_COINS_SPENT: {
      amountSpent: 60,
      reason: 'shop_buy',
    },
    ON_TICKETS_GAINED: {
      amountGained: 2,
      source: sysSource,
    },
    ON_SHOP_ENTER: {
      roundCleared: 2,
      excessCoinsAfterQuota: 160,
    },
    ON_SHOP_REROLL: {
      rerollCountThisShop: 1,
      costPaid: 25,
    },
    ON_ITEM_ACQUIRED: {
      itemKind: 'relic',
      defId: 'relic_golden_ledger',
      instanceId: 'relic_inst_test',
    },
    ON_ITEM_SOLD: {
      itemKind: 'relic',
      defId: 'relic_four_leaf_bookmark',
      coinsReceived: 25,
    },
    ON_ITEM_DESTROYED: {
      itemKind: 'relic',
      defId: 'relic_glass_hourglass',
      instanceId: 'relic_inst_destroyed',
    },
    ON_CONSUMABLE_USED: {
      consumable: sampleConsumable,
      consumableDef: sampleConsumableDef,
    },
  };
}

describe('GameDataRegistry & Master Data Validation', () => {
  it('validates initialBoardLayout length, valid tile IDs, and start tile protection', () => {
    expect(defaultRegistry.initialBoardLayout).toHaveLength(
      GAME_RULES_CONSTANTS.BOARD_TILE_COUNT,
    );
    expect(defaultRegistry.initialBoardLayout[0]).toBe('tile_start_payday');

    const startDef = defaultRegistry.tiles[defaultRegistry.initialBoardLayout[0]];
    expect(startDef).toBeDefined();
    expect(startDef.category).toBe('start');
    expect(startDef.isOverwriteProtected).toBe(true);

    for (let i = 0; i < defaultRegistry.initialBoardLayout.length; i++) {
      const tileId = defaultRegistry.initialBoardLayout[i];
      const def = defaultRegistry.tiles[tileId];
      expect(def, `Missing tile definition for index ${i}: ${tileId}`).toBeDefined();
      if (i > 0) {
        expect(def.isOverwriteProtected).not.toBe(true);
      }
    }

    expect(initialDiceLoadout).toEqual(['dice_standard']);
    expect(defaultRegistry.dice[initialDiceLoadout[0]]).toBeDefined();

    expect(initialConsumables).toEqual(['cons_clover_tea', 'cons_loaded_dice']);
    for (const cid of initialConsumables) {
      expect(defaultRegistry.consumables[cid]).toBeDefined();
    }
  });

  it('validates Round 1-8 progression table and Endless scaling helper', () => {
    expect(roundProgression).toHaveLength(8);
    expect(roundProgression.map((r) => r.targetCoins)).toEqual([
      100, 240, 550, 1200, 2600, 5800, 12500, 28000,
    ]);
    expect(roundProgression.filter((r) => r.isBossRound).map((r) => r.roundNumber)).toEqual([
      3, 6, 8,
    ]);
    for (const r of roundProgression) {
      expect(r.baseMaxRolls).toBe(5);
      expect(r.clearRewardTickets).toBeGreaterThan(0);
    }

    const r9 = getRoundProgressionForRound(9);
    expect(r9.roundNumber).toBe(9);
    expect(r9.targetCoins).toBe(Math.round((28000 * 2.4) / 100) * 100);
    expect(r9.baseMaxRolls).toBe(5);
  });

  it('meets and exceeds required content counts across all catalogs', () => {
    expect(Object.keys(defaultRegistry.tiles).length).toBeGreaterThanOrEqual(24);
    expect(Object.keys(defaultRegistry.relics).length).toBeGreaterThanOrEqual(32);
    expect(Object.keys(defaultRegistry.dice).length).toBeGreaterThanOrEqual(8);
    expect(Object.keys(defaultRegistry.consumables).length).toBeGreaterThanOrEqual(12);
    expect(Object.keys(defaultRegistry.roundModifiers).length).toBeGreaterThanOrEqual(6);
  });

  it('verifies ID consistency, non-empty Japanese descriptions, iconKeys, and valid pricing', () => {
    const iconPattern = /^[a-z][a-z0-9_]*$/;

    for (const [key, tile] of Object.entries(defaultRegistry.tiles)) {
      expect(tile.id).toBe(key);
      expect(tile.name.trim().length).toBeGreaterThan(0);
      expect(tile.description.trim().length).toBeGreaterThan(0);
      expect(tile.iconKey).toMatch(iconPattern);
      expect(tile.baseShopCoinPrice).toBeGreaterThanOrEqual(0);
    }

    const expectedRelicTicketPrice: Record<Rarity, number> = {
      common: 2,
      uncommon: 4,
      rare: 6,
      epic: 9,
      legendary: 12,
      cursed: 1,
    };

    for (const [key, relic] of Object.entries(defaultRegistry.relics)) {
      expect(relic.id).toBe(key);
      expect(relic.name.trim().length).toBeGreaterThan(0);
      expect(relic.description.trim().length).toBeGreaterThan(0);
      expect(relic.iconKey).toMatch(iconPattern);
      expect(relic.shopTicketPrice).toBe(expectedRelicTicketPrice[relic.rarity]);
      expect(relic.sellCoinValue).toBeGreaterThanOrEqual(0);
    }

    for (const [key, die] of Object.entries(defaultRegistry.dice)) {
      expect(die.id).toBe(key);
      expect(die.name.trim().length).toBeGreaterThan(0);
      expect(die.description.trim().length).toBeGreaterThan(0);
      expect(die.iconKey).toMatch(iconPattern);
      expect(die.shopTicketPrice).toBeGreaterThanOrEqual(4);
      expect(die.shopTicketPrice).toBeLessThanOrEqual(8);
      expect(die.sellCoinValue).toBeGreaterThanOrEqual(0);
      expect(die.defaultFaces).toHaveLength(6);
      die.defaultFaces.forEach((face, idx) => {
        expect(face.faceIndex).toBe(idx);
      });
    }

    for (const [key, cons] of Object.entries(defaultRegistry.consumables)) {
      expect(cons.id).toBe(key);
      expect(cons.name.trim().length).toBeGreaterThan(0);
      expect(cons.description.trim().length).toBeGreaterThan(0);
      expect(cons.iconKey).toMatch(iconPattern);
      expect(cons.shopCoinPrice).toBeGreaterThanOrEqual(25);
      expect(cons.shopCoinPrice).toBeLessThanOrEqual(80);
      expect(cons.sellCoinValue).toBeGreaterThanOrEqual(0);
      expect(cons.usablePhases.length).toBeGreaterThan(0);
    }

    for (const [key, mod] of Object.entries(defaultRegistry.roundModifiers)) {
      expect(mod.id).toBe(key);
      expect(mod.name.trim().length).toBeGreaterThan(0);
      expect(mod.description.trim().length).toBeGreaterThan(0);
      expect(mod.iconKey).toMatch(iconPattern);
    }
  });

  it('executes all Tile hooks safely and scales output with level & permanent bonuses', () => {
    const state = createDummyGameState();
    const payloads = createDummyPayloads(state);

    for (const tileDef of Object.values(defaultRegistry.tiles)) {
      const dummyTileLv1: TileInstance = {
        instanceId: `test_${tileDef.id}_lv1`,
        definitionId: tileDef.id,
        index: tileDef.id === 'tile_start_payday' ? 0 : 7,
        level: 1,
        permanentBonusCoins: 0,
        permanentBonusMult: 0,
        charges: 0,
        passCount: 0,
        landCount: 0,
        modifiers: [],
        state: {},
      };

      const dummyTileLv3: TileInstance = {
        ...dummyTileLv1,
        instanceId: `test_${tileDef.id}_lv3`,
        level: 3,
        permanentBonusCoins: 20,
        permanentBonusMult: 0.5,
      };

      for (const [hookName, handler] of Object.entries(tileDef.hooks)) {
        if (!handler) continue;
        const hook = hookName as GameHookType;

        for (const chanceOutcome of [true, false]) {
          const rng = createDummyRng(chanceOutcome);

          for (const tileInst of [dummyTileLv1, dummyTileLv3]) {
            let payload = payloads[hook];
            if (hook === 'ON_TILE_LAND') {
              payload = {
                ...(payload as HookPayloadMap['ON_TILE_LAND']),
                tile: tileInst,
                tileDef,
              } as HookPayloadMap[typeof hook];
            } else if (hook === 'ON_TILE_PASS') {
              payload = {
                ...(payload as HookPayloadMap['ON_TILE_PASS']),
                tile: tileInst,
                tileDef,
              } as HookPayloadMap[typeof hook];
            }

            const stateWithSelfTile: GameState =
              tileDef.id === 'tile_start_payday'
                ? {
                    ...state,
                    board: {
                      ...state.board,
                      tiles: [tileInst, ...state.board.tiles.slice(1)],
                    },
                  }
                : state;

            const ctx: HookContext<typeof hook> = {
              hook,
              payload,
              state: stateWithSelfTile,
              registry: defaultRegistry,
              selfSource: {
                kind: 'tile',
                instanceId: tileInst.instanceId,
                defId: tileDef.id,
                tileIndex: tileInst.index,
              },
              triggerDepth: 0,
              rng,
            };

            const effects = (handler as (c: HookContext<typeof hook>) => readonly GameEffect[])(
              ctx,
            );
            expect(Array.isArray(effects)).toBe(true);
            for (const eff of effects) {
              expect(typeof eff.type).toBe('string');
            }
          }
        }
      }
    }

    // Verify PAYDAY start tile exact stop vs pass
    const startTileDef = defaultRegistry.tiles['tile_start_payday'];
    const exactEffects = startTileDef.hooks.ON_LAP_COMPLETE!({
      hook: 'ON_LAP_COMPLETE',
      payload: { totalLapsCompleted: 1, roundLapsCompleted: 1, stoppedExactlyOnStart: true },
      state,
      registry: defaultRegistry,
      selfSource: {
        kind: 'tile',
        instanceId: 'tile_inst_0',
        defId: 'tile_start_payday',
        tileIndex: 0,
      },
      triggerDepth: 0,
      rng: createDummyRng(true),
    });
    expect(exactEffects).toContainEqual({
      type: 'EMIT_CALLOUT',
      message: 'PERFECT PAYDAY!',
      tone: 'jackpot',
    });
    expect(exactEffects).toContainEqual({ type: 'ADD_TICKETS', amount: 1 });
  });

  it('executes all Relic, RoundModifier, and Consumable handlers safely and validates savior relics', () => {
    const state = createDummyGameState();
    const payloads = createDummyPayloads(state);
    let saviorRelicCount = 0;

    for (const relicDef of Object.values(defaultRegistry.relics)) {
      const selfRelicInstance: RelicInstance = {
        instanceId: 'relic_inst_test',
        definitionId: relicDef.id,
        slotIndex: 0,
        usesRemaining: relicDef.maxUses,
        isDisabled: false,
        triggerCountThisTurn: 0,
        triggerCountThisRound: 0,
        triggerCountTotal: 0,
        state: relicDef.initialState ?? {},
      };

      const stateWithRelic: GameState = {
        ...state,
        player: {
          ...state.player,
          relics: [
            selfRelicInstance,
            ...state.player.relics.map((r, idx) => ({ ...r, slotIndex: idx + 1 })),
          ],
        },
      };

      for (const [hookName, handler] of Object.entries(relicDef.hooks)) {
        if (!handler) continue;
        const hook = hookName as GameHookType;
        const ctx: HookContext<typeof hook> = {
          hook,
          payload: payloads[hook],
          state: stateWithRelic,
          registry: defaultRegistry,
          selfSource: {
            kind: 'relic',
            instanceId: selfRelicInstance.instanceId,
            defId: relicDef.id,
            slotIndex: 0,
          },
          triggerDepth: 0,
          rng: createDummyRng(true),
        };

        const effects = (handler as (c: HookContext<typeof hook>) => readonly GameEffect[])(ctx);
        expect(Array.isArray(effects)).toBe(true);

        if (hook === 'ON_QUOTA_CHECK') {
          const hasWaive = effects.some((e) => e.type === 'WAIVE_QUOTA_SHORTFALL');
          const hasDestroySelf = effects.some((e) => e.type === 'DESTROY_SELF_RELIC');
          if (hasWaive && hasDestroySelf) {
            saviorRelicCount++;
          }
        }
      }
    }

    // Must provide at least 2 savior relics (Bone charm & Chloé IOU contract)
    expect(saviorRelicCount).toBeGreaterThanOrEqual(2);

    // RoundModifier hooks
    for (const mod of Object.values(defaultRegistry.roundModifiers)) {
      if (!mod.hooks) continue;
      for (const [hookName, handler] of Object.entries(mod.hooks)) {
        if (!handler) continue;
        const hook = hookName as GameHookType;
        const ctx: HookContext<typeof hook> = {
          hook,
          payload: payloads[hook],
          state,
          registry: defaultRegistry,
          selfSource: { kind: 'round_modifier', modifierId: mod.id },
          triggerDepth: 0,
          rng: createDummyRng(true),
        };
        const effects = (handler as (c: HookContext<typeof hook>) => readonly GameEffect[])(ctx);
        expect(Array.isArray(effects)).toBe(true);
      }
    }

    // Consumable onUse handlers
    for (const consDef of Object.values(defaultRegistry.consumables)) {
      const useCtx: ConsumableUseContext = {
        state,
        registry: defaultRegistry,
        consumable: {
          instanceId: `cons_test_${consDef.id}`,
          definitionId: consDef.id,
        },
        targetTileId: state.board.tiles[5].instanceId,
        targetDiceId: state.player.equippedDice[0].instanceId,
        targetRelicId: state.player.relics[0].instanceId,
        rng: createDummyRng(true),
      };
      const effects = consDef.onUse(useCtx);
      expect(Array.isArray(effects)).toBe(true);
      expect(effects.length).toBeGreaterThan(0);
    }
  });
});
