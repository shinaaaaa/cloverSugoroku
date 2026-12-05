import {
  GAME_RULES_CONSTANTS,
  type EffectSource,
  type GameHookType,
  type HookContext,
  type HookHandler,
  type HookPayloadMap,
  type RelicInstance,
  type RelicInstanceId,
  type TileInstance,
  type TileInstanceId,
} from '../types/game';
import {
  getRngView,
  type EngineContext,
} from './context';
import { resolveEffects } from './effectResolver';

/**
 * マスの `remainingTriggers` モディファイアを1消費し、0以下になったものを除去する。
 */
function consumeTileModifierTriggerCounts(
  ctx: EngineContext,
  tileIndex: number,
  expectedInstanceId: TileInstanceId
): void {
  const currentTile = ctx.state.board.tiles[tileIndex];
  if (!currentTile || currentTile.instanceId !== expectedInstanceId) {
    return;
  }
  const hasCountedMod = currentTile.modifiers.some(
    (m) => m.remainingTriggers !== undefined
  );
  if (!hasCountedMod) {
    return;
  }

  const nextModifiers = currentTile.modifiers
    .map((m) =>
      m.remainingTriggers !== undefined
        ? { ...m, remainingTriggers: m.remainingTriggers - 1 }
        : m
    )
    .filter((m) => m.remainingTriggers === undefined || m.remainingTriggers > 0);

  const nextTiles = [...ctx.state.board.tiles];
  nextTiles[tileIndex] = {
    ...currentTile,
    modifiers: nextModifiers,
  };
  ctx.state = {
    ...ctx.state,
    board: {
      ...ctx.state.board,
      tiles: nextTiles,
    },
  };
}

/**
 * 1回分のマス発動パスを実行する。発動した場合は true を返す。
 */
function runSingleTileActivationPass<H extends GameHookType>(
  ctx: EngineContext,
  tileIndex: number,
  hook: H,
  basePayload: HookPayloadMap[H],
  passReason: 'pass' | 'land' | 'retrigger' | 'adjacent',
  depth: number
): boolean {
  if (depth >= GAME_RULES_CONSTANTS.MAX_TRIGGER_DEPTH) {
    return false;
  }

  const currentTile = ctx.state.board.tiles[tileIndex];
  if (!currentTile) {
    return false;
  }
  if (currentTile.modifiers.some((m) => m.type === 'frozen')) {
    return false;
  }

  const tileDef = ctx.registry.tiles[currentTile.definitionId];
  if (!tileDef) {
    return false;
  }

  const handler = tileDef.hooks[hook] as HookHandler<H> | undefined;
  if (!handler) {
    return false;
  }

  // payload 内に tile フィールドがある場合は最新の TileInstance へ更新して渡す
  let effectivePayload = basePayload;
  if (hook === 'ON_TILE_LAND' || hook === 'ON_TILE_PASS') {
    effectivePayload = {
      ...(basePayload as Record<string, unknown>),
      tile: currentTile,
      tileDef,
    } as HookPayloadMap[H];
  }

  const selfSource: EffectSource = {
    kind: 'tile',
    instanceId: currentTile.instanceId,
    defId: currentTile.definitionId,
    tileIndex,
  };

  const prevTileId = ctx.currentTileInstanceId;
  const prevReason = ctx.currentTileTriggerReason;
  ctx.currentTileInstanceId = currentTile.instanceId;
  ctx.currentTileTriggerReason = passReason;

  const hadCloverBlessed = currentTile.modifiers.some(
    (m) => m.type === 'clover_blessed'
  );

  try {
    const hookCtx: HookContext<H> = {
      hook,
      payload: effectivePayload,
      state: ctx.state,
      registry: ctx.registry,
      selfSource,
      triggerDepth: depth,
      rng: getRngView(ctx),
    };

    const effects = handler(hookCtx);

    // 通過フック等で条件不一致により空配列を返した場合は未発動扱いとする
    if (hook === 'ON_TILE_PASS' && effects.length === 0) {
      return false;
    }

    ctx.events.push({
      type: 'TILE_TRIGGERED',
      tileInstanceId: currentTile.instanceId,
      tileDefId: currentTile.definitionId,
      tileIndex,
      reason: passReason,
    });

    if (effects.length > 0) {
      resolveEffects(ctx, effects, selfSource, depth + 1);
    }

    // 'clover_blessed' モディファイア付きマス発動時はチケット+1
    if (hadCloverBlessed) {
      resolveEffects(
        ctx,
        [{ type: 'ADD_TICKETS', amount: 1 }],
        selfSource,
        depth + 1
      );
    }

    consumeTileModifierTriggerCounts(ctx, tileIndex, currentTile.instanceId);

    const latestTile: TileInstance =
      ctx.state.board.tiles[tileIndex] ?? currentTile;
    const latestDef =
      ctx.registry.tiles[latestTile.definitionId] ?? tileDef;

    runHook(
      ctx,
      'ON_TILE_TRIGGERED',
      {
        tile: latestTile,
        tileDef: latestDef,
        triggerReason: passReason,
      },
      depth + 1
    );

    return true;
  } finally {
    ctx.currentTileInstanceId = prevTileId;
    ctx.currentTileTriggerReason = prevReason;
  }
}

