import type {
  ConsumableDefId,
  ConsumableDefinition,
  ConsumableUseContext,
  TileInstance,
} from '../../types/game';
import { chloeConsumables } from '../chloeItems';
import { toRecordById } from '../helpers';
import { DEFAULT_BASIC_COIN_TILE_ID } from '../progression';

function resolveTargetTile(
  ctx: ConsumableUseContext,
  allowStart = false,
): TileInstance | undefined {
  if (ctx.targetTileId) {
    const found = ctx.state.board.tiles.find(
      (t) => t.instanceId === ctx.targetTileId,
    );
    if (found && (allowStart || found.index !== 0)) {
      return found;
    }
  }
  return ctx.state.board.tiles.find((t) => allowStart || t.index !== 0);
}

export const allConsumableDefinitions: readonly ConsumableDefinition[] = [
  {
    id: 'cons_loaded_dice',
    name: '鉛玉',
    description: '今すぐ +3歩 進む',
    flavorText: 'サイコロの穴に詰める小さな散弾鉛。',
    rarity: 'common',
    iconKey: 'dice',
    shopCoinPrice: 30,
    sellCoinValue: 12,
    tags: ['warp'],
    targetType: 'none',
    usablePhases: ['PRE_ROLL'],
    onUse: () => [{ type: 'MOVE_EXTRA_STEPS', steps: 3 }],
  },
  {
    id: 'cons_magnet_pass',
    name: 'U字磁石',
    description: '指定マスへ直行ワープ（通過効果は出ない）',
    flavorText: '教材用の赤青アルニコ磁石。鉄芯入りの駒を引き寄せる。',
    rarity: 'rare',
    iconKey: 'compass',
    shopCoinPrice: 70,
    sellCoinValue: 25,
    tags: ['warp'],
    targetType: 'tile',
    usablePhases: ['PRE_ROLL'],
    onUse: (ctx) => {
      const tile = resolveTargetTile(ctx, true);
      if (!tile) return [];
      return [
        {
          type: 'WARP_TO_TILE',
          targetTileIndex: tile.index,
          triggerLandEffect: true,
        },
      ];
    },
  },
  {
    id: 'cons_gold_spray',
    name: '金ラッカー',
    description: '指定マスを Golden（獲得コイン2倍）にする',
    flavorText: '工作用の安価な金色塗装スプレー。換気しないと頭が痛くなる。',
    rarity: 'uncommon',
    iconKey: 'sparkles',
    shopCoinPrice: 55,
    sellCoinValue: 20,
    tags: ['gold'],
    targetType: 'tile',
    usablePhases: ['PRE_ROLL', 'SHOP'],
    onUse: (ctx) => {
      const tile = resolveTargetTile(ctx);
      if (!tile) return [];
      return [
        {
          type: 'ADD_TILE_MODIFIER',
          targetTileInstanceId: tile.instanceId,
          modifier: { type: 'golden' },
        },
      ];
    },
  },
  {
    id: 'cons_amplify_stamp',
    name: '二度押し印',
    description: '指定マスを Amplified（発動+1回）にする',
    flavorText: 'バネが緩んで一度押すとブレて二重に印字されるゴム印。',
    rarity: 'rare',
    iconKey: 'repeat',
    shopCoinPrice: 75,
    sellCoinValue: 28,
    tags: ['chain'],
    targetType: 'tile',
    usablePhases: ['PRE_ROLL', 'SHOP'],
    onUse: (ctx) => {
      const tile = resolveTargetTile(ctx);
      if (!tile) return [];
      return [
        {
          type: 'ADD_TILE_MODIFIER',
          targetTileInstanceId: tile.instanceId,
          modifier: { type: 'amplified' },
        },
      ];
    },
  },
  {
    id: 'cons_clover_dew',
    name: '葉の絞り汁',
    description: '+1🎟️、このラウンド幸運 +0.8',
    flavorText: '小瓶に入った青臭い液体。飲用ではない。',
    rarity: 'uncommon',
    iconKey: 'clover',
    shopCoinPrice: 50,
    sellCoinValue: 20,
    tags: ['clover'],
    targetType: 'none',
    usablePhases: ['PRE_ROLL', 'SHOP'],
    onUse: () => [
      { type: 'ADD_TICKETS', amount: 1 },
      { type: 'ADD_LUCK', delta: 0.8, duration: 'round' },
    ],
  },
  {
    id: 'cons_dice_polish',
    name: '研磨剤',
    description: '指定ダイスのランダム1面を 歩数+2・Gold化',
    flavorText: '金属の曇りを取るピカール風の研磨チューブ。',
    rarity: 'rare',
    iconKey: 'forge',
    shopCoinPrice: 70,
    sellCoinValue: 25,
    tags: ['gold', 'machine'],
    targetType: 'dice',
    usablePhases: ['PRE_ROLL', 'SHOP'],
    onUse: (ctx) => {
      const targetDie =
        (ctx.targetDiceId
          ? ctx.state.player.equippedDice.find(
              (d) => d.instanceId === ctx.targetDiceId,
            )
          : undefined) ?? ctx.state.player.equippedDice[0];
      if (!targetDie || targetDie.faces.length === 0) return [];
      const idx = ctx.rng.nextInt(0, targetDie.faces.length - 1);
      const cur = targetDie.faces[idx];
      return [
        {
          type: 'UPGRADE_DICE_FACE',
          targetDiceInstanceId: targetDie.instanceId,
          faceIndex: idx,
          patch: {
            steps: cur.steps + 2,
            faceType: 'gold',
            bonusCoins: (cur.bonusCoins ?? 0) + 16,
          },
        },
      ];
    },
  },
  {
    id: 'cons_emergency_stash',
    name: 'へそくり封筒',
    description: '+45🪙（倍率非適用）',
    flavorText: '古雑誌のページの間に挟まっていた茶封筒。',
    rarity: 'common',
    iconKey: 'coins',
    shopCoinPrice: 35,
    sellCoinValue: 25,
    tags: ['gold'],
    targetType: 'none',
    usablePhases: ['PRE_ROLL'],
    onUse: () => [{ type: 'ADD_COINS', amount: 45, applyMultiplier: false }],
  },
  {
    id: 'cons_free_roll_ticket',
    name: '延長コイン',
    description: '残りロール +1',
    flavorText: 'アーケード筐体のコンティニュー用トークン。',
    rarity: 'rare',
    iconKey: 'hourglass',
    shopCoinPrice: 75,
    sellCoinValue: 30,
    tags: ['chain'],
    targetType: 'none',
    usablePhases: ['PRE_ROLL'],
    onUse: () => [{ type: 'MODIFY_ROLLS_REMAINING', delta: 1 }],
  },
  {
    id: 'cons_phantom_die_charm',
    name: '氷の賽',
    description: '次の1ロールだけダイス +1個（振ると溶ける）',
    flavorText: '製氷皿で作った四角い氷に爪楊枝で目を彫ったもの。',
    rarity: 'uncommon',
    iconKey: 'dice',
    shopCoinPrice: 45,
    sellCoinValue: 16,
    tags: ['gamble'],
    targetType: 'none',
    usablePhases: ['PRE_ROLL'],
    onUse: () => [{ type: 'ADD_TEMPORARY_DIE', diceDefId: 'dice_standard' }],
  },
  {
    id: 'cons_overclock_drink',
    name: '栄養ドリンク',
    description: 'このターン ×1.9。ただし直後に -18🪙。',
    flavorText: 'カフェインとタウリンが過剰に入った茶色い小瓶。',
    rarity: 'uncommon',
    iconKey: 'flame',
    shopCoinPrice: 48,
    sellCoinValue: 18,
    tags: ['food', 'multiplier'],
    targetType: 'none',
    usablePhases: ['PRE_ROLL'],
    onUse: () => [
      { type: 'LOSE_COINS', amount: 18 },
      { type: 'MULTIPLY_TURN_MULT', factor: 1.9 },
    ],
  },
  {
    id: 'cons_level_up_hammer',
    name: '木槌',
    description: '指定マスの Lv +1',
    flavorText: '建具の継ぎ手を叩き込むための樫の木槌。',
    rarity: 'uncommon',
    iconKey: 'forge',
    shopCoinPrice: 55,
    sellCoinValue: 20,
    tags: ['machine'],
    targetType: 'tile',
    usablePhases: ['PRE_ROLL', 'SHOP'],
    onUse: (ctx) => {
      const tile = resolveTargetTile(ctx);
      if (!tile) return [];
      return [
        {
          type: 'UPGRADE_TILE',
          targetTileInstanceId: tile.instanceId,
          levelDelta: 1,
        },
      ];
    },
  },
  {
    id: 'cons_demolition_charge',
    name: 'スクレーパー',
    description: '指定マスを剥がして空き床に戻し +35🪙',
    flavorText: '床の古いタイルやガムを剥がすための金属ヘラ。',
    rarity: 'common',
    iconKey: 'skull',
    shopCoinPrice: 25,
    sellCoinValue: 12,
    tags: ['hazard'],
    targetType: 'tile',
    usablePhases: ['PRE_ROLL', 'SHOP'],
    onUse: (ctx) => {
      const tile = resolveTargetTile(ctx);
      if (!tile) return [];
      return [
        {
          type: 'DESTROY_TILE',
          targetTileInstanceId: tile.instanceId,
          replacementTileDefId: DEFAULT_BASIC_COIN_TILE_ID,
        },
        { type: 'ADD_COINS', amount: 35, applyMultiplier: false },
      ];
    },
  },
  {
    id: 'cons_clover_blessing_oil',
    name: '香油',
    description: '指定マスに Blessed（発動時+1🎟️）を付与',
    flavorText: 'クローブとベルガモットを混ぜた古い小瓶。',
    rarity: 'rare',
    iconKey: 'clover',
    shopCoinPrice: 70,
    sellCoinValue: 25,
    tags: ['clover'],
    targetType: 'tile',
    usablePhases: ['PRE_ROLL', 'SHOP'],
    onUse: (ctx) => {
      const tile = resolveTargetTile(ctx);
      if (!tile) return [];
      return [
        {
          type: 'ADD_TILE_MODIFIER',
          targetTileInstanceId: tile.instanceId,
          modifier: { type: 'clover_blessed' },
        },
      ];
    },
  },
  {
    id: 'cons_mirror_shard',
    name: '鏡の欠片',
    description: '指定レリックを今すぐ発動させる',
    flavorText: '割れた鏡は西洋では7年の不運とされるが、断面だけはよく映る。',
    rarity: 'epic',
    iconKey: 'repeat',
    shopCoinPrice: 80,
    sellCoinValue: 35,
    tags: ['chain'],
    targetType: 'relic',
    usablePhases: ['PRE_ROLL'],
    onUse: (ctx) => {
      const targetRelic =
        (ctx.targetRelicId
          ? ctx.state.player.relics.find((r) => r.instanceId === ctx.targetRelicId)
          : undefined) ?? ctx.state.player.relics[0];
      if (!targetRelic) return [];
      return [
        {
          type: 'RETRIGGER_RELIC',
          targetRelicInstanceId: targetRelic.instanceId,
          times: 1,
        },
      ];
    },
  },
  ...chloeConsumables,
];

export const consumableCatalog: Readonly<Record<ConsumableDefId, ConsumableDefinition>> =
  toRecordById(allConsumableDefinitions);
