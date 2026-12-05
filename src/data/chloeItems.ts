import type {
  ConsumableDefinition,
  GameEffect,
  RelicDefinition,
  TileDefinition,
} from '../types/game';
import { calcScaledTileCoins, calcScaledTileMult, getSelfTile, round2 } from './helpers';

export const chloeRelics: readonly RelicDefinition[] = [
  {
    id: 'relic_chloe_calculator',
    name: '壊れた電卓',
    description: 'コイン獲得時 +6🪙。25%で誤算し -16🪙。',
    flavorText:
      '経理部を辞めた日に持ち帰った12桁電卓。0.01円のズレを探した徹夜明けから『＝』の戻りが悪い。',
    chloeComment: '……それ、私の電卓。たまに桁が飛ぶよ。',
    rarity: 'common',
    iconKey: 'machine',
    shopTicketPrice: 2,
    sellCoinValue: 20,
    tags: ['machine', 'gold'],
    hooks: {
      ON_COINS_GAINED: (ctx) => {
        if (ctx.triggerDepth > 1) return [];
        if (ctx.rng.rollChance(0.25, 1)) {
          return [
            { type: 'LOSE_COINS', amount: 16 },
            { type: 'EMIT_CALLOUT', message: '#REF! -16', tone: 'warning' },
          ];
        }
        return [{ type: 'ADD_COINS', amount: 6, applyMultiplier: false }];
      },
    },
  },
  {
    id: 'relic_chloe_unopening_key',
    name: '開かない鍵',
    description: '利子上限 +25🪙。破産時、一度だけ砕ける。',
    flavorText:
      '解約した地上のワンルームの鍵。外すのが面倒で紐に通したままになっている。',
    chloeComment: '……どのドアも開かないよ、それ。',
    rarity: 'rare',
    iconKey: 'shield',
    shopTicketPrice: 6,
    sellCoinValue: 55,
    tags: ['gold', 'clover'],
    hooks: {
      ON_ITEM_ACQUIRED: (ctx) => {
        if (
          ctx.selfSource.kind === 'relic' &&
          ctx.payload.instanceId === ctx.selfSource.instanceId
        ) {
          return [{ type: 'MODIFY_INTEREST_STATS', interestCapDelta: 25 }];
        }
        return [];
      },
      ON_QUOTA_CHECK: (ctx) => {
        if (!ctx.payload.isCleared) {
          return [
            { type: 'WAIVE_QUOTA_SHORTFALL' },
            { type: 'DESTROY_SELF_RELIC' },
          ];
        }
        return [];
      },
    },
  },
  {
    id: 'relic_chloe_cassette',
    name: '自作カセット',
    description: '出目が偶数の時 +0.55x',
    flavorText:
      '80年代末の歌謡曲をダビングした60分テープ。A面とB面の曲順だけ異様に細かい。',
    chloeComment: '……B面の3曲目、巻き戻しすぎないで。',
    rarity: 'uncommon',
    iconKey: 'repeat',
    shopTicketPrice: 4,
    sellCoinValue: 35,
    tags: ['even', 'multiplier'],
    hooks: {
      ON_DICE_ROLLED: (ctx) => {
        const steps = ctx.payload.roll.rawTotalSteps;
        if (steps > 0 && steps % 2 === 0) {
          return [{ type: 'ADD_TURN_MULT', delta: 0.55 }];
        }
        return [];
      },
    },
  },
  {
    id: 'relic_chloe_miso_cup',
    name: '味噌カップ麺',
    description: '歩数 +2・+0.3x（3回で空になる）',
    flavorText:
      '段ボール箱ごと買い置きしてある深夜の主食。飽きたと言いながら毎回味噌になる。',
    chloeComment: '……お湯、ケトルにあるよ。',
    rarity: 'common',
    iconKey: 'flame',
    shopTicketPrice: 2,
    sellCoinValue: 10,
    maxUses: 3,
    tags: ['food', 'warp'],
    hooks: {
      ON_STEPS_CALCULATED: () => [
        { type: 'MODIFY_ROLL_STEPS', delta: 2 },
        { type: 'ADD_TURN_MULT', delta: 0.3 },
      ],
    },
  },
  {
    id: 'relic_chloe_canned_coffee',
    name: '微糖缶コーヒー',
    description: 'ラウンド開始時 ロール+1（2回で空になる）',
    flavorText:
      '話す合間に缶を軽く振って残量を確かめるのが癖になっている185g缶。',
    chloeComment: '……ブラックは苦いから買わない。',
    rarity: 'uncommon',
    iconKey: 'zap',
    shopTicketPrice: 4,
    sellCoinValue: 15,
    maxUses: 2,
    tags: ['food'],
    hooks: {
      ON_ROUND_START: () => [{ type: 'MODIFY_ROLLS_REMAINING', delta: 1 }],
    },
  },
  {
    id: 'relic_chloe_postcards',
    name: 'ハガキの束',
    description: '6マス通過するごとに +32🪙',
    flavorText:
      '深夜AMラジオの雑談番組へ送っていた投稿控え。当時のラジオネームは黒塗りされている。',
    chloeComment: '……裏は見ないで。',
    rarity: 'uncommon',
    iconKey: 'ticket',
    shopTicketPrice: 4,
    sellCoinValue: 35,
    initialState: { passCounter: 0 },
    tags: ['pass', 'gold'],
    hooks: {
      ON_TILE_PASS: (ctx) => {
        const self = ctx.state.player.relics.find(
          (r) =>
            ctx.selfSource.kind === 'relic' &&
            r.instanceId === ctx.selfSource.instanceId,
        );
        const nextCount =
          ((typeof self?.state.passCounter === 'number'
            ? self.state.passCounter
            : 0) as number) + 1;
        const effects: GameEffect[] = [
          { type: 'UPDATE_SELF_STATE', key: 'passCounter', operation: 'set', value: nextCount },
        ];
        if (nextCount % 6 === 0) {
          effects.push({ type: 'ADD_COINS', amount: 32 });
        }
        return effects;
      },
    },
  },
  {
    id: 'relic_chloe_owner_note',
    name: 'オーナーの付箋',
    description: '早上がり精算時 +2🎟️。最終ロールまで粘ると -25🪙。',
    flavorText:
      '顔を出さない部屋の主の置き手紙。『数字は合ってる？』とだけ丸字で書いてある。',
    chloeComment: '……返事書かなくていいよ、読まない人だから。',
    rarity: 'rare',
    iconKey: 'clover',
    shopTicketPrice: 6,
    sellCoinValue: 50,
    tags: ['clover', 'shop'],
    hooks: {
      ON_EARLY_CASHOUT: () => [{ type: 'ADD_TICKETS', amount: 2 }],
      ON_ROUND_END: (ctx) => {
        if (ctx.state.round.rollsRemaining === 0 && ctx.state.round.turnNumberInRound >= ctx.state.round.maxRolls) {
          return [{ type: 'LOSE_COINS', amount: 25 }];
        }
        return [];
      },
    },
  },
  {
    id: 'relic_chloe_three_alarms',
    name: '目覚まし×3',
    description: '残り1ロールの時のみ ×2.3',
    flavorText:
      '午後2時に起きるための時計3台。最初の2台は無意識に止めるため機能していない。',
    chloeComment: '……1個だと絶対起きないから。',
    rarity: 'rare',
    iconKey: 'hourglass',
    shopTicketPrice: 6,
    sellCoinValue: 55,
    tags: ['multiplier'],
    hooks: {
      ON_TURN_START: (ctx) => {
        if (ctx.payload.rollsRemaining === 1) {
          return [{ type: 'MULTIPLY_TURN_MULT', factor: 2.3 }];
        }
        return [];
      },
    },
  },
];

