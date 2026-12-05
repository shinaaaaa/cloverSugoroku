import {
  type DiceFace,
  type EffectSource,
  type PlayerAction,
  type RelicInstance,
  type ShopOffer,
  type ShopState,
  type TileDefId,
  type TileInstance,
} from '../types/game';
import {
  createFreshTileInstance,
  nextInstanceId,
  transitionPhase,
  type EngineContext,
} from './context';
import { normalizeRelicSlots, runHook } from './hookRunner';
import { instantiateDie } from './stateFactory';

const BASE_REROLL_COST = 25;
const REROLL_COST_INCREMENT = 15;

interface ForgePreset {
  readonly title: string;
  readonly description: string;
  readonly basePrice: number;
  readonly patch: Partial<Omit<DiceFace, 'faceIndex'>>;
}

const DICE_FORGE_PRESETS: readonly ForgePreset[] = [
  {
    title: '面鍛冶：金箔刻印',
    description: '指定したダイスの1面を『黄金面（歩数5 / +30🪙）』に書き換える',
    basePrice: 55,
    patch: { steps: 5, faceType: 'gold', bonusCoins: 30, tags: ['gold'] },
  },
  {
    title: '面鍛冶：四つ葉彫り',
    description: '指定したダイスの1面を『クローバー面（歩数4 / +1🎟️）』に書き換える',
    basePrice: 65,
    patch: { steps: 4, faceType: 'clover', bonusTickets: 1, tags: ['clover'] },
  },
  {
    title: '面鍛冶：倍率ブースト刻印',
    description: '指定したダイスの1面を『倍率面（歩数4 / 倍率+0.6x）』に書き換える',
    basePrice: 60,
    patch: { steps: 4, faceType: 'multiplier', bonusMult: 0.6, tags: ['multiplier'] },
  },
  {
    title: '面鍛冶：高速7歩ギア',
    description: '指定したダイスの1面を『7歩（ラッキー7属性）』に強化する',
    basePrice: 70,
    patch: { steps: 7, faceType: 'normal', bonusCoins: 15, tags: ['lucky_7', 'odd'] },
  },
  {
    title: '面鍛冶：フリーロール刻印',
    description: '指定したダイスの1面を『リロール面（歩数3 / 出るとロール+1）』に書き換える',
    basePrice: 90,
    patch: { steps: 3, faceType: 'reroll', tags: ['chain'] },
  },
];

function pickDistinctRandom<T>(
  ctx: EngineContext,
  pool: readonly T[],
  count: number,
): T[] {
  const copy = [...pool];
  const result: T[] = [];
  const limit = Math.min(count, copy.length);
  for (let i = 0; i < limit; i++) {
    const idx = ctx.rng.nextInt(0, copy.length - 1);
    result.push(copy[idx]);
    copy.splice(idx, 1);
  }
  return result;
}

export function recalculateShopDiscountPrices(shop: ShopState): ShopState {
  const rate = Math.max(0, Math.min(0.9, shop.discountRate));
  return {
    ...shop,
    offers: shop.offers.map((offer) => {
      if (offer.currency !== 'coins') return offer;
      const discounted = Math.max(
        1,
        Math.floor(offer.originalPrice * (1 - rate)),
      );
      return {
        ...offer,
        currentPrice: discounted,
      };
    }),
  };
}