/**
 * マスの着地／通過／周回フックを発動し、`frozen`, `amplified`, `clover_blessed`, `fragile` を解決する。
 */
export function activateTileOnHook<H extends GameHookType>(
  ctx: EngineContext,
  tileIndex: number,
  hook: H,
  payload: HookPayloadMap[H],
  reason: 'pass' | 'land',
  depth: number
): void {
  if (depth >= GAME_RULES_CONSTANTS.MAX_TRIGGER_DEPTH) {
    return;
  }

  const initialTile = ctx.state.board.tiles[tileIndex];
  if (!initialTile) {
    return;
  }
  if (initialTile.modifiers.some((m) => m.type === 'frozen')) {
    return;
  }

  const isAmplified = initialTile.modifiers.some((m) => m.type === 'amplified');

  const triggered = runSingleTileActivationPass(
    ctx,
    tileIndex,
    hook,
    payload,
    reason,
    depth
  );

  if (!triggered) {
    return;
  }

  // 'amplified' モディファイアがある場合は追加で1回発動
  if (isAmplified) {
    const afterFirst = ctx.state.board.tiles[tileIndex];
    if (afterFirst && afterFirst.instanceId === initialTile.instanceId) {
      runSingleTileActivationPass(
        ctx,
        tileIndex,
        hook,
        payload,
        'retrigger',
        depth + 1
      );
    }
  }

  // 'fragile' モディファイアがあるマスに停止して発動した後は基本コインマスへ破壊変換
  if (reason === 'land') {
    const afterAll = ctx.state.board.tiles[tileIndex];
    if (
      afterAll &&
      afterAll.instanceId === initialTile.instanceId &&
      afterAll.modifiers.some((m) => m.type === 'fragile')
    ) {
      const tileSource: EffectSource = {
        kind: 'tile',
        instanceId: afterAll.instanceId,
        defId: afterAll.definitionId,
        tileIndex,
      };
      resolveEffects(
        ctx,
        [{ type: 'DESTROY_TILE', targetTileInstanceId: afterAll.instanceId }],
        tileSource,
        depth + 1
      );
    }
  }
}

/**
 * `RETRIGGER_TILE` エフェクトによるマス再発動を解決する。
 */
export function retriggerTileByEffect(
  ctx: EngineContext,
  targetTileInstanceId: TileInstanceId | undefined,
  times: number,
  depth: number
): void {
  if (depth >= GAME_RULES_CONSTANTS.MAX_TRIGGER_DEPTH || times <= 0) {
    return;
  }

  const resolvedId =
    targetTileInstanceId ??
    ctx.currentTileInstanceId ??
    ctx.state.board.tiles[ctx.state.player.positionIndex]?.instanceId;
  if (!resolvedId) {
    return;
  }

  const count = Math.max(0, Math.trunc(times));
  for (let i = 0; i < count; i++) {
    if (depth >= GAME_RULES_CONSTANTS.MAX_TRIGGER_DEPTH) {
      break;
    }
    const tile = ctx.state.board.tiles.find((t) => t.instanceId === resolvedId);
    if (!tile || tile.modifiers.some((m) => m.type === 'frozen')) {
      break;
    }
    const tileDef = ctx.registry.tiles[tile.definitionId];
    if (!tileDef) {
      break;
    }

    const preferPass =
      ctx.currentTileInstanceId === tile.instanceId &&
      ctx.currentTileTriggerReason === 'pass' &&
      Boolean(tileDef.hooks.ON_TILE_PASS);

    if (preferPass && tileDef.hooks.ON_TILE_PASS) {
      runSingleTileActivationPass(
        ctx,
        tile.index,
        'ON_TILE_PASS',
        { tile, tileDef, stepIndex: 1, totalSteps: 1 },
        'retrigger',
        depth
      );
    } else if (tileDef.hooks.ON_TILE_LAND) {
      runSingleTileActivationPass(
        ctx,
        tile.index,
        'ON_TILE_LAND',
        { tile, tileDef, stepsMoved: 0, roll: ctx.state.lastRoll },
        'retrigger',
        depth
      );
    } else if (tileDef.hooks.ON_TILE_PASS) {
      runSingleTileActivationPass(
        ctx,
        tile.index,
        'ON_TILE_PASS',
        { tile, tileDef, stepIndex: 1, totalSteps: 1 },
        'retrigger',
        depth
      );
    } else if (tile.index === 0 && tileDef.hooks.ON_LAP_COMPLETE) {
      runSingleTileActivationPass(
        ctx,
        0,
        'ON_LAP_COMPLETE',
        {
          totalLapsCompleted: ctx.state.board.totalLapsCompleted,
          roundLapsCompleted: ctx.state.board.roundLapsCompleted,
          stoppedExactlyOnStart: ctx.state.player.positionIndex === 0,
        },
        'retrigger',
        depth
      );
    } else {
      break;
    }
  }
}

