import {
  GAME_RULES_CONSTANTS,
  type DiceFace,
  type DiceInstance,
  type EventChoiceId,
  type IndividualDieRoll,
  type QuotaSettlementSummary,
  type RollResult,
  type TileDefId,
  type TileInstance,
} from '../types/game';
import { detectRollCombos } from './comboDetector';
import {
  buildRollResultFromActive,
  getRoundProgressionConfig,
  nextInstanceId,
  transitionPhase,
  type ActiveMovementContext,
  type EngineContext,
} from './context';
import {
  resolveDieFaceImmediateEffects,
  resolveEffects,
} from './effectResolver';
import { runHook } from './hookRunner';

/**
 * ラウンド突破報酬用の無料タイル候補（最大3種・重複なし・保護タイル除外）を生成する。
 */
export function generateTileDraftOptions(
  ctx: EngineContext,
  count = 3
): TileDefId[] {
  const allTiles = Object.values(ctx.registry.tiles);
  let pool = allTiles.filter(
    (t) =>
      !t.isOverwriteProtected &&
      t.category !== 'start' &&
      t.id !== 'tile_dusty_floor' &&
      t.id !== 'tile_mold_stain',
  );
  if (pool.length === 0) {
    pool = allTiles.filter((t) => !t.isOverwriteProtected);
  }

  const candidates = [...pool];
  const chosen: TileDefId[] = [];
  const pickCount = Math.min(count, candidates.length);

  for (let i = 0; i < pickCount; i++) {
    const idx = ctx.rng.nextInt(0, candidates.length - 1);
    chosen.push(candidates[idx].id);
    candidates.splice(idx, 1);
  }

  return chosen;
}

/**
 * 1歩ずつ盤面を移動し、通過・周回・停止フックを順序通り発火する。
 */
