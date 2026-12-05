import {
  type EngineStepResult,
  type GameDataRegistry,
  type GameState,
  type IGameEngine,
  type PlayerAction,
} from '../types/game';
import {
  createEngineContext,
  finalizeContextState,
  getRngView,
  transitionPhase,
} from './context';
import { resolveEffects } from './effectResolver';
import { normalizeRelicSlots, runHook } from './hookRunner';
import {
  applyBoardTilePlacement,
  enterShopPhase,
  executeBuyShopOffer,
  executeRerollShop,
} from './shopSystem';
import { createInitialGameState, prepareNextRound } from './stateFactory';
import {
  executeCashOutEarly,
  executeRollDice,
  executeSelectTileChoice,
  generateTileDraftOptions,
} from './turnPipeline';

function reject(state: GameState, reason: string): EngineStepResult {
  return {
    nextState: state,
    events: [],
    rejectedReason: reason,
  };
}

export function dispatchGameAction(
  state: GameState,
  action: PlayerAction,
  registry: GameDataRegistry,
): EngineStepResult {
  if (action.type === 'START_RUN') {
    return createInitialGameState(registry, action.seed);
  }

  const ctx = createEngineContext(state, registry);

  switch (action.type) {
    case 'ADVANCE_ROUND_START': {
      if (state.phase !== 'ROUND_START') {
        return reject(state, 'ラウンド開始フェーズではありません。');
      }
      transitionPhase(ctx, 'PRE_ROLL');
      runHook(ctx, 'ON_ROUND_START', {
        roundNumber: ctx.state.round.roundNumber,
        targetCoins: ctx.state.round.targetCoins,
        startPositionIndex: ctx.state.player.positionIndex,
      });
      break;
    }

    case 'ROLL_DICE': {
      if (state.phase !== 'PRE_ROLL') {
        return reject(state, 'ダイスを振れるフェーズではありません。');
      }
      if (state.round.rollsRemaining <= 0) {
        return reject(state, 'このラウンドの残りロール数がありません。');
      }
      executeRollDice(ctx);
      break;
    }

    case 'CASH_OUT_EARLY': {
      if (state.phase !== 'PRE_ROLL') {
        return reject(state, '早期精算できるフェーズではありません。');
      }
      if (state.round.rollsRemaining <= 0) {
        return reject(state, '残りロールがないため早期精算はできません。');
      }
      if (
        state.player.coins < state.round.targetCoins &&
        !state.round.quotaWaived
      ) {
        return reject(state, 'まだ目標金額（ノルマ）に到達していません。');
      }
      executeCashOutEarly(ctx);
      break;
    }

    case 'USE_CONSUMABLE': {
      if (state.phase !== 'PRE_ROLL' && state.phase !== 'SHOP') {
        return reject(state, '現在消費アイテムは使用できません。');
      }
      const consIndex = state.player.consumables.findIndex(
        (c) => c.instanceId === action.consumableInstanceId,
      );
      if (consIndex < 0) {
        return reject(state, '指定された消費アイテムが見つかりません。');
      }
      const consumable = state.player.consumables[consIndex];
      const def = registry.consumables[consumable.definitionId];
      if (!def) {
        return reject(state, '消費アイテム定義が存在しません。');
      }
      if (!def.usablePhases.includes(state.phase)) {
        return reject(state, 'このフェーズでは使えないアイテムです。');
      }
      if (def.targetType === 'tile') {
        if (!action.targetTileId) {
          return reject(state, '対象の盤面マスを選択してください。');
        }
        const targetTile = state.board.tiles.find(
          (t) => t.instanceId === action.targetTileId,
        );
        if (!targetTile) {
          return reject(state, '対象マスが存在しません。');
        }
      } else if (def.targetType === 'dice' && !action.targetDiceId) {
        return reject(state, '対象のダイスを選択してください。');
      } else if (def.targetType === 'relic' && !action.targetRelicId) {
        return reject(state, '対象のレリックを選択してください。');
      }

      // インベントリから消費除去
      const remainingCons = state.player.consumables.filter(
        (c) => c.instanceId !== consumable.instanceId,
      );
      ctx.state = {
        ...ctx.state,
        player: {
          ...ctx.state.player,
          consumables: remainingCons,
        },
      };

      const effects = def.onUse({
        state: ctx.state,
        registry: ctx.registry,
        consumable,
        targetTileId: action.targetTileId,
        targetDiceId: action.targetDiceId,
        targetRelicId: action.targetRelicId,
        rng: getRngView(ctx),
      });

      resolveEffects(
        ctx,
        effects,
        {
          kind: 'consumable',
          instanceId: consumable.instanceId,
          defId: def.id,
        },
        0,
      );

      runHook(ctx, 'ON_CONSUMABLE_USED', {
        consumable,
        consumableDef: def,
      });
      break;
    }

    case 'REORDER_RELICS': {
      if (state.phase !== 'PRE_ROLL' && state.phase !== 'SHOP') {
        return reject(state, '現在レリックの並び替えはできません。');
      }
      const currentRelics = state.player.relics;
      if (action.orderedRelicInstanceIds.length !== currentRelics.length) {
        return reject(state, 'レリックIDリストの数が一致しません。');
      }
      const byId = new Map(currentRelics.map((r) => [r.instanceId, r]));
      const reordered = [];
      for (const id of action.orderedRelicInstanceIds) {
        const found = byId.get(id);
        if (!found) {
          return reject(state, '存在しないレリックIDが含まれています。');
        }
        byId.delete(id);
        reordered.push(found);
      }
      ctx.state = {
        ...ctx.state,
        player: {
          ...ctx.state.player,
          relics: normalizeRelicSlots(reordered),
        },
      };
      break;
    }

    case 'SELL_RELIC': {
      if (state.phase !== 'PRE_ROLL' && state.phase !== 'SHOP') {
        return reject(state, '現在レリックは売却できません。');
      }
      const target = state.player.relics.find(
        (r) => r.instanceId === action.relicInstanceId,
      );
      if (!target) {
        return reject(state, '売却対象のレリックが見つかりません。');
      }
      const def = registry.relics[target.definitionId];
      const sellCoins = Math.max(0, def?.sellCoinValue ?? 15);
      const remaining = normalizeRelicSlots(
        state.player.relics.filter((r) => r.instanceId !== target.instanceId),
      );
      const newCoins = ctx.state.player.coins + sellCoins;
      ctx.state = {
        ...ctx.state,
        player: {
          ...ctx.state.player,
          coins: newCoins,
          relics: remaining,
        },
        stats: {
          ...ctx.state.stats,
          maxCoinsReached: Math.max(ctx.state.stats.maxCoinsReached, newCoins),
          totalCoinsEarned: ctx.state.stats.totalCoinsEarned + sellCoins,
        },
      };
      if (sellCoins > 0) {
        ctx.events.push({
          type: 'COINS_CHANGED',
          delta: sellCoins,
          newTotal: newCoins,
          source: { kind: 'system', reason: 'sell_relic' },
        });
      }
      runHook(ctx, 'ON_ITEM_SOLD', {
        itemKind: 'relic',
        defId: target.definitionId,
        coinsReceived: sellCoins,
      });
      break;
    }

    case 'SELL_CONSUMABLE': {
      if (state.phase !== 'PRE_ROLL' && state.phase !== 'SHOP') {
        return reject(state, '現在消費アイテムは売却できません。');
      }
      const target = state.player.consumables.find(
        (c) => c.instanceId === action.consumableInstanceId,
      );
      if (!target) {
        return reject(state, '売却対象の消費アイテムが見つかりません。');
      }
      const def = registry.consumables[target.definitionId];
      const sellCoins = Math.max(0, def?.sellCoinValue ?? 10);
      const remaining = state.player.consumables.filter(
        (c) => c.instanceId !== target.instanceId,
      );
      const newCoins = ctx.state.player.coins + sellCoins;
      ctx.state = {
        ...ctx.state,
        player: {
          ...ctx.state.player,
          coins: newCoins,
          consumables: remaining,
        },
        stats: {
          ...ctx.state.stats,
          maxCoinsReached: Math.max(ctx.state.stats.maxCoinsReached, newCoins),
          totalCoinsEarned: ctx.state.stats.totalCoinsEarned + sellCoins,
        },
      };
      if (sellCoins > 0) {
        ctx.events.push({
          type: 'COINS_CHANGED',
          delta: sellCoins,
          newTotal: newCoins,
          source: { kind: 'system', reason: 'sell_consumable' },
        });
      }
      runHook(ctx, 'ON_ITEM_SOLD', {
        itemKind: 'consumable',
        defId: target.definitionId,
        coinsReceived: sellCoins,
      });
      break;
    }

    case 'SELECT_TILE_CHOICE': {
      if (state.phase !== 'TILE_CHOICE' || !state.pendingChoice) {
        return reject(state, '現在選択可能なイベントがありません。');
      }
      const opt = state.pendingChoice.options.find(
        (o) => o.id === action.optionId,
      );
      if (!opt) {
        return reject(state, '無効な選択肢です。');
      }
      if (
        typeof opt.minCoinsRequired === 'number' &&
        state.player.coins < opt.minCoinsRequired
      ) {
        return reject(state, 'この選択肢を選ぶためのコインが足りません。');
      }
      executeSelectTileChoice(ctx, action.optionId);
      break;
    }

    case 'PICK_REWARD_TILE': {
      if (state.phase !== 'REWARD_DRAFT' || !state.rewardDraft) {
        return reject(state, '報酬タイル選択フェーズではありません。');
      }
      if (!state.rewardDraft.tileDraftOptions.includes(action.tileDefId)) {
        return reject(state, '提示された報酬タイル候補に含まれていません。');
      }
      const err = applyBoardTilePlacement(
        ctx,
        action.tileDefId,
        action.targetBoardIndex,
        { kind: 'system', reason: 'reward_draft' },
      );
      if (err) {
        return reject(state, err);
      }
      enterShopPhase(ctx);
      break;
    }

    case 'SKIP_REWARD_TILE': {
      if (state.phase !== 'REWARD_DRAFT') {
        return reject(state, '報酬タイル選択フェーズではありません。');
      }
      enterShopPhase(ctx);
      break;
    }

    case 'BUY_SHOP_OFFER': {
      if (state.phase !== 'SHOP') {
        return reject(state, 'ショップフェーズではありません。');
      }
      const err = executeBuyShopOffer(ctx, action);
      if (err) {
        return reject(state, err);
      }
      break;
    }

    case 'REROLL_SHOP': {
      if (state.phase !== 'SHOP') {
        return reject(state, 'ショップフェーズではありません。');
      }
      const err = executeRerollShop(ctx);
      if (err) {
        return reject(state, err);
      }
      break;
    }

    case 'LEAVE_SHOP': {
      if (state.phase !== 'SHOP') {
        return reject(state, 'ショップフェーズではありません。');
      }
      prepareNextRound(ctx, ctx.state.round.roundNumber + 1);
      break;
    }

    case 'ENTER_ENDLESS_MODE': {
      if (state.phase !== 'RUN_VICTORY') {
        return reject(state, '勝利画面からのみエンドレスモードへ突入できます。');
      }
      const draftOptions = generateTileDraftOptions(ctx, 3);
      ctx.state = {
        ...ctx.state,
        isEndlessMode: true,
        rewardDraft: ctx.state.rewardDraft ?? {
          settlement: {
            cleared: true,
            waivedByRelic: false,
            coinsBeforeDeduction: ctx.state.player.coins,
            coinsDeducted: 0,
            excessCoins: ctx.state.player.coins,
            interestEarned: 0,
            earlyCashoutTickets: 0,
            roundClearRewardTickets: 0,
          },
          tileDraftOptions: draftOptions,
        },
      };
      transitionPhase(ctx, 'REWARD_DRAFT');
      break;
    }
  }

  return {
    nextState: finalizeContextState(ctx),
    events: ctx.events,
  };
}

export const gameEngine: IGameEngine = {
  createInitialState: createInitialGameState,
  dispatch: dispatchGameAction,
};