/**
 * レリック配列の `slotIndex` を 0 から連番に正規化する。
 */
export function normalizeRelicSlots(
  relics: readonly RelicInstance[]
): RelicInstance[] {
  return [...relics]
    .sort((a, b) => a.slotIndex - b.slotIndex)
    .map((r, idx) => (r.slotIndex === idx ? r : { ...r, slotIndex: idx }));
}

/**
 * 単一レリックの指定フック評価（通常評価および `RETRIGGER_RELIC` 共通）。
 */
export function evaluateSingleRelic<H extends GameHookType>(
  ctx: EngineContext,
  relicInstanceId: RelicInstanceId,
  hook: H,
  payload: HookPayloadMap[H],
  depth: number
): void {
  if (depth >= GAME_RULES_CONSTANTS.MAX_TRIGGER_DEPTH) {
    return;
  }

  const relic = ctx.state.player.relics.find(
    (r) => r.instanceId === relicInstanceId
  );
  if (!relic || relic.isDisabled) {
    return;
  }

  const relicDef = ctx.registry.relics[relic.definitionId];
  if (!relicDef) {
    return;
  }

  const handler = relicDef.hooks[hook] as HookHandler<H> | undefined;
  if (!handler) {
    return;
  }

  const selfSource: EffectSource = {
    kind: 'relic',
    instanceId: relic.instanceId,
    defId: relic.definitionId,
    slotIndex: relic.slotIndex,
  };

  // まず条件判定としてハンドラを評価し、空配列なら抽選や耐久消費を行わずスキップする
  const savedRngState = ctx.rng.getState();
  const hookCtx: HookContext<H> = {
    hook,
    payload,
    state: ctx.state,
    registry: ctx.registry,
    selfSource,
    triggerDepth: depth,
    rng: getRngView(ctx),
  };

  const effects = handler(hookCtx);
  if (effects.length === 0) {
    ctx.rng.setState(savedRngState);
    return;
  }

  // 確率発動型レリックの抽選（プレイヤーの実効Luck考慮）
  if (relicDef.baseTriggerChance !== undefined) {
    const triggeredByLuck = ctx.rng.rollChance(relicDef.baseTriggerChance);
    if (!triggeredByLuck) {
      return;
    }
  }

  // トリガー回数統計の更新
  const updatedRelicsBefore = ctx.state.player.relics.map((r) =>
    r.instanceId === relic.instanceId
      ? {
          ...r,
          triggerCountThisTurn: r.triggerCountThisTurn + 1,
          triggerCountThisRound: r.triggerCountThisRound + 1,
          triggerCountTotal: r.triggerCountTotal + 1,
        }
      : r
  );

  ctx.state = {
    ...ctx.state,
    player: {
      ...ctx.state.player,
      relics: updatedRelicsBefore,
    },
    stats: {
      ...ctx.state.stats,
      relicsTriggeredCount: ctx.state.stats.relicsTriggeredCount + 1,
    },
  };

  ctx.events.push({
    type: 'RELIC_TRIGGERED',
    relicInstanceId: relic.instanceId,
    relicDefId: relic.definitionId,
    slotIndex: relic.slotIndex,
    hook,
  });

  resolveEffects(ctx, effects, selfSource, depth + 1);

  // 耐久値（usesRemaining）デクリメント＆0到達での自壊処理
  const relicAfter = ctx.state.player.relics.find(
    (r) => r.instanceId === relic.instanceId
  );
  if (relicAfter && relicAfter.usesRemaining !== undefined) {
    const nextUses = relicAfter.usesRemaining - 1;
    if (nextUses <= 0) {
      const remainingRelics = normalizeRelicSlots(
        ctx.state.player.relics.filter((r) => r.instanceId !== relicAfter.instanceId)
      );
      ctx.state = {
        ...ctx.state,
        player: {
          ...ctx.state.player,
          relics: remainingRelics,
        },
      };
      ctx.events.push({
        type: 'ITEM_DESTROYED',
        itemKind: 'relic',
        instanceId: relicAfter.instanceId,
        defId: relicAfter.definitionId,
      });
      runHook(
        ctx,
        'ON_ITEM_DESTROYED',
        {
          itemKind: 'relic',
          defId: relicAfter.definitionId,
          instanceId: relicAfter.instanceId,
        },
        depth + 1
      );
    } else {
      ctx.state = {
        ...ctx.state,
        player: {
          ...ctx.state.player,
          relics: ctx.state.player.relics.map((r) =>
            r.instanceId === relicAfter.instanceId
              ? { ...r, usesRemaining: nextUses }
              : r
          ),
        },
      };
    }
  }
}