export function executeMovementSteps(
  ctx: EngineContext,
  plannedSteps: number,
  direction: 1 | -1,
  roll?: RollResult,
  depth = 0
): void {
  const boardLen = ctx.state.board.tiles.length;
  const startPos = ctx.state.player.positionIndex;

  runHook(
    ctx,
    'ON_MOVE_START',
    {
      fromTileIndex: startPos,
      plannedSteps,
      direction,
    },
    depth
  );

  // 歩数0の場合は現在マスにその場停止する（周回は発生しない）
  if (plannedSteps <= 0) {
    const curIndex = ctx.state.player.positionIndex;
    const curTile = ctx.state.board.tiles[curIndex];
    if (curTile) {
      const updatedTile: TileInstance = {
        ...curTile,
        landCount: curTile.landCount + 1,
      };
      const nextTiles = [...ctx.state.board.tiles];
      nextTiles[curIndex] = updatedTile;
      ctx.state = {
        ...ctx.state,
        board: {
          ...ctx.state.board,
          tiles: nextTiles,
        },
      };
      const tileDef = ctx.registry.tiles[updatedTile.definitionId];
      if (tileDef) {
        runHook(
          ctx,
          'ON_TILE_LAND',
          {
            tile: updatedTile,
            tileDef,
            stepsMoved: 0,
            roll,
          },
          depth
        );
      }
    }
    return;
  }

  const prevMovement = ctx.activeMovement;
  const movementState: ActiveMovementContext = {
    totalSteps: plannedSteps,
    direction,
    abortedByWarp: false,
  };
  ctx.activeMovement = movementState;

  try {
    for (let step = 1; step <= movementState.totalSteps; step++) {
      if (movementState.abortedByWarp || ctx.state.phase === 'GAME_OVER') {
        break;
      }

      const fromIndex = ctx.state.player.positionIndex;
      const toIndex =
        (((fromIndex + direction) % boardLen) + boardLen) % boardLen;

      ctx.state = {
        ...ctx.state,
        player: {
          ...ctx.state.player,
          positionIndex: toIndex,
        },
      };

      ctx.events.push({
        type: 'PLAYER_STEPPED',
        fromIndex,
        toIndex,
        stepNumber: step,
        totalSteps: movementState.totalSteps,
      });

      runHook(
        ctx,
        'ON_STEP',
        {
          fromTileIndex: fromIndex,
          toTileIndex: toIndex,
          stepIndex: step,
          totalSteps: movementState.totalSteps,
        },
        depth
      );

      if (movementState.abortedByWarp || ctx.state.phase === 'GAME_OVER') {
        break;
      }

      if (step < movementState.totalSteps) {
        // 途中通過マス処理
        const tileBeforePass = ctx.state.board.tiles[toIndex];
        if (tileBeforePass) {
          const passedTile: TileInstance = {
            ...tileBeforePass,
            passCount: tileBeforePass.passCount + 1,
          };
          const nextTiles = [...ctx.state.board.tiles];
          nextTiles[toIndex] = passedTile;
          ctx.state = {
            ...ctx.state,
            board: {
              ...ctx.state.board,
              tiles: nextTiles,
            },
          };

          const tileDef = ctx.registry.tiles[passedTile.definitionId];
          if (tileDef) {
            runHook(
              ctx,
              'ON_TILE_PASS',
              {
                tile: passedTile,
                tileDef,
                stepIndex: step,
                totalSteps: movementState.totalSteps,
              },
              depth
            );
          }
        }

        if (movementState.abortedByWarp || ctx.state.phase === 'GAME_OVER') {
          break;
        }

        // index === 0 通過による周回達成
        if (toIndex === 0 && direction === 1) {
          const nextTotalLaps = ctx.state.board.totalLapsCompleted + 1;
          const nextRoundLaps = ctx.state.board.roundLapsCompleted + 1;
          ctx.state = {
            ...ctx.state,
            board: {
              ...ctx.state.board,
              totalLapsCompleted: nextTotalLaps,
              roundLapsCompleted: nextRoundLaps,
            },
            stats: {
              ...ctx.state.stats,
              totalLapsCompleted: ctx.state.stats.totalLapsCompleted + 1,
            },
          };
          ctx.events.push({
            type: 'LAP_COMPLETED',
            lapCount: nextTotalLaps,
            exactStopOnStart: false,
          });
          runHook(
            ctx,
            'ON_LAP_COMPLETE',
            {
              totalLapsCompleted: nextTotalLaps,
              roundLapsCompleted: nextRoundLaps,
              stoppedExactlyOnStart: false,
            },
            depth
          );
        }
      } else {
        // 最終停止マス処理（着地後の追加移動を新規移動として扱うため先に activeMovement を戻す）
        ctx.activeMovement = prevMovement;

        const tileBeforeLand = ctx.state.board.tiles[toIndex];
        if (tileBeforeLand) {
          const landedTile: TileInstance = {
            ...tileBeforeLand,
            landCount: tileBeforeLand.landCount + 1,
          };
          const nextTiles = [...ctx.state.board.tiles];
          nextTiles[toIndex] = landedTile;
          ctx.state = {
            ...ctx.state,
            board: {
              ...ctx.state.board,
              tiles: nextTiles,
            },
          };
        }

        // index === 0 にぴったり停止した場合は周回達成（stoppedExactlyOnStart: true）を先に発火
        if (toIndex === 0 && direction === 1) {
          const nextTotalLaps = ctx.state.board.totalLapsCompleted + 1;
          const nextRoundLaps = ctx.state.board.roundLapsCompleted + 1;
          ctx.state = {
            ...ctx.state,
            board: {
              ...ctx.state.board,
              totalLapsCompleted: nextTotalLaps,
              roundLapsCompleted: nextRoundLaps,
            },
            stats: {
              ...ctx.state.stats,
              totalLapsCompleted: ctx.state.stats.totalLapsCompleted + 1,
            },
          };
          ctx.events.push({
            type: 'LAP_COMPLETED',
            lapCount: nextTotalLaps,
            exactStopOnStart: true,
          });
          runHook(
            ctx,
            'ON_LAP_COMPLETE',
            {
              totalLapsCompleted: nextTotalLaps,
              roundLapsCompleted: nextRoundLaps,
              stoppedExactlyOnStart: true,
            },
            depth
          );
        }

        const latestLanded = ctx.state.board.tiles[toIndex];
        if (latestLanded) {
          const tileDef = ctx.registry.tiles[latestLanded.definitionId];
          if (tileDef) {
            runHook(
              ctx,
              'ON_TILE_LAND',
              {
                tile: latestLanded,
                tileDef,
                stepsMoved: step,
                roll,
              },
              depth
            );
          }
        }
        break;
      }
    }
  } finally {
    ctx.activeMovement = prevMovement;
  }
}

