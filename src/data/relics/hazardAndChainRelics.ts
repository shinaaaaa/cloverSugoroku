import type { GameEffect, RelicDefinition, SynergyTag } from '../../types/game';
import { getRelicNumberState, getSelfRelic, round2 } from '../helpers';

/**
 * ミミックチャーム用：自身の右隣（slotIndex + 1）にある有効レリックを探して再発動エフェクトを返す
 */
function retriggerRightNeighbor(
  relics: readonly { readonly instanceId: string; readonly slotIndex: number; readonly isDisabled: boolean }[],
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
  // ==========================================================================
  // 🩸 ハザード・呪い・自壊救済軸（6種）
  // ==========================================================================
  {
    id: 'relic_obsidian_heart',
    name: '黒曜石の心臓',
    description:
      '『hazard』タグを持つマスに停止するたび、永続倍率ボーナスが+0.45x成長（初期+0.3x）しつつ+30🪙を逆噴射獲得！毎ターン開始時に蓄積倍率を加算！',
    flavorText: '傷つくたびに黒曜石は熱を帯び、痛みを純粋な倍率へと鍛え上げる。',
    rarity: 'rare',
    iconKey: 'heart_crack',
    shopTicketPrice: 6,
    sellCoinValue: 70,
    tags: ['hazard', 'multiplier'],
    initialState: { multBonus: 0.3 },
    hooks: {
      ON_TURN_START: (ctx) => {
        const self = getSelfRelic(ctx);
        const bonus = round2(getRelicNumberState(self, 'multBonus', 0.3));
        if (bonus <= 0) return [];
        return [{ type: 'ADD_TURN_MULT', delta: bonus }];
      },
      ON_TILE_LAND: (ctx) => {
        const { tileDef } = ctx.payload;
        if (!tileDef.tags.includes('hazard') && tileDef.category !== 'hazard') {
          return [];
        }
        return [
          { type: 'UPDATE_SELF_STATE', key: 'multBonus', operation: 'add', value: 0.45 },
          { type: 'ADD_TURN_MULT', delta: 0.45 },
          { type: 'ADD_COINS', amount: 30, applyMultiplier: true },
          { type: 'EMIT_CALLOUT', message: 'OBSIDIAN PULSE +0.45x!', tone: 'jackpot' },
        ];
      },
    },
  },
  {
    id: 'relic_scapegoat_bone',
    name: '身代わりの白骨チャーム',
    description:
      '【救済】ノルマ未達でゲームオーバーになる瞬間、1度だけ発動！不足分の借金を完全帳消しにして強制突破し、+60🪙を残して自壊する！',
    flavorText: '『CloverPit』の鉄則——命が惜しければ、白い骨を懐に忍ばせておけ。',
    rarity: 'uncommon',
    iconKey: 'shield',
    shopTicketPrice: 4,
    sellCoinValue: 45,
    tags: ['hazard', 'clover'],
    hooks: {
      ON_QUOTA_CHECK: (ctx) => {
        if (ctx.payload.isCleared || ctx.state.round.quotaWaived) return [];
        return [
          { type: 'WAIVE_QUOTA_SHORTFALL' },
          { type: 'ADD_COINS', amount: 60, applyMultiplier: false },
          { type: 'EMIT_CALLOUT', message: 'SAVED BY THE BONE!!', tone: 'jackpot' },
          { type: 'DESTROY_SELF_RELIC' },
        ];
      },
    },
  },
  {
    id: 'relic_chloe_iou_contract',
    name: 'クロエの血判借用書',
    description:
      '【呪い救済】毎ラウンド開始時に利子として15🪙を奪われるが、ノルマ未達になった瞬間にクロエが借金を帳消し免除し、+3🎟️を残して自壊する！',
    flavorText: '「まだ潰れてもらっちゃ困るわ♡ もっとたっぷり搾り取るんだから」',
    rarity: 'cursed',
    iconKey: 'scroll',
    shopTicketPrice: 1,
    sellCoinValue: 15,
    tags: ['cursed', 'hazard', 'clover'],
    hooks: {
      ON_ROUND_START: () => [
        { type: 'LOSE_COINS', amount: 15 },
        { type: 'EMIT_CALLOUT', message: 'IOU FEE -15🪙', tone: 'warning' },
      ],
      ON_QUOTA_CHECK: (ctx) => {
        if (ctx.payload.isCleared || ctx.state.round.quotaWaived) return [];
        return [
          { type: 'WAIVE_QUOTA_SHORTFALL' },
          { type: 'ADD_TICKETS', amount: 3 },
          { type: 'EMIT_CALLOUT', message: 'CHLOÉ BAILOUT♡ +3🎟️', tone: 'jackpot' },
          { type: 'DESTROY_SELF_RELIC' },
        ];
      },
    },
  },
  {
    id: 'relic_glass_hourglass',
    name: 'ガラスの砂時計',
    description:
      '【耐久3回】毎ターン開始時、残りダイスロール回数を+1回増やし、ターン倍率+0.5xを加算する！3回発動するとガラスが砕けて自壊する。',
    flavorText: '砕け散るまでの3分間だけ、時間はあなたの味方をする。',
    rarity: 'uncommon',
    iconKey: 'hourglass',
    shopTicketPrice: 4,
    sellCoinValue: 35,
    tags: ['food', 'lap'],
    maxUses: 3,
    hooks: {
      ON_TURN_START: () => [
        { type: 'MODIFY_ROLLS_REMAINING', delta: 1 },
        { type: 'ADD_TURN_MULT', delta: 0.5 },
        { type: 'EMIT_CALLOUT', message: 'HOURGLASS +1 ROLL!', tone: 'positive' },
      ],
    },
  },
  {
    id: 'relic_cursed_demon_mask',
    name: '狂乱の悪魔仮面',
    description:
      '【呪い】毎ターン開始時に10🪙を失う代償として、毎ターン無条件でターン倍率を×2.0乗算する破格の劇薬チャーム！',
    flavorText: '被ったが最後、小銭を燃やし尽くすまで笑いが止まらない。',
    rarity: 'cursed',
    iconKey: 'skull',
    shopTicketPrice: 1,
    sellCoinValue: 15,
    tags: ['cursed', 'multiplier', 'hazard'],
    hooks: {
      ON_TURN_START: () => [
        { type: 'LOSE_COINS', amount: 10 },
        { type: 'MULTIPLY_TURN_MULT', factor: 2.0 },
      ],
    },
  },
  {
    id: 'relic_phoenix_ash_urn',
    name: '不死鳥の灰壺',
    description:
      'レリック自壊やマス破壊（ON_ITEM_DESTROYED）が起きるたび、+80🪙＆+2🎟️を獲得し永続XMultが+0.5上昇（初期×1.25）！マス停止時に乗算発動！',
    flavorText: '壊れたチャームや瓦礫の灰から、黄金の翼が蘇る。',
    rarity: 'epic',
    iconKey: 'flame',
    shopTicketPrice: 9,
    sellCoinValue: 110,
    tags: ['hazard', 'food', 'multiplier'],
    initialState: { multFactor: 1.25 },
    hooks: {
      ON_ITEM_DESTROYED: () => [
        { type: 'ADD_COINS', amount: 80, applyMultiplier: true },
        { type: 'ADD_TICKETS', amount: 2 },
        { type: 'UPDATE_SELF_STATE', key: 'multFactor', operation: 'add', value: 0.5 },
        { type: 'EMIT_CALLOUT', message: 'PHOENIX REBORN +0.5x!!', tone: 'jackpot' },
      ],
      ON_TILE_LAND: (ctx) => {
        const self = getSelfRelic(ctx);
        const factor = round2(getRelicNumberState(self, 'multFactor', 1.25));
        if (factor <= 1) return [];
        return [{ type: 'MULTIPLY_TURN_MULT', factor }];
      },
    },
  },

  // ==========================================================================
  // ⚡ 配置順・リトリガー（連鎖）軸（5種）
  // ==========================================================================
  {
    id: 'relic_mimic_charm',
    name: 'ミミック・チャーム',
    description:
      '【配置重要】自身のすぐ右隣（slotIndex + 1）に配置されているレリックをコピー再発動させる！（ターン開始・ロール確定・マス停止・周回時）',
    flavorText: '隣に置かれた宝石の輝きを、寸分違わず模倣する鏡面の小箱。',
    rarity: 'epic',
    iconKey: 'copy',
    shopTicketPrice: 9,
    sellCoinValue: 110,
    tags: ['chain'],
    hooks: {
      ON_TURN_START: (ctx) => {
        if (ctx.selfSource.kind !== 'relic') return [];
        return retriggerRightNeighbor(
          ctx.state.player.relics,
          ctx.selfSource.instanceId,
          ctx.triggerDepth,
        );
      },
      ON_DICE_ROLLED: (ctx) => {
        if (ctx.selfSource.kind !== 'relic') return [];
        return retriggerRightNeighbor(
          ctx.state.player.relics,
          ctx.selfSource.instanceId,
          ctx.triggerDepth,
        );
      },
      ON_TILE_LAND: (ctx) => {
        if (ctx.selfSource.kind !== 'relic') return [];
        return retriggerRightNeighbor(
          ctx.state.player.relics,
          ctx.selfSource.instanceId,
          ctx.triggerDepth,
        );
      },
      ON_LAP_COMPLETE: (ctx) => {
        if (ctx.selfSource.kind !== 'relic') return [];
        return retriggerRightNeighbor(
          ctx.state.player.relics,
          ctx.selfSource.instanceId,
          ctx.triggerDepth,
        );
      },
    },
  },
  {
    id: 'relic_echo_bell',
    name: '反響の真鍮ベル',
    description:
      '盤面のマスに停止（ON_TILE_LAND）した時、その停止マスの効果をもう1回追加で再発動（リトリガー）させる！',
    flavorText: 'ゴォン……と二度鳴る鐘の音が、報酬も惨劇も二倍に増幅する。',
    rarity: 'rare',
    iconKey: 'bell',
    shopTicketPrice: 6,
    sellCoinValue: 70,
    tags: ['chain'],
    hooks: {
      ON_TILE_LAND: (ctx) => {
        if (ctx.triggerDepth > 1) return [];
        return [
          {
            type: 'RETRIGGER_TILE',
            targetTileInstanceId: ctx.payload.tile.instanceId,
            times: 1,
          },
          { type: 'EMIT_CALLOUT', message: 'ECHO RETRIGGER!', tone: 'positive' },
        ];
      },
    },
  },
  {
    id: 'relic_neon_amplifier',
    name: 'ネオン真空管アンプ',
    description:
      '【右端配置推奨！】マス停止時、このレリックより『左側』にあるレリック1個につき+0.25を1.0に加えた倍率（最大×2.25！）でターン倍率を乗算する！',
    flavorText: '左で積み上げた加算倍率を、右端の真空管で一気にオーバーロードさせろ！',
    rarity: 'rare',
    iconKey: 'zap',
    shopTicketPrice: 6,
    sellCoinValue: 70,
    tags: ['multiplier', 'chain', 'machine'],
    hooks: {
      ON_TILE_LAND: (ctx) => {
        const self = getSelfRelic(ctx);
        if (!self) {
          return [{ type: 'MULTIPLY_TURN_MULT', factor: 1.25 }];
        }
        const sorted = [...ctx.state.player.relics].sort((a, b) => a.slotIndex - b.slotIndex);
        const leftCount = Math.max(
          0,
          sorted.findIndex((r) => r.instanceId === self.instanceId),
        );
        const factor = round2(1.0 + Math.max(1, leftCount) * 0.25);
        return [{ type: 'MULTIPLY_TURN_MULT', factor }];
      },
    },
  },
  {
    id: 'relic_chain_dynamo',
    name: '連鎖ダイナモ',
    description:
      'いずれかのマス効果が発動完了（ON_TILE_TRIGGERED）するたび、通過・停止・再発動を問わず毎回ターン倍率+0.2x＆+6🪙を加算！',
    flavorText: 'ゲートを潜り、ベルが鳴り、コイルが弾けるたび発電機の針が振り切れる！',
    rarity: 'uncommon',
    iconKey: 'zap',
    shopTicketPrice: 4,
    sellCoinValue: 45,
    tags: ['chain', 'machine', 'multiplier'],
    hooks: {
      ON_TILE_TRIGGERED: () => [
        { type: 'ADD_TURN_MULT', delta: 0.2 },
        { type: 'ADD_COINS', amount: 6, applyMultiplier: true },
      ],
    },
  },
  {
    id: 'relic_jackpot_prism',
    name: 'プリズム・コア',
    description:
      '【右端配置推奨！】マス停止時、装備中レリック全体が持つ『異なるシナジータグの種類数 × 0.15 + 1.2』でターン倍率を豪快に乗算する！',
    flavorText: 'あらゆる欲望と戦術が一点で交差する時、虹色のジャックポットが炸裂する。',
    rarity: 'legendary',
    iconKey: 'sparkles',
    shopTicketPrice: 12,
    sellCoinValue: 160,
    tags: ['multiplier', 'chain', 'clover'],
    hooks: {
      ON_TILE_LAND: (ctx) => {
        const uniqueTags = new Set<SynergyTag>();
        for (const r of ctx.state.player.relics) {
          if (r.isDisabled) continue;
          const def = ctx.registry.relics[r.definitionId];
          if (def) {
            for (const tag of def.tags) {
              uniqueTags.add(tag);
            }
          }
        }
        const factor = round2(1.2 + uniqueTags.size * 0.15);
        return [
          { type: 'MULTIPLY_TURN_MULT', factor },
          { type: 'EMIT_CALLOUT', message: `PRISM ×${factor}!`, tone: 'jackpot' },
        ];
      },
    },
  },
];
