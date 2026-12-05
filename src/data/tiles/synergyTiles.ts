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
    name: '四つ葉の群生地',
    description:
      '停止時、基礎+14🪙×Lvとクローバーチケット+1🎟️（Lv3以上で+2🎟️）を獲得し、このターンの幸運+0.5×Lv！',
    category: 'clover',
    rarity: 'common',
    iconKey: 'clover',
    tags: ['clover'],
    baseShopCoinPrice: 45,
    baseCoins: 14,
    hooks: {
      ON_TILE_LAND: (ctx) => {
        const { tile } = ctx.payload;
        const coins = calcScaledTileCoins(14, tile);
        const tickets = tile.level >= 3 ? 2 : 1;
        const effects: GameEffect[] = [
          { type: 'ADD_COINS', amount: coins, applyMultiplier: true },
          { type: 'ADD_TICKETS', amount: tickets },
          { type: 'ADD_LUCK', delta: round2(0.5 * tile.level), duration: 'turn' },
        ];
        if (tile.permanentBonusMult > 0) {
          effects.push({ type: 'ADD_TURN_MULT', delta: round2(tile.permanentBonusMult) });
        }
        return effects;
      },
    },
  },
  {
    id: 'tile_golden_clover_tree',
    name: '黄金四つ葉の霊木',
    description:
      '停止時、チケット+1🎟️×Lv＆ターン倍率+0.4x×Lv！さらに「所持チケット数×8🪙×Lv＋基礎24🪙×Lv」の黄金葉コインが降り注ぐ！',
    category: 'clover',
    rarity: 'epic',
    iconKey: 'sparkles',
    tags: ['clover', 'gold', 'multiplier'],
    baseShopCoinPrice: 105,
    baseCoins: 24,
    baseMult: 0.4,
    hooks: {
      ON_TILE_LAND: (ctx) => {
        const { tile } = ctx.payload;
        const multDelta = calcScaledTileMult(0.4, tile);
        const ticketCoinBonus = ctx.state.player.tickets * 8 * tile.level;
        const totalCoins = calcScaledTileCoins(24, tile) + ticketCoinBonus;
        return [
          { type: 'ADD_TICKETS', amount: tile.level },
          { type: 'ADD_TURN_MULT', delta: multDelta },
          { type: 'ADD_COINS', amount: totalCoins, applyMultiplier: true },
          { type: 'EMIT_CALLOUT', message: 'GOLDEN CLOVER!', tone: 'jackpot' },
        ];
      },
    },
  },
  {
    id: 'tile_toll_gate',
    name: 'ネオン通行ゲート',
    description:
      '【通過＆停止】通過するだけでもターン倍率+0.25x×Lv＆+10🪙×Lvを獲得！そのまま上に停止した場合もきっちり発動する周回エンジンの要。',
    category: 'gate',
    rarity: 'common',
    iconKey: 'door_open',
    tags: ['pass', 'multiplier', 'gold'],
    baseShopCoinPrice: 50,
    baseCoins: 10,
    baseMult: 0.25,
    hooks: {
      ON_TILE_PASS: (ctx) => {
        const { tile } = ctx.payload;
        return [
          { type: 'ADD_TURN_MULT', delta: calcScaledTileMult(0.25, tile) },
          { type: 'ADD_COINS', amount: calcScaledTileCoins(10, tile), applyMultiplier: true },
        ];
      },
      ON_TILE_LAND: (ctx) => {
        const { tile } = ctx.payload;
        return [
          { type: 'ADD_TURN_MULT', delta: calcScaledTileMult(0.25, tile) },
          { type: 'ADD_COINS', amount: calcScaledTileCoins(12, tile), applyMultiplier: true },
        ];
      },
    },
  },
  {
    id: 'tile_clover_arch',
    name: 'クローバーアーチ門',
    description:
      '【通過＆停止】通過時に+8🪙×Lv＆基礎35%（幸運で上昇）の確率で+1🎟️！停止時は確定で+1🎟️×Lv＆+18🪙×Lvを獲得！',
    category: 'gate',
    rarity: 'uncommon',
    iconKey: 'rainbow',
    tags: ['pass', 'clover', 'lap'],
    baseShopCoinPrice: 65,
    baseCoins: 8,
    hooks: {
      ON_TILE_PASS: (ctx) => {
        const { tile } = ctx.payload;
        const effects: GameEffect[] = [
          { type: 'ADD_COINS', amount: calcScaledTileCoins(8, tile), applyMultiplier: true },
        ];
        if (tile.permanentBonusMult > 0) {
          effects.push({ type: 'ADD_TURN_MULT', delta: round2(tile.permanentBonusMult) });
        }
        if (ctx.rng.rollChance(0.35)) {
          effects.push(
            { type: 'ADD_TICKETS', amount: 1 },
            { type: 'EMIT_CALLOUT', message: 'LUCKY ARCH +1🎟️', tone: 'positive' },
          );
        }
        return effects;
      },
      ON_TILE_LAND: (ctx) => {
        const { tile } = ctx.payload;
        const effects: GameEffect[] = [
          { type: 'ADD_TICKETS', amount: tile.level },
          { type: 'ADD_COINS', amount: calcScaledTileCoins(18, tile), applyMultiplier: true },
        ];
        if (tile.permanentBonusMult > 0) {
          effects.push({ type: 'ADD_TURN_MULT', delta: round2(tile.permanentBonusMult) });
        }
        return effects;
      },
    },
  },
  {
    id: 'tile_charge_pylon',
    name: '蓄電パイロン',
    description:
      '【通過＆停止】通過されるたびにこのマスの永続倍率ボーナスが+0.15x×Lvずつ充電されつつターン倍率加算！停止時は高出力倍率＋20🪙×Lvを放出！',
    category: 'gate',
    rarity: 'rare',
    iconKey: 'zap',
    tags: ['pass', 'machine', 'multiplier'],
    baseShopCoinPrice: 75,
    baseCoins: 20,
    baseMult: 0.2,
    hooks: {
      ON_TILE_PASS: (ctx) => {
        const { tile } = ctx.payload;
        const chargeDelta = round2(0.15 * tile.level);
        return [
          {
            type: 'UPGRADE_TILE',
            targetTileInstanceId: tile.instanceId,
            bonusMultDelta: chargeDelta,
            chargesDelta: 1,
          },
          { type: 'ADD_TURN_MULT', delta: calcScaledTileMult(0.2, tile) },
        ];
      },
      ON_TILE_LAND: (ctx) => {
        const { tile } = ctx.payload;
        return [
          { type: 'ADD_TURN_MULT', delta: calcScaledTileMult(0.4, tile) },
          { type: 'ADD_COINS', amount: calcScaledTileCoins(20, tile), applyMultiplier: true },
          { type: 'EMIT_CALLOUT', message: 'PYLON SURGE!', tone: 'positive' },
        ];
      },
    },
  },
  {
    id: 'tile_boost_coil',
    name: '加速コイル',
    description:
      '通過時はターン倍率+0.2x×Lv＆+8🪙×Lv！停止すると+10🪙×Lvを獲得しつつ電撃カタパルトで追加+(2+Lv)歩（Lv1で+3歩）一気に前進する！',
    category: 'warp',
    rarity: 'uncommon',
    iconKey: 'rocket',
    tags: ['warp', 'pass', 'lap'],
    baseShopCoinPrice: 60,
    baseCoins: 10,
    baseMult: 0.2,
    hooks: {
      ON_TILE_PASS: (ctx) => {
        const { tile } = ctx.payload;
        return [
          { type: 'ADD_TURN_MULT', delta: calcScaledTileMult(0.2, tile) },
          { type: 'ADD_COINS', amount: calcScaledTileCoins(8, tile), applyMultiplier: true },
        ];
      },
      ON_TILE_LAND: (ctx) => {
        const { tile } = ctx.payload;
        const extraSteps = 2 + tile.level; // Lv1 => +3 steps!
        const effects: GameEffect[] = [
          { type: 'ADD_TURN_MULT', delta: calcScaledTileMult(0.2, tile) },
          { type: 'ADD_COINS', amount: calcScaledTileCoins(10, tile), applyMultiplier: true },
        ];
        if (ctx.triggerDepth <= 3) {
          effects.push(
            { type: 'EMIT_CALLOUT', message: `BOOST +${extraSteps}!`, tone: 'positive' },
            { type: 'MOVE_EXTRA_STEPS', steps: extraSteps, direction: 1 },
          );
        }
        return effects;
      },
    },
  },
  {
    id: 'tile_mini_slot',
    name: 'ネオンスロットマシン',
    description:
      '停止時、幸運補正つきリール抽選！大当たり(基礎25%)で+90🪙×Lv＆+2🎟️！中当たり(基礎55%)で+36🪙×Lv＆倍率+0.5x×Lv！外れても参加賞コイン！',
    category: 'gamble',
    rarity: 'uncommon',
    iconKey: 'dice',
    tags: ['gamble', 'clover', 'machine'],
    baseShopCoinPrice: 55,
    baseCoins: 12,
    hooks: {
      ON_TILE_LAND: (ctx) => {
        const { tile } = ctx.payload;
        const effects: GameEffect[] = [];
        if (tile.permanentBonusMult > 0) {
          effects.push({ type: 'ADD_TURN_MULT', delta: round2(tile.permanentBonusMult) });
        }

        if (ctx.rng.rollChance(0.25)) {
          effects.push(
            { type: 'ADD_COINS', amount: calcScaledTileCoins(90, tile), applyMultiplier: true },
            { type: 'ADD_TICKETS', amount: 2 },
            { type: 'EMIT_CALLOUT', message: '777 JACKPOT!!', tone: 'jackpot' },
          );
        } else if (ctx.rng.rollChance(0.55)) {
          effects.push(
            { type: 'ADD_TURN_MULT', delta: round2(0.5 * tile.level) },
            { type: 'ADD_COINS', amount: calcScaledTileCoins(36, tile), applyMultiplier: true },
            { type: 'EMIT_CALLOUT', message: 'SLOT HIT!', tone: 'positive' },
          );
        } else {
          effects.push(
            { type: 'ADD_COINS', amount: calcScaledTileCoins(12, tile), applyMultiplier: true },
            { type: 'EMIT_CALLOUT', message: 'NEAR MISS...', tone: 'neutral' },
          );
        }
        return effects;
      },
    },
  },
  {
    id: 'tile_lucky_seven_vault',
    name: 'ラッキーセブン金庫',
    description:
      '停止時、+21🪙×Lv＆倍率+0.35x×Lv（7/14/21番配置なら共鳴で+21🪙×Lv追加）！さらに出目合計7や7歩移動で停止すると大解錠：+77🪙×Lv＆ターン倍率×1.7＆+1🎟️！',
    category: 'gamble',
    rarity: 'rare',
    iconKey: 'vault',
    tags: ['lucky_7', 'gold', 'gamble'],
    baseShopCoinPrice: 80,
    baseCoins: 21,
    baseMult: 0.35,
    hooks: {
      ON_TILE_LAND: (ctx) => {
        const { tile, stepsMoved, roll } = ctx.payload;
        const isSevenSlot = tile.index > 0 && tile.index % 7 === 0;
        const hasSevenRoll =
          stepsMoved === 7 ||
          (stepsMoved > 0 && stepsMoved % 7 === 0) ||
          roll?.rawTotalSteps === 7 ||
          Boolean(roll?.combos.includes('lucky_seven')) ||
          Boolean(roll?.individualRolls.some((r) => r.effectiveSteps === 7 || r.face.steps === 7));

        let coins = calcScaledTileCoins(21, tile);
        if (isSevenSlot) {
          coins += 21 * tile.level;
        }

        const effects: GameEffect[] = [
          { type: 'ADD_TURN_MULT', delta: calcScaledTileMult(0.35, tile) },
        ];

        if (hasSevenRoll) {
          coins += 77 * tile.level;
          effects.push(
            { type: 'MULTIPLY_TURN_MULT', factor: 1.7 },
            { type: 'ADD_COINS', amount: coins, applyMultiplier: true },
            { type: 'ADD_TICKETS', amount: 1 },
            { type: 'EMIT_CALLOUT', message: 'LUCKY 7 VAULT CRACKED!!', tone: 'jackpot' },
          );
        } else {
          effects.push({ type: 'ADD_COINS', amount: coins, applyMultiplier: true });
        }

        return effects;
      },
    },
  },
  {
    id: 'tile_mirror_shrine',
    name: '鏡の祭壇',
    description:
      '停止時、両隣マスの永続コインを+6🪙×Lv強化し、装備中の左端レリックと右端レリックをそれぞれ再発動させる！さらに倍率+0.3x×Lv＆+15🪙×Lv！',
    category: 'multiplier',
    rarity: 'epic',
    iconKey: 'copy',
    tags: ['chain', 'multiplier'],
    baseShopCoinPrice: 100,
    baseCoins: 15,
    baseMult: 0.3,
    hooks: {
      ON_TILE_LAND: (ctx) => {
        const { tile } = ctx.payload;
        const effects: GameEffect[] = [
          { type: 'ADD_TURN_MULT', delta: calcScaledTileMult(0.3, tile) },
          { type: 'ADD_COINS', amount: calcScaledTileCoins(15, tile), applyMultiplier: true },
        ];

        const neighbors = getAdjacentTiles(ctx.state.board.tiles, tile.index);
        for (const neighbor of neighbors) {
          effects.push({
            type: 'UPGRADE_TILE',
            targetTileInstanceId: neighbor.instanceId,
            bonusCoinsDelta: 6 * tile.level,
          });
        }

        if (ctx.triggerDepth <= 2 && ctx.state.player.relics.length > 0) {
          const sorted = [...ctx.state.player.relics].sort((a, b) => a.slotIndex - b.slotIndex);
          const firstRelic = sorted[0];
          const lastRelic = sorted[sorted.length - 1];
          effects.push({
            type: 'RETRIGGER_RELIC',
            targetRelicInstanceId: firstRelic.instanceId,
            times: tile.level,
          });
          if (lastRelic.instanceId !== firstRelic.instanceId) {
            effects.push({
              type: 'RETRIGGER_RELIC',
              targetRelicInstanceId: lastRelic.instanceId,
              times: tile.level,
            });
          }
          effects.push({ type: 'EMIT_CALLOUT', message: 'MIRROR ECHO!', tone: 'positive' });
        }

        return effects;
      },
    },
  },
  {
    id: 'tile_odd_even_reactor',
    name: '奇偶リアクター',
    description:
      '停止時、移動歩数が「偶数」なら+30🪙×Lv＆ターン倍率+0.4x×Lv！「奇数」ならターン倍率×(1.4 + 0.15×(Lv-1))乗算＆+16🪙×Lv！',
    category: 'multiplier',
    rarity: 'uncommon',
    iconKey: 'scale',
    tags: ['odd', 'even', 'multiplier', 'machine'],
    baseShopCoinPrice: 55,
    baseCoins: 16,
    baseMult: 0.4,
    hooks: {
      ON_TILE_LAND: (ctx) => {
        const { tile, stepsMoved } = ctx.payload;
        if (stepsMoved % 2 === 0) {
          return [
            { type: 'ADD_TURN_MULT', delta: calcScaledTileMult(0.4, tile) },
            { type: 'ADD_COINS', amount: calcScaledTileCoins(30, tile), applyMultiplier: true },
            { type: 'EMIT_CALLOUT', message: 'EVEN CHARGE!', tone: 'positive' },
          ];
        }
        const oddFactor = round2(1.4 + (tile.level - 1) * 0.15);
        const effects: GameEffect[] = [];
        if (tile.permanentBonusMult > 0) {
          effects.push({ type: 'ADD_TURN_MULT', delta: round2(tile.permanentBonusMult) });
        }
        effects.push(
          { type: 'MULTIPLY_TURN_MULT', factor: oddFactor },
          { type: 'ADD_COINS', amount: calcScaledTileCoins(16, tile), applyMultiplier: true },
          { type: 'EMIT_CALLOUT', message: `ODD SPARK ×${oddFactor}!`, tone: 'positive' },
        );
        return effects;
      },
    },
  },
];
