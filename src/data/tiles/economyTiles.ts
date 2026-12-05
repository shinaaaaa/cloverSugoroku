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
    name: 'PAYDAY',
    description: '周回：+35🪙・基礎+0.15x。直停止で倍。',
    flavorText: 'モノポリーのGOマスに由来する給料日。1周生き延びた分だけ支払われる。',
    category: 'start',
    rarity: 'common',
    iconKey: 'crown',
    tags: ['lap', 'gold', 'clover'],
    baseShopCoinPrice: 0,
    isOverwriteProtected: true,
    baseCoins: 35,
    baseMult: 0.15,
    hooks: {
      ON_LAP_COMPLETE: (ctx) => {
        const selfTile = getSelfTile(ctx);
        const level = selfTile?.level ?? 1;
        const permCoins = selfTile?.permanentBonusCoins ?? 0;
        const permMult = selfTile?.permanentBonusMult ?? 0;

        const baseLapCoins = 35 * level + permCoins;
        const lapRoundMult = round2(0.15 * level + permMult);

        const effects: GameEffect[] = [
          { type: 'ADD_COINS', amount: baseLapCoins, applyMultiplier: true },
          { type: 'ADD_ROUND_MULT', delta: lapRoundMult },
        ];

        if (ctx.payload.stoppedExactlyOnStart) {
          effects.push(
            { type: 'ADD_COINS', amount: baseLapCoins, applyMultiplier: true },
            { type: 'ADD_TICKETS', amount: 1 },
            { type: 'EMIT_CALLOUT', message: 'PERFECT PAYDAY!', tone: 'jackpot' },
          );
        }
        return effects;
      },
    },
  },
  {
    id: 'tile_dusty_floor',
    name: '空き床',
    description: '停止：+4🪙',
    flavorText: '剥がれたリノリウムの床。小銭がたまに落ちているだけ。',
    category: 'coin',
    rarity: 'common',
    iconKey: 'coins',
    tags: [],
    baseShopCoinPrice: 15,
    baseCoins: 4,
    hooks: {
      ON_TILE_LAND: (ctx) => [
        { type: 'ADD_COINS', amount: calcScaledTileCoins(4, ctx.payload.tile) },
      ],
    },
  },
  {
    id: 'tile_coin_pouch',
    name: '小銭皿',
    description: '停止：+14🪙',
    flavorText: 'レジ横の釣銭トレー。銀貨より銅貨が多い。',
    category: 'coin',
    rarity: 'common',
    iconKey: 'coins',
    tags: ['gold'],
    baseShopCoinPrice: 30,
    baseCoins: 14,
    hooks: {
      ON_TILE_LAND: (ctx) => {
        const { tile } = ctx.payload;
        return [
          { type: 'ADD_COINS', amount: calcScaledTileCoins(14, tile) },
        ];
      },
    },
  },
  {
    id: 'tile_gold_bullion',
    name: '真鍮インゴット',
    description: '停止：+22🪙（所持🎟️1枚につき +6🪙）',
    flavorText: '金塊に似せて磨かれた真鍮の文鎮。重さだけは本物に近い。',
    category: 'coin',
    rarity: 'uncommon',
    iconKey: 'gem',
    tags: ['gold', 'clover'],
    baseShopCoinPrice: 55,
    baseCoins: 22,
    hooks: {
      ON_TILE_LAND: (ctx) => {
        const { tile } = ctx.payload;
        const ticketBonus = ctx.state.player.tickets * 6 * tile.level;
        return [
          {
            type: 'ADD_COINS',
            amount: calcScaledTileCoins(22, tile) + ticketBonus,
          },
        ];
      },
    },
  },
  {
    id: 'tile_compound_bank',
    name: '貸金庫',
    description: '停止：所持金の20%を獲得（無一文なら 0）',
    flavorText: '元本がある者にしか利子はつかないという銀行の原則そのままの箱。',
    category: 'coin',
    rarity: 'rare',
    iconKey: 'coins',
    tags: ['gold', 'shop'],
    baseShopCoinPrice: 80,
    baseCoins: 0,
    hooks: {
      ON_TILE_LAND: (ctx) => {
        const { tile } = ctx.payload;
        const dividend = Math.floor(
          ctx.state.player.coins * (0.2 + (tile.level - 1) * 0.08),
        );
        if (dividend <= 0) {
          return [{ type: 'EMIT_CALLOUT', message: 'NO PRINCIPAL', tone: 'warning' }];
        }
        return [
          { type: 'ADD_COINS', amount: dividend, applyMultiplier: false },
          { type: 'EMIT_CALLOUT', message: `DIVIDEND +${dividend}`, tone: 'positive' },
        ];
      },
    },
  },
  {
    id: 'tile_piggy_bank',
    name: '陶器の豚',
    description: '通過：内部に +12🪙。停止：割って全回収し空き床へ戻る。',
    flavorText: '19世紀の英語「pygg（赤土の壺）」の誤読から生まれた割るための貯金箱。',
    category: 'coin',
    rarity: 'uncommon',
    iconKey: 'coins',
    tags: ['gold', 'pass', 'food'],
    baseShopCoinPrice: 45,
    baseCoins: 10,
    hooks: {
      ON_TILE_PASS: (ctx) => {
        const { tile } = ctx.payload;
        const deposit = 12 * tile.level;
        return [
          {
            type: 'UPGRADE_TILE',
            targetTileInstanceId: tile.instanceId,
            bonusCoinsDelta: deposit,
          },
        ];
      },
      ON_TILE_LAND: (ctx) => {
        const { tile } = ctx.payload;
        const payout = calcScaledTileCoins(10, tile);
        return [
          { type: 'ADD_COINS', amount: payout, applyMultiplier: true },
          {
            type: 'DESTROY_TILE',
            targetTileInstanceId: tile.instanceId,
            replacementTileDefId: 'tile_dusty_floor',
          },
        ];
      },
    },
  },
  {
    id: 'tile_mult_altar',
    name: '倍率印',
    description: '停止：+0.65x（コインは出ない）',
    flavorText: '掛け算の記号『×』は1631年にオートレッドが導入した。0に何を掛けても0になる。',
    category: 'multiplier',
    rarity: 'common',
    iconKey: 'flame',
    tags: ['multiplier'],
    baseShopCoinPrice: 40,
    baseMult: 0.65,
    hooks: {
      ON_TILE_LAND: (ctx) => [
        {
          type: 'ADD_TURN_MULT',
          delta: calcScaledTileMult(0.65, ctx.payload.tile),
        },
      ],
    },
  },
  {
    id: 'tile_overdrive_furnace',
    name: '高炉',
    description: '停止：-15🪙、このターンの倍率 ×1.8',
    flavorText: 'コークスをくべなければ鉄は溶けない。先に燃料を要求する炉。',
    category: 'multiplier',
    rarity: 'rare',
    iconKey: 'flame',
    tags: ['multiplier', 'machine', 'hazard'],
    baseShopCoinPrice: 75,
    baseMult: 0.2,
    hooks: {
      ON_TILE_LAND: (ctx) => {
        const { tile } = ctx.payload;
        const factor = round2(1.8 + (tile.level - 1) * 0.35);
        return [
          { type: 'LOSE_COINS', amount: 15 },
          { type: 'MULTIPLY_TURN_MULT', factor },
        ];
      },
    },
  },
  {
    id: 'tile_emerald_mint',
    name: '私設造幣機',
    description: '停止：現在のターン倍率 × 18🪙 を鋳造',
    flavorText: '倍率が高まっていない時に踏むと、薄いアルミ片しか出てこない。',
    category: 'coin',
    rarity: 'rare',
    iconKey: 'gem',
    tags: ['gold', 'machine', 'multiplier'],
    baseShopCoinPrice: 85,
    baseCoins: 18,
    hooks: {
      ON_TILE_LAND: (ctx) => {
        const { tile } = ctx.payload;
        const raw = Math.floor(
          ctx.state.round.turnMultiplier * calcScaledTileCoins(18, tile),
        );
        return [{ type: 'ADD_COINS', amount: raw, applyMultiplier: true }];
      },
    },
  },
  {
    id: 'tile_vip_lounge',
    name: '奥のソファ',
    description: '停止：利子上限 +15🪙、基礎倍率 +0.2x',
    flavorText: 'スプリングが1本飛び出た合皮のソファ。長く居座る客ほど得をする。',
    category: 'clover',
    rarity: 'epic',
    iconKey: 'crown',
    tags: ['gold', 'shop', 'multiplier'],
    baseShopCoinPrice: 105,
    baseMult: 0.2,
    hooks: {
      ON_TILE_LAND: (ctx) => {
        const { tile } = ctx.payload;
        return [
          { type: 'MODIFY_INTEREST_STATS', interestCapDelta: 15 * tile.level },
          { type: 'ADD_ROUND_MULT', delta: calcScaledTileMult(0.2, tile) },
        ];
      },
    },
  },
];