/**
 * ラウンド終了時（残りロール0または早期精算後）のCloverPit式ノルマ徴収＆利子精算処理。
 */
export function settleRoundQuota(
  ctx: EngineContext,
  earlyCashoutTickets: number
): void {
  transitionPhase(ctx, 'QUOTA_EVALUATION');

  runHook(ctx, 'ON_ROUND_END', {
    roundNumber: ctx.state.round.roundNumber,
    currentCoins: ctx.state.player.coins,
    targetCoins: ctx.state.round.targetCoins,
  });

  const coinsAtCheck = ctx.state.player.coins;
  const targetAtCheck = ctx.state.round.targetCoins;
  const initialIsCleared = coinsAtCheck >= targetAtCheck;
  const shortfall = Math.max(0, targetAtCheck - coinsAtCheck);

  runHook(ctx, 'ON_QUOTA_CHECK', {
    currentCoins: coinsAtCheck,
    targetCoins: targetAtCheck,
    isCleared: initialIsCleared,
    shortfall,
  });

  const coinsBeforeDeduction = ctx.state.player.coins;
  const targetCoins = ctx.state.round.targetCoins;
  const waived = Boolean(ctx.state.round.quotaWaived);
  const cleared = coinsBeforeDeduction >= targetCoins || waived;
  const waivedByRelic = coinsBeforeDeduction < targetCoins && waived;

  if (!cleared) {
    const failedSettlement: QuotaSettlementSummary = {
      cleared: false,
      waivedByRelic: false,
      coinsBeforeDeduction,
      coinsDeducted: 0,
      excessCoins: coinsBeforeDeduction,
      interestEarned: 0,
      earlyCashoutTickets,
      roundClearRewardTickets: 0,
    };
    ctx.events.push({
      type: 'QUOTA_SETTLED',
      settlement: failedSettlement,
    });
    transitionPhase(ctx, 'GAME_OVER');
    return;
  }

  // 1. ノルマ徴収（所持コインから targetCoins を差し引く ※ON_COINS_SPENT は発火しない）
  const coinsDeducted = Math.min(coinsBeforeDeduction, targetCoins);
  const excessCoins = coinsBeforeDeduction - coinsDeducted;

  ctx.state = {
    ...ctx.state,
    player: {
      ...ctx.state.player,
      coins: excessCoins,
    },
  };

  if (coinsDeducted > 0) {
    ctx.events.push({
      type: 'COINS_CHANGED',
      delta: -coinsDeducted,
      newTotal: excessCoins,
      source: { kind: 'system', reason: 'quota_deduction' },
    });
  }

  // 2. 余剰コインに対する利子加算（倍率非適用のフラット加算）
  const interestEarned = Math.min(
    ctx.state.player.interestCap,
    Math.max(0, Math.floor(excessCoins * ctx.state.player.interestRate))
  );

  if (interestEarned > 0) {
    resolveEffects(
      ctx,
      [{ type: 'ADD_COINS', amount: interestEarned, applyMultiplier: false }],
      { kind: 'system', reason: 'interest' }
    );
  }

  // 3. ラウンドクリア報酬チケット加算
  const roundCfg = getRoundProgressionConfig(
    ctx.registry,
    ctx.state.round.roundNumber,
    targetCoins
  );
  const roundClearRewardTickets = roundCfg.clearRewardTickets;
  if (roundClearRewardTickets > 0) {
    resolveEffects(
      ctx,
      [{ type: 'ADD_TICKETS', amount: roundClearRewardTickets }],
      { kind: 'system', reason: 'round_clear_reward' }
    );
  }

  // 4. 盤面モディファイアの持続ラウンド減算処理
  const decayedTiles = ctx.state.board.tiles.map((tile) => {
    if (!tile.modifiers.some((m) => m.durationRounds !== undefined)) {
      return tile;
    }
    const nextModifiers = tile.modifiers
      .map((m) =>
        m.durationRounds !== undefined
          ? { ...m, durationRounds: m.durationRounds - 1 }
          : m
      )
      .filter((m) => m.durationRounds === undefined || m.durationRounds > 0);
    return {
      ...tile,
      modifiers: nextModifiers,
    };
  });

  ctx.state = {
    ...ctx.state,
    board: {
      ...ctx.state.board,
      tiles: decayedTiles,
    },
  };

  const settlement: QuotaSettlementSummary = {
    cleared: true,
    waivedByRelic,
    coinsBeforeDeduction,
    coinsDeducted,
    excessCoins,
    interestEarned,
    earlyCashoutTickets,
    roundClearRewardTickets,
  };

  ctx.events.push({
    type: 'QUOTA_SETTLED',
    settlement,
  });

  // 5. 第8ラウンド突破かつ通常モード中なら RUN_VICTORY、それ以外は REWARD_DRAFT へ遷移
  if (
    ctx.state.round.roundNumber ===
      GAME_RULES_CONSTANTS.STANDARD_FINAL_ROUND &&
    !ctx.state.isEndlessMode
  ) {
    transitionPhase(ctx, 'RUN_VICTORY');
    return;
  }

  const tileDraftOptions = generateTileDraftOptions(ctx, 3);
  ctx.state = {
    ...ctx.state,
    rewardDraft: {
      settlement,
      tileDraftOptions,
    },
  };
  transitionPhase(ctx, 'REWARD_DRAFT');
}

