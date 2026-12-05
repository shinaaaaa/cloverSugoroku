import type { GameEffect, TileDefinition } from '../../types/game';
import {
  calcScaledTileCoins,
  calcScaledTileMult,
  getAdjacentTiles,
  round2,
} from '../helpers';

export const synergyTiles: readonly TileDefinition[] = [
  {
    id: 'tile_clover_patch',
    name: '四つ葉の鉢',
    description: '停止：+6🪙、45%で +1🎟️',
    flavorText: 'シロツメクサの小葉が4枚になる確率は自然界では約1万分の1とされる。',
    category: 'clover',
    rarity: 'common',
    iconKey: 'clover',
    tags: ['clover'],
    baseShopCoinPrice: 40,
    baseCoins: 6,
    hooks: {
      ON_TILE_LAND: (ctx) => {
        const { tile } = ctx.payload;
        const effects: GameEffect[] = [
          { type: 'ADD_COINS', amount: calcScaledTileCoins(6, tile) },
        ];
        if (ctx.rng.rollChance(0.45)) {
          effects.push({ type: 'ADD_TICKETS', amount: tile.level >= 3 ? 2 : 1 });
        }
        return effects;
      },
    },
  },
  {
    id: 'tile_golden_clover_tree',
    name: '金メッキの四つ葉',
    description: '停止：所持🎟️ × 14🪙、その代わり -1🎟️',
    flavorText: '標本を樹脂と金箔で固めた置物。チケットを喰って現金に変える。',
    category: 'clover',
    rarity: 'epic',
    iconKey: 'sparkles',
    tags: ['clover', 'gold'],
    baseShopCoinPrice: 100,
    baseCoins: 10,
    hooks: {
      ON_TILE_LAND: (ctx) => {
        const { tile } = ctx.payload;
        const tickets = ctx.state.player.tickets;
        if (tickets <= 0) {
          return [{ type: 'EMIT_CALLOUT', message: 'NO TICKETS', tone: 'warning' }];
        }
        const payout = tickets * 14 * tile.level;
        return [
          { type: 'ADD_TICKETS', amount: -1 },
          { type: 'ADD_COINS', amount: payout, applyMultiplier: true },
        ];
      },
    },
  },
  {
    id: 'tile_toll_gate',
    name: '検札ゲート',
    description: '通過：+0.25x。停止すると -12🪙。',
    flavorText: '立ち止まる人間からは入場料を取り、通り抜ける人間だけを通す改札機。',
    category: 'gate',
    rarity: 'common',
    iconKey: 'compass',
    tags: ['pass', 'multiplier'],
    baseShopCoinPrice: 45,
    baseMult: 0.25,
    hooks: {
      ON_TILE_PASS: (ctx) => [
        { type: 'ADD_TURN_MULT', delta: calcScaledTileMult(0.25, ctx.payload.tile) },
      ],
      ON_TILE_LAND: () => [
        { type: 'LOSE_COINS', amount: 12 },
        { type: 'EMIT_CALLOUT', message: 'LOITER FEE -12', tone: 'warning' },
      ],
    },
  },
  {
    id: 'tile_clover_arch',
    name: '緑ネオンの門',
    description: '通過：25%で +1🎟️。停止：幸運 +1.0。',
    flavorText: '安定器が劣化してジーッと鳴っている緑色のネオン管。',
    category: 'gate',
    rarity: 'uncommon',
    iconKey: 'clover',
    tags: ['pass', 'clover', 'lap'],
    baseShopCoinPrice: 60,
    hooks: {
      ON_TILE_PASS: (ctx) => {
        if (ctx.rng.rollChance(0.25)) {
          return [{ type: 'ADD_TICKETS', amount: 1 }];
        }
        return [];
      },
      ON_TILE_LAND: (ctx) => [
        {
          type: 'ADD_LUCK',
          delta: round2(1.0 * ctx.payload.tile.level),
          duration: 'round',
        },
      ],
    },
  },
  {
    id: 'tile_charge_pylon',
    name: '蓄電コンデンサ',
    description: '通過：充電+1。停止：充電×22🪙を放電しリセット。',
    flavorText: 'ライデン瓶以来の原理そのままに、溜め込むまでは触れても何も起きない。',
    category: 'gate',
    rarity: 'uncommon',
    iconKey: 'zap',
    tags: ['pass', 'machine', 'gold'],
    baseShopCoinPrice: 55,
    hooks: {
      ON_TILE_PASS: (ctx) => [
        {
          type: 'UPGRADE_TILE',
          targetTileInstanceId: ctx.payload.tile.instanceId,
          chargesDelta: 1,
        },
      ],
      ON_TILE_LAND: (ctx) => {
        const { tile } = ctx.payload;
        if (tile.charges <= 0) {
          return [{ type: 'EMIT_CALLOUT', message: '0 CHARGE', tone: 'neutral' }];
        }
        const payout = tile.charges * 22 * tile.level;
        return [
          { type: 'ADD_COINS', amount: payout, applyMultiplier: true },
          {
            type: 'UPGRADE_TILE',
            targetTileInstanceId: tile.instanceId,
            chargesDelta: -tile.charges,
          },
        ];
      },
    },
  },
  {
    id: 'tile_boost_coil',
    name: '加速バネ',
    description: '停止：そのまま +3歩 弾き飛ばす',
    flavorText: 'ピンボール台のバンパーから外された電磁ソレノイド。',
    category: 'warp',
    rarity: 'common',
    iconKey: 'zap',
    tags: ['warp', 'lap'],
    baseShopCoinPrice: 40,
    hooks: {
      ON_TILE_LAND: (ctx) => [
        { type: 'MOVE_EXTRA_STEPS', steps: 2 + ctx.payload.tile.level },
      ],
    },
  },
  {
    id: 'tile_mini_slot',
    name: '卓上スロット',
    description: '停止：-8🪙 で回転。30%で +65🪙、5%で +220🪙。',
    flavorText: '1895年にサンフランシスコで発明された『リバティ・ベル』の小型模造品。',
    category: 'gamble',
    rarity: 'common',
    iconKey: 'dice',
    tags: ['gamble', 'gold'],
    baseShopCoinPrice: 45,
    baseCoins: 65,
    hooks: {
      ON_TILE_LAND: (ctx) => {
        const { tile } = ctx.payload;
        const effects: GameEffect[] = [{ type: 'LOSE_COINS', amount: 8 }];
        if (ctx.rng.rollChance(0.05)) {
          effects.push(
            { type: 'ADD_COINS', amount: 220 * tile.level, applyMultiplier: true },
            { type: 'ADD_TICKETS', amount: 1 },
            { type: 'EMIT_CALLOUT', message: '777 JACKPOT', tone: 'jackpot' },
          );
        } else if (ctx.rng.rollChance(0.3)) {
          effects.push(
            { type: 'ADD_COINS', amount: 65 * tile.level, applyMultiplier: true },
          );
        } else {
          effects.push({ type: 'EMIT_CALLOUT', message: 'BLANK', tone: 'neutral' });
        }
        return effects;
      },
    },
  },
  {
    id: 'tile_lucky_seven_vault',
    name: '7番金庫',
    description: '停止：歩数が7か奇数なら +38🪙、偶数なら閉鎖(0)',
    flavorText: '西洋数秘術で7は完全数とされる。偶数の振動ではダイヤルが噛み合わない。',
    category: 'coin',
    rarity: 'rare',
    iconKey: 'star',
    tags: ['lucky_7', 'odd', 'gold'],
    baseShopCoinPrice: 70,
    baseCoins: 38,
    hooks: {
      ON_TILE_LAND: (ctx) => {
        const { tile, stepsMoved } = ctx.payload;
        if (stepsMoved === 7) {
          return [
            { type: 'MULTIPLY_TURN_MULT', factor: 1.7 },
            { type: 'ADD_COINS', amount: calcScaledTileCoins(55, tile) },
            { type: 'EMIT_CALLOUT', message: 'EXACT SEVEN', tone: 'jackpot' },
          ];
        }
        if (stepsMoved % 2 === 1) {
          return [{ type: 'ADD_COINS', amount: calcScaledTileCoins(38, tile) }];
        }
        return [{ type: 'EMIT_CALLOUT', message: 'LOCKED (EVEN)', tone: 'warning' }];
      },
    },
  },
  {
    id: 'tile_mirror_shrine',
    name: '合わせ鏡',
    description: '停止：両隣のマスを発動させる',
    flavorText: '2枚の鏡を向かい合わせると虚像が無限に続く現象を利用した光学仕掛け。',
    category: 'clover',
    rarity: 'epic',
    iconKey: 'repeat',
    tags: ['chain'],
    baseShopCoinPrice: 95,
    hooks: {
      ON_TILE_LAND: (ctx) => {
        if (ctx.triggerDepth > 1) return [];
        const neighbors = getAdjacentTiles(
          ctx.state.board.tiles,
          ctx.payload.tile.index,
        );
        return neighbors.map((n) => ({
          type: 'RETRIGGER_TILE' as const,
          targetTileInstanceId: n.instanceId,
          times: 1,
        }));
      },
    },
  },
  {
    id: 'tile_odd_even_reactor',
    name: '丁半盤',
    description: '停止：偶数歩なら ×1.5、奇数歩なら +26🪙',
    flavorText: '江戸時代の賭場で使われたサイコロ2個の合計が丁（偶数）か半（奇数）かを競う盆。',
    category: 'multiplier',
    rarity: 'uncommon',
    iconKey: 'dice',
    tags: ['odd', 'even', 'gamble'],
    baseShopCoinPrice: 55,
    baseCoins: 26,
    hooks: {
      ON_TILE_LAND: (ctx) => {
        const { tile, stepsMoved } = ctx.payload;
        if (stepsMoved % 2 === 0) {
          return [
            {
              type: 'MULTIPLY_TURN_MULT',
              factor: round2(1.5 + (tile.level - 1) * 0.2),
            },
          ];
        }
        return [{ type: 'ADD_COINS', amount: calcScaledTileCoins(26, tile) }];
      },
    },
  },
];