export function generateShopOffers(
  ctx: EngineContext,
  discountRate: number,
): ShopOffer[] {
  const offers: ShopOffer[] = [];
  const ownedRelicDefIds = new Set(
    ctx.state.player.relics.map((r) => r.definitionId),
  );

  // 1. レリック 3枠（未所持優先・チケット購入）
  const allRelics = Object.values(ctx.registry.relics);
  const unownedRelics = allRelics.filter((r) => !ownedRelicDefIds.has(r.id));
  const relicPool = unownedRelics.length >= 3 ? unownedRelics : allRelics;
  for (const relic of pickDistinctRandom(ctx, relicPool, 3)) {
    const price = Math.max(1, relic.shopTicketPrice);
    offers.push({
      offerId: nextInstanceId(ctx, 'offer_relic'),
      item: { itemKind: 'relic', defId: relic.id },
      originalPrice: price,
      currentPrice: price,
      currency: 'tickets',
      isSoldOut: false,
    });
  }

  // 2. 特殊・追加ダイス 1枠（チケット購入）
  const allDice = Object.values(ctx.registry.dice);
  const specialDice = allDice.filter((d) => d.id !== 'dice_standard');
  const pickedDie =
    ctx.rng.pickOne(specialDice.length > 0 ? specialDice : allDice) ??
    allDice[0];
  if (pickedDie) {
    const price = Math.max(1, pickedDie.shopTicketPrice);
    offers.push({
      offerId: nextInstanceId(ctx, 'offer_dice'),
      item: { itemKind: 'dice', defId: pickedDie.id },
      originalPrice: price,
      currentPrice: price,
      currency: 'tickets',
      isSoldOut: false,
    });
  }

  // 3. タイルパック 2枠（余剰コイン購入）
  const placeableTiles = Object.values(ctx.registry.tiles).filter(
    (t) => !t.isOverwriteProtected && t.category !== 'start',
  );
  for (const tile of pickDistinctRandom(ctx, placeableTiles, 2)) {
    const basePrice = Math.max(15, tile.baseShopCoinPrice);
    offers.push({
      offerId: nextInstanceId(ctx, 'offer_tile'),
      item: { itemKind: 'tile_pack', tileDefId: tile.id },
      originalPrice: basePrice,
      currentPrice: Math.max(1, Math.floor(basePrice * (1 - discountRate))),
      currency: 'coins',
      isSoldOut: false,
    });
  }

  // 4. 消費アイテム 2枠（余剰コイン購入）
  const allConsumables = Object.values(ctx.registry.consumables);
  for (const cons of pickDistinctRandom(ctx, allConsumables, 2)) {
    const basePrice = Math.max(15, cons.shopCoinPrice);
    offers.push({
      offerId: nextInstanceId(ctx, 'offer_cons'),
      item: { itemKind: 'consumable', defId: cons.id },
      originalPrice: basePrice,
      currentPrice: Math.max(1, Math.floor(basePrice * (1 - discountRate))),
      currency: 'coins',
      isSoldOut: false,
    });
  }

  // 5. ダイス面鍛冶 1枠（余剰コイン購入）
  const preset =
    ctx.rng.pickOne(DICE_FORGE_PRESETS) ?? DICE_FORGE_PRESETS[0];
  const forgePrice = preset.basePrice + (ctx.state.round.roundNumber - 1) * 8;
  offers.push({
    offerId: nextInstanceId(ctx, 'offer_forge'),
    item: {
      itemKind: 'dice_upgrade',
      title: preset.title,
      description: preset.description,
      patch: preset.patch,
    },
    originalPrice: forgePrice,
    currentPrice: Math.max(1, Math.floor(forgePrice * (1 - discountRate))),
    currency: 'coins',
    isSoldOut: false,
  });

  return offers;
}

/**
 * 盤面の `targetBoardIndex`（1〜23）へ新しいマスを配置する。
 * 既に同じ `TileDefId` のマスがある場合は `level + 1` に強化し、異なる場合は上書き変換する。
 */