/**
 * 移動・イベント解決完了後のターン終了およびラウンド終了判定。
 */
export function completeTurnAfterMovement(ctx: EngineContext): void {
  runHook(ctx, 'ON_TURN_END', {
    turnNumberInRound: ctx.state.round.turnNumberInRound,
    coinsGainedThisTurn: ctx.coinsGainedThisTurn,
  });

  if (ctx.state.phase === 'TILE_CHOICE' && ctx.state.pendingChoice) {
    return;
  }

  if (ctx.state.round.rollsRemaining <= 0) {
    settleRoundQuota(ctx, 0);
  } else {
    transitionPhase(ctx, 'PRE_ROLL');
  }
}

/**
 * 一時ダイス定義IDリストからロール用の仮 DiceInstance 配列を生成する。
 */
function buildTemporaryDiceInstances(
  ctx: EngineContext,
  tempDefIds: readonly string[]
): DiceInstance[] {
  const result: DiceInstance[] = [];
  for (const defId of tempDefIds) {
    const def = ctx.registry.dice[defId];
    if (!def) {
      continue;
    }
    result.push({
      instanceId: nextInstanceId(ctx, 'temp_dice'),
      definitionId: def.id,
      faces: def.defaultFaces.map((f) => ({ ...f })),
    });
  }
  return result;
}

/**
 * `ROLL_DICE` アクションのメインパイプラインを実行する。
 */
