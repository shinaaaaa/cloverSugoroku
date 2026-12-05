import {
  GAME_RULES_CONSTANTS,
  type ConsumableInstance,
  type CustomStateMap,
  type DiceFace,
  type EffectSource,
  type GameEffect,
  type IndividualDieRoll,
  type TileInstance,
} from '../types/game';
import { detectRollCombos } from './comboDetector';
import {
  buildRollResultFromActive,
  createFreshTileInstance,
  getFallbackBasicCoinTileDefId,
  getRngView,
  nextInstanceId,
  roundFloat,
  transitionPhase,
  type EngineContext,
} from './context';
import {
  evaluateSingleRelic,
  normalizeRelicSlots,
  retriggerTileByEffect,
  runHook,
} from './hookRunner';
import { executeMovementSteps } from './turnPipeline';

/**
 * ダイス1個の出目確定時に即座に発動する面固有ボーナス／属性効果を解決する。
 */
export function resolveDieFaceImmediateEffects(
  ctx: EngineContext,
  dieRoll: IndividualDieRoll,
  depth = 0
): void {
  const { face, diceInstanceId, diceDefId, rolledFaceIndex } = dieRoll;
  const dieSource: EffectSource = {
    kind: 'dice',
    instanceId: diceInstanceId,
    defId: diceDefId,
    faceIndex: rolledFaceIndex,
  };

  const immediateEffects: GameEffect[] = [];

  // 1. 倍率ボーナス（コイン計算より先に適用）
  if (face.bonusMult !== undefined && face.bonusMult !== 0) {
    immediateEffects.push({ type: 'ADD_TURN_MULT', delta: face.bonusMult });
  } else if (face.faceType === 'multiplier') {
    immediateEffects.push({ type: 'ADD_TURN_MULT', delta: 0.5 });
  }

  // 2. クローバー属性（幸運アップ＋チケット）
  if (face.faceType === 'clover') {
    immediateEffects.push({ type: 'ADD_LUCK', delta: 0.5, duration: 'turn' });
    if (face.bonusTickets === undefined) {
      immediateEffects.push({ type: 'ADD_TICKETS', amount: 1 });
    }
  }
  if (face.bonusTickets !== undefined && face.bonusTickets !== 0) {
    immediateEffects.push({ type: 'ADD_TICKETS', amount: face.bonusTickets });
  }

  // 3. コインボーナス／黄金面／スカル面
  if (face.bonusCoins !== undefined) {
    if (face.bonusCoins > 0) {
      immediateEffects.push({
        type: 'ADD_COINS',
        amount: face.bonusCoins,
        applyMultiplier: true,
      });
    } else if (face.bonusCoins < 0) {
      immediateEffects.push({
        type: 'LOSE_COINS',
        amount: Math.abs(face.bonusCoins),
      });
    }
  } else if (face.faceType === 'gold') {
    immediateEffects.push({
      type: 'ADD_COINS',
      amount: 15,
      applyMultiplier: true,
    });
  }

  if (face.faceType === 'skull') {
    if (face.bonusCoins === undefined || face.bonusCoins >= 0) {
      immediateEffects.push({ type: 'LOSE_COINS', amount: 10 });
    }
    immediateEffects.push({
      type: 'EMIT_CALLOUT',
      message: 'SKULL!',
      tone: 'warning',
    });
  }

  // 4. リロール面（フリーロール+1）
  if (face.faceType === 'reroll') {
    immediateEffects.push({ type: 'MODIFY_ROLLS_REMAINING', delta: 1 });
  }

  if (immediateEffects.length > 0) {
    resolveEffects(ctx, immediateEffects, dieSource, depth);
  }
}

/**
 * GameEffect 配列を順次解決してステート更新と演出イベント発行を行う。
 */
export function resolveEffects(
  ctx: EngineContext,
  effects: readonly GameEffect[],
  source: EffectSource,
  depth = 0
): void {
  if (depth > GAME_RULES_CONSTANTS.MAX_TRIGGER_DEPTH) {
    return;
  }

  for (const effect of effects) {
    resolveSingleEffect(ctx, effect, source, depth);
  }
}

function updateCustomStateMap(
  current: CustomStateMap,
  key: string,
  operation: 'set' | 'add',
  value: number | string | boolean
): CustomStateMap {
  if (operation === 'set') {
    return { ...current, [key]: value };
  }
  if (typeof value === 'number') {
    const prev = typeof current[key] === 'number' ? (current[key] as number) : 0;
    return { ...current, [key]: roundFloat(prev + value) };
  }
  return { ...current, [key]: value };
}

