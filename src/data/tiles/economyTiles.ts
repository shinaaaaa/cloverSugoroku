import type { GameEffect, TileDefinition } from '../../types/game';
import {
  calcScaledTileCoins,
  calcScaledTileMult,
  getSelfTile,
  round2,
} from '../helpers';

export const economyTiles: readonly TileDefinition[] = [
  {
    id: 'tile_start_payday',
    name: 'PAYDAY スタート',
    description:
      '1周通過で+50🪙×Lv＆ラウンド基礎倍率+0.2x×Lv！ぴったり停止すると追加で+60🪙×Lv＆+1🎟️のパーフェクトボーナス！',
    category: 'start',
    rarity: 'common',
    iconKey: 'crown',
    tags: ['lap', 'gold', 'clover'],
    baseShopCoinPrice: 0,
    isOverwriteProtected: true,
    baseCoins: 50,
    baseMult: 0.2,
    hooks: {
      ON_LAP_COMPLETE: (ctx) => {
        const selfTile = getSelfTile(ctx);
        const level = selfTile?.level ?? 1;
        const permCoins = selfTile?.permanentBonusCoins ?? 0;
        const permMult = selfTile?.permanentBonusMult ?? 0;

        const baseLapCoins = 50 * level + permCoins;
        const lapRoundMult = round2(0.2 * level + permMult);

        const effects: GameEffect[] = [
          { type: 'ADD_COINS', amount: baseLapCoins, applyMultiplier: true },
          { type: 'ADD_ROUND_MULT', delta: lapRoundMult },
        ];

        if (ctx.payload.stoppedExactlyOnStart) {
          effects.push(
            { type: 'ADD_COINS', amount: 60 * level, applyMultiplier: true },
            { type: 'ADD_TICKETS', amount: 1 },
            { type: 'EMIT_CALLOUT', message: 'PERFECT PAYDAY!', tone: 'jackpot' },
          );
        } else {
          effects.push({
            type: 'EMIT_CALLOUT',
            message: 'PAYDAY!',
            tone: 'positive',
          });
        }

        return effects;
      },
    },
  },
  {
    id: 'tile_coin_pouch',
    name: '小銭ポーチ',
    description: '停止時、基礎+18🪙×Lvを獲得する素朴な資金源マス。別タイルでの上書き候補にも最適。',
    category: 'coin',
    rarity: 'common',
    iconKey: 'coins',
    tags: ['gold'],
    baseShopCoinPrice: 35,
    baseCoins: 18,
    hooks: {
      ON_TILE_LAND: (ctx) => {
        const { tile } = ctx.payload;
        const coins = calcScaledTileCoins(18, tile);
        const effects: GameEffect[] = [
          { type: 'ADD_COINS', amount: coins, applyMultiplier: true },
        ];
        if (tile.permanentBonusMult > 0) {
          effects.push({ type: 'ADD_TURN_MULT', delta: round2(tile.permanentBonusMult) });
        }
        return effects;
      },
    },
  },
  {
    id: 'tile_gold_bullion',
    name: '金塊の山',
    description:
      '停止時、基礎+36🪙×Lvを獲得！さらに現在所持しているクローバーチケット1枚につき追加+3🪙×Lv！',
    category: 'coin',
    rarity: 'uncommon',
    iconKey: 'gem',
    tags: ['gold', 'clover'],
    baseShopCoinPrice: 55,
    baseCoins: 36,
    hooks: {
      ON_TILE_LAND: (ctx) => {
        const { tile } = ctx.payload;
        const ticketBonus = ctx.state.player.tickets * 3 * tile.level;
        const totalCoins = calcScaledTileCoins(36, tile) + ticketBonus;
        const effects: GameEffect[] = [
          { type: 'ADD_COINS', amount: totalCoins, applyMultiplier: true },
        ];
        if (tile.permanentBonusMult > 0) {
          effects.push({ type: 'ADD_TURN_MULT', delta: round2(tile.permanentBonusMult) });
        }
        return effects;
      },
    },
  },
  {
    id: 'tile_compound_bank',
    name: '複利バンク',
    description:
      '停止時、基礎+20🪙×Lvに加え、現在所持コインの15%×Lv（上限180🪙×Lv）を特別配当として獲得！Lv2以上で利子上限も永続+5🪙！',
    category: 'coin',
    rarity: 'rare',
    iconKey: 'landmark',
    tags: ['gold', 'shop'],
    baseShopCoinPrice: 80,
    baseCoins: 20,
    hooks: {
      ON_TILE_LAND: (ctx) => {
        const { tile } = ctx.payload;
        const base = calcScaledTileCoins(20, tile);
        const dividend = Math.min(
          180 * tile.level,
          Math.floor(ctx.state.player.coins * 0.15 * tile.level),
        );
        const effects: GameEffect[] = [
          { type: 'ADD_COINS', amount: base + dividend, applyMultiplier: true },
          { type: 'EMIT_CALLOUT', message: `DIVIDEND +${dividend}`, tone: 'positive' },
        ];
        if (tile.permanentBonusMult > 0) {
          effects.push({ type: 'ADD_TURN_MULT', delta: round2(tile.permanentBonusMult) });
        }
        if (tile.level >= 2) {
          effects.push({ type: 'MODIFY_INTEREST_STATS', interestCapDelta: 5 });
        }
        return effects;
      },
    },
  },
  {
    id: 'tile_piggy_bank',
    name: '成長豚の貯金箱',
    description:
      '通過されるたびに永続基礎コインが+8🪙×Lvずつ貯金されていき、停止した時に蓄積された全コイン（初期15🪙×Lv＋貯金分）を大放出！',
    category: 'coin',
    rarity: 'uncommon',
    iconKey: 'piggy_bank',
    tags: ['gold', 'pass', 'machine'],
    baseShopCoinPrice: 50,
    baseCoins: 15,
    hooks: {
      ON_TILE_PASS: (ctx) => {
        const { tile } = ctx.payload;
        const deposit = 8 * tile.level;
        return [
          {
            type: 'UPGRADE_TILE',
            targetTileInstanceId: tile.instanceId,
            bonusCoinsDelta: deposit,
          },
          { type: 'EMIT_CALLOUT', message: `SAVE +${deposit}`, tone: 'neutral' },
        ];
      },
      ON_TILE_LAND: (ctx) => {
        const { tile } = ctx.payload;
        const payout = calcScaledTileCoins(15, tile);
        const effects: GameEffect[] = [
          { type: 'ADD_COINS', amount: payout, applyMultiplier: true },
          { type: 'EMIT_CALLOUT', message: 'PIGGY PAYOUT!', tone: 'positive' },
        ];
        if (tile.permanentBonusMult > 0) {
          effects.push({ type: 'ADD_TURN_MULT', delta: round2(tile.permanentBonusMult) });
        }
        return effects;
      },
    },
  },
  {
    id: 'tile_mult_altar',
    name: '倍率の祭壇',
    description: '停止時、このターンの倍率を+0.55x×Lv加算し、基礎+10🪙×Lvを獲得する。',
    category: 'multiplier',
    rarity: 'common',
    iconKey: 'flame',
    tags: ['multiplier'],
    baseShopCoinPrice: 45,
    baseCoins: 10,
    baseMult: 0.55,
    hooks: {
      ON_TILE_LAND: (ctx) => {
        const { tile } = ctx.payload;
        const multDelta = calcScaledTileMult(0.55, tile);
        const coins = calcScaledTileCoins(10, tile);
        return [
          { type: 'ADD_TURN_MULT', delta: multDelta },
          { type: 'ADD_COINS', amount: coins, applyMultiplier: true },
        ];
      },
    },
  },
  {
    id: 'tile_overdrive_furnace',
    name: 'オーバードライブ炉',
    description:
      '停止時、ターン倍率+0.3x×Lvを加算した後、さらにターン倍率を×(1.5 + 0.25×(Lv-1))で乗算し、+18🪙×Lvを獲得する超火力炉！',
    category: 'multiplier',
    rarity: 'rare',
    iconKey: 'zap',
    tags: ['multiplier', 'machine'],
    baseShopCoinPrice: 85,
    baseCoins: 18,
    baseMult: 0.3,
    hooks: {
      ON_TILE_LAND: (ctx) => {
        const { tile } = ctx.payload;
        const multDelta = calcScaledTileMult(0.3, tile);
        const xFactor = round2(1.5 + (tile.level - 1) * 0.25);
        const coins = calcScaledTileCoins(18, tile);
        return [
          { type: 'ADD_TURN_MULT', delta: multDelta },
          { type: 'MULTIPLY_TURN_MULT', factor: xFactor },
          { type: 'ADD_COINS', amount: coins, applyMultiplier: true },
          { type: 'EMIT_CALLOUT', message: `OVERDRIVE ×${xFactor}!`, tone: 'jackpot' },
        ];
      },
    },
  },
  {
    id: 'tile_emerald_mint',
    name: 'エメラルド造幣局',
    description:
      '停止時、基礎+24🪙×Lvに加え、「このランの累計周回数 × 12🪙 × Lv」のボーナス基礎コインを鋳造する！',
    category: 'coin',
    rarity: 'rare',
    iconKey: 'sparkles',
    tags: ['gold', 'lap'],
    baseShopCoinPrice: 75,
    baseCoins: 24,
    hooks: {
      ON_TILE_LAND: (ctx) => {
        const { tile } = ctx.payload;
        const lapScaling = ctx.state.board.totalLapsCompleted * 12 * tile.level;
        const totalCoins = calcScaledTileCoins(24, tile) + lapScaling;
        const effects: GameEffect[] = [
          { type: 'ADD_COINS', amount: totalCoins, applyMultiplier: true },
        ];
        if (tile.permanentBonusMult > 0) {
          effects.push({ type: 'ADD_TURN_MULT', delta: round2(tile.permanentBonusMult) });
        }
        return effects;
      },
    },
  },
  {
    id: 'tile_vip_lounge',
    name: 'クロエのVIPラウンジ',
    description:
      '停止時、+30🪙×Lvを獲得し、次回ショップの無料リロール+1×Lv＆10%割引を予約！さらに空きがあればランダム消費アイテムを1個贈呈！',
    category: 'shop',
    rarity: 'epic',
    iconKey: 'wine',
    tags: ['shop', 'gold', 'clover'],
    baseShopCoinPrice: 95,
    baseCoins: 30,
    hooks: {
      ON_TILE_LAND: (ctx) => {
        const { tile } = ctx.payload;
        const coins = calcScaledTileCoins(30, tile);
        const effects: GameEffect[] = [
          { type: 'ADD_COINS', amount: coins, applyMultiplier: true },
          {
            type: 'MODIFY_SHOP_STATE',
            freeRerollsDelta: tile.level,
            discountRateDelta: 0.1,
          },
          { type: 'GRANT_CONSUMABLE' },
          { type: 'EMIT_CALLOUT', message: 'VIP SERVICE♡', tone: 'positive' },
        ];
        if (tile.permanentBonusMult > 0) {
          effects.push({ type: 'ADD_TURN_MULT', delta: round2(tile.permanentBonusMult) });
        }
        return effects;
      },
    },
  },
];