export function executeRollDice(ctx: EngineContext): void {
  transitionPhase(ctx, 'ROLLING_AND_MOVING');

  ctx.coinsGainedThisTurn = 0;

  const newRollsRemaining = Math.max(0, ctx.state.round.rollsRemaining - 1);
  const newTurnNumber = ctx.state.round.turnNumberInRound + 1;
  const resetTurnMult = ctx.state.round.roundMultiplier;

  ctx.state = {
    ...ctx.state,
    player: {
      ...ctx.state.player,
      turnLuckBonus: 0,
      relics: ctx.state.player.relics.map((r) =>
        r.triggerCountThisTurn === 0 ? r : { ...r, triggerCountThisTurn: 0 }
      ),
    },
    round: {
      ...ctx.state.round,
      rollsRemaining: newRollsRemaining,
      turnNumberInRound: newTurnNumber,
      turnMultiplier: resetTurnMult,
    },
    stats: {
      ...ctx.state.stats,
      totalRollsExecuted: ctx.state.stats.totalRollsExecuted + 1,
      highestTurnMultiplier: Math.max(
        ctx.state.stats.highestTurnMultiplier,
        resetTurnMult
      ),
    },
  };

  ctx.events.push({
    type: 'ROLLS_REMAINING_CHANGED',
    delta: -1,
    newRemaining: newRollsRemaining,
    source: { kind: 'system', reason: 'roll_dice' },
  });

  runHook(ctx, 'ON_TURN_START', {
    turnNumberInRound: newTurnNumber,
    rollsRemaining: ctx.state.round.rollsRemaining,
  });

  // ON_BEFORE_ROLL 発火（ここで ADD_TEMPORARY_DIE 等が追加される可能性がある）
  const previewUnlockedDice = ctx.state.player.equippedDice.filter(
    (d) => !d.isLocked
  );
  const previewTempDice = buildTemporaryDiceInstances(
    ctx,
    ctx.state.round.temporaryDiceDefIds
  );
  runHook(ctx, 'ON_BEFORE_ROLL', {
    activeDice: [...previewUnlockedDice, ...previewTempDice],
  });

  // 最新の装備ダイス（!isLocked）と一時ダイスを取得し、temporaryDiceDefIds を消費クリア
  const finalUnlockedEquipped = ctx.state.player.equippedDice.filter(
    (d) => !d.isLocked
  );
  const finalTempDice = buildTemporaryDiceInstances(
    ctx,
    ctx.state.round.temporaryDiceDefIds
  );
  if (ctx.state.round.temporaryDiceDefIds.length > 0) {
    ctx.state = {
      ...ctx.state,
      round: {
        ...ctx.state.round,
        temporaryDiceDefIds: [],
      },
    };
  }

  const diceToRoll: DiceInstance[] = [
    ...finalUnlockedEquipped,
    ...finalTempDice,
  ];
  const diceFacesByInstanceId: Record<string, readonly DiceFace[]> = {};
  const individualRolls: IndividualDieRoll[] = [];

  for (const die of diceToRoll) {
    const faces: readonly DiceFace[] =
      die.faces.length > 0
        ? die.faces
        : [{ faceIndex: 0, steps: 1, faceType: 'normal' }];
    diceFacesByInstanceId[die.instanceId] = faces;

    const rolledFaceIndex = ctx.rng.nextInt(0, faces.length - 1);
    const face = faces[rolledFaceIndex];
    individualRolls.push({
      diceInstanceId: die.instanceId,
      diceDefId: die.definitionId,
      rolledFaceIndex,
      face: { ...face },
      effectiveSteps: face.steps,
      rerollCount: 0,
    });
  }

  const rawTotalSteps = individualRolls.reduce(
    (sum, r) => sum + r.effectiveSteps,
    0
  );
  const initialCombos = detectRollCombos(individualRolls);

  ctx.activeRoll = {
    individualRolls,
    rawTotalSteps,
    signedSteps: rawTotalSteps,
    combos: initialCombos,
    diceFacesByInstanceId,
  };

  const initialRollResult = buildRollResultFromActive(ctx.activeRoll);
  ctx.state = {
    ...ctx.state,
    lastRoll: initialRollResult,
  };
  ctx.events.push({
    type: 'DICE_ROLLED',
    roll: initialRollResult,
  });

  // 各ダイス面の即時効果解決
  for (const dieRoll of [...ctx.activeRoll.individualRolls]) {
    resolveDieFaceImmediateEffects(ctx, dieRoll, 0);
  }

  // ON_DICE_ROLLED（振り直しやコンボシナジー、歩数増減）
  runHook(ctx, 'ON_DICE_ROLLED', {
    roll: buildRollResultFromActive(ctx.activeRoll),
  });

  // ON_STEPS_CALCULATED（歩数乗算・逆走化等の最終調整）
  runHook(ctx, 'ON_STEPS_CALCULATED', {
    roll: buildRollResultFromActive(ctx.activeRoll),
    currentSteps: ctx.activeRoll.signedSteps,
  });

  const finalRollResult = buildRollResultFromActive(ctx.activeRoll);
  ctx.activeRoll = undefined;
  ctx.state = {
    ...ctx.state,
    lastRoll: finalRollResult,
  };

  // 1歩ずつの移動＆停止処理
  executeMovementSteps(
    ctx,
    finalRollResult.finalTotalSteps,
    finalRollResult.direction,
    finalRollResult,
    0
  );

  // PROMPT_TILE_CHOICE が発生していたら TILE_CHOICE フェーズで入力待ちする
  if (ctx.state.phase === 'TILE_CHOICE' && ctx.state.pendingChoice) {
    return;
  }

  if (ctx.state.phase === 'GAME_OVER') {
    return;
  }

  completeTurnAfterMovement(ctx);
}