export function applyBoardTilePlacement(
  ctx: EngineContext,
  tileDefId: TileDefId,
  targetBoardIndex: number,
  source: EffectSource,
): string | undefined {
  const tileDef = ctx.registry.tiles[tileDefId];
  if (!tileDef) {
    return '指定されたマス定義が存在しません。';
  }
  const boardLen = ctx.state.board.tiles.length;
  if (
    !Number.isInteger(targetBoardIndex) ||
    targetBoardIndex <= 0 ||
    targetBoardIndex >= boardLen
  ) {
    return 'スタートマス（#00）以外の有効なマスを選択してください。';
  }

  const targetTile = ctx.state.board.tiles[targetBoardIndex];
  const targetDef = ctx.registry.tiles[targetTile.definitionId];
  if (targetDef?.isOverwriteProtected) {
    return 'このマスは保護されているため上書きできません。';
  }

  const nextTiles = [...ctx.state.board.tiles];

  if (targetTile.definitionId === tileDefId) {
    // 同一タイル重ね：Lv+1 強化！
    const upgraded: TileInstance = {
      ...targetTile,
      level: targetTile.level + 1,
    };
    nextTiles[targetBoardIndex] = upgraded;
    ctx.state = {
      ...ctx.state,
      board: {
        ...ctx.state.board,
        tiles: nextTiles,
      },
    };
    ctx.events.push({
      type: 'TILE_MUTATED',
      tileIndex: targetBoardIndex,
      tileInstanceId: upgraded.instanceId,
      mutation: 'upgraded',
      source,
    });
    runHook(ctx, 'ON_TILE_MODIFIED', {
      tile: upgraded,
      modificationType: 'upgrade',
      previousDefId: targetTile.definitionId,
    });
    runHook(ctx, 'ON_ITEM_ACQUIRED', {
      itemKind: 'tile',
      defId: tileDefId,
      instanceId: upgraded.instanceId,
    });
    return undefined;
  }

  // 異種タイル上書き変換
  const freshTile = createFreshTileInstance(
    nextInstanceId(ctx, 'tile'),
    tileDefId,
    targetBoardIndex,
  );
  nextTiles[targetBoardIndex] = freshTile;
  ctx.state = {
    ...ctx.state,
    board: {
      ...ctx.state.board,
      tiles: nextTiles,
    },
  };
  ctx.events.push({
    type: 'TILE_MUTATED',
    tileIndex: targetBoardIndex,
    tileInstanceId: freshTile.instanceId,
    mutation: 'transformed',
    source,
  });
  runHook(ctx, 'ON_TILE_MODIFIED', {
    tile: freshTile,
    modificationType: 'transform',
    previousDefId: targetTile.definitionId,
  });
  runHook(ctx, 'ON_ITEM_ACQUIRED', {
    itemKind: 'tile',
    defId: tileDefId,
    instanceId: freshTile.instanceId,
  });
  return undefined;
}

/**
 * 報酬ドラフト終了後にショップを生成して入場する。
 */
export function enterShopPhase(ctx: EngineContext): void {
  const excessCoins = ctx.state.player.coins;
  const initialShop: ShopState = {
    offers: generateShopOffers(ctx, 0),
    rerollCount: 0,
    currentRerollCost: BASE_REROLL_COST,
    freeRerollsRemaining: 0,
    discountRate: 0,
  };

  ctx.state = {
    ...ctx.state,
    rewardDraft: undefined,
    shop: initialShop,
  };

  transitionPhase(ctx, 'SHOP');

  runHook(ctx, 'ON_SHOP_ENTER', {
    roundCleared: ctx.state.round.roundNumber,
    excessCoinsAfterQuota: excessCoins,
  });

  if (ctx.state.shop) {
    ctx.state = {
      ...ctx.state,
      shop: recalculateShopDiscountPrices(ctx.state.shop),
    };
  }
}

export function executeRerollShop(ctx: EngineContext): string | undefined {
  const shop = ctx.state.shop;
  if (!shop) return 'ショップが開いていません。';

  let costPaid = 0;
  let nextFreeRerolls = shop.freeRerollsRemaining;
  let nextRerollCost = shop.currentRerollCost;

  if (nextFreeRerolls > 0) {
    nextFreeRerolls -= 1;
  } else {
    if (ctx.state.player.coins < shop.currentRerollCost) {
      return 'リロールに必要なコインが足りません。';
    }
    costPaid = shop.currentRerollCost;
    const newCoins = ctx.state.player.coins - costPaid;
    ctx.state = {
      ...ctx.state,
      player: {
        ...ctx.state.player,
        coins: newCoins,
      },
    };
    ctx.events.push({
      type: 'COINS_CHANGED',
      delta: -costPaid,
      newTotal: newCoins,
      source: { kind: 'system', reason: 'shop_reroll' },
    });
    nextRerollCost += REROLL_COST_INCREMENT;
  }

  const nextRerollCount = shop.rerollCount + 1;
  const refreshedOffers = generateShopOffers(ctx, shop.discountRate);

  ctx.state = {
    ...ctx.state,
    shop: recalculateShopDiscountPrices({
      ...shop,
      offers: refreshedOffers,
      rerollCount: nextRerollCount,
      currentRerollCost: nextRerollCost,
      freeRerollsRemaining: nextFreeRerolls,
    }),
  };

  if (costPaid > 0) {
    runHook(ctx, 'ON_COINS_SPENT', {
      amountSpent: costPaid,
      reason: 'shop_reroll',
    });
  }

  runHook(ctx, 'ON_SHOP_REROLL', {
    rerollCountThisShop: nextRerollCount,
    costPaid,
  });

  if (ctx.state.shop) {
    ctx.state = {
      ...ctx.state,
      shop: recalculateShopDiscountPrices(ctx.state.shop),
    };
  }

  return undefined;
}

