import type {
  ConsumableDefinition,
  GameEffect,
  RelicDefinition,
  TileDefinition,
} from '../types/game';
import { calcScaledTileCoins, calcScaledTileMult, getSelfTile, round2 } from './helpers';

/**
 * CHLOE_BIBLE.md §6 準拠：クロエにまつわる専用レリック8種・消耗品4種・部屋マス3種
 * すべて入手時の一言（chloeComment）と詳細で読める身の上話エピソード（flavorText）を持つ。
 */

export const chloeRelics: readonly RelicDefinition[] = [
  {
    id: 'relic_chloe_calculator',
    name: '壊れた電卓',
    description:
      'コインを獲得するたび追加で +12🪙（倍率適用外）。15%の確率で計算が狂い、ターン倍率 -0.15x の代わりに +45🪙 を吐き出す。',
    flavorText:
      '地上の経理部を辞めた最後の日に、机からポケットに入れた電卓。「0.01円」のズレを探して徹夜した朝、これの『＝』キーが少し戻らなくなった。ここでは数字がズレても誰も怒らない。',
    chloeComment: '……それ、私の電卓。『＝』の効きが悪いから強く押して。',
    rarity: 'common',
    iconKey: 'machine',
    shopTicketPrice: 2,
    sellCoinValue: 30,
    tags: ['machine', 'gold'],
    hooks: {
      ON_COINS_GAINED: (ctx) => {
        if (ctx.triggerDepth > 1) return [];
        if (ctx.rng.rollChance(0.15, 1)) {
          return [
            { type: 'ADD_TURN_MULT', delta: -0.15 },
            { type: 'ADD_COINS', amount: 45, applyMultiplier: false },
            { type: 'EMIT_CALLOUT', message: '#ERR +45🪙', tone: 'neutral' },
          ];
        }
        return [{ type: 'ADD_COINS', amount: 12, applyMultiplier: false }];
      },
    },
  },
  {
    id: 'relic_chloe_unopening_key',
    name: '開かない部屋の鍵',
    description:
      '獲得時に利子上限 +25🪙。ノルマ未達時、1度だけ自壊して不足分を帳消しにする。',
    flavorText:
      '首から紐で下げている、地上の古いワンルームの鍵。とっくに解約済みでどの扉も開かない。「帰る場所がないわけじゃない。帰らなくていいだけ」と本人は言う。',
    chloeComment: '……開かないよ、それ。外すのが面倒で持ってただけ。',
    rarity: 'rare',
    iconKey: 'shield',
    shopTicketPrice: 6,
    sellCoinValue: 65,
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
            {
              type: 'EMIT_CALLOUT',
              message: '鍵が身代わりに折れた',
              tone: 'warning',
            },
            { type: 'DESTROY_SELF_RELIC' },
          ];
        }
        return [];
      },
    },
  },
  {
    id: 'relic_chloe_cassette',
    name: 'ラジカセの自作テープ',
    description:
      'ダイスの合計歩数が偶数のとき、ターン倍率 +0.65x ＆ +15🪙。',
    flavorText:
      '80〜90年代の夜のシティポップや歌謡曲ばかり録音したカセットテープ。A面とB面の曲順だけは、彼女にしては珍しく何度も書き直した跡がある。',
    chloeComment: '……B面の3曲目、巻き戻しすぎないで。伸びるから。',
    rarity: 'uncommon',
    iconKey: 'repeat',
    shopTicketPrice: 4,
    sellCoinValue: 45,
    tags: ['even', 'multiplier'],
    hooks: {
      ON_DICE_ROLLED: (ctx) => {
        const steps = ctx.payload.roll.rawTotalSteps;
        if (steps > 0 && steps % 2 === 0) {
          return [
            { type: 'ADD_TURN_MULT', delta: 0.65 },
            { type: 'ADD_COINS', amount: 15 },
          ];
        }
        return [];
      },
    },
  },
  {
    id: 'relic_chloe_miso_cup',
    name: '味噌のカップ麺（3回分）',
    description:
      'ダイスロール時、移動歩数 +2 ＆ ターン倍率 +0.4x（3回発動で食べ切って消滅）。',
    flavorText:
      '座卓の横に箱で積まれている深夜の主食。醤油でも海鮮でもなく毎回おなじ味噌味。「飽きた」と言いながらコンビニに行くとまた同じ棚から取ってくる。',
    chloeComment: '……お湯、ケトルにあるよ。3分待てない人ばっかりだけど。',
    rarity: 'common',
    iconKey: 'flame',
    shopTicketPrice: 2,
    sellCoinValue: 20,
    maxUses: 3,
    tags: ['food', 'warp'],
    hooks: {
      ON_STEPS_CALCULATED: () => [
        { type: 'MODIFY_ROLL_STEPS', delta: 2 },
        { type: 'ADD_TURN_MULT', delta: 0.4 },
      ],
    },
  },
  {
    id: 'relic_chloe_canned_coffee',
    name: '微糖の缶コーヒー',
    description:
      '各ラウンド開始時、残りロール数 +1（2ラウンド発動で飲み切って消滅）。',
    flavorText:
      '話の途中で缶を軽く振って残量を確かめるのが彼女の癖。ブラックは苦すぎて飲めないが、甘すぎるのも嫌で結局いつも同じ微糖になる。',
    chloeComment: '……振る前に開けないで。……いや、炭酸じゃないけど癖で。',
    rarity: 'uncommon',
    iconKey: 'zap',
    shopTicketPrice: 4,
    sellCoinValue: 35,
    maxUses: 2,
    tags: ['food', 'clover'],
    hooks: {
      ON_ROUND_START: () => [
        { type: 'MODIFY_ROLLS_REMAINING', delta: 1 },
        { type: 'EMIT_CALLOUT', message: '微糖チャージ +1 ROLL', tone: 'positive' },
      ],
    },
  },
  {
    id: 'relic_chloe_postcards',
    name: '深夜ラジオのハガキ束',
    description:
      'マスを通過（PASS）するたび +14🪙、さらに5マス通過ごとにターン倍率 +0.35x。',
    flavorText:
      '眠れない夜に書き溜めていた深夜雑談ラジオへの投稿ハガキの控え。何度か読まれて番組ノベルティのステッカーが届いたことがあるが、当時のラジオネームだけは絶対に教えてくれない。',
    chloeComment: '……裏は見ないで。……読まれたやつだけ輪ゴムで分けてるだけ。',
    rarity: 'uncommon',
    iconKey: 'ticket',
    shopTicketPrice: 4,
    sellCoinValue: 45,
    initialState: { passCounter: 0 },
    tags: ['pass', 'lap', 'gold'],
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
          { type: 'ADD_COINS', amount: 14 },
        ];
        if (nextCount % 5 === 0) {
          effects.push({ type: 'ADD_TURN_MULT', delta: 0.35 });
        }
        return effects;
      },
    },
  },
  {
    id: 'relic_chloe_owner_note',
    name: 'オーナーの置き手紙',
    description:
      '早期精算（EARLY CASH OUT）を実行した時、追加で +2🎟️ ＆ +60🪙 を獲得する。',
    flavorText:
      'ほとんど顔を出さない部屋の主からの黄色い付箋。いつも丸っこい字で『数字は合ってる？』とだけ書かれている。合っていなくても特に何も起きない。',
    chloeComment: '……ああ、そのメモ。返事書かなくていいよ、読まない人だから。',
    rarity: 'rare',
    iconKey: 'clover',
    shopTicketPrice: 6,
    sellCoinValue: 60,
    tags: ['clover', 'shop'],
    hooks: {
      ON_EARLY_CASHOUT: () => [
        { type: 'ADD_TICKETS', amount: 2 },
        { type: 'ADD_COINS', amount: 60, applyMultiplier: false },
        { type: 'EMIT_CALLOUT', message: '早上がり手当 +2🎟️', tone: 'jackpot' },
      ],
    },
  },
  {
    id: 'relic_chloe_three_alarms',
    name: '目覚まし時計×3',
    description:
      'ターン開始時、残りロールが少ないほど高出力！残り2ロール以下ならターン倍率 ×1.45 ＆ +30🪙。',
    flavorText:
      '午後2時に起きるために布団の周りに3個並べてある時計。1個目は無意識に止め、2個目は布団に引きずり込み、3個目でようやく片目を開ける。',
    chloeComment: '……1個だと絶対起きないから。……3個でもたまに負けるけど。',
    rarity: 'rare',
    iconKey: 'hourglass',
    shopTicketPrice: 6,
    sellCoinValue: 60,
    tags: ['multiplier', 'chain'],
    hooks: {
      ON_TURN_START: (ctx) => {
        if (ctx.payload.rollsRemaining <= 2) {
          return [
            { type: 'ADD_COINS', amount: 30 },
            { type: 'MULTIPLY_TURN_MULT', factor: 1.45 },
            { type: 'EMIT_CALLOUT', message: '3個目のベル ×1.45!', tone: 'positive' },
          ];
        }
        return [{ type: 'ADD_COINS', amount: 10 }];
      },
    },
  },
];

