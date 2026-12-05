import type { GameEffect, RelicDefinition } from '../../types/game';
import { getRelicNumberState, getSelfRelic, round2 } from '../helpers';

function retriggerRightNeighbor(
  relics: readonly {
    readonly instanceId: string;
    readonly slotIndex: number;
    readonly isDisabled: boolean;
  }[],
  selfInstanceId: string,
  triggerDepth: number,
): readonly GameEffect[] {
  if (triggerDepth > 2) return [];
  const self = relics.find((r) => r.instanceId === selfInstanceId);
  if (!self) return [];
  const sorted = [...relics].sort((a, b) => a.slotIndex - b.slotIndex);
  const myPos = sorted.findIndex((r) => r.instanceId === selfInstanceId);
  const rightNeighbor = myPos >= 0 ? sorted[myPos + 1] : undefined;
  if (!rightNeighbor || rightNeighbor.isDisabled) return [];
  return [
    {
      type: 'RETRIGGER_RELIC',
      targetRelicInstanceId: rightNeighbor.instanceId,
      times: 1,
    },
  ];
}

export const hazardAndChainRelics: readonly RelicDefinition[] = [
  {
    id: 'relic_obsidian_heart',
    name: '黒曜石の破片',
    description: 'ハザード停止時、永続で +0.55x 成長し +28🪙',
    flavorText: '火山ガラスの剥片。外科用メスより鋭く、踏んだ痛みをそのまま記録する。',
    rarity: 'rare',
    iconKey: 'heart_crack',
    shopTicketPrice: 6,
    sellCoinValue: 55,
    tags: ['hazard', 'multiplier'],
    initialState: { multBonus: 0 },
    hooks: {
      ON_TURN_START: (ctx) => {
        const self = getSelfRelic(ctx);
        const bonus = round2(getRelicNumberState(self, 'multBonus', 0));
        if (bonus <= 0) return [];
        return [{ type: 'ADD_TURN_MULT', delta: bonus }];
      },
      ON_TILE_LAND: (ctx) => {
        const { tileDef } = ctx.payload;
        if (!tileDef.tags.includes('hazard') && tileDef.category !== 'hazard') {
          return [];
        }
        return [
          { type: 'UPDATE_SELF_STATE', key: 'multBonus', operation: 'add', value: 0.55 },
          { type: 'ADD_TURN_MULT', delta: 0.55 },
          { type: 'ADD_COINS', amount: 28, applyMultiplier: true },
        ];
      },
    },
  },
  {
    id: 'relic_scapegoat_bone',
    name: '乾いた距骨',
    description: 'ノルマ未達時、一度だけ砕けて突破扱いにする',
    flavorText: '羊の足首の骨（アストラガルス）。紀元前の人類が最初に作ったサイコロの原型。',
    rarity: 'uncommon',
    iconKey: 'shield',
    shopTicketPrice: 4,
    sellCoinValue: 35,
    tags: ['hazard', 'clover'],
    hooks: {
      ON_QUOTA_CHECK: (ctx) => {
        if (ctx.payload.isCleared || ctx.state.round.quotaWaived) return [];
        return [
          { type: 'WAIVE_QUOTA_SHORTFALL' },
          { type: 'EMIT_CALLOUT', message: 'BONE SHATTERED', tone: 'warning' },
          { type: 'DESTROY_SELF_RELIC' },
        ];
      },
    },
  },
  {
    id: 'relic_chloe_iou_contract',
    name: '白紙の借用書',
    description: '毎ラウンド開始時 -20🪙。破産時に砕けて +2🎟️ と免除。',
    flavorText: '金額欄だけが空欄になった古い定型文の念書。',
    rarity: 'cursed',
    iconKey: 'skull',
    shopTicketPrice: 1,
    sellCoinValue: 5,
    tags: ['cursed', 'hazard'],
    hooks: {
      ON_ROUND_START: () => [{ type: 'LOSE_COINS', amount: 20 }],
      ON_QUOTA_CHECK: (ctx) => {
        if (ctx.payload.isCleared || ctx.state.round.quotaWaived) return [];
        return [
          { type: 'WAIVE_QUOTA_SHORTFALL' },
          { type: 'ADD_TICKETS', amount: 2 },
          { type: 'DESTROY_SELF_RELIC' },
        ];
      },
    },
  },
  {
    id: 'relic_glass_hourglass',
    name: 'ヒビ入り砂時計',
    description: 'ラウンド開始時 ロール+1（2回で自壊）',
    flavorText: 'くびれが広がって砂が倍の速さで落ちる不良品のガラス時計。',
    rarity: 'uncommon',
    iconKey: 'hourglass',
    shopTicketPrice: 4,
    sellCoinValue: 20,
    maxUses: 2,
    tags: ['chain'],
    hooks: {
      ON_ROUND_START: () => [{ type: 'MODIFY_ROLLS_REMAINING', delta: 1 }],
    },
  },
  {
    id: 'relic_cursed_demon_mask',
    name: '鉛の仮面',
    description: '毎ターン ×2.1。ただし毎ロール後に所持金の12%を失う。',
    flavorText: '中世の演劇で使われた重い鉛白塗りの面。被り続けると毒が回る。',
    rarity: 'cursed',
    iconKey: 'skull',
    shopTicketPrice: 1,
    sellCoinValue: 0,
    tags: ['cursed', 'multiplier'],
    hooks: {
      ON_TURN_START: () => [{ type: 'MULTIPLY_TURN_MULT', factor: 2.1 }],
      ON_TURN_END: (ctx) => {
        const drain = Math.max(6, Math.floor(ctx.state.player.coins * 0.12));
        return [{ type: 'LOSE_COINS', amount: drain }];
      },
    },
  },
  {
    id: 'relic_phoenix_ash_urn',
    name: '灰皿の吸い殻',
    description: 'レリックかマスが破壊されるたび ×1.5 成長（永続基礎倍率+0.35x）',
    flavorText: '何かが燃え尽きた後にだけ増えるアルミ灰皿の山。',
    rarity: 'rare',
    iconKey: 'flame',
    shopTicketPrice: 6,
    sellCoinValue: 55,
    tags: ['hazard', 'multiplier'],
    initialState: { stacks: 0 },
    hooks: {
      ON_ITEM_DESTROYED: () => [
        { type: 'UPDATE_SELF_STATE', key: 'stacks', operation: 'add', value: 1 },
        { type: 'ADD_ROUND_MULT', delta: 0.35 },
      ],
      ON_ROUND_START: (ctx) => {
        const self = getSelfRelic(ctx);
        const s = getRelicNumberState(self, 'stacks', 0);
        if (s <= 0) return [];
        return [{ type: 'ADD_ROUND_MULT', delta: round2(s * 0.35) }];
      },
    },
  },
  {
    id: 'relic_mimic_charm',
    name: 'カーボン複写紙',
    description: '右隣のレリックをもう一度発動させる',
    flavorText: '領収書の控えを作る黒い感圧複写紙。右下に置いた紙にしか写らない。',
    rarity: 'epic',
    iconKey: 'repeat',
    shopTicketPrice: 9,
    sellCoinValue: 90,
    tags: ['chain'],
    hooks: {
      ON_TURN_START: (ctx) =>
        ctx.selfSource.kind === 'relic'
          ? retriggerRightNeighbor(
              ctx.state.player.relics,
              ctx.selfSource.instanceId,
              ctx.triggerDepth,
            )
          : [],
      ON_DICE_ROLLED: (ctx) =>
        ctx.selfSource.kind === 'relic'
          ? retriggerRightNeighbor(
              ctx.state.player.relics,
              ctx.selfSource.instanceId,
              ctx.triggerDepth,
            )
          : [],
      ON_TILE_LAND: (ctx) =>
        ctx.selfSource.kind === 'relic'
          ? retriggerRightNeighbor(
              ctx.state.player.relics,
              ctx.selfSource.instanceId,
              ctx.triggerDepth,
            )
          : [],
    },
  },
  {
    id: 'relic_echo_bell',
    name: '音叉',
    description: '残りロールが1（最終ロール）の時のみ、停止マスを2回再発動',
    flavorText: '440HzのA音を鳴らす鋼鉄の二股棒。追い詰められた静寂でだけよく響く。',
    rarity: 'rare',
    iconKey: 'repeat',
    shopTicketPrice: 6,
    sellCoinValue: 60,
    tags: ['chain'],
    hooks: {
      ON_TILE_LAND: (ctx) => {
        if (ctx.triggerDepth > 1 || ctx.state.round.rollsRemaining !== 0) {
          return [];
        }
        return [
          {
            type: 'RETRIGGER_TILE',
            targetTileInstanceId: ctx.payload.tile.instanceId,
            times: 2,
          },
        ];
      },
    },
  },
  {
    id: 'relic_neon_amplifier',
    name: '真空管アンプ',
    description: '既に倍率が ×2.0 以上の時、さらに ×1.65（未満なら無音）',
    flavorText: '入力信号が閾値を超えない限り増幅を始めない古いギターアンプ。',
    rarity: 'rare',
    iconKey: 'zap',
    shopTicketPrice: 6,
    sellCoinValue: 60,
    tags: ['multiplier', 'machine'],
    hooks: {
      ON_TILE_LAND: (ctx) => {
        if (ctx.state.round.turnMultiplier < 2.0) return [];
        return [{ type: 'MULTIPLY_TURN_MULT', factor: 1.65 }];
      },
    },
  },
  {
    id: 'relic_chain_dynamo',
    name: '自転車のダイナモ',
    description: 'マスが発動するたび +0.18x',
    flavorText: 'タイヤの横に押し当てて発電するライト。漕ぎ続けないとすぐ消える。',
    rarity: 'epic',
    iconKey: 'zap',
    shopTicketPrice: 9,
    sellCoinValue: 85,
    tags: ['chain', 'multiplier', 'machine'],
    hooks: {
      ON_TILE_TRIGGERED: (ctx) => {
        if (ctx.triggerDepth > 3) return [];
        return [{ type: 'ADD_TURN_MULT', delta: 0.18 }];
      },
    },
  },
  {
    id: 'relic_jackpot_prism',
    name: '分光プリズム',
    description: '装備レリックが6枠満杯の時 ×2.2、5枠以下なら ×0.85',
    flavorText: 'ニュートンが白色光を7色に分けた三角ガラス。欠けた波長があると濁る。',
    rarity: 'legendary',
    iconKey: 'gem',
    shopTicketPrice: 12,
    sellCoinValue: 130,
    tags: ['multiplier', 'chain'],
    hooks: {
      ON_TURN_START: (ctx) => {
        if (
          ctx.state.player.relics.length >= ctx.state.player.maxRelicSlots
        ) {
          return [{ type: 'MULTIPLY_TURN_MULT', factor: 2.2 }];
        }
        return [{ type: 'MULTIPLY_TURN_MULT', factor: 0.85 }];
      },
    },
  },
];
