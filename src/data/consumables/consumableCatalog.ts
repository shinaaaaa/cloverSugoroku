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
    const exact = ctx.state.board.tiles.find((t) => t.instanceId === ctx.targetTileId);
    if (exact && (allowStart || exact.index !== 0)) {
      return exact;
    }
  }
  const candidates = ctx.state.board.tiles.filter((t) => allowStart || t.index !== 0);
  return ctx.rng.pickOne(candidates);
}

export const allConsumableDefinitions: readonly ConsumableDefinition[] = [
  {
    id: 'cons_loaded_dice',
    name: '重心操作ダイス',
    description:
      'ロール回数を消費せず、今すぐきっちり+3マス前進して通過・停止効果を発動させ、さらにこのターンの倍率+0.5x！',
    rarity: 'common',
    iconKey: 'dice',
    shopCoinPrice: 30,
    sellCoinValue: 15,
    tags: ['gamble', 'warp'],
    targetType: 'none',
    usablePhases: ['PRE_ROLL'],
    onUse: () => [
      { type: 'ADD_TURN_MULT', delta: 0.5 },
      { type: 'EMIT_CALLOUT', message: 'LOADED STEP +3!', tone: 'positive' },
      { type: 'MOVE_EXTRA_STEPS', steps: 3, direction: 1 },
    ],
  },
  {
    id: 'cons_magnet_pass',
    name: 'マグネットパス',
    description:
      '盤面上の好きなマスを1つ指定し、その位置へ直接ワープして停止効果を即座に発動させる（0番PAYDAYも選択可）！',
    rarity: 'rare',
    iconKey: 'magnet',
    shopCoinPrice: 65,
    sellCoinValue: 32,
    tags: ['warp'],
    targetType: 'tile',
    usablePhases: ['PRE_ROLL'],
    onUse: (ctx) => {
      const target = resolveTargetTile(ctx, true);
      if (!target) return [];
      return [
        { type: 'EMIT_CALLOUT', message: 'MAGNET WARP!', tone: 'positive' },
        {
          type: 'WARP_TO_TILE',
          targetTileIndex: target.index,
          triggerLandEffect: true,
        },
      ];
    },
  },
  {
    id: 'cons_gold_spray',
    name: '黄金スプレー缶',
    description:
      '指定したマスに永続エンチャント『golden（獲得コイン2倍）』を吹き付け、さらに永続基礎コイン+6🪙を付与する！',
    rarity: 'uncommon',
    iconKey: 'sparkles',
    shopCoinPrice: 45,
    sellCoinValue: 22,
    tags: ['gold'],
    targetType: 'tile',
    usablePhases: ['PRE_ROLL', 'SHOP'],
    onUse: (ctx) => {
      const target = resolveTargetTile(ctx, false);
      if (!target) return [];
      return [
        {
          type: 'ADD_TILE_MODIFIER',
          targetTileInstanceId: target.instanceId,
          modifier: { type: 'golden' },
        },
        {
          type: 'UPGRADE_TILE',
          targetTileInstanceId: target.instanceId,
          bonusCoinsDelta: 6,
        },
        { type: 'EMIT_CALLOUT', message: 'GOLDEN COAT!', tone: 'positive' },
      ];
    },
  },
  {
    id: 'cons_amplify_stamp',
    name: '増幅ネオンスタンプ',
    description:
      '指定したマスに永続エンチャント『amplified（発動回数+1回リトリガー）』を刻印する！主力マスが2連続発動する化け物に！',
    rarity: 'rare',
    iconKey: 'repeat',
    shopCoinPrice: 65,
    sellCoinValue: 32,
    tags: ['chain', 'multiplier'],
    targetType: 'tile',
    usablePhases: ['PRE_ROLL', 'SHOP'],
    onUse: (ctx) => {
      const target = resolveTargetTile(ctx, false);
      if (!target) return [];
      return [
        {
          type: 'ADD_TILE_MODIFIER',
          targetTileInstanceId: target.instanceId,
          modifier: { type: 'amplified' },
        },
        { type: 'EMIT_CALLOUT', message: 'AMPLIFIED ×2!', tone: 'jackpot' },
      ];
    },
  },
  {
    id: 'cons_clover_dew',
    name: '四つ葉の朝露',
    description:
      'クローバーチケット+2🎟️を即座に獲得し、さらにこのターンの幸運値を+1.0引き上げる！スロットや確率レリックの前に！',
    rarity: 'uncommon',
    iconKey: 'clover',
    shopCoinPrice: 40,
    sellCoinValue: 20,
    tags: ['clover'],
    targetType: 'none',
    usablePhases: ['PRE_ROLL', 'SHOP'],
    onUse: () => [
      { type: 'ADD_TICKETS', amount: 2 },
      { type: 'ADD_LUCK', delta: 1.0, duration: 'turn' },
      { type: 'EMIT_CALLOUT', message: 'LUCK UP +2🎟️!', tone: 'positive' },
    ],
  },
  {
    id: 'cons_dice_polish',
    name: '黄金ダイス研磨剤',
    description:
      '指定した所持ダイスのランダムな1面を、「歩数+2 ＆ Gold面（出目ボーナス+20🪙）」へ永続チューンナップする！',
    rarity: 'uncommon',
    iconKey: 'gem',
    shopCoinPrice: 50,
    sellCoinValue: 25,
    tags: ['gold', 'machine'],
    targetType: 'dice',
    usablePhases: ['PRE_ROLL', 'SHOP'],
    onUse: (ctx) => {
      const targetDie =
        (ctx.targetDiceId
          ? ctx.state.player.equippedDice.find((d) => d.instanceId === ctx.targetDiceId)
          : undefined) ?? ctx.rng.pickOne(ctx.state.player.equippedDice);
      if (!targetDie || targetDie.faces.length === 0) return [];
      const face = ctx.rng.pickOne(targetDie.faces);
      if (!face) return [];
      return [
        {
          type: 'UPGRADE_DICE_FACE',
          targetDiceInstanceId: targetDie.instanceId,
          faceIndex: face.faceIndex,
          patch: {
            steps: face.steps + 2,
            faceType: 'gold',
            bonusCoins: (face.bonusCoins ?? 0) + 20,
          },
        },
        { type: 'EMIT_CALLOUT', message: 'POLISHED +2 & GOLD!', tone: 'positive' },
      ];
    },
  },
  {
    id: 'cons_emergency_stash',
    name: '非常用ヘソクリ封筒',
    description:
      '封筒を破り、即座に+80🪙を獲得する！あと少しでノルマ達成や早期精算に届く時の頼れる命綱。',
    rarity: 'common',
    iconKey: 'coins',
    shopCoinPrice: 35,
    sellCoinValue: 20,
    tags: ['gold'],
    targetType: 'none',
    usablePhases: ['PRE_ROLL', 'SHOP'],
    onUse: () => [
      { type: 'ADD_COINS', amount: 80, applyMultiplier: false },
      { type: 'EMIT_CALLOUT', message: 'EMERGENCY +80🪙!', tone: 'positive' },
    ],
  },
  {
    id: 'cons_free_roll_ticket',
    name: '延長フリーロール券',
    description:
      'このラウンドの残りダイスロール回数を+1回増やし、ターン倍率+0.3xを加算する！早期精算前のチケット変換数稼ぎにも有効！',
    rarity: 'uncommon',
    iconKey: 'ticket',
    shopCoinPrice: 55,
    sellCoinValue: 27,
    tags: ['lap', 'clover'],
    targetType: 'none',
    usablePhases: ['PRE_ROLL'],
    onUse: () => [
      { type: 'MODIFY_ROLLS_REMAINING', delta: 1 },
      { type: 'ADD_TURN_MULT', delta: 0.3 },
      { type: 'EMIT_CALLOUT', message: 'EXTRA ROLL +1!', tone: 'positive' },
    ],
  },
  {
    id: 'cons_phantom_die_charm',
    name: '幻影ダイスカプセル',
    description:
      '次の1ロール限定で、ワイルド面を多数持つ高性能『ワイルドスターダイス』を一時追加して同時に振る！',
    rarity: 'uncommon',
    iconKey: 'sparkles',
    shopCoinPrice: 45,
    sellCoinValue: 22,
    tags: ['chain', 'gamble'],
    targetType: 'none',
    usablePhases: ['PRE_ROLL'],
    onUse: () => [
      { type: 'ADD_TEMPORARY_DIE', diceDefId: 'dice_wild_star' },
      { type: 'EMIT_CALLOUT', message: 'BONUS WILD DIE!', tone: 'positive' },
    ],
  },
  {
    id: 'cons_overclock_drink',
    name: '背徳のネオンエナジー',
    description:
      '10🪙を失う代償として、このターンの倍率を一気に×2.0乗算する！ここ一番の勝負ロール前に飲み干せ！',
    rarity: 'rare',
    iconKey: 'flame',
    shopCoinPrice: 60,
    sellCoinValue: 30,
    tags: ['food', 'multiplier', 'hazard'],
    targetType: 'none',
    usablePhases: ['PRE_ROLL'],
    onUse: () => [
      { type: 'LOSE_COINS', amount: 10 },
      { type: 'MULTIPLY_TURN_MULT', factor: 2.0 },
      { type: 'EMIT_CALLOUT', message: 'NEON RUSH ×2.0!!', tone: 'jackpot' },
    ],
  },
  {
    id: 'cons_level_up_hammer',
    name: '盤面改築ハンマー',
    description:
      '指定した盤面マスの強化レベルを永続でLv+1上昇させ、さらに永続倍率ボーナス+0.2xを叩き込む！',
    rarity: 'rare',
    iconKey: 'hammer',
    shopCoinPrice: 70,
    sellCoinValue: 35,
    tags: ['machine'],
    targetType: 'tile',
    usablePhases: ['PRE_ROLL', 'SHOP'],
    onUse: (ctx) => {
      const target = resolveTargetTile(ctx, true);
      if (!target) return [];
      return [
        {
          type: 'UPGRADE_TILE',
          targetTileInstanceId: target.instanceId,
          levelDelta: 1,
          bonusMultDelta: 0.2,
        },
        { type: 'EMIT_CALLOUT', message: 'TILE LEVEL UP!', tone: 'positive' },
      ];
    },
  },
  {
    id: 'cons_demolition_charge',
    name: '解体ダイナマイト',
    description:
      '指定した邪魔なマス（ハザード等）を爆破して基本の『小銭ポーチ』へ戻し（破壊シナジー誘発！）、廃材売却益+55🪙を得る！',
    rarity: 'common',
    iconKey: 'skull',
    shopCoinPrice: 25,
    sellCoinValue: 12,
    tags: ['hazard', 'gold'],
    targetType: 'tile',
    usablePhases: ['PRE_ROLL', 'SHOP'],
    onUse: (ctx) => {
      const target = resolveTargetTile(ctx, false);
      if (!target) {
        return [{ type: 'ADD_COINS', amount: 55, applyMultiplier: false }];
      }
      return [
        {
          type: 'DESTROY_TILE',
          targetTileInstanceId: target.instanceId,
          replacementTileDefId: DEFAULT_BASIC_COIN_TILE_ID,
        },
        { type: 'ADD_COINS', amount: 55, applyMultiplier: false },
        { type: 'EMIT_CALLOUT', message: 'BOOM! +55🪙', tone: 'warning' },
      ];
    },
  },
  {
    id: 'cons_clover_blessing_oil',
    name: '聖四つ葉の香油',
    description:
      '指定したマスに永続エンチャント『clover_blessed（発動するたび+1🎟️獲得）』を塗り込む！通行ゲートに塗ればチケット量産機に！',
    rarity: 'uncommon',
    iconKey: 'wand',
    shopCoinPrice: 50,
    sellCoinValue: 25,
    tags: ['clover'],
    targetType: 'tile',
    usablePhases: ['PRE_ROLL', 'SHOP'],
    onUse: (ctx) => {
      const target = resolveTargetTile(ctx, false);
      if (!target) return [];
      return [
        {
          type: 'ADD_TILE_MODIFIER',
          targetTileInstanceId: target.instanceId,
          modifier: { type: 'clover_blessed' },
        },
        { type: 'EMIT_CALLOUT', message: 'CLOVER BLESSED!', tone: 'positive' },
      ];
    },
  },
  {
    id: 'cons_mirror_shard',
    name: '幻鏡の欠片',
    description:
      '指定した所持レリックを再発動させつつ、このラウンドの基礎倍率を+0.25x、このターンの倍率を+0.75x引き上げる上級秘宝！',
    rarity: 'epic',
    iconKey: 'copy',
    shopCoinPrice: 80,
    sellCoinValue: 40,
    tags: ['chain', 'multiplier'],
    targetType: 'relic',
    usablePhases: ['PRE_ROLL'],
    onUse: (ctx) => {
      const targetRelic =
        (ctx.targetRelicId
          ? ctx.state.player.relics.find((r) => r.instanceId === ctx.targetRelicId)
          : undefined) ?? ctx.state.player.relics[0];
      if (!targetRelic) {
        return [
          { type: 'ADD_ROUND_MULT', delta: 0.25 },
          { type: 'ADD_TURN_MULT', delta: 0.75 },
        ];
      }
      return [
        { type: 'ADD_ROUND_MULT', delta: 0.25 },
        { type: 'ADD_TURN_MULT', delta: 0.75 },
        {
          type: 'RETRIGGER_RELIC',
          targetRelicInstanceId: targetRelic.instanceId,
          times: 1,
        },
        { type: 'EMIT_CALLOUT', message: 'MIRROR SHARD!', tone: 'jackpot' },
      ];
    },
  },
  ...chloeConsumables,
];

export const consumableCatalog: Readonly<Record<ConsumableDefId, ConsumableDefinition>> =
  toRecordById(allConsumableDefinitions);