export function executeBuyShopOffer(
  ctx: EngineContext,
  action: Extract<PlayerAction, { readonly type: 'BUY_SHOP_OFFER' }>,
): string | undefined {
  const shop = ctx.state.shop;
  if (!shop) return 'ショップが開いていません。';

  const offerIndex = shop.offers.findIndex((o) => o.offerId === action.offerId);
  if (offerIndex < 0) return '指定された商品が見つかりません。';

  const offer = shop.offers[offerIndex];
  if (offer.isSoldOut) return 'この商品は既に売り切れです。';

  // 通貨残高チェック
  if (offer.currency === 'tickets') {
    if (ctx.state.player.tickets < offer.currentPrice) {
      return 'クローバーチケットが足りません。';
    }
  } else {
    if (ctx.state.player.coins < offer.currentPrice) {
      return 'コインが足りません。';
    }
  }

  const { item } = offer;

  // 個別商品の事前バリデーション
  if (item.itemKind === 'relic') {
    if (!ctx.registry.relics[item.defId]) return 'レリック定義が見つかりません。';
    if (ctx.state.player.relics.length >= ctx.state.player.maxRelicSlots) {
      return 'レリック装備枠が満杯です（不要なレリックを売却すると購入できます）。';
    }
  } else if (item.itemKind === 'consumable') {
    if (!ctx.registry.consumables[item.defId]) {
      return '消費アイテム定義が見つかりません。';
    }
    if (
      ctx.state.player.consumables.length >=
      ctx.state.player.maxConsumableSlots
    ) {
      return '消費アイテム枠が満杯です。';
    }
  } else if (item.itemKind === 'dice') {
    if (!ctx.registry.dice[item.defId]) return 'ダイス定義が見つかりません。';
    if (
      ctx.state.player.equippedDice.length >=
        ctx.state.player.maxEquippedDice &&
      !action.replaceDiceInstanceId
    ) {
      return 'ダイス装備枠が最大（3個）です。入れ替えるダイスを選択してください。';
    }
    if (
      action.replaceDiceInstanceId &&
      !ctx.state.player.equippedDice.some(
        (d) => d.instanceId === action.replaceDiceInstanceId,
      )
    ) {
      return '入れ替え対象のダイスが見つかりません。';
    }
  } else if (item.itemKind === 'tile_pack') {
    if (
      typeof action.targetBoardIndex !== 'number' ||
      action.targetBoardIndex <= 0 ||
      action.targetBoardIndex >= ctx.state.board.tiles.length
    ) {
      return '配置先のマス（#01〜#23）を選択してください。';
    }
    const targetTile = ctx.state.board.tiles[action.targetBoardIndex];
    if (ctx.registry.tiles[targetTile.definitionId]?.isOverwriteProtected) {
      return 'スタートマスには配置できません。';
    }
  } else if (item.itemKind === 'dice_upgrade') {
    const targetDie = action.targetDiceInstanceId
      ? ctx.state.player.equippedDice.find(
          (d) => d.instanceId === action.targetDiceInstanceId,
        )
      : ctx.state.player.equippedDice[0];
    if (!targetDie) return '強化対象のダイスが見つかりません。';
    const fIdx = action.targetFaceIndex ?? 0;
    if (fIdx < 0 || fIdx >= targetDie.faces.length) {
      return '強化対象のダイス面インデックスが不正です。';
    }
  }

  // 支払い実行
  const price = offer.currentPrice;
  if (offer.currency === 'tickets') {
    const nextTickets = ctx.state.player.tickets - price;
    ctx.state = {
      ...ctx.state,
      player: {
        ...ctx.state.player,
        tickets: nextTickets,
      },
    };
    ctx.events.push({
      type: 'TICKETS_CHANGED',
      delta: -price,
      newTotal: nextTickets,
      source: { kind: 'system', reason: 'shop_buy' },
    });
  } else {
    const nextCoins = ctx.state.player.coins - price;
    ctx.state = {
      ...ctx.state,
      player: {
        ...ctx.state.player,
        coins: nextCoins,
      },
    };
    ctx.events.push({
      type: 'COINS_CHANGED',
      delta: -price,
      newTotal: nextCoins,
      source: { kind: 'system', reason: 'shop_buy' },
    });
  }

  // 売り切れマーク更新
  const currentShop = ctx.state.shop!;
  const updatedOffers = [...currentShop.offers];
  updatedOffers[offerIndex] = {
    ...offer,
    isSoldOut: true,
  };
  ctx.state = {
    ...ctx.state,
    shop: {
      ...currentShop,
      offers: updatedOffers,
    },
  };

  // 商品付与実行
  if (item.itemKind === 'relic') {
    const def = ctx.registry.relics[item.defId];
    const newRelic: RelicInstance = {
      instanceId: nextInstanceId(ctx, 'relic'),
      definitionId: def.id,
      slotIndex: ctx.state.player.relics.length,
      usesRemaining: def.maxUses,
      isDisabled: false,
      triggerCountThisTurn: 0,
      triggerCountThisRound: 0,
      triggerCountTotal: 0,
      state: def.initialState ? { ...def.initialState } : {},
    };
    const nextRelics = normalizeRelicSlots([
      ...ctx.state.player.relics,
      newRelic,
    ]);
    ctx.state = {
      ...ctx.state,
      player: {
        ...ctx.state.player,
        relics: nextRelics,
      },
    };
    runHook(ctx, 'ON_ITEM_ACQUIRED', {
      itemKind: 'relic',
      defId: def.id,
      instanceId: newRelic.instanceId,
    });
  } else if (item.itemKind === 'consumable') {
    const def = ctx.registry.consumables[item.defId];
    const newCons = {
      instanceId: nextInstanceId(ctx, 'cons'),
      definitionId: def.id,
    };
    ctx.state = {
      ...ctx.state,
      player: {
        ...ctx.state.player,
        consumables: [...ctx.state.player.consumables, newCons],
      },
    };
    runHook(ctx, 'ON_ITEM_ACQUIRED', {
      itemKind: 'consumable',
      defId: def.id,
      instanceId: newCons.instanceId,
    });
  } else if (item.itemKind === 'dice') {
    const def = ctx.registry.dice[item.defId];
    const newDie = instantiateDie(nextInstanceId(ctx, 'dice'), def);
    let nextDice = [...ctx.state.player.equippedDice];
    if (
      nextDice.length >= ctx.state.player.maxEquippedDice &&
      action.replaceDiceInstanceId
    ) {
      const replaceIdx = nextDice.findIndex(
        (d) => d.instanceId === action.replaceDiceInstanceId,
      );
      if (replaceIdx >= 0) {
        nextDice[replaceIdx] = newDie;
      }
    } else {
      nextDice.push(newDie);
    }
    ctx.state = {
      ...ctx.state,
      player: {
        ...ctx.state.player,
        equippedDice: nextDice,
      },
    };
    runHook(ctx, 'ON_ITEM_ACQUIRED', {
      itemKind: 'dice',
      defId: def.id,
      instanceId: newDie.instanceId,
    });
  } else if (item.itemKind === 'tile_pack') {
    applyBoardTilePlacement(
      ctx,
      item.tileDefId,
      action.targetBoardIndex!,
      { kind: 'system', reason: 'shop_tile_pack' },
    );
  } else if (item.itemKind === 'dice_upgrade') {
    const targetDieId =
      action.targetDiceInstanceId ?? ctx.state.player.equippedDice[0]?.instanceId;
    const faceIdx = action.targetFaceIndex ?? 0;
    ctx.state = {
      ...ctx.state,
      player: {
        ...ctx.state.player,
        equippedDice: ctx.state.player.equippedDice.map((die) => {
          if (die.instanceId !== targetDieId) return die;
          return {
            ...die,
            faces: die.faces.map((f, idx) =>
              idx === faceIdx ? { ...f, ...item.patch, faceIndex: idx } : f,
            ),
          };
        }),
      },
    };
    ctx.events.push({
      type: 'CALLOUT_MESSAGE',
      message: `${item.title} 完了！`,
      tone: 'positive',
      source: { kind: 'system', reason: 'dice_forge' },
    });
  }

  if (offer.currency === 'coins' && price > 0) {
    runHook(ctx, 'ON_COINS_SPENT', {
      amountSpent: price,
      reason: item.itemKind === 'dice_upgrade' ? 'dice_forge' : 'shop_buy',
    });
  }

  if (ctx.state.shop) {
    ctx.state = {
      ...ctx.state,
      shop: recalculateShopDiscountPrices(ctx.state.shop),
    };
  }

  return undefined;
}