export const chloeConsumables: readonly ConsumableDefinition[] = [
  {
    id: 'cons_clover_tea',
    name: 'ぬるめのクローバー茶',
    description:
      'このターンの幸運（Luck）+1.5、ターン倍率 +0.75x、さらにチケット +1🎟️。視界が少し滲む。',
    flavorText:
      '部屋に通されると最初に出される薄緑色のお茶。ミントのような甘い草の香りがして、飲むと部屋の蛍光灯や数字の輪郭が妙に鮮やかに浮き上がって見える。中身を聞いても「ただの葉っぱ」とはぐらかされる。',
    chloeComment: '……冷めてるけど、一気に飲めば。……変なのは入ってないよ、多分。',
    rarity: 'common',
    iconKey: 'clover',
    shopCoinPrice: 30,
    sellCoinValue: 15,
    tags: ['clover', 'multiplier'],
    targetType: 'none',
    usablePhases: ['PRE_ROLL'],
    onUse: () => [
      { type: 'ADD_LUCK', delta: 1.5, duration: 'turn' },
      { type: 'ADD_TURN_MULT', delta: 0.75 },
      { type: 'ADD_TICKETS', amount: 1 },
      { type: 'EMIT_CALLOUT', message: '視界が冴えてきた… +0.75x', tone: 'jackpot' },
    ],
  },
  {
    id: 'cons_cheese_bun',
    name: 'チーズ蒸しパン',
    description:
      '即座に +55🪙（倍率適用）。50%の確率で「半分こ」になり、同じ蒸しパンがもう1個手元に残る。',
    flavorText:
      '深夜のコンビニで彼女が一番よく買う袋パン。表面にうっすら焼き目がついた柔らかい部分を半分ちぎって、無言でティッシュの上に乗せて渡してくる。',
    chloeComment: '……1個だとちょっと多いだけ。余りものだから気にしないで。',
    rarity: 'common',
    iconKey: 'coins',
    shopCoinPrice: 35,
    sellCoinValue: 18,
    tags: ['food', 'gold'],
    targetType: 'none',
    usablePhases: ['PRE_ROLL', 'SHOP'],
    onUse: (ctx) => {
      const effects: GameEffect[] = [
        { type: 'ADD_COINS', amount: 55, applyMultiplier: true },
      ];
      if (ctx.rng.rollChance(0.5, 1)) {
        effects.push({
          type: 'GRANT_CONSUMABLE',
          consumableDefId: 'cons_cheese_bun',
        });
        effects.push({
          type: 'EMIT_CALLOUT',
          message: '半分残った！',
          tone: 'positive',
        });
      }
      return effects;
    },
  },
  {
    id: 'cons_frozen_karaage',
    name: '深夜の冷凍から揚げ',
    description:
      'このターンの獲得倍率を ×1.75 倍に引き上げるハイカロリーな一皿。',
    flavorText:
      '午前3時に部屋の隅の古い電子レンジが「チン！」と鳴り響く原因。少し温めすぎて衣が固くなった端っこの方が、実は一番好きらしい。',
    chloeComment: '……熱いうちにどうぞ。口の中切っても知らないけど。',
    rarity: 'uncommon',
    iconKey: 'flame',
    shopCoinPrice: 55,
    sellCoinValue: 25,
    tags: ['food', 'multiplier'],
    targetType: 'none',
    usablePhases: ['PRE_ROLL'],
    onUse: () => [
      { type: 'MULTIPLY_TURN_MULT', factor: 1.75 },
      { type: 'EMIT_CALLOUT', message: '深夜の背徳 ×1.75!', tone: 'jackpot' },
    ],
  },
  {
    id: 'cons_empty_coffee_can',
    name: '空き缶の共鳴',
    description:
      '指定した盤面マス1つに「Amplified（発動回数+1リトリガー）」を付与する。',
    flavorText:
      '飲み終わった微糖コーヒーの空き缶。テーブルの角に置くと、遊戯台の振動を拾ってカランカランと2回ずつ鳴る。',
    chloeComment: '……ゴミ箱まで歩くのが遠くて。そこ置いといて。',
    rarity: 'uncommon',
    iconKey: 'repeat',
    shopCoinPrice: 60,
    sellCoinValue: 28,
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
        { type: 'EMIT_CALLOUT', message: '反響付与 (2回発動)!', tone: 'positive' },
      ];
    },
  },
];