export const chloeConsumables: readonly ConsumableDefinition[] = [
  {
    id: 'cons_clover_tea',
    name: 'クローバー茶',
    description: '幸運 +1.5、+0.6x。視界が滲む。',
    flavorText:
      '部屋に入ると出されるぬるい緑色のハーブ茶。ミントに似た甘い匂いがして、飲むと数字の輪郭が妙に浮き上がる。',
    chloeComment: '……冷めてるけど、飲めば。変なのは入ってない……多分。',
    rarity: 'common',
    iconKey: 'clover',
    shopCoinPrice: 28,
    sellCoinValue: 10,
    tags: ['clover', 'multiplier'],
    targetType: 'none',
    usablePhases: ['PRE_ROLL'],
    onUse: () => [
      { type: 'ADD_LUCK', delta: 1.5, duration: 'turn' },
      { type: 'ADD_TURN_MULT', delta: 0.6 },
    ],
  },
  {
    id: 'cons_cheese_bun',
    name: 'チーズ蒸しパン',
    description: '+32🪙。40%でもう半分残る。',
    flavorText:
      'コンビニの袋パン。北海道産チェダー使用と書かれた定番品を半分にちぎったもの。',
    chloeComment: '……1個だとちょっと多いだけ。',
    rarity: 'common',
    iconKey: 'coins',
    shopCoinPrice: 32,
    sellCoinValue: 12,
    tags: ['food', 'gold'],
    targetType: 'none',
    usablePhases: ['PRE_ROLL', 'SHOP'],
    onUse: (ctx) => {
      const effects: GameEffect[] = [
        { type: 'ADD_COINS', amount: 32, applyMultiplier: true },
      ];
      if (ctx.rng.rollChance(0.4, 1)) {
        effects.push({
          type: 'GRANT_CONSUMABLE',
          consumableDefId: 'cons_cheese_bun',
        });
      }
      return effects;
    },
  },
  {
    id: 'cons_frozen_karaage',
    name: '冷凍から揚げ',
    description: 'このターン ×1.65',
    flavorText:
      '深夜3時に電子レンジを鳴らす元凶。加熱しすぎて衣が硬くなった端の部分。',
    chloeComment: '……口の中切っても知らないけど。',
    rarity: 'uncommon',
    iconKey: 'flame',
    shopCoinPrice: 55,
    sellCoinValue: 20,
    tags: ['food', 'multiplier'],
    targetType: 'none',
    usablePhases: ['PRE_ROLL'],
    onUse: () => [{ type: 'MULTIPLY_TURN_MULT', factor: 1.65 }],
  },
  {
    id: 'cons_empty_coffee_can',
    name: '空き缶',
    description: '指定マスに Amplified（2回発動）を付与',
    flavorText:
      '飲み干したスチール缶。台の振動を拾ってカランと二度鳴る。',
    chloeComment: '……ゴミ箱まで歩くのが遠くて。',
    rarity: 'uncommon',
    iconKey: 'repeat',
    shopCoinPrice: 65,
    sellCoinValue: 22,
    tags: ['chain', 'machine'],
    targetType: 'tile',
    usablePhases: ['PRE_ROLL', 'SHOP'],
    onUse: (ctx) => {
      if (!ctx.targetTileId) return [];
      return [
        {
          type: 'ADD_TILE_MODIFIER',
          targetTileInstanceId: ctx.targetTileId,
          modifier: { type: 'amplified' },
        },
      ];
    },
  },
];

