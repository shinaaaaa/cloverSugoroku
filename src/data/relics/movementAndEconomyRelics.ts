import type { GameEffect, RelicDefinition } from '../../types/game';
import { getRelicNumberState, getSelfRelic, round2 } from '../helpers';

export const movementAndEconomyRelics: readonly RelicDefinition[] = [
  // ==========================================================================
  // 🏃 爆速周回・通過変換軸（6種）
  // ==========================================================================
  {
    id: 'relic_pedometer_gear',
    name: '真鍮の万歩計',
    description: 'コマが1歩進むごとに毎回+2🪙を獲得する（ターン倍率適用）！長距離爆走ビルドの基本エンジン。',
    flavorText: 'カチ、カチ、チャリン。歩幅がそのまま金脈になる。',
    rarity: 'common',
    iconKey: 'footprints',
    shopTicketPrice: 2,
    sellCoinValue: 25,
    tags: ['lap', 'gold'],
    hooks: {
      ON_STEP: () => [{ type: 'ADD_COINS', amount: 2, applyMultiplier: true }],
    },
  },
  {
    id: 'relic_marathon_sneakers',
    name: 'ランナーズ・スパイク',
    description:
      '1周達成（PAYDAY通過/停止）するたびに永続倍率ボーナスが+0.25xずつ成長（初期+0.2x）し、毎ターン開始時＆周回時に加算する！',
    flavorText: 'ラシャが擦り切れるまで走り続けた挑戦者の靴跡。',
    rarity: 'uncommon',
    iconKey: 'rocket',
    shopTicketPrice: 4,
    sellCoinValue: 45,
    tags: ['lap', 'multiplier'],
    initialState: { bonusMult: 0.2 },
    hooks: {
      ON_TURN_START: (ctx) => {
        const self = getSelfRelic(ctx);
        const bonus = round2(getRelicNumberState(self, 'bonusMult', 0.2));
        if (bonus <= 0) return [];
        return [{ type: 'ADD_TURN_MULT', delta: bonus }];
      },
      ON_LAP_COMPLETE: (ctx) => {
        const self = getSelfRelic(ctx);
        const nextBonus = round2(getRelicNumberState(self, 'bonusMult', 0.2) + 0.25);
        return [
          { type: 'UPDATE_SELF_STATE', key: 'bonusMult', operation: 'add', value: 0.25 },
          { type: 'ADD_TURN_MULT', delta: 0.25 },
          { type: 'EMIT_CALLOUT', message: `RUNNER +${nextBonus}x!`, tone: 'positive' },
        ];
      },
    },
  },
  {
    id: 'relic_phantom_thief_cloak',
    name: '怪盗のベルベットマント',
    description:
      '『coin』カテゴリのマスを通過（ON_TILE_PASS）した時、止まらなくてもそのマスの基礎コイン出力の50%をつまみ食い獲得する！',
    flavorText: '通り過ぎた後にだけ気づく、軽くなった金袋と一輪の四つ葉。',
    rarity: 'rare',
    iconKey: 'ghost',
    shopTicketPrice: 6,
    sellCoinValue: 70,
    tags: ['pass', 'gold', 'lap'],
    hooks: {
      ON_TILE_PASS: (ctx) => {
        const { tile, tileDef } = ctx.payload;
        if (tileDef.category !== 'coin') return [];
        const baseOutput = (tileDef.baseCoins ?? 18) * tile.level + tile.permanentBonusCoins;
        const stolen = Math.max(6, Math.floor(baseOutput * 0.5));
        return [
          { type: 'ADD_COINS', amount: stolen, applyMultiplier: true },
          { type: 'EMIT_CALLOUT', message: `SNATCH +${stolen}`, tone: 'positive' },
        ];
      },
    },
  },
  {
    id: 'relic_gatekeeper_whistle',
    name: 'ゲートキーパーの銀笛',
    description:
      '『gate』カテゴリの通過ゲートを通過した時、そのゲートマスをもう1回追加発動させ、さらに+8🪙を獲得する！',
    flavorText: 'ピーッ！特別通行許可証により二重通過ボーナス承認！',
    rarity: 'uncommon',
    iconKey: 'repeat',
    shopTicketPrice: 4,
    sellCoinValue: 45,
    tags: ['pass', 'multiplier', 'chain'],
    hooks: {
      ON_TILE_PASS: (ctx) => {
        const { tile, tileDef } = ctx.payload;
        if (tileDef.category !== 'gate' || ctx.triggerDepth > 1) return [];
        return [
          { type: 'ADD_COINS', amount: 8, applyMultiplier: true },
          { type: 'RETRIGGER_TILE', targetTileInstanceId: tile.instanceId, times: 1 },
        ];
      },
    },
  },
  {
    id: 'relic_turbo_piston',
    name: 'ターボ真鍮ピストン',
    description: '毎回のダイスロール移動歩数を無条件で+2歩ブーストする！24マス盤面の周回速度が劇的に向上。',
    flavorText: '蒸気と油の匂いを撒き散らし、コマを弾丸のように撃ち出す。',
    rarity: 'uncommon',
    iconKey: 'zap',
    shopTicketPrice: 4,
    sellCoinValue: 45,
    tags: ['warp', 'lap', 'machine'],
    hooks: {
      ON_STEPS_CALCULATED: () => [{ type: 'MODIFY_ROLL_STEPS', delta: 2 }],
    },
  },
  {
    id: 'relic_infinity_loop_ring',
    name: '無限軌道のメビウス輪',
    description:
      '1周達成（ON_LAP_COMPLETE）のたび、ターン倍率×1.5乗算＆+1🎟️！もしスタートにぴったり停止していたら残りロール+1回も追加！',
    flavorText: '終わりが始まりに噛みつく時、カジノの天井が吹き飛ぶ。',
    rarity: 'epic',
    iconKey: 'repeat',
    shopTicketPrice: 9,
    sellCoinValue: 110,
    tags: ['lap', 'clover', 'multiplier'],
    hooks: {
      ON_LAP_COMPLETE: (ctx) => {
        const effects: GameEffect[] = [
          { type: 'MULTIPLY_TURN_MULT', factor: 1.5 },
          { type: 'ADD_TICKETS', amount: 1 },
        ];
        if (ctx.payload.stoppedExactlyOnStart) {
          effects.push(
            { type: 'MODIFY_ROLLS_REMAINING', delta: 1 },
            { type: 'EMIT_CALLOUT', message: 'MOEBIUS EXACT +1 ROLL!', tone: 'jackpot' },
          );
        }
        return effects;
      },
    },
  },

  // ==========================================================================
  // 💰 強欲貯金・利子・ショップ軸（6種）
  // ==========================================================================
  {
    id: 'relic_golden_ledger',
    name: '黄金の複式帳簿',
    description:
      '獲得時に利子上限+40🪙＆利子レート+5%（15%へ上昇）を永続付与！さらに毎ラウンド終了時、所持100🪙ごとに+10🪙の特別配当を得る。',
    flavorText: '「利子でノルマを払う気？……ふふ、嫌らしい戦い方ね」',
    rarity: 'uncommon',
    iconKey: 'landmark',
    shopTicketPrice: 4,
    sellCoinValue: 45,
    tags: ['gold', 'shop'],
    hooks: {
      ON_ITEM_ACQUIRED: (ctx) => {
        if (ctx.selfSource.kind !== 'relic') return [];
        if (ctx.payload.instanceId !== ctx.selfSource.instanceId) return [];
        return [
          {
            type: 'MODIFY_INTEREST_STATS',
            interestCapDelta: 40,
            interestRateDelta: 0.05,
          },
          { type: 'EMIT_CALLOUT', message: 'INTEREST CAP +40!', tone: 'positive' },
        ];
      },
      ON_ROUND_END: (ctx) => {
        const stacks = Math.floor(ctx.payload.currentCoins / 100);
        if (stacks <= 0) return [];
        return [{ type: 'ADD_COINS', amount: Math.min(80, stacks * 10), applyMultiplier: false }];
      },
    },
  },
  {
    id: 'relic_bullion_scales',
    name: '強欲の黄金天秤',
    description:
      '毎ターン開始時、現在所持しているコイン100🪙ごとにターン倍率+0.35x（最大+7.0x）を加算する！貯め込むほど火力が爆発する金満エンジン。',
    flavorText: '金貨の重みだけが、天秤の針を勝利へと傾ける。',
    rarity: 'rare',
    iconKey: 'scale',
    shopTicketPrice: 6,
    sellCoinValue: 70,
    tags: ['gold', 'multiplier'],
    hooks: {
      ON_TURN_START: (ctx) => {
        const hundreds = Math.floor(ctx.state.player.coins / 100);
        if (hundreds <= 0) return [];
        const delta = Math.min(7.0, round2(hundreds * 0.35));
        return [{ type: 'ADD_TURN_MULT', delta }];
      },
    },
  },
  {
    id: 'relic_vip_black_card',
    name: 'VIPブラックカード',
    description:
      'ショップ入場時、全コイン商品30%OFF＆無料リロール+2回！さらにコインを消費するたび消費額の25%が即座にキャッシュバックされる！',
    flavorText: '限度額なし。ただし魂が担保に入っていることだけお忘れなく。',
    rarity: 'rare',
    iconKey: 'credit_card',
    shopTicketPrice: 6,
    sellCoinValue: 70,
    tags: ['shop', 'gold'],
    hooks: {
      ON_SHOP_ENTER: () => [
        {
          type: 'MODIFY_SHOP_STATE',
          freeRerollsDelta: 2,
          discountRateDelta: 0.3,
        },
        { type: 'EMIT_CALLOUT', message: 'VIP 30% OFF!', tone: 'positive' },
      ],
      ON_COINS_SPENT: (ctx) => {
        const cashback = Math.floor(ctx.payload.amountSpent * 0.25);
        if (cashback <= 0) return [];
        return [{ type: 'ADD_COINS', amount: cashback, applyMultiplier: false }];
      },
    },
  },
  {
    id: 'relic_reroll_slot_token',
    name: '常連のリロール勲章',
    description:
      'ショップをリロールするたび永続スタック+1（1スタックにつき毎ターン倍率+0.2x）を蓄積し、毎ターン開始時に加算する！',
    flavorText: 'ショーケースを回し続けた執念は、決して無駄にはならない。',
    rarity: 'common',
    iconKey: 'repeat',
    shopTicketPrice: 2,
    sellCoinValue: 25,
    tags: ['shop', 'multiplier'],
    initialState: { stacks: 0 },
    hooks: {
      ON_SHOP_REROLL: () => [
        { type: 'UPDATE_SELF_STATE', key: 'stacks', operation: 'add', value: 1 },
        { type: 'EMIT_CALLOUT', message: 'REROLL +0.2x PERM!', tone: 'positive' },
      ],
      ON_TURN_START: (ctx) => {
        const self = getSelfRelic(ctx);
        const stacks = getRelicNumberState(self, 'stacks', 0);
        if (stacks <= 0) return [];
        return [{ type: 'ADD_TURN_MULT', delta: round2(stacks * 0.2) }];
      },
    },
  },
  {
    id: 'relic_midas_monocle',
    name: 'ミダスの片眼鏡',
    description:
      '『golden』付与マスまたはLv2以上の『gold』タグマスに停止した時、ターン倍率×1.75乗算！未黄金マスなら40%の確率で『golden』を付与！',
    flavorText: 'レンズ越しに見つめた石畳が、みるみる純金へと変質していく。',
    rarity: 'epic',
    iconKey: 'gem',
    shopTicketPrice: 9,
    sellCoinValue: 110,
    tags: ['gold', 'multiplier'],
    hooks: {
      ON_TILE_LAND: (ctx) => {
        const { tile, tileDef } = ctx.payload;
        const isGolden = tile.modifiers.some((m) => m.type === 'golden');
        const isUpgradedGold = tileDef.tags.includes('gold') && tile.level >= 2;
        const effects: GameEffect[] = [];

        if (isGolden || isUpgradedGold) {
          effects.push(
            { type: 'MULTIPLY_TURN_MULT', factor: 1.75 },
            { type: 'EMIT_CALLOUT', message: 'MIDAS ×1.75!', tone: 'jackpot' },
          );
        }

        if (!isGolden && tile.index !== 0 && ctx.rng.rollChance(0.4)) {
          effects.push({
            type: 'ADD_TILE_MODIFIER',
            targetTileInstanceId: tile.instanceId,
            modifier: { type: 'golden' },
          });
        }
        return effects;
      },
    },
  },
  {
    id: 'relic_dragon_hoard_gem',
    name: '獄炎竜の財宝珠',
    description:
      'ラウンド終了時、所持コインが目標ノルマの1.5倍以上ある場合、所持コインを×1.2倍（最大+300🪙）に増やし、さらに+2🎟️を獲得する！',
    flavorText: '圧倒的な余剰こそが、さらなる黄金と畏怖を引き寄せる。',
    rarity: 'legendary',
    iconKey: 'crown',
    shopTicketPrice: 12,
    sellCoinValue: 160,
    tags: ['gold', 'clover'],
    hooks: {
      ON_ROUND_END: (ctx) => {
        const { currentCoins, targetCoins } = ctx.payload;
        if (currentCoins < targetCoins * 1.5) return [];
        return [
          { type: 'MULTIPLY_CURRENT_COINS', factor: 1.2, maxGainCap: 300 },
          { type: 'ADD_TICKETS', amount: 2 },
          { type: 'EMIT_CALLOUT', message: 'DRAGON HOARD!!', tone: 'jackpot' },
        ];
      },
    },
  },
];
