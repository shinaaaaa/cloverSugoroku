import type { GameEffect, RelicDefinition } from '../../types/game';
import { round2 } from '../helpers';

export const cloverAndDiceRelics: readonly RelicDefinition[] = [
  {
    id: 'relic_four_leaf_bookmark',
    name: '押し花のしおり',
    description: '所持🎟️1枚につき +0.12x（0枚なら 0）',
    flavorText: '辞書に挟んで乾燥させたシロツメクサ。使って減らせば効力も消える。',
    rarity: 'common',
    iconKey: 'clover',
    shopTicketPrice: 2,
    sellCoinValue: 20,
    tags: ['clover', 'multiplier'],
    hooks: {
      ON_TURN_START: (ctx) => {
        const t = ctx.state.player.tickets;
        if (t <= 0) return [];
        return [{ type: 'ADD_TURN_MULT', delta: round2(t * 0.12) }];
      },
    },
  },
  {
    id: 'relic_lucky_rabbit_paw',
    name: '兎の後ろ足',
    description: '幸運 +0.6。30%で +18🪙、外れると -4🪙。',
    flavorText: '欧米の古い護符『ラビッツ・フット』。本来は墓地で捕えた兎の左後ろ足のみを指す。',
    rarity: 'uncommon',
    iconKey: 'sparkles',
    shopTicketPrice: 4,
    sellCoinValue: 35,
    tags: ['clover', 'gamble'],
    hooks: {
      ON_TURN_START: (ctx) => {
        const effects: GameEffect[] = [
          { type: 'ADD_LUCK', delta: 0.6, duration: 'turn' },
        ];
        if (ctx.rng.rollChance(0.3)) {
          effects.push({ type: 'ADD_COINS', amount: 18 });
        } else {
          effects.push({ type: 'LOSE_COINS', amount: 4 });
        }
        return effects;
      },
    },
  },
  {
    id: 'relic_early_bird_bell',
    name: '卓上コールベル',
    description: '早上がり精算時、残り1ロールにつき +1🎟️ 追加',
    flavorText: 'ホテルのフロントに置かれる真鍮ベル。鳴らすのが早い客ほど得をする。',
    rarity: 'uncommon',
    iconKey: 'clover',
    shopTicketPrice: 4,
    sellCoinValue: 35,
    tags: ['clover', 'shop'],
    hooks: {
      ON_EARLY_CASHOUT: (ctx) => {
        if (ctx.payload.unusedRolls <= 0) return [];
        return [{ type: 'ADD_TICKETS', amount: ctx.payload.unusedRolls }];
      },
    },
  },
  {
    id: 'relic_ticket_printer',
    name: '感熱発券機',
    description: '🎟️獲得時 +20🪙。ただしショップリロール額 +15🪙。',
    flavorText: '番号札を吐き出す古いサーマルプリンタ。紙詰まりしやすい。',
    rarity: 'rare',
    iconKey: 'ticket',
    shopTicketPrice: 6,
    sellCoinValue: 55,
    tags: ['clover', 'machine'],
    hooks: {
      ON_TICKETS_GAINED: (ctx) => {
        if (ctx.triggerDepth > 2 || ctx.payload.amountGained <= 0) return [];
        return [
          { type: 'ADD_COINS', amount: ctx.payload.amountGained * 20 },
        ];
      },
      ON_SHOP_REROLL: () => [{ type: 'LOSE_COINS', amount: 15 }],
    },
  },
  {
    id: 'relic_clover_crown',
    name: '錫の葉冠',
    description: 'クローバー系マス発動時 ×1.45',
    flavorText: '古代ローマの市民冠（コロナ・キウィカ）を模した錫細工。',
    rarity: 'legendary',
    iconKey: 'crown',
    shopTicketPrice: 12,
    sellCoinValue: 120,
    tags: ['clover', 'multiplier'],
    hooks: {
      ON_TILE_TRIGGERED: (ctx) => {
        if (!ctx.payload.tileDef.tags.includes('clover')) return [];
        return [{ type: 'MULTIPLY_TURN_MULT', factor: 1.45 }];
      },
    },
  },
  {
    id: 'relic_dealer_wink',
    name: '割引スタンプカード',
    description: 'ショップ入場時、無料リロール +1',
    flavorText: '商店街のクリーニング屋でもらったスタンプ台紙。裏面にメモ書きがある。',
    rarity: 'common',
    iconKey: 'shop',
    shopTicketPrice: 2,
    sellCoinValue: 20,
    tags: ['shop'],
    hooks: {
      ON_SHOP_ENTER: () => [{ type: 'MODIFY_SHOP_STATE', freeRerollsDelta: 1 }],
    },
  },
  {
    id: 'relic_lone_wolf_die',
    name: '鉛の単騎賽',
    description: 'ダイス1個の時 ×1.6。2個以上あると ×0.5。',
    flavorText: '内部に鉛を仕込んだ重り入りダイス（ローデッド・ダイ）。複数振ると音が濁ってバレる。',
    rarity: 'common',
    iconKey: 'dice',
    shopTicketPrice: 2,
    sellCoinValue: 20,
    tags: ['multiplier'],
    hooks: {
      ON_DICE_ROLLED: (ctx) => {
        const count = ctx.payload.roll.individualRolls.length;
        if (count === 1) {
          return [{ type: 'MULTIPLY_TURN_MULT', factor: 1.6 }];
        }
        return [{ type: 'MULTIPLY_TURN_MULT', factor: 0.5 }];
      },
    },
  },
  {
    id: 'relic_twin_cherry_charm',
    name: '双子のサクランボ',
    description: 'ゾロ目（PAIR/TRIPLE）成立時 ×2.2',
    flavorText: '初期スロットマシンのフルーツ図柄。かつてはガムの景品味を示していた。',
    rarity: 'uncommon',
    iconKey: 'sparkles',
    shopTicketPrice: 4,
    sellCoinValue: 40,
    tags: ['gamble', 'multiplier'],
    hooks: {
      ON_DICE_ROLLED: (ctx) => {
        const { combos } = ctx.payload.roll;
        if (combos.includes('triple')) {
          return [
            { type: 'MULTIPLY_TURN_MULT', factor: 3.2 },
            { type: 'ADD_TICKETS', amount: 1 },
          ];
        }
        if (combos.includes('pair')) {
          return [{ type: 'MULTIPLY_TURN_MULT', factor: 2.2 }];
        }
        return [];
      },
    },
  },
  {
    id: 'relic_lucky_seven_badge',
    name: '7番ロッカーの名札',
    description: '合計出目が7の時 +55🪙・ロール+1',
    flavorText: 'クラップス（2個ダイス賭博）で最も出現確率が高い合計値（6/36＝1/6）は7である。',
    rarity: 'rare',
    iconKey: 'star',
    shopTicketPrice: 6,
    sellCoinValue: 55,
    tags: ['lucky_7', 'gold'],
    hooks: {
      ON_DICE_ROLLED: (ctx) => {
        if (!ctx.payload.roll.combos.includes('lucky_seven')) return [];
        return [
          { type: 'ADD_COINS', amount: 55 },
          { type: 'MODIFY_ROLLS_REMAINING', delta: 1 },
        ];
      },
    },
  },
  {
    id: 'relic_even_metronome',
    name: '古いメトロノーム',
    description: '偶数歩なら ×1.55、奇数歩なら ×0.7',
    flavorText: '1815年にメルツェルが特許を取った振り子式拍子木。2拍子にしか合わない。',
    rarity: 'uncommon',
    iconKey: 'repeat',
    shopTicketPrice: 4,
    sellCoinValue: 35,
    tags: ['even', 'multiplier'],
    hooks: {
      ON_STEPS_CALCULATED: (ctx) => {
        const s = Math.abs(ctx.payload.currentSteps);
        if (s > 0 && s % 2 === 0) {
          return [{ type: 'MULTIPLY_TURN_MULT', factor: 1.55 }];
        }
        return [{ type: 'MULTIPLY_TURN_MULT', factor: 0.7 }];
      },
    },
  },
  {
    id: 'relic_odd_fangs',
    name: '欠けた狼牙',
    description: '奇数歩なら +0.75x、偶数歩なら -12🪙',
    flavorText: 'ピタゴラス学派は奇数を「限りある男性数」、偶数を「無限の女性数」と呼び区別した。',
    rarity: 'uncommon',
    iconKey: 'flame',
    shopTicketPrice: 4,
    sellCoinValue: 35,
    tags: ['odd', 'multiplier'],
    hooks: {
      ON_STEPS_CALCULATED: (ctx) => {
        const s = Math.abs(ctx.payload.currentSteps);
        if (s % 2 === 1) {
          return [{ type: 'ADD_TURN_MULT', delta: 0.75 }];
        }
        return [{ type: 'LOSE_COINS', amount: 12 }];
      },
    },
  },
  {
    id: 'relic_straight_escalator',
    name: '連番の計算尺',
    description: '連番（STRAIGHT）成立時、基礎倍率 +0.6x（永続）',
    flavorText: '電卓普及前に技術者が使っていた対数メモリ付きの竹製計算尺。',
    rarity: 'rare',
    iconKey: 'scale',
    shopTicketPrice: 6,
    sellCoinValue: 55,
    tags: ['chain', 'multiplier'],
    hooks: {
      ON_DICE_ROLLED: (ctx) => {
        if (!ctx.payload.roll.combos.includes('straight')) return [];
        return [
          { type: 'ADD_ROUND_MULT', delta: 0.6 },
          { type: 'ADD_TURN_MULT', delta: 1.0 },
        ];
      },
    },
  },
  {
    id: 'relic_phantom_fourth_die',
    name: '透明な予備賽',
    description: '各ラウンドの最初の1振りだけ一時ダイス +1個',
    flavorText: 'アクリル樹脂を削り出したカジノ用の検品前ブランクダイス。',
    rarity: 'rare',
    iconKey: 'dice',
    shopTicketPrice: 6,
    sellCoinValue: 60,
    tags: ['gamble', 'chain'],
    hooks: {
      ON_ROUND_START: () => [
        { type: 'ADD_TEMPORARY_DIE', diceDefId: 'dice_standard' },
      ],
    },
  },
];