export const chloeTiles: readonly TileDefinition[] = [
  {
    id: 'tile_chloe_low_table',
    name: 'クロエの座卓',
    description: '停止：+18🪙。踏むたび永続 +6🪙。',
    flavorText:
      '布団の横に置かれた75cm四方の折れ脚こたつ卓。電卓とマグカップが常駐している。',
    chloeComment: '……足、ぶつけないでね。',
    category: 'coin',
    rarity: 'uncommon',
    iconKey: 'sparkles',
    tags: ['gold', 'clover'],
    baseShopCoinPrice: 50,
    baseCoins: 18,
    hooks: {
      ON_TILE_LAND: (ctx) => {
        const tile = ctx.payload.tile;
        return [
          { type: 'ADD_COINS', amount: calcScaledTileCoins(18, tile) },
          {
            type: 'UPGRADE_TILE',
            targetTileInstanceId: tile.instanceId,
            bonusCoinsDelta: 6,
          },
        ];
      },
    },
  },
  {
    id: 'tile_chloe_boombox',
    name: '古いラジカセ',
    description: '通過：+0.2x。停止：基礎倍率 +0.15x。',
    flavorText:
      '片側のデッキが噛んだままの90年代CDラジカセ。FMの感度だけは妙に良い。',
    chloeComment: '……この曲終わるまで、そのままで。',
    category: 'gate',
    rarity: 'rare',
    iconKey: 'repeat',
    tags: ['pass', 'multiplier'],
    baseShopCoinPrice: 70,
    baseMult: 0.2,
    hooks: {
      ON_TILE_PASS: (ctx) => [
        { type: 'ADD_TURN_MULT', delta: calcScaledTileMult(0.2, ctx.payload.tile) },
      ],
      ON_TILE_LAND: (ctx) => {
        const tile = getSelfTile(ctx) ?? ctx.payload.tile;
        return [{ type: 'ADD_ROUND_MULT', delta: round2(0.15 * tile.level) }];
      },
    },
  },
  {
    id: 'tile_chloe_kettle',
    name: '電気ケトル',
    description: '停止：空き枠に『クローバー茶』を1杯補充',
    flavorText:
      '1.0Lの白い樹脂製ケトル。内底にうっすらカルキの輪がついている。',
    chloeComment: '……ちょうど沸いたけど。おかわり、飲む？',
    category: 'clover',
    rarity: 'uncommon',
    iconKey: 'clover',
    tags: ['clover', 'food'],
    baseShopCoinPrice: 55,
    hooks: {
      ON_TILE_LAND: () => [
        { type: 'GRANT_CONSUMABLE', consumableDefId: 'cons_clover_tea' },
      ],
    },
  },
];
