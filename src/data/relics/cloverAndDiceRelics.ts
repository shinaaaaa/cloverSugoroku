import type { GameEffect, RelicDefinition } from '../../types/game';
import { getSelfRelic, round2 } from '../helpers';

export const cloverAndDiceRelics: readonly RelicDefinition[] = [
  // ==========================================================================
  // 🍀 クローバー・チケット・幸運軸（6種）
  // ==========================================================================
  {
    id: 'relic_four_leaf_bookmark',
    name: '四つ葉のしおり',
    description:
      '毎ターン開始時、現在所持しているクローバーチケット1枚につきターン倍率+0.18x（最低+0.2x）を加算する。',
    flavorText: '「チケットは使わず挟んでおくだけでも、ツキを呼び込むのよ」',
    rarity: 'common',
    iconKey: 'clover',
    shopTicketPrice: 2,
    sellCoinValue: 25,
    tags: ['clover', 'multiplier'],
    hooks: {
      ON_TURN_START: (ctx) => {
        const delta = Math.max(0.2, round2(ctx.state.player.tickets * 0.18));
        return [{ type: 'ADD_TURN_MULT', delta }];
      },
    },
  },
  {
    id: 'relic_lucky_rabbit_paw',
    name: '幸運の白兎チャーム',
    description:
      '毎ターン開始時、このターンの幸運+0.5！さらに基礎45%（幸運で上昇）の抽選に当たると即座に+24🪙＆ターン倍率+0.4x！',
    flavorText: '緑のラシャの上でだけ脈打つ、奇妙に温かい毛皮。',
    rarity: 'uncommon',
    iconKey: 'sparkles',
    shopTicketPrice: 4,
    sellCoinValue: 45,
    tags: ['clover', 'gold'],
    baseTriggerChance: 0.45,
    hooks: {
      ON_TURN_START: (ctx) => {
        const effects: GameEffect[] = [
          { type: 'ADD_LUCK', delta: 0.5, duration: 'turn' },
        ];
        if (ctx.rng.rollChance(0.45)) {
          effects.push(
            { type: 'ADD_TURN_MULT', delta: 0.4 },
            { type: 'ADD_COINS', amount: 24, applyMultiplier: true },
            { type: 'EMIT_CALLOUT', message: 'LUCKY PAW!', tone: 'positive' },
          );
        }
        return effects;
      },
    },
  },
  {
    id: 'relic_early_bird_bell',
    name: '早上がりの真鍮ベル',
    description:
      '早期精算（Early Cash-Out）を実行した時、放棄した残りロール1回につき追加で+1🎟️（獲得チケット2倍化！）と+20🪙を獲得する！',
    flavorText: '引き際を知るギャンブラーだけが、地下ラウンジから生きて帰れる。',
    rarity: 'uncommon',
    iconKey: 'bell',
    shopTicketPrice: 4,
    sellCoinValue: 45,
    tags: ['clover', 'shop'],
    hooks: {
      ON_EARLY_CASHOUT: (ctx) => {
        const { unusedRolls } = ctx.payload;
        if (unusedRolls <= 0) return [];
        return [
          { type: 'ADD_TICKETS', amount: unusedRolls },
          { type: 'ADD_COINS', amount: unusedRolls * 20, applyMultiplier: false },
          {
            type: 'EMIT_CALLOUT',
            message: `EARLY BONUS +${unusedRolls}🎟️!`,
            tone: 'jackpot',
          },
        ];
      },
    },
  },
  {
    id: 'relic_ticket_printer',
    name: '地下造券プリンター',
    description:
      'クローバーチケットを獲得するたび、獲得枚数×25🪙を即座に獲得し、さらにラウンド基礎倍率を+0.1x上昇させる！',
    flavorText: 'クロエの目を盗んで刷り上げたチケットは、本物より少しだけインクが甘い。',
    rarity: 'rare',
    iconKey: 'ticket',
    shopTicketPrice: 6,
    sellCoinValue: 70,
    tags: ['clover', 'machine', 'gold'],
    hooks: {
      ON_TICKETS_GAINED: (ctx) => {
        if (ctx.triggerDepth > 2 || ctx.payload.amountGained <= 0) return [];
        const coins = ctx.payload.amountGained * 25;
        return [
          { type: 'ADD_COINS', amount: coins, applyMultiplier: true },
          { type: 'ADD_ROUND_MULT', delta: round2(0.1 * ctx.payload.amountGained) },
        ];
      },
    },
  },
  {
    id: 'relic_clover_crown',
    name: '翠玉のクローバー冠',
    description:
      '『clover』タグを持つマスが発動するたび、このターンの倍率を×1.35乗算し、基礎40%（幸運補正あり）で+1🎟️を生み出す！',
    flavorText: 'かつてこのカジノを破産寸前に追い込んだ伝説の女帝のティアラ。',
    rarity: 'legendary',
    iconKey: 'crown',
    shopTicketPrice: 12,
    sellCoinValue: 160,
    tags: ['clover', 'multiplier'],
    hooks: {
      ON_TILE_TRIGGERED: (ctx) => {
        if (!ctx.payload.tileDef.tags.includes('clover')) return [];
        const effects: GameEffect[] = [
          { type: 'MULTIPLY_TURN_MULT', factor: 1.35 },
        ];
        if (ctx.triggerDepth <= 2 && ctx.rng.rollChance(0.4)) {
          effects.push(
            { type: 'ADD_TICKETS', amount: 1 },
            { type: 'EMIT_CALLOUT', message: 'CROWN +1🎟️!', tone: 'jackpot' },
          );
        }
        return effects;
      },
    },
  },
  {
    id: 'relic_dealer_wink',
    name: 'クロエのウィンク写真',
    description: 'ショップに入場するたび、毎回クローバーチケット+1🎟️と無料リロール+1回を獲得する。',
    flavorText: '「ちょっと、それいつの間に撮ったのよ……捨てたら承知しないわよ？」',
    rarity: 'common',
    iconKey: 'sparkles',
    shopTicketPrice: 2,
    sellCoinValue: 25,
    tags: ['clover', 'shop'],
    hooks: {
      ON_SHOP_ENTER: () => [
        { type: 'ADD_TICKETS', amount: 1 },
        { type: 'MODIFY_SHOP_STATE', freeRerollsDelta: 1 },
        { type: 'EMIT_CALLOUT', message: 'VIP WINK +1🎟️', tone: 'positive' },
      ],
    },
  },

  // ==========================================================================
  // 🎲 多ダイス・出目コンボ軸（7種）
  // ==========================================================================
  {
    id: 'relic_lone_wolf_die',
    name: '孤高の鉛ダイス',
    description:
      'ダイスロール時、同時に振ったダイスが『1個だけ』の場合、基礎+25🪙を獲得しターン倍率を×1.6乗算する！序盤〜単騎特化ビルドの切り札。',
    flavorText: '群れることを嫌う一粒の鉛は、誰よりも重くラシャを穿つ。',
    rarity: 'common',
    iconKey: 'dice',
    shopTicketPrice: 2,
    sellCoinValue: 25,
    tags: ['multiplier', 'gold'],
    hooks: {
      ON_DICE_ROLLED: (ctx) => {
        if (ctx.payload.roll.individualRolls.length !== 1) return [];
        return [
          { type: 'ADD_COINS', amount: 25, applyMultiplier: true },
          { type: 'MULTIPLY_TURN_MULT', factor: 1.6 },
          { type: 'EMIT_CALLOUT', message: 'SOLO ×1.6!', tone: 'positive' },
        ];
      },
    },
  },
  {
    id: 'relic_twin_cherry_charm',
    name: 'ツインチェリー・チャーム',
    description:
      'ダイスロールで『pair（ゾロ目）』成立時、+30🪙＆ターン倍率×1.8乗算！もし『triple（3つ揃い）』ならさらに×1.5乗算！',
    flavorText: '揃った瞬間に脳内で鳴り響くベルこそ至高の音楽。',
    rarity: 'uncommon',
    iconKey: 'gem',
    shopTicketPrice: 4,
    sellCoinValue: 45,
    tags: ['chain', 'multiplier'],
    hooks: {
      ON_DICE_ROLLED: (ctx) => {
        const { combos } = ctx.payload.roll;
        const hasPair = combos.includes('pair') || combos.includes('triple');
        if (!hasPair) return [];

        const effects: GameEffect[] = [
          { type: 'ADD_COINS', amount: 30, applyMultiplier: true },
          { type: 'MULTIPLY_TURN_MULT', factor: 1.8 },
        ];
        if (combos.includes('triple')) {
          effects.push(
            { type: 'MULTIPLY_TURN_MULT', factor: 1.5 },
            { type: 'EMIT_CALLOUT', message: 'TRIPLE CHERRY!!', tone: 'jackpot' },
          );
        } else {
          effects.push({ type: 'EMIT_CALLOUT', message: 'PAIR ×1.8!', tone: 'positive' });
        }
        return effects;
      },
    },
  },
  {
    id: 'relic_lucky_seven_badge',
    name: 'ラッキー7バッジ',
    description:
      '出目合計7（lucky_seven）または単体で7の目が出た時、+77🪙＆ターン倍率+0.7x！さらに各ラウンド初回発動時は残りロール+1回！',
    flavorText: '真鍮に刻まれた「7」が赤熱する時、テーブルの支配権が入れ替わる。',
    rarity: 'rare',
    iconKey: 'crown',
    shopTicketPrice: 6,
    sellCoinValue: 70,
    tags: ['lucky_7', 'gold', 'clover'],
    hooks: {
      ON_DICE_ROLLED: (ctx) => {
        const { roll } = ctx.payload;
        const hitSeven =
          roll.combos.includes('lucky_seven') ||
          roll.rawTotalSteps === 7 ||
          roll.individualRolls.some((r) => r.effectiveSteps === 7 || r.face.steps === 7);
        if (!hitSeven) return [];

        const self = getSelfRelic(ctx);
        const isFirstThisRound = (self?.triggerCountThisRound ?? 0) === 0;
        const effects: GameEffect[] = [
          { type: 'ADD_TURN_MULT', delta: 0.7 },
          { type: 'ADD_COINS', amount: 77, applyMultiplier: true },
        ];
        if (isFirstThisRound) {
          effects.push(
            { type: 'MODIFY_ROLLS_REMAINING', delta: 1 },
            { type: 'EMIT_CALLOUT', message: 'LUCKY 7! +77🪙 +1 ROLL!', tone: 'jackpot' },
          );
        } else {
          effects.push({ type: 'EMIT_CALLOUT', message: 'LUCKY 7! +77🪙', tone: 'positive' });
        }
        return effects;
      },
    },
  },
  {
    id: 'relic_even_metronome',
    name: '偶数のメトロノーム',
    description:
      'ダイスロール時、出た偶数の目（2,4,6,8...）1個につき+15🪙＆ターン倍率+0.35x！『all_even』成立でさらに+0.5x！',
    flavorText: '正確な2拍子でチップを積み上げる堅実かつ冷徹なリズム。',
    rarity: 'common',
    iconKey: 'repeat',
    shopTicketPrice: 2,
    sellCoinValue: 25,
    tags: ['even', 'gold', 'multiplier'],
    hooks: {
      ON_DICE_ROLLED: (ctx) => {
        const { roll } = ctx.payload;
        const evenCount = roll.individualRolls.filter(
          (d) => d.effectiveSteps > 0 && d.effectiveSteps % 2 === 0,
        ).length;
        if (evenCount === 0) return [];

        let multDelta = round2(evenCount * 0.35);
        if (roll.combos.includes('all_even')) {
          multDelta = round2(multDelta + 0.5);
        }
        return [
          { type: 'ADD_TURN_MULT', delta: multDelta },
          { type: 'ADD_COINS', amount: evenCount * 15, applyMultiplier: true },
        ];
      },
    },
  },
  {
    id: 'relic_odd_fangs',
    name: '奇数の紅牙',
    description:
      'ダイスロール時、出た奇数の目（1,3,5,7...）1個につきターン倍率+0.45x！さらに『all_odd』成立ならターン倍率×1.4乗算！',
    flavorText: '割り切れない数ほど、勝負師の牙は鋭く尖る。',
    rarity: 'common',
    iconKey: 'zap',
    shopTicketPrice: 2,
    sellCoinValue: 25,
    tags: ['odd', 'multiplier'],
    hooks: {
      ON_DICE_ROLLED: (ctx) => {
        const { roll } = ctx.payload;
        const oddCount = roll.individualRolls.filter(
          (d) => Math.abs(d.effectiveSteps) % 2 === 1,
        ).length;
        if (oddCount === 0) return [];

        const effects: GameEffect[] = [
          { type: 'ADD_TURN_MULT', delta: round2(oddCount * 0.45) },
        ];
        if (roll.combos.includes('all_odd')) {
          effects.push(
            { type: 'MULTIPLY_TURN_MULT', factor: 1.4 },
            { type: 'EMIT_CALLOUT', message: 'ALL ODD ×1.4!', tone: 'positive' },
          );
        }
        return effects;
      },
    },
  },
  {
    id: 'relic_straight_escalator',
    name: 'ストレート階段札',
    description:
      'ダイスロールで『straight（連番）』が成立するとラウンド基礎倍率+0.6x＆+2🎟️！未成立でもダイス2個以上なら最大出目×6🪙を獲得。',
    flavorText: '1段ずつ登るのではない、3段飛ばしで天国へ駆け上がるのだ。',
    rarity: 'rare',
    iconKey: 'rocket',
    shopTicketPrice: 6,
    sellCoinValue: 70,
    tags: ['multiplier', 'lap'],
    hooks: {
      ON_DICE_ROLLED: (ctx) => {
        const { roll } = ctx.payload;
        if (roll.combos.includes('straight')) {
          return [
            { type: 'ADD_ROUND_MULT', delta: 0.6 },
            { type: 'ADD_TICKETS', amount: 2 },
            { type: 'EMIT_CALLOUT', message: 'STRAIGHT! +0.6x & +2🎟️', tone: 'jackpot' },
          ];
        }
        if (roll.individualRolls.length >= 2) {
          const maxFace = Math.max(0, ...roll.individualRolls.map((r) => r.effectiveSteps));
          if (maxFace > 0) {
            return [{ type: 'ADD_COINS', amount: maxFace * 6, applyMultiplier: true }];
          }
        }
        return [];
      },
    },
  },
  {
    id: 'relic_phantom_fourth_die',
    name: '幻影のゴーストダイス',
    description:
      '各ラウンドの奇数ターン目（1・3・5…ターン目）のロール直前、一時ボーナスダイス『四つ葉の翠ダイス』を1個追加して同時に振る！',
    flavorText: '手の中には確かに無かったはずの、半透明に輝くもう1つの賽。',
    rarity: 'epic',
    iconKey: 'sparkles',
    shopTicketPrice: 9,
    sellCoinValue: 110,
    tags: ['gamble', 'chain', 'clover'],
    hooks: {
      ON_BEFORE_ROLL: (ctx) => {
        if (ctx.state.round.turnNumberInRound % 2 !== 1) return [];
        return [
          { type: 'ADD_TEMPORARY_DIE', diceDefId: 'dice_clover' },
          { type: 'EMIT_CALLOUT', message: 'PHANTOM DIE +1!', tone: 'positive' },
        ];
      },
    },
  },
];
