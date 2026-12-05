import type { GameEffect, TileDefinition, TileModifierType } from '../../types/game';
import {
  calcScaledTileCoins,
  calcScaledTileMult,
  getAdjacentTiles,
  round2,
} from '../helpers';

export const specialTiles: readonly TileDefinition[] = [
  {
    id: 'tile_tax_trap',
    name: '徴税トラップ',
    description:
      '停止時、ショバ代として12🪙（Lv上昇で軽減）を徴収されるが、怒りの反動でターン倍率+0.4x×Lvを獲得する。自傷・ハザード軸の優秀な着火剤！',
    category: 'hazard',
    rarity: 'common',
    iconKey: 'heart_crack',
    tags: ['hazard'],
    baseShopCoinPrice: 35,
    baseCoins: 0,
    baseMult: 0.4,
    hooks: {
      ON_TILE_LAND: (ctx) => {
        const { tile } = ctx.payload;
        const taxLoss = Math.max(4, 12 - (tile.level - 1) * 2);
        const effects: GameEffect[] = [
          { type: 'LOSE_COINS', amount: taxLoss },
          { type: 'ADD_TURN_MULT', delta: calcScaledTileMult(0.4, tile) },
          { type: 'EMIT_CALLOUT', message: `TAX -${taxLoss}`, tone: 'warning' },
        ];
        if (tile.permanentBonusCoins > 0) {
          effects.push({
            type: 'ADD_COINS',
            amount: tile.permanentBonusCoins,
            applyMultiplier: true,
          });
        }
        return effects;
      },
    },
  },
  {
    id: 'tile_blood_altar',
    name: '血の契約壇',
    description:
      '停止時、18🪙を失う代償として、クローバーチケット+2🎟️×Lvを獲得し、さらにこのターンの倍率を×(2.0 + 0.4×(Lv-1))で豪快に乗算する！',
    category: 'hazard',
    rarity: 'rare',
    iconKey: 'skull',
    tags: ['hazard', 'cursed', 'clover', 'multiplier'],
    baseShopCoinPrice: 75,
    baseCoins: 0,
    baseMult: 0.2,
    hooks: {
      ON_TILE_LAND: (ctx) => {
        const { tile } = ctx.payload;
        const xFactor = round2(2.0 + (tile.level - 1) * 0.4);
        const effects: GameEffect[] = [
          { type: 'LOSE_COINS', amount: 18 },
          { type: 'ADD_TICKETS', amount: 2 * tile.level },
          { type: 'ADD_TURN_MULT', delta: calcScaledTileMult(0.2, tile) },
          { type: 'MULTIPLY_TURN_MULT', factor: xFactor },
          { type: 'EMIT_CALLOUT', message: `BLOOD PACT ×${xFactor}!`, tone: 'jackpot' },
        ];
        if (tile.permanentBonusCoins > 0) {
          effects.push({
            type: 'ADD_COINS',
            amount: tile.permanentBonusCoins,
            applyMultiplier: true,
          });
        }
        return effects;
      },
    },
  },
  {
    id: 'tile_cursed_roulette',
    name: 'ロシアン・ルーレット盤',
    description:
      '停止時、生還抽選（基礎75%・幸運補正あり）！勝ち抜けばターン倍率×1.6＆+75🪙×Lv！暴発すると20🪙失うが、命知らず賞として+1🎟️獲得！',
    category: 'gamble',
    rarity: 'rare',
    iconKey: 'flame',
    tags: ['gamble', 'hazard', 'cursed'],
    baseShopCoinPrice: 70,
    baseCoins: 75,
    hooks: {
      ON_TILE_LAND: (ctx) => {
        const { tile } = ctx.payload;
        const effects: GameEffect[] = [];
        if (tile.permanentBonusMult > 0) {
          effects.push({ type: 'ADD_TURN_MULT', delta: round2(tile.permanentBonusMult) });
        }

        if (ctx.rng.rollChance(0.75)) {
          effects.push(
            { type: 'MULTIPLY_TURN_MULT', factor: round2(1.6 + (tile.level - 1) * 0.2) },
            { type: 'ADD_COINS', amount: calcScaledTileCoins(75, tile), applyMultiplier: true },
            { type: 'EMIT_CALLOUT', message: 'SURVIVED! BIG WIN!', tone: 'jackpot' },
          );
        } else {
          effects.push(
            { type: 'LOSE_COINS', amount: 20 },
            { type: 'ADD_TICKETS', amount: 1 },
            { type: 'EMIT_CALLOUT', message: 'BANG!! -20🪙 +1🎟️', tone: 'danger' },
          );
        }
        return effects;
      },
    },
  },
  {
    id: 'tile_warp_hole',
    name: 'ワープホール',
    description:
      '停止時、+35🪙×Lv＆ラウンド基礎倍率+0.15x×Lvを獲得し、そのまま0番『PAYDAYスタート』マスへ空間跳躍ワープする！',
    category: 'warp',
    rarity: 'rare',
    iconKey: 'compass',
    tags: ['warp', 'lap'],
    baseShopCoinPrice: 80,
    baseCoins: 35,
    baseMult: 0.15,
    hooks: {
      ON_TILE_LAND: (ctx) => {
        const { tile } = ctx.payload;
        const effects: GameEffect[] = [
          { type: 'ADD_ROUND_MULT', delta: calcScaledTileMult(0.15, tile) },
          { type: 'ADD_COINS', amount: calcScaledTileCoins(35, tile), applyMultiplier: true },
        ];
        if (ctx.triggerDepth <= 2) {
          effects.push(
            { type: 'EMIT_CALLOUT', message: 'WARP TO START!', tone: 'positive' },
            { type: 'WARP_TO_TILE', targetTileIndex: 0, triggerLandEffect: true },
          );
        }
        return effects;
      },
    },
  },
  {
    id: 'tile_quantum_leap',
    name: 'セブン・カタパルト',
    description:
      '停止時、ターン倍率+0.3x×Lv＆+18🪙×Lvを獲得し、一気に+7マス前方へ超加速ダッシュ！道中の通過ゲートや周回を根こそぎ発動させる！',
    category: 'warp',
    rarity: 'epic',
    iconKey: 'zap',
    tags: ['warp', 'lucky_7', 'pass', 'lap'],
    baseShopCoinPrice: 100,
    baseCoins: 18,
    baseMult: 0.3,
    hooks: {
      ON_TILE_LAND: (ctx) => {
        const { tile } = ctx.payload;
        const effects: GameEffect[] = [
          { type: 'ADD_TURN_MULT', delta: calcScaledTileMult(0.3, tile) },
          { type: 'ADD_COINS', amount: calcScaledTileCoins(18, tile), applyMultiplier: true },
        ];
        if (ctx.triggerDepth <= 2) {
          effects.push(
            { type: 'EMIT_CALLOUT', message: 'QUANTUM +7 STEPS!', tone: 'jackpot' },
            { type: 'MOVE_EXTRA_STEPS', steps: 7, direction: 1 },
          );
        }
        return effects;
      },
    },
  },
  {
    id: 'tile_dice_forge_anvil',
    name: '鍛冶屋の金床',
    description:
      '停止時、+15🪙×Lvを獲得し、装備中ダイスのランダムな1面を「歩数+1×Lv ＆ Gold面(+12🪙×Lv)」へ永続鍛造する！',
    category: 'upgrade',
    rarity: 'uncommon',
    iconKey: 'hammer',
    tags: ['machine', 'gold'],
    baseShopCoinPrice: 65,
    baseCoins: 15,
    hooks: {
      ON_TILE_LAND: (ctx) => {
        const { tile } = ctx.payload;
        const effects: GameEffect[] = [
          { type: 'ADD_COINS', amount: calcScaledTileCoins(15, tile), applyMultiplier: true },
        ];
        if (tile.permanentBonusMult > 0) {
          effects.push({ type: 'ADD_TURN_MULT', delta: round2(tile.permanentBonusMult) });
        }

        const chosenDie = ctx.rng.pickOne(ctx.state.player.equippedDice);
        if (chosenDie && chosenDie.faces.length > 0) {
          const targetFace = ctx.rng.pickOne(chosenDie.faces);
          if (targetFace) {
            effects.push(
              {
                type: 'UPGRADE_DICE_FACE',
                targetDiceInstanceId: chosenDie.instanceId,
                faceIndex: targetFace.faceIndex,
                patch: {
                  steps: targetFace.steps + tile.level,
                  faceType: 'gold',
                  bonusCoins: (targetFace.bonusCoins ?? 0) + 12 * tile.level,
                },
              },
              { type: 'EMIT_CALLOUT', message: 'DICE FORGED!', tone: 'positive' },
            );
          }
        }
        return effects;
      },
    },
  },
  {
    id: 'tile_enchant_prism',
    name: '魔導エンチャント塔',
    description:
      '停止時、+18🪙×Lvを獲得し、盤面上の他マスからランダムにLv個選んで『黄金(2倍)』『四つ葉祝福(+1🎟️)』『増幅(2回発動)』のいずれかを永続付与！',
    category: 'upgrade',
    rarity: 'rare',
    iconKey: 'wand',
    tags: ['clover', 'chain'],
    baseShopCoinPrice: 85,
    baseCoins: 18,
    hooks: {
      ON_TILE_LAND: (ctx) => {
        const { tile } = ctx.payload;
        const effects: GameEffect[] = [
          { type: 'ADD_COINS', amount: calcScaledTileCoins(18, tile), applyMultiplier: true },
        ];
        if (tile.permanentBonusMult > 0) {
          effects.push({ type: 'ADD_TURN_MULT', delta: round2(tile.permanentBonusMult) });
        }

        const candidates = ctx.state.board.tiles.filter(
          (t) => t.index !== 0 && t.instanceId !== tile.instanceId,
        );
        const blessingPool: readonly TileModifierType[] = [
          'golden',
          'clover_blessed',
          'amplified',
        ];

        const count = Math.min(tile.level, candidates.length);
        const pickedIds = new Set<string>();
        for (let i = 0; i < count; i++) {
          const remaining = candidates.filter((c) => !pickedIds.has(c.instanceId));
          const chosen = ctx.rng.pickOne(remaining);
          const modType = ctx.rng.pickOne(blessingPool) ?? 'golden';
          if (chosen) {
            pickedIds.add(chosen.instanceId);
            effects.push({
              type: 'ADD_TILE_MODIFIER',
              targetTileInstanceId: chosen.instanceId,
              modifier: { type: modType },
            });
          }
        }

        if (pickedIds.size > 0) {
          effects.push({ type: 'EMIT_CALLOUT', message: 'BOARD BLESSED!', tone: 'positive' });
        }
        return effects;
      },
    },
  },
  {
    id: 'tile_shady_dealer',
    name: '怪しいディーラー',
    description:
      '停止時、闇カジノの裏取引イベントが発生！「堅実なチップ換金」「コインで裏チケット購入」「自傷倍プッシュ賭け」の3択から即決せよ！',
    category: 'event',
    rarity: 'uncommon',
    iconKey: 'drama',
    tags: ['gamble', 'clover', 'hazard'],
    baseShopCoinPrice: 55,
    baseCoins: 32,
    hooks: {
      ON_TILE_LAND: (ctx) => {
        const { tile } = ctx.payload;
        const safeCoins = calcScaledTileCoins(32, tile);
        const safeMult = calcScaledTileMult(0.3, tile);
        const gambleFactor = round2(1.8 + (tile.level - 1) * 0.3);

        return [
          {
            type: 'PROMPT_TILE_CHOICE',
            title: '裏路地ディーラーの囁き',
            description:
              '「ふふっ、いい目をしてるじゃない。あんたの懐具合に合わせて特別な取引を用意したわよ」',
            options: [
              {
                id: 'dealer_safe_chips',
                label: '堅実にチップを受け取る',
                description: `基礎 +${safeCoins}🪙 と ターン倍率 +${safeMult}x を安全に獲得する。`,
                effects: [
                  { type: 'ADD_TURN_MULT', delta: safeMult },
                  { type: 'ADD_COINS', amount: safeCoins, applyMultiplier: true },
                ],
              },
              {
                id: 'dealer_buy_tickets',
                label: '裏ルートでチケットを買い叩く',
                description: `20🪙 を支払い、クローバーチケット +${2 * tile.level}🎟️ と永続幸運 +0.15 を得る。`,
                minCoinsRequired: 20,
                effects: [
                  { type: 'LOSE_COINS', amount: 20 },
                  { type: 'ADD_TICKETS', amount: 2 * tile.level },
                  { type: 'ADD_LUCK', delta: 0.15, duration: 'permanent' },
                  { type: 'EMIT_CALLOUT', message: 'SHADY DEAL +🎟️', tone: 'positive' },
                ],
              },
              {
                id: 'dealer_blood_all_in',
                label: '血のオール・イン賭博',
                description: `15🪙 を失う代わりに、ターン倍率 ×${gambleFactor} 乗算 ＆ ランダム消費アイテム1個獲得！`,
                effects: [
                  { type: 'LOSE_COINS', amount: 15 },
                  { type: 'MULTIPLY_TURN_MULT', factor: gambleFactor },
                  { type: 'GRANT_CONSUMABLE' },
                  { type: 'EMIT_CALLOUT', message: `ALL IN ×${gambleFactor}!`, tone: 'jackpot' },
                ],
              },
            ],
          },
        ];
      },
    },
  },
  {
    id: 'tile_chloe_jackpot_stage',
    name: 'クロエの秘密ステージ',
    description:
      '停止時、基礎+40🪙×Lvを獲得した上で、支配人クロエの特別VIP3択ご褒美イベントが開幕する伝説の特等席！',
    category: 'event',
    rarity: 'legendary',
    iconKey: 'crown',
    tags: ['gamble', 'clover', 'gold', 'multiplier'],
    baseShopCoinPrice: 120,
    baseCoins: 40,
    baseMult: 0.5,
    hooks: {
      ON_TILE_LAND: (ctx) => {
        const { tile } = ctx.payload;
        const baseCoins = calcScaledTileCoins(40, tile);
        const neighbors = getAdjacentTiles(ctx.state.board.tiles, tile.index);
        const neighborUpgradeEffects: GameEffect[] = [
          { type: 'ADD_ROUND_MULT', delta: calcScaledTileMult(0.4, tile) },
        ];
        for (const n of neighbors) {
          neighborUpgradeEffects.push(
            { type: 'UPGRADE_TILE', targetTileInstanceId: n.instanceId, levelDelta: 1 },
            {
              type: 'ADD_TILE_MODIFIER',
              targetTileInstanceId: n.instanceId,
              modifier: { type: 'amplified' },
            },
          );
        }

        return [
          { type: 'ADD_COINS', amount: baseCoins, applyMultiplier: true },
          {
            type: 'PROMPT_TILE_CHOICE',
            title: 'クロエの特別VIPステージ',
            description:
              '「まさかここまで辿り着くなんてね……特別サービスよ、好きな褒美を1つ選びなさい♡」',
            options: [
              {
                id: 'chloe_golden_shower',
                label: '黄金のシャンパンタワー',
                description: `現在所持コインを ×1.35 倍（最大 +${250 * tile.level}🪙）に増やし、利子上限を永続 +15🪙！`,
                effects: [
                  {
                    type: 'MULTIPLY_CURRENT_COINS',
                    factor: 1.35,
                    maxGainCap: 250 * tile.level,
                  },
                  { type: 'MODIFY_INTEREST_STATS', interestCapDelta: 15 },
                  { type: 'EMIT_CALLOUT', message: 'CHAMPAGNE GOLD!!', tone: 'jackpot' },
                ],
              },
              {
                id: 'chloe_clover_fever',
                label: '四つ葉のフィーバータイム',
                description: `クローバーチケット +${3 * tile.level}🎟️ と 残りダイスロール回数 +1 を獲得！`,
                effects: [
                  { type: 'ADD_TICKETS', amount: 3 * tile.level },
                  { type: 'MODIFY_ROLLS_REMAINING', delta: 1 },
                  { type: 'EMIT_CALLOUT', message: 'FEVER TIME +1 ROLL!', tone: 'jackpot' },
                ],
              },
              {
                id: 'chloe_board_overclock',
                label: '盤面オーバークロック',
                description: `両隣マスのLv+1＆『増幅』エンチャント付与 ＋ ラウンド基礎倍率 +${calcScaledTileMult(0.4, tile)}x！`,
                effects: neighborUpgradeEffects,
              },
            ],
          },
        ];
      },
    },
  },
];