function resolveSingleEffect(
  ctx: EngineContext,
  effect: GameEffect,
  source: EffectSource,
  depth: number
): void {
  switch (effect.type) {
    case 'ADD_COINS': {
      if (effect.amount <= 0) {
        return;
      }

      if (depth < GAME_RULES_CONSTANTS.MAX_TRIGGER_DEPTH) {
        runHook(
          ctx,
          'ON_COINS_GAINING',
          {
            baseAmount: effect.amount,
            currentTurnMult: ctx.state.round.turnMultiplier,
            source,
          },
          depth + 1
        );
      }

      const applyMult = effect.applyMultiplier !== false;
      let goldenBonus = 1;
      let cursedNeighborBonus = 1;

      if (source.kind === 'tile') {
        const boardTiles = ctx.state.board.tiles;
        const boardLen = boardTiles.length;
        const srcTile =
          boardTiles.find((t) => t.instanceId === source.instanceId) ??
          boardTiles[source.tileIndex];

        if (srcTile?.modifiers.some((m) => m.type === 'golden')) {
          goldenBonus = 2;
        }

        const idx = srcTile?.index ?? source.tileIndex;
        const leftTile = boardTiles[(idx - 1 + boardLen) % boardLen];
        const rightTile = boardTiles[(idx + 1) % boardLen];
        if (
          leftTile?.modifiers.some((m) => m.type === 'cursed_mark') ||
          rightTile?.modifiers.some((m) => m.type === 'cursed_mark')
        ) {
          cursedNeighborBonus = 2;
        }
      }

      const turnMult = ctx.state.round.turnMultiplier;
      const effectiveMult = applyMult
        ? roundFloat(turnMult * goldenBonus * cursedNeighborBonus)
        : undefined;

      const finalCoins = applyMult
        ? Math.max(
            0,
            Math.floor(effect.amount * turnMult * goldenBonus * cursedNeighborBonus)
          )
        : Math.max(0, Math.floor(effect.amount));

      if (finalCoins <= 0) {
        return;
      }

      const newTotal = ctx.state.player.coins + finalCoins;
      ctx.coinsGainedThisTurn += finalCoins;

      ctx.state = {
        ...ctx.state,
        player: {
          ...ctx.state.player,
          coins: newTotal,
        },
        stats: {
          ...ctx.state.stats,
          totalCoinsEarned: ctx.state.stats.totalCoinsEarned + finalCoins,
          maxCoinsReached: Math.max(ctx.state.stats.maxCoinsReached, newTotal),
          highestSingleTurnCoins: Math.max(
            ctx.state.stats.highestSingleTurnCoins,
            ctx.coinsGainedThisTurn
          ),
        },
      };

      ctx.events.push({
        type: 'COINS_CHANGED',
        delta: finalCoins,
        newTotal,
        appliedMultiplier: effectiveMult,
        source,
      });

      if (depth < GAME_RULES_CONSTANTS.MAX_TRIGGER_DEPTH) {
        runHook(
          ctx,
          'ON_COINS_GAINED',
          {
            finalAmount: finalCoins,
            source,
          },
          depth + 1
        );
      }
      return;
    }

    case 'LOSE_COINS': {
      if (effect.amount <= 0) {
        return;
      }
      const prevCoins = ctx.state.player.coins;
      const actualLoss = Math.min(prevCoins, Math.max(0, Math.floor(effect.amount)));
      if (actualLoss <= 0) {
        return;
      }
      const newTotal = prevCoins - actualLoss;
      ctx.state = {
        ...ctx.state,
        player: {
          ...ctx.state.player,
          coins: newTotal,
        },
      };
      ctx.events.push({
        type: 'COINS_CHANGED',
        delta: -actualLoss,
        newTotal,
        source,
      });
      return;
    }

    case 'MULTIPLY_CURRENT_COINS': {
      const current = ctx.state.player.coins;
      const rawTarget = Math.max(0, Math.floor(current * effect.factor));
      let delta = rawTarget - current;
      if (delta > 0 && effect.maxGainCap !== undefined) {
        delta = Math.min(delta, Math.max(0, Math.floor(effect.maxGainCap)));
      }
      const newTotal = Math.max(0, current + delta);
      const actualDelta = newTotal - current;
      if (actualDelta === 0) {
        return;
      }

      if (actualDelta > 0) {
        ctx.coinsGainedThisTurn += actualDelta;
      }

      ctx.state = {
        ...ctx.state,
        player: {
          ...ctx.state.player,
          coins: newTotal,
        },
        stats:
          actualDelta > 0
            ? {
                ...ctx.state.stats,
                totalCoinsEarned: ctx.state.stats.totalCoinsEarned + actualDelta,
                maxCoinsReached: Math.max(ctx.state.stats.maxCoinsReached, newTotal),
                highestSingleTurnCoins: Math.max(
                  ctx.state.stats.highestSingleTurnCoins,
                  ctx.coinsGainedThisTurn
                ),
              }
            : ctx.state.stats,
      };

      ctx.events.push({
        type: 'COINS_CHANGED',
        delta: actualDelta,
        newTotal,
        source,
      });

      if (actualDelta > 0 && depth < GAME_RULES_CONSTANTS.MAX_TRIGGER_DEPTH) {
        runHook(
          ctx,
          'ON_COINS_GAINED',
          {
            finalAmount: actualDelta,
            source,
          },
          depth + 1
        );
      }
      return;
    }

    case 'ADD_TURN_MULT': {
      if (effect.delta === 0) {
        return;
      }
      const prev = ctx.state.round.turnMultiplier;
      const next = Math.max(0, roundFloat(prev + effect.delta));
      ctx.state = {
        ...ctx.state,
        round: {
          ...ctx.state.round,
          turnMultiplier: next,
        },
        stats: {
          ...ctx.state.stats,
          highestTurnMultiplier: Math.max(
            ctx.state.stats.highestTurnMultiplier,
            next
          ),
        },
      };
      ctx.events.push({
        type: 'MULTIPLIER_CHANGED',
        scope: 'turn',
        previousValue: prev,
        newValue: next,
        source,
      });
      return;
    }

    case 'MULTIPLY_TURN_MULT': {
      const prev = ctx.state.round.turnMultiplier;
      const next = Math.max(0, roundFloat(prev * effect.factor));
      if (next === prev) {
        return;
      }
      ctx.state = {
        ...ctx.state,
        round: {
          ...ctx.state.round,
          turnMultiplier: next,
        },
        stats: {
          ...ctx.state.stats,
          highestTurnMultiplier: Math.max(
            ctx.state.stats.highestTurnMultiplier,
            next
          ),
        },
      };
      ctx.events.push({
        type: 'MULTIPLIER_CHANGED',
        scope: 'turn',
        previousValue: prev,
        newValue: next,
        source,
      });
      return;
    }

    case 'ADD_ROUND_MULT': {
      if (effect.delta === 0) {
        return;
      }
      const prevRound = ctx.state.round.roundMultiplier;
      const nextRound = Math.max(0, roundFloat(prevRound + effect.delta));
      const actualDiff = roundFloat(nextRound - prevRound);
      const prevTurn = ctx.state.round.turnMultiplier;
      const nextTurn = Math.max(0, roundFloat(prevTurn + actualDiff));

      ctx.state = {
        ...ctx.state,
        round: {
          ...ctx.state.round,
          roundMultiplier: nextRound,
          turnMultiplier: nextTurn,
        },
        stats: {
          ...ctx.state.stats,
          highestTurnMultiplier: Math.max(
            ctx.state.stats.highestTurnMultiplier,
            nextTurn
          ),
        },
      };
      ctx.events.push({
        type: 'MULTIPLIER_CHANGED',
        scope: 'round',
        previousValue: prevRound,
        newValue: nextRound,
        source,
      });
      if (nextTurn !== prevTurn) {
        ctx.events.push({
          type: 'MULTIPLIER_CHANGED',
          scope: 'turn',
          previousValue: prevTurn,
          newValue: nextTurn,
          source,
        });
      }
      return;
    }

    case 'ADD_TICKETS': {
      const delta = Math.trunc(effect.amount);
      if (delta === 0) {
        return;
      }
      const prev = ctx.state.player.tickets;
      const next = Math.max(0, prev + delta);
      const actualDelta = next - prev;
      if (actualDelta === 0) {
        return;
      }

      ctx.state = {
        ...ctx.state,
        player: {
          ...ctx.state.player,
          tickets: next,
        },
        stats:
          actualDelta > 0
            ? {
                ...ctx.state.stats,
                totalTicketsEarned:
                  ctx.state.stats.totalTicketsEarned + actualDelta,
              }
            : ctx.state.stats,
      };

      ctx.events.push({
        type: 'TICKETS_CHANGED',
        delta: actualDelta,
        newTotal: next,
        source,
      });

      if (actualDelta > 0 && depth < GAME_RULES_CONSTANTS.MAX_TRIGGER_DEPTH) {
        runHook(
          ctx,
          'ON_TICKETS_GAINED',
          {
            amountGained: actualDelta,
            source,
          },
          depth + 1
        );
      }
      return;
    }

    case 'ADD_LUCK': {
      if (effect.delta === 0) {
        return;
      }
      const p = ctx.state.player;
      if (effect.duration === 'turn') {
        ctx.state = {
          ...ctx.state,
          player: {
            ...p,
            turnLuckBonus: roundFloat(p.turnLuckBonus + effect.delta),
          },
        };
      } else if (effect.duration === 'round') {
        ctx.state = {
          ...ctx.state,
          player: {
            ...p,
            roundLuckBonus: roundFloat(p.roundLuckBonus + effect.delta),
          },
        };
      } else {
        ctx.state = {
          ...ctx.state,
          player: {
            ...p,
            baseLuck: Math.max(0, roundFloat(p.baseLuck + effect.delta)),
          },
        };
      }
      return;
    }

    case 'MODIFY_INTEREST_STATS': {
      const p = ctx.state.player;
      const nextCap =
        effect.interestCapDelta !== undefined
          ? Math.max(0, Math.floor(p.interestCap + effect.interestCapDelta))
          : p.interestCap;
      const nextRate =
        effect.interestRateDelta !== undefined
          ? Math.max(0, roundFloat(p.interestRate + effect.interestRateDelta))
          : p.interestRate;

      ctx.state = {
        ...ctx.state,
        player: {
          ...p,
          interestCap: nextCap,
          interestRate: nextRate,
        },
      };
      return;
    }

    case 'MODIFY_ROLLS_REMAINING': {
      const prev = ctx.state.round.rollsRemaining;
      const next = Math.max(0, prev + Math.trunc(effect.delta));
      const actualDelta = next - prev;
      if (actualDelta === 0) {
        return;
      }

      const nextMaxRolls =
        ctx.state.round.turnNumberInRound === 0
          ? Math.max(ctx.state.round.maxRolls, next)
          : ctx.state.round.maxRolls;

      ctx.state = {
        ...ctx.state,
        round: {
          ...ctx.state.round,
          rollsRemaining: next,
          maxRolls: nextMaxRolls,
        },
      };

      ctx.events.push({
        type: 'ROLLS_REMAINING_CHANGED',
        delta: actualDelta,
        newRemaining: next,
        source,
      });
      return;
    }

    case 'MODIFY_ROLL_STEPS': {
      const activeRoll = ctx.activeRoll;
      if (!activeRoll) {
        return;
      }
      const fromSteps = activeRoll.signedSteps;
      let nextSigned = fromSteps;

      if (effect.setExact !== undefined) {
        nextSigned = Math.trunc(effect.setExact);
      }
      if (effect.delta !== undefined) {
        nextSigned += Math.trunc(effect.delta);
      }
      if (effect.multiply !== undefined) {
        nextSigned = Math.trunc(nextSigned * effect.multiply);
      }

      if (nextSigned === fromSteps) {
        return;
      }

      activeRoll.signedSteps = nextSigned;
      const updatedRoll = buildRollResultFromActive(activeRoll);
      ctx.state = {
        ...ctx.state,
        lastRoll: updatedRoll,
      };
      ctx.events.push({
        type: 'STEPS_MODIFIED',
        fromSteps,
        toSteps: nextSigned,
        source,
      });
      return;
    }

    case 'REROLL_DIE': {
      const activeRoll = ctx.activeRoll;
      if (!activeRoll) {
        return;
      }
      const idx = activeRoll.individualRolls.findIndex(
        (r) => r.diceInstanceId === effect.targetDiceInstanceId
      );
      if (idx < 0) {
        return;
      }

      const targetRoll = activeRoll.individualRolls[idx];
      const equippedDie = ctx.state.player.equippedDice.find(
        (d) => d.instanceId === targetRoll.diceInstanceId
      );
      const availableFaces: readonly DiceFace[] | undefined =
        equippedDie?.faces ??
        activeRoll.diceFacesByInstanceId[targetRoll.diceInstanceId] ??
        ctx.registry.dice[targetRoll.diceDefId]?.defaultFaces;

      if (!availableFaces || availableFaces.length === 0) {
        return;
      }

      const previousFace = targetRoll.face;
      const newFaceIndex = ctx.rng.nextInt(0, availableFaces.length - 1);
      const newFace = availableFaces[newFaceIndex];
      const stepDiff = newFace.steps - targetRoll.effectiveSteps;

      const updatedDieRoll: IndividualDieRoll = {
        ...targetRoll,
        rolledFaceIndex: newFaceIndex,
        face: { ...newFace },
        effectiveSteps: newFace.steps,
        rerollCount: targetRoll.rerollCount + 1,
      };

      activeRoll.individualRolls = activeRoll.individualRolls.map((r, i) =>
        i === idx ? updatedDieRoll : r
      );
      activeRoll.rawTotalSteps += stepDiff;
      activeRoll.signedSteps += stepDiff;
      activeRoll.combos = detectRollCombos(activeRoll.individualRolls);

      ctx.state = {
        ...ctx.state,
        lastRoll: buildRollResultFromActive(activeRoll),
      };

      ctx.events.push({
        type: 'DICE_REROLLED',
        diceInstanceId: targetRoll.diceInstanceId,
        previousFace,
        newFace,
        source,
      });

      resolveDieFaceImmediateEffects(ctx, updatedDieRoll, depth + 1);
      return;
    }

    case 'ADD_TEMPORARY_DIE': {
      if (!ctx.registry.dice[effect.diceDefId]) {
        return;
      }
      ctx.state = {
        ...ctx.state,
        round: {
          ...ctx.state.round,
          temporaryDiceDefIds: [
            ...ctx.state.round.temporaryDiceDefIds,
            effect.diceDefId,
          ],
        },
      };
      return;
    }

    case 'UPGRADE_DICE_FACE': {
      const dieIdx = ctx.state.player.equippedDice.findIndex(
        (d) => d.instanceId === effect.targetDiceInstanceId
      );
      if (dieIdx < 0) {
        return;
      }
      const targetDie = ctx.state.player.equippedDice[dieIdx];
      if (effect.faceIndex < 0 || effect.faceIndex >= targetDie.faces.length) {
        return;
      }

      const nextFaces = targetDie.faces.map((f, idx) =>
        idx === effect.faceIndex
          ? {
              ...f,
              ...effect.patch,
              faceIndex: effect.faceIndex,
            }
          : f
      );

      const nextEquippedDice = ctx.state.player.equippedDice.map((d, idx) =>
        idx === dieIdx ? { ...d, faces: nextFaces } : d
      );

      ctx.state = {
        ...ctx.state,
        player: {
          ...ctx.state.player,
          equippedDice: nextEquippedDice,
        },
      };
      return;
    }

    case 'MOVE_EXTRA_STEPS': {
      if (
        effect.steps === 0 ||
        depth >= GAME_RULES_CONSTANTS.MAX_TRIGGER_DEPTH
      ) {
        return;
      }
      const stepCount = Math.abs(Math.trunc(effect.steps));
      if (stepCount <= 0) {
        return;
      }
      const dir: 1 | -1 = effect.direction ?? (effect.steps < 0 ? -1 : 1);

      // 移動ループ中（通過型加速コイル等）で同方向なら現在の移動歩数をそのまま延長する
      if (
        ctx.activeMovement &&
        !ctx.activeMovement.abortedByWarp &&
        ctx.activeMovement.direction === dir
      ) {
        ctx.activeMovement.totalSteps = Math.min(
          240,
          ctx.activeMovement.totalSteps + stepCount
        );
        return;
      }

      executeMovementSteps(ctx, stepCount, dir, undefined, depth + 1);
      return;
    }

    case 'WARP_TO_TILE': {
      if (depth >= GAME_RULES_CONSTANTS.MAX_TRIGGER_DEPTH) {
        return;
      }
      const boardLen = ctx.state.board.tiles.length;
      const targetIndex =
        ((Math.trunc(effect.targetTileIndex) % boardLen) + boardLen) % boardLen;
      const fromIndex = ctx.state.player.positionIndex;

      if (ctx.activeMovement) {
        ctx.activeMovement.abortedByWarp = true;
      }

      ctx.state = {
        ...ctx.state,
        player: {
          ...ctx.state.player,
          positionIndex: targetIndex,
        },
      };

      ctx.events.push({
        type: 'PLAYER_WARPED',
        fromIndex,
        toIndex: targetIndex,
        source,
      });

      if (effect.triggerLandEffect) {
        const landedTile = ctx.state.board.tiles[targetIndex];
        if (landedTile) {
          const updatedLanded: TileInstance = {
            ...landedTile,
            landCount: landedTile.landCount + 1,
          };
          const nextTiles = [...ctx.state.board.tiles];
          nextTiles[targetIndex] = updatedLanded;
          ctx.state = {
            ...ctx.state,
            board: {
              ...ctx.state.board,
              tiles: nextTiles,
            },
          };

          const tileDef = ctx.registry.tiles[updatedLanded.definitionId];
          if (tileDef) {
            runHook(
              ctx,
              'ON_TILE_LAND',
              {
                tile: updatedLanded,
                tileDef,
                stepsMoved: 0,
                roll: ctx.state.lastRoll,
              },
              depth + 1
            );
          }
        }
      }
      return;
    }

    case 'RETRIGGER_TILE': {
      retriggerTileByEffect(
        ctx,
        effect.targetTileInstanceId,
        effect.times,
        depth + 1
      );
      return;
    }

    case 'RETRIGGER_RELIC': {
      if (
        depth >= GAME_RULES_CONSTANTS.MAX_TRIGGER_DEPTH ||
        effect.times <= 0
      ) {
        return;
      }
      const activeFrame = ctx.hookStack[ctx.hookStack.length - 1];
      if (!activeFrame) {
        return;
      }
      const count = Math.max(0, Math.trunc(effect.times));
      for (let i = 0; i < count; i++) {
        evaluateSingleRelic(
          ctx,
          effect.targetRelicInstanceId,
          activeFrame.hook,
          activeFrame.payload,
          depth + 1
        );
      }
      return;
    }

    case 'UPGRADE_TILE': {
      const tileIdx = ctx.state.board.tiles.findIndex(
        (t) => t.instanceId === effect.targetTileInstanceId
      );
      if (tileIdx < 0) {
        return;
      }
      const tile = ctx.state.board.tiles[tileIdx];
      const updatedTile: TileInstance = {
        ...tile,
        level: Math.max(1, tile.level + Math.trunc(effect.levelDelta ?? 0)),
        permanentBonusCoins:
          tile.permanentBonusCoins + Math.trunc(effect.bonusCoinsDelta ?? 0),
        permanentBonusMult: roundFloat(
          tile.permanentBonusMult + (effect.bonusMultDelta ?? 0)
        ),
        charges: Math.max(0, tile.charges + Math.trunc(effect.chargesDelta ?? 0)),
      };

      const nextTiles = [...ctx.state.board.tiles];
      nextTiles[tileIdx] = updatedTile;
      ctx.state = {
        ...ctx.state,
        board: {
          ...ctx.state.board,
          tiles: nextTiles,
        },
      };

      ctx.events.push({
        type: 'TILE_MUTATED',
        tileIndex: tileIdx,
        tileInstanceId: updatedTile.instanceId,
        mutation: 'upgraded',
        source,
      });

      if (depth < GAME_RULES_CONSTANTS.MAX_TRIGGER_DEPTH) {
        runHook(
          ctx,
          'ON_TILE_MODIFIED',
          {
            tile: updatedTile,
            modificationType: 'upgrade',
          },
          depth + 1
        );
      }
      return;
    }

    case 'TRANSFORM_TILE': {
      const tileIdx = ctx.state.board.tiles.findIndex(
        (t) => t.instanceId === effect.targetTileInstanceId
      );
      if (tileIdx <= 0) {
        // index 0 は保護
        return;
      }
      const existingTile = ctx.state.board.tiles[tileIdx];
      const existingDef = ctx.registry.tiles[existingTile.definitionId];
      if (existingDef?.isOverwriteProtected) {
        return;
      }
      if (!ctx.registry.tiles[effect.newTileDefId]) {
        return;
      }

      const previousDefId = existingTile.definitionId;
      const newInstanceId = nextInstanceId(ctx, 'tile');
      const transformedTile: TileInstance = effect.keepBonuses
        ? {
            instanceId: newInstanceId,
            definitionId: effect.newTileDefId,
            index: tileIdx,
            level: existingTile.level,
            permanentBonusCoins: existingTile.permanentBonusCoins,
            permanentBonusMult: existingTile.permanentBonusMult,
            charges: 0,
            passCount: existingTile.passCount,
            landCount: existingTile.landCount,
            modifiers: [...existingTile.modifiers],
            state: {},
          }
        : createFreshTileInstance(newInstanceId, effect.newTileDefId, tileIdx);

      const nextTiles = [...ctx.state.board.tiles];
      nextTiles[tileIdx] = transformedTile;
      ctx.state = {
        ...ctx.state,
        board: {
          ...ctx.state.board,
          tiles: nextTiles,
        },
      };

      ctx.events.push({
        type: 'TILE_MUTATED',
        tileIndex: tileIdx,
        tileInstanceId: transformedTile.instanceId,
        mutation: 'transformed',
        source,
      });

      if (depth < GAME_RULES_CONSTANTS.MAX_TRIGGER_DEPTH) {
        runHook(
          ctx,
          'ON_TILE_MODIFIED',
          {
            tile: transformedTile,
            modificationType: 'transform',
            previousDefId,
          },
          depth + 1
        );
      }
      return;
    }

    case 'ADD_TILE_MODIFIER': {
      const tileIdx = ctx.state.board.tiles.findIndex(
        (t) => t.instanceId === effect.targetTileInstanceId
      );
      if (tileIdx < 0) {
        return;
      }
      const existingTile = ctx.state.board.tiles[tileIdx];
      const filteredModifiers = existingTile.modifiers.filter(
        (m) => m.type !== effect.modifier.type
      );
      const updatedTile: TileInstance = {
        ...existingTile,
        modifiers: [...filteredModifiers, { ...effect.modifier }],
      };

      const nextTiles = [...ctx.state.board.tiles];
      nextTiles[tileIdx] = updatedTile;
      ctx.state = {
        ...ctx.state,
        board: {
          ...ctx.state.board,
          tiles: nextTiles,
        },
      };

      ctx.events.push({
        type: 'TILE_MUTATED',
        tileIndex: tileIdx,
        tileInstanceId: updatedTile.instanceId,
        mutation: 'modifier_added',
        source,
      });

      if (depth < GAME_RULES_CONSTANTS.MAX_TRIGGER_DEPTH) {
        runHook(
          ctx,
          'ON_TILE_MODIFIED',
          {
            tile: updatedTile,
            modificationType: 'modifier_added',
          },
          depth + 1
        );
      }
      return;
    }

    case 'DESTROY_TILE': {
      const tileIdx = ctx.state.board.tiles.findIndex(
        (t) => t.instanceId === effect.targetTileInstanceId
      );
      if (tileIdx <= 0) {
        return;
      }
      const existingTile = ctx.state.board.tiles[tileIdx];
      const existingDef = ctx.registry.tiles[existingTile.definitionId];
      if (existingDef?.isOverwriteProtected) {
        return;
      }

      const replacementDefId =
        effect.replacementTileDefId &&
        ctx.registry.tiles[effect.replacementTileDefId]
          ? effect.replacementTileDefId
          : getFallbackBasicCoinTileDefId(ctx.registry);

      const destroyedInstanceId = existingTile.instanceId;
      const destroyedDefId = existingTile.definitionId;
      const replacementTile = createFreshTileInstance(
        nextInstanceId(ctx, 'tile'),
        replacementDefId,
        tileIdx
      );

      const nextTiles = [...ctx.state.board.tiles];
      nextTiles[tileIdx] = replacementTile;
      ctx.state = {
        ...ctx.state,
        board: {
          ...ctx.state.board,
          tiles: nextTiles,
        },
      };

      ctx.events.push({
        type: 'TILE_MUTATED',
        tileIndex: tileIdx,
        tileInstanceId: replacementTile.instanceId,
        mutation: 'destroyed',
        source,
      });

      ctx.events.push({
        type: 'ITEM_DESTROYED',
        itemKind: 'tile',
        instanceId: destroyedInstanceId,
        defId: destroyedDefId,
      });

      if (depth < GAME_RULES_CONSTANTS.MAX_TRIGGER_DEPTH) {
        runHook(
          ctx,
          'ON_TILE_MODIFIED',
          {
            tile: replacementTile,
            modificationType: 'destroyed',
            previousDefId: destroyedDefId,
          },
          depth + 1
        );
        runHook(
          ctx,
          'ON_ITEM_DESTROYED',
          {
            itemKind: 'tile',
            defId: destroyedDefId,
            instanceId: destroyedInstanceId,
          },
          depth + 1
        );
      }
      return;
    }

    case 'UPDATE_SELF_STATE': {
      if (source.kind === 'relic') {
        const relicIdx = ctx.state.player.relics.findIndex(
          (r) => r.instanceId === source.instanceId
        );
        if (relicIdx < 0) {
          return;
        }
        const relic = ctx.state.player.relics[relicIdx];
        const nextState = updateCustomStateMap(
          relic.state,
          effect.key,
          effect.operation,
          effect.value
        );
        const nextRelics = [...ctx.state.player.relics];
        nextRelics[relicIdx] = { ...relic, state: nextState };
        ctx.state = {
          ...ctx.state,
          player: {
            ...ctx.state.player,
            relics: nextRelics,
          },
        };
      } else if (source.kind === 'tile') {
        const tileIdx = ctx.state.board.tiles.findIndex(
          (t) => t.instanceId === source.instanceId
        );
        if (tileIdx < 0) {
          return;
        }
        const tile = ctx.state.board.tiles[tileIdx];
        const nextState = updateCustomStateMap(
          tile.state,
          effect.key,
          effect.operation,
          effect.value
        );
        const nextTiles = [...ctx.state.board.tiles];
        nextTiles[tileIdx] = { ...tile, state: nextState };
        ctx.state = {
          ...ctx.state,
          board: {
            ...ctx.state.board,
            tiles: nextTiles,
          },
        };
      }
      return;
    }

    case 'DESTROY_SELF_RELIC': {
      if (source.kind !== 'relic') {
        return;
      }
      const targetRelic = ctx.state.player.relics.find(
        (r) => r.instanceId === source.instanceId
      );
      if (!targetRelic) {
        return;
      }

      const remaining = normalizeRelicSlots(
        ctx.state.player.relics.filter(
          (r) => r.instanceId !== targetRelic.instanceId
        )
      );

      ctx.state = {
        ...ctx.state,
        player: {
          ...ctx.state.player,
          relics: remaining,
        },
      };

      ctx.events.push({
        type: 'ITEM_DESTROYED',
        itemKind: 'relic',
        instanceId: targetRelic.instanceId,
        defId: targetRelic.definitionId,
      });

      if (depth < GAME_RULES_CONSTANTS.MAX_TRIGGER_DEPTH) {
        runHook(
          ctx,
          'ON_ITEM_DESTROYED',
          {
            itemKind: 'relic',
            defId: targetRelic.definitionId,
            instanceId: targetRelic.instanceId,
          },
          depth + 1
        );
      }
      return;
    }

    case 'GRANT_CONSUMABLE': {
      if (
        ctx.state.player.consumables.length >=
        ctx.state.player.maxConsumableSlots
      ) {
        return;
      }

      let chosenDefId: string | undefined;
      if (
        effect.consumableDefId &&
        ctx.registry.consumables[effect.consumableDefId]
      ) {
        chosenDefId = effect.consumableDefId;
      } else {
        const allConsumables = Object.values(ctx.registry.consumables);
        const filtered = effect.rarityFilter
          ? allConsumables.filter((c) => c.rarity === effect.rarityFilter)
          : allConsumables;
        const pool = filtered.length > 0 ? filtered : allConsumables;
        chosenDefId = getRngView(ctx).pickOne(pool)?.id;
      }

      if (!chosenDefId) {
        return;
      }

      const newConsumable: ConsumableInstance = {
        instanceId: nextInstanceId(ctx, 'cons'),
        definitionId: chosenDefId,
      };

      ctx.state = {
        ...ctx.state,
        player: {
          ...ctx.state.player,
          consumables: [...ctx.state.player.consumables, newConsumable],
        },
      };

      if (depth < GAME_RULES_CONSTANTS.MAX_TRIGGER_DEPTH) {
        runHook(
          ctx,
          'ON_ITEM_ACQUIRED',
          {
            itemKind: 'consumable',
            defId: chosenDefId,
            instanceId: newConsumable.instanceId,
          },
          depth + 1
        );
      }
      return;
    }

    case 'MODIFY_SHOP_STATE': {
      const shop = ctx.state.shop;
      if (!shop) {
        return;
      }
      const nextFreeRerolls = Math.max(
        0,
        shop.freeRerollsRemaining + Math.trunc(effect.freeRerollsDelta ?? 0)
      );
      const nextDiscount = Math.min(
        0.9,
        Math.max(0, roundFloat(shop.discountRate + (effect.discountRateDelta ?? 0)))
      );

      const repricedOffers = shop.offers.map((offer) => {
        if (offer.isSoldOut || offer.currency !== 'coins') {
          return offer;
        }
        return {
          ...offer,
          currentPrice: Math.max(
            1,
            Math.floor(offer.originalPrice * (1 - nextDiscount))
          ),
        };
      });

      ctx.state = {
        ...ctx.state,
        shop: {
          ...shop,
          freeRerollsRemaining: nextFreeRerolls,
          discountRate: nextDiscount,
          offers: repricedOffers,
        },
      };
      return;
    }

    case 'WAIVE_QUOTA_SHORTFALL': {
      ctx.state = {
        ...ctx.state,
        round: {
          ...ctx.state.round,
          quotaWaived: true,
        },
      };
      return;
    }

    case 'PROMPT_TILE_CHOICE': {
      if (effect.options.length === 0) {
        return;
      }
      ctx.state = {
        ...ctx.state,
        pendingChoice: {
          source,
          title: effect.title,
          description: effect.description,
          options: effect.options.map((opt) => ({
            ...opt,
            effects: [...opt.effects],
          })),
        },
      };
      transitionPhase(ctx, 'TILE_CHOICE');
      return;
    }

    case 'EMIT_CALLOUT': {
      ctx.events.push({
        type: 'CALLOUT_MESSAGE',
        message: effect.message,
        tone: effect.tone,
        source,
      });
      return;
    }

    default: {
      const _exhaustive: never = effect;
      return _exhaustive;
    }
  }
}