export const chloeTiles: readonly TileDefinition[] = [
  {
    id: 'tile_chloe_low_table',
    name: 'クロエの座卓',
    description:
      '停止時: +35🪙 ＆ ターン倍率 +0.4x（Lv比例）。さらにマスの永続コインボーナスが毎回 +10🪙 育つ。',
    flavorText:
      '布団のすぐ横に置かれた低い木目調の座卓。電卓、リモコン、飲みかけのマグカップが手の届く半径60cm以内にすべて集約されている要塞。',
    chloeComment: '……足、ぶつけないでね。そこ私の定位置だから。',
    category: 'coin',
    rarity: 'uncommon',
    iconKey: 'sparkles',
    tags: ['gold', 'multiplier', 'clover'],
    baseShopCoinPrice: 55,
    baseCoins: 35,
    baseMult: 0.4,
    hooks: {
      ON_TILE_LAND: (ctx) => {
        const tile = ctx.payload.tile;
        const coins = calcScaledTileCoins(35, tile);
        const mult = calcScaledTileMult(0.4, tile);
        return [
          { type: 'ADD_TURN_MULT', delta: mult },
          { type: 'ADD_COINS', amount: coins },
          {
            type: 'UPGRADE_TILE',
            targetTileInstanceId: tile.instanceId,
            bonusCoinsDelta: 10,
          },
        ];
      },
    },
  },
  {
    id: 'tile_chloe_boombox',
    name: '古いラジカセ',
    description:
      '通過・停止どちらでも発動！ラウンド基礎倍率 +0.15x（Lv比例）＆ +18🪙。通るたび部屋のグルーヴが増す。',
    flavorText:
      'ダブルカセットデッキの片側が壊れている年代物のラジカセ。ボリュームつまみに少しガリがあるが、深夜に小音量で流すベースラインはやけに心地よい。',
    chloeComment: '……この曲終わるまで、もう少し回してて。',
    category: 'gate',
    rarity: 'rare',
    iconKey: 'repeat',
    tags: ['pass', 'multiplier', 'lap'],
    baseShopCoinPrice: 75,
    baseCoins: 18,
    baseMult: 0.15,
    hooks: {
      ON_TILE_PASS: (ctx) => {
        const tile = ctx.payload.tile;
        return [
          { type: 'ADD_ROUND_MULT', delta: round2(0.15 * tile.level) },
          { type: 'ADD_COINS', amount: calcScaledTileCoins(18, tile) },
        ];
      },
      ON_TILE_LAND: (ctx) => {
        const tile = getSelfTile(ctx) ?? ctx.payload.tile;
        return [
          { type: 'ADD_ROUND_MULT', delta: round2(0.25 * tile.level) },
          { type: 'ADD_COINS', amount: calcScaledTileCoins(30, tile) },
          { type: 'EMIT_CALLOUT', message: 'TAPE GROOVE UP!', tone: 'positive' },
        ];
      },
    },
  },
  {
    id: 'tile_chloe_kettle',
    name: '電気ケトル',
    description:
      '停止時: +25🪙（Lv比例）を獲得し、手元に空きがあれば『ぬるめのクローバー茶』を1杯淹れてくれる。',
    flavorText:
      'カップ麺とお茶のためだけに1日5回は沸かされる白い電気ケトル。スイッチを入れると「カチッ……シュー……」と部屋で一番生活感のある音がする。',
    chloeComment: '……ちょうどお湯沸いたけど。お茶、おかわりいる？',
    category: 'clover',
    rarity: 'uncommon',
    iconKey: 'clover',
    tags: ['clover', 'food'],
    baseShopCoinPrice: 60,
    baseCoins: 25,
    hooks: {
      ON_TILE_LAND: (ctx) => {
        const tile = ctx.payload.tile;
        return [
          { type: 'ADD_COINS', amount: calcScaledTileCoins(25, tile) },
          { type: 'GRANT_CONSUMABLE', consumableDefId: 'cons_clover_tea' },
        ];
      },
    },
  },
];