/**
 * `SELECT_TILE_CHOICE` アクションを解決し、中断していたターンを完了させる。
 */
export function executeSelectTileChoice(
  ctx: EngineContext,
  optionId: EventChoiceId
): void {
  const pending = ctx.state.pendingChoice;
  if (!pending) {
    return;
  }
  const option = pending.options.find((opt) => opt.id === optionId);
  if (!option) {
    return;
  }

  const wasShop = ctx.state.shop !== undefined;
  const wasPreRollConsumable =
    !wasShop && pending.source.kind === 'consumable';

  ctx.state = {
    ...ctx.state,
    pendingChoice: undefined,
  };

  transitionPhase(
    ctx,
    wasShop ? 'SHOP' : wasPreRollConsumable ? 'PRE_ROLL' : 'ROLLING_AND_MOVING'
  );

  const coinsBefore = ctx.state.player.coins;
  const hasLoseCoinsEffect = option.effects.some(
    (e) => e.type === 'LOSE_COINS' && e.amount > 0
  );

  resolveEffects(ctx, option.effects, pending.source, 0);

  if (hasLoseCoinsEffect && ctx.state.player.coins < coinsBefore) {
    const spent = coinsBefore - ctx.state.player.coins;
    runHook(ctx, 'ON_COINS_SPENT', {
      amountSpent: spent,
      reason: 'event_choice',
    });
  }

  // 連鎖で新たな選択肢が発生した場合は引き続き入力待ち
  if (ctx.state.phase === 'TILE_CHOICE' && ctx.state.pendingChoice) {
    return;
  }

  if (!wasShop && !wasPreRollConsumable && ctx.state.phase !== 'GAME_OVER') {
    completeTurnAfterMovement(ctx);
  }
}

/**
 * `CASH_OUT_EARLY`（早期精算）を実行する。
 */
export function executeCashOutEarly(ctx: EngineContext): void {
  const unusedRolls = ctx.state.round.rollsRemaining;
  const baseTicketsAwarded =
    unusedRolls * GAME_RULES_CONSTANTS.EARLY_CASHOUT_TICKETS_PER_ROLL;

  ctx.state = {
    ...ctx.state,
    round: {
      ...ctx.state.round,
      rollsRemaining: 0,
    },
    stats: {
      ...ctx.state.stats,
      totalEarlyCashouts: ctx.state.stats.totalEarlyCashouts + 1,
    },
  };

  ctx.events.push({
    type: 'ROLLS_REMAINING_CHANGED',
    delta: -unusedRolls,
    newRemaining: 0,
    source: { kind: 'system', reason: 'early_cashout' },
  });

  ctx.events.push({
    type: 'EARLY_CASHOUT_EXECUTED',
    unusedRolls,
    ticketsAwarded: baseTicketsAwarded,
  });

  if (baseTicketsAwarded > 0) {
    resolveEffects(
      ctx,
      [{ type: 'ADD_TICKETS', amount: baseTicketsAwarded }],
      { kind: 'system', reason: 'early_cashout' }
    );
  }

  runHook(ctx, 'ON_EARLY_CASHOUT', {
    unusedRolls,
    baseTicketsAwarded,
  });

  settleRoundQuota(ctx, baseTicketsAwarded);
}