/**
 * ゲーム全体の標準順序に従ってイベントフックを評価する。
 * 評価順序:
 * 1. `round.activeModifier?.hooks`
 * 2. 該当 `TileDefinition.hooks`
 * 3. `player.relics` の `slotIndex` 昇順（左→右）
 */
export function runHook<H extends GameHookType>(
  ctx: EngineContext,
  hook: H,
  payload: HookPayloadMap[H],
  depth = 0
): void {
  if (depth >= GAME_RULES_CONSTANTS.MAX_TRIGGER_DEPTH) {
    return;
  }

  ctx.hookStack.push({ hook, payload } as {
    hook: GameHookType;
    payload: HookPayloadMap[GameHookType];
  });

  try {
    // 1. RoundModifier hooks
    const activeModifier = ctx.state.round.activeModifier;
    const modHandler = activeModifier?.hooks?.[hook] as
      | HookHandler<H>
      | undefined;
    if (activeModifier && modHandler) {
      const modSource: EffectSource = {
        kind: 'round_modifier',
        modifierId: activeModifier.id,
      };
      const modEffects = modHandler({
        hook,
        payload,
        state: ctx.state,
        registry: ctx.registry,
        selfSource: modSource,
        triggerDepth: depth,
        rng: getRngView(ctx),
      });
      if (modEffects.length > 0) {
        resolveEffects(ctx, modEffects, modSource, depth + 1);
      }
    }

    // 2. Tile hooks
    if (hook === 'ON_TILE_LAND') {
      const landPayload = payload as HookPayloadMap['ON_TILE_LAND'];
      activateTileOnHook(
        ctx,
        landPayload.tile.index,
        'ON_TILE_LAND',
        landPayload,
        'land',
        depth
      );
    } else if (hook === 'ON_TILE_PASS') {
      const passPayload = payload as HookPayloadMap['ON_TILE_PASS'];
      activateTileOnHook(
        ctx,
        passPayload.tile.index,
        'ON_TILE_PASS',
        passPayload,
        'pass',
        depth
      );
    } else if (hook === 'ON_LAP_COMPLETE') {
      const lapPayload = payload as HookPayloadMap['ON_LAP_COMPLETE'];
      for (let idx = 0; idx < ctx.state.board.tiles.length; idx++) {
        const tile = ctx.state.board.tiles[idx];
        if (!tile || tile.modifiers.some((m) => m.type === 'frozen')) {
          continue;
        }
        const tileDef = ctx.registry.tiles[tile.definitionId];
        if (!tileDef?.hooks.ON_LAP_COMPLETE) {
          continue;
        }
        activateTileOnHook(
          ctx,
          idx,
          'ON_LAP_COMPLETE',
          lapPayload,
          lapPayload.stoppedExactlyOnStart ? 'land' : 'pass',
          depth
        );
      }
    } else {
      // その他のグローバルフック（ON_ROUND_START / ON_ROUND_END 等）を定義している盤面タイルを評価
      for (let idx = 0; idx < ctx.state.board.tiles.length; idx++) {
        const tile = ctx.state.board.tiles[idx];
        if (!tile || tile.modifiers.some((m) => m.type === 'frozen')) {
          continue;
        }
        const tileDef = ctx.registry.tiles[tile.definitionId];
        const tileHandler = tileDef?.hooks[hook] as HookHandler<H> | undefined;
        if (!tileDef || !tileHandler) {
          continue;
        }
        const tileSource: EffectSource = {
          kind: 'tile',
          instanceId: tile.instanceId,
          defId: tile.definitionId,
          tileIndex: idx,
        };
        const tileEffects = tileHandler({
          hook,
          payload,
          state: ctx.state,
          registry: ctx.registry,
          selfSource: tileSource,
          triggerDepth: depth,
          rng: getRngView(ctx),
        });
        if (tileEffects.length > 0) {
          resolveEffects(ctx, tileEffects, tileSource, depth + 1);
        }
      }
    }

    // 3. Relics in ascending slotIndex order (Left -> Right)
    const orderedRelicIds = [...ctx.state.player.relics]
      .sort((a, b) => a.slotIndex - b.slotIndex)
      .map((r) => r.instanceId);

    for (const relicId of orderedRelicIds) {
      evaluateSingleRelic(ctx, relicId, hook, payload, depth);
    }
  } finally {
    ctx.hookStack.pop();
  }
}
