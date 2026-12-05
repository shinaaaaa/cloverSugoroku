import type { RelicDefinition } from '../../types/game';
import { getRelicNumberState, getSelfRelic, round2 } from '../helpers';

export const movementAndEconomyRelics: readonly RelicDefinition[] = [
  {
    id: 'relic_pedometer_gear',
    name: '機械式万歩計',
    description: '1歩ごとに +2🪙（5歩未満だと不発）',
    flavorText: '1965年に日本で発売された『万歩メーター』の初期モデル。振り子が重く短距離では動かない。',
    rarity: 'common',
    iconKey: 'compass',
    shopTicketPrice: 2,
    sellCoinValue: 20,
    tags: ['lap', 'gold'],
    hooks: {
      ON_STEP: (ctx) => {
        if (ctx.payload.totalSteps < 5) return [];
        return [{ type: 'ADD_COINS', amount: 2, applyMultiplier: true }];
      },
    },
  },
  {
    id: 'relic_marathon_sneakers',
    name: '擦り切れた運動靴',
    description: '1周ごとに +0.3x 成長（毎ターン加算）',
    flavorText: '靴底のゴムが斜めに減った体育館履き。同じトラックを回るのに向いている。',
    rarity: 'uncommon',
    iconKey: 'zap',
    shopTicketPrice: 4,
    sellCoinValue: 35,
    tags: ['lap', 'multiplier'],
    initialState: { bonusMult: 0 },
    hooks: {
      ON_TURN_START: (ctx) => {
        const self = getSelfRelic(ctx);
        const bonus = round2(getRelicNumberState(self, 'bonusMult', 0));
        if (bonus <= 0) return [];
        return [{ type: 'ADD_TURN_MULT', delta: bonus }];
      },
      ON_LAP_COMPLETE: () => [
        { type: 'UPDATE_SELF_STATE', key: 'bonusMult', operation: 'add', value: 0.3 },
        { type: 'ADD_TURN_MULT', delta: 0.3 },
      ],
    },
  },
  {
    id: 'relic_phantom_thief_cloak',
    name: 'スリの指サック',
    description: 'コイン系マス通過時、基礎値の40%を抜き取る',
    flavorText: '紙幣を数える事務用品だが、すれ違いざまに皿の硬貨を弾くのにも使われた。',
    rarity: 'rare',
    iconKey: 'coins',
    shopTicketPrice: 6,
    sellCoinValue: 55,
    tags: ['pass', 'gold'],
    hooks: {
      ON_TILE_PASS: (ctx) => {
        const { tile, tileDef } = ctx.payload;
        if (tileDef.category !== 'coin' || (tileDef.baseCoins ?? 0) <= 6) {
          return [];
        }
        const baseOutput =
          (tileDef.baseCoins ?? 10) * tile.level + tile.permanentBonusCoins;
        const stolen = Math.max(4, Math.floor(baseOutput * 0.4));
        return [{ type: 'ADD_COINS', amount: stolen, applyMultiplier: true }];
      },
    },
  },
  {
    id: 'relic_gatekeeper_whistle',
    name: '駅員の呼子笛',
    description: 'ゲート（PASS）通過時、そのマスをもう一度発動',
    flavorText: 'コルク玉が入った真鍮製のホイッスル。二度吹きが発車の合図。',
    rarity: 'uncommon',
    iconKey: 'repeat',
    shopTicketPrice: 4,
    sellCoinValue: 35,
    tags: ['pass', 'chain'],
    hooks: {
      ON_TILE_PASS: (ctx) => {
        const { tile, tileDef } = ctx.payload;
        if (tileDef.category !== 'gate' || ctx.triggerDepth > 1) return [];
        return [
          { type: 'RETRIGGER_TILE', targetTileInstanceId: tile.instanceId, times: 1 },
        ];
      },
    },
  },
  {
    id: 'relic_turbo_piston',
    name: '過給バルブ',
    description: '毎ロール歩数 +3。ただし0番ぴったり停止ができなくなる。',
    flavorText: '排気圧で無理やり回転数を上げるターボチャージャーの廃部品。ブレーキは効かない。',
    rarity: 'uncommon',
    iconKey: 'zap',
    shopTicketPrice: 4,
    sellCoinValue: 35,
    tags: ['warp', 'machine'],
    hooks: {
      ON_STEPS_CALCULATED: (ctx) => {
        const nextPos =
          (ctx.state.player.positionIndex + ctx.payload.currentSteps + 3) % 24;
        if (nextPos === 0) {
          return [{ type: 'MODIFY_ROLL_STEPS', delta: 4 }];
        }
        return [{ type: 'MODIFY_ROLL_STEPS', delta: 3 }];
      },
    },
  },
  {
    id: 'relic_infinity_loop_ring',
    name: 'メビウスの鉄輪',
    description: '1周するたび ×1.65',
    flavorText: '1858年に数学者メビウスが発見した表裏のない単側曲面。',
    rarity: 'epic',
    iconKey: 'repeat',
    shopTicketPrice: 9,
    sellCoinValue: 85,
    tags: ['lap', 'multiplier'],
    hooks: {
      ON_LAP_COMPLETE: () => [{ type: 'MULTIPLY_TURN_MULT', factor: 1.65 }],
    },
  },
  {
    id: 'relic_golden_ledger',
    name: '複式簿記ノート',
    description: '利子上限 +45🪙、利子率 +5%',
    flavorText: '15世紀ヴェネツィア商人が体系化した貸借対照の帳面。貯め込む者にだけ味方する。',
    rarity: 'uncommon',
    iconKey: 'coins',
    shopTicketPrice: 4,
    sellCoinValue: 40,
    tags: ['gold', 'shop'],
    hooks: {
      ON_ITEM_ACQUIRED: (ctx) => {
        if (
          ctx.selfSource.kind === 'relic' &&
          ctx.payload.instanceId === ctx.selfSource.instanceId
        ) {
          return [
            {
              type: 'MODIFY_INTEREST_STATS',
              interestCapDelta: 45,
              interestRateDelta: 0.05,
            },
          ];
        }
        return [];
      },
    },
  },
  {
    id: 'relic_bullion_scales',
    name: '分銅ばかり',
    description: '所持120🪙ごとに +0.35x',
    flavorText: '金貨の削り取り（クリッピング）を見抜くために両替商が使った天秤。',
    rarity: 'rare',
    iconKey: 'scale',
    shopTicketPrice: 6,
    sellCoinValue: 55,
    tags: ['gold', 'multiplier'],
    hooks: {
      ON_TURN_START: (ctx) => {
        const stacks = Math.floor(ctx.state.player.coins / 120);
        if (stacks <= 0) return [];
        return [{ type: 'ADD_TURN_MULT', delta: round2(stacks * 0.35) }];
      },
    },
  },
  {
    id: 'relic_vip_black_card',
    name: '磁気切れの会員証',
    description: 'ショップのコイン価格 30% OFF',
    flavorText: 'とうに潰れた会員制ラウンジのプラスチックカード。ハッタリには使える。',
    rarity: 'uncommon',
    iconKey: 'shop',
    shopTicketPrice: 4,
    sellCoinValue: 35,
    tags: ['shop'],
    hooks: {
      ON_SHOP_ENTER: () => [{ type: 'MODIFY_SHOP_STATE', discountRateDelta: 0.3 }],
    },
  },
  {
    id: 'relic_reroll_slot_token',
    name: '変形したメダル',
    description: 'ショップをリロールするたび、次ラウンドの基礎倍率 +0.15x',
    flavorText: 'ペンチで縁を曲げて返却口から戻るように細工された古いゲームメダル。',
    rarity: 'rare',
    iconKey: 'shop',
    shopTicketPrice: 6,
    sellCoinValue: 55,
    tags: ['shop', 'multiplier'],
    initialState: { stacks: 0 },
    hooks: {
      ON_SHOP_REROLL: () => [
        { type: 'UPDATE_SELF_STATE', key: 'stacks', operation: 'add', value: 1 },
      ],
      ON_ROUND_START: (ctx) => {
        const self = getSelfRelic(ctx);
        const s = getRelicNumberState(self, 'stacks', 0);
        if (s <= 0) return [];
        return [{ type: 'ADD_ROUND_MULT', delta: round2(s * 0.15) }];
      },
    },
  },
  {
    id: 'relic_midas_monocle',
    name: '試金石',
    description: 'Golden マス発動時 ×1.6',
    flavorText: '石英質の黒い石（リディア石）。金を擦りつけた条痕の色で純度を測る。',
    rarity: 'rare',
    iconKey: 'gem',
    shopTicketPrice: 6,
    sellCoinValue: 55,
    tags: ['gold', 'multiplier'],
    hooks: {
      ON_TILE_TRIGGERED: (ctx) => {
        if (!ctx.payload.tile.modifiers.some((m) => m.type === 'golden')) {
          return [];
        }
        return [{ type: 'MULTIPLY_TURN_MULT', factor: 1.6 }];
      },
    },
  },
  {
    id: 'relic_dragon_hoard_gem',
    name: '琥珀の虫封じ',
    description: '消費アイテム枠がすべて空の時 ×1.75',
    flavorText: '数千万年前の樹脂の化石。余計な荷物を抱えていると光を通さない。',
    rarity: 'epic',
    iconKey: 'gem',
    shopTicketPrice: 9,
    sellCoinValue: 85,
    tags: ['multiplier'],
    hooks: {
      ON_TURN_START: (ctx) => {
        if (ctx.state.player.consumables.length > 0) return [];
        return [{ type: 'MULTIPLY_TURN_MULT', factor: 1.75 }];
      },
    },
  },
];
