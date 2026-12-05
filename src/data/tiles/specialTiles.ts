import type { GameEffect, TileDefinition } from '../../types/game';
import {
  calcScaledTileCoins,
  getAdjacentTiles,
  round2,
} from '../helpers';

export const specialTiles: readonly TileDefinition[] = [
  {
    id: 'tile_tax_trap',
    name: '徴税マス',
    description: '停止：-18🪙（または所持金の20%）',
    flavorText: '古代ローマの通行税『ポルトリウム』に倣った無慈悲な徴収印。',
    category: 'hazard',
    rarity: 'common',
    iconKey: 'heart_crack',
    tags: ['hazard'],
    baseShopCoinPrice: 25,
    hooks: {
      ON_TILE_LAND: (ctx) => {
        const loss = Math.max(18, Math.floor(ctx.state.player.coins * 0.2));
        return [
          { type: 'LOSE_COINS', amount: loss },
          { type: 'EMIT_CALLOUT', message: `-${loss}🪙`, tone: 'danger' },
        ];
      },
    },
  },
  {
    id: 'tile_mold_stain',
    name: '湿気た床',
    description: '停止：このターンの倍率 ×0.5',
    flavorText: '配管の裏から染み出した水気。勢いが一気に削がれる。',
    category: 'hazard',
    rarity: 'common',
    iconKey: 'skull',
    tags: ['hazard'],
    baseShopCoinPrice: 20,
    hooks: {
      ON_TILE_LAND: () => [
        { type: 'MULTIPLY_TURN_MULT', factor: 0.5 },
        { type: 'EMIT_CALLOUT', message: 'MULT ×0.5', tone: 'warning' },
      ],
    },
  },
  {
    id: 'tile_blood_altar',
    name: '瀉血の皿',
    description: '停止：所持コイン半減、+2🎟️・×2.2',
    flavorText: '中世ヨーロッパで万能の治療と信じられていた瀉血用の真鍮鉢。',
    category: 'hazard',
    rarity: 'rare',
    iconKey: 'skull',
    tags: ['hazard', 'cursed', 'multiplier'],
    baseShopCoinPrice: 70,
    hooks: {
      ON_TILE_LAND: (ctx) => {
        const { tile } = ctx.payload;
        const halfLoss = Math.max(10, Math.floor(ctx.state.player.coins * 0.5));
        return [
          { type: 'LOSE_COINS', amount: halfLoss },
          { type: 'ADD_TICKETS', amount: 2 },
          {
            type: 'MULTIPLY_TURN_MULT',
            factor: round2(2.2 + (tile.level - 1) * 0.4),
          },
        ];
      },
    },
  },
  {
    id: 'tile_cursed_roulette',
    name: '回転式弾倉',
    description: '停止：50%で ×2.5＋60🪙、50%で所持金半減',
    flavorText: '19世紀の帝政ロシア将校の逸話から広まったロシアン・ルーレットの6連シリンダー。',
    category: 'gamble',
    rarity: 'rare',
    iconKey: 'flame',
    tags: ['gamble', 'hazard', 'cursed'],
    baseShopCoinPrice: 70,
    baseCoins: 60,
    hooks: {
      ON_TILE_LAND: (ctx) => {
        const { tile } = ctx.payload;
        if (ctx.rng.rollChance(0.5)) {
          return [
            { type: 'MULTIPLY_TURN_MULT', factor: 2.5 },
            { type: 'ADD_COINS', amount: calcScaledTileCoins(60, tile) },
            { type: 'EMIT_CALLOUT', message: 'CLICK… SAFE', tone: 'jackpot' },
          ];
        }
        const loss = Math.max(20, Math.floor(ctx.state.player.coins * 0.5));
        return [
          { type: 'LOSE_COINS', amount: loss },
          { type: 'EMIT_CALLOUT', message: 'BANG!', tone: 'danger' },
        ];
      },
    },
  },
  {
    id: 'tile_warp_hole',
    name: 'ダストシュート',
    description: '停止：0番へ直行ワープ（周回は発生しない）',
    flavorText: '古い雑居ビルの壁に残されたゴミ投入口。近道だが給料日は誤魔化せない。',
    category: 'warp',
    rarity: 'rare',
    iconKey: 'compass',
    tags: ['warp'],
    baseShopCoinPrice: 65,
    hooks: {
      ON_TILE_LAND: () => [
        { type: 'ADD_ROUND_MULT', delta: 0.2 },
        { type: 'WARP_TO_TILE', targetTileIndex: 0, triggerLandEffect: true },
      ],
    },
  },
  {
    id: 'tile_quantum_leap',
    name: '跳躍床',
    description: '停止：さらに +6歩 進む',
    flavorText: 'バックギャモンのゾロ目倍進ルールに着想を得た二重移動板。',
    category: 'warp',
    rarity: 'uncommon',
    iconKey: 'zap',
    tags: ['warp', 'lap'],
    baseShopCoinPrice: 55,
    hooks: {
      ON_TILE_LAND: (ctx) => [
        { type: 'MOVE_EXTRA_STEPS', steps: 5 + ctx.payload.tile.level },
      ],
    },
  },
  {
    id: 'tile_dice_forge_anvil',
    name: 'ヤスリ台',
    description: '停止：ランダムなダイス1面の歩数 +1',
    flavorText: 'イギリスの古い賭博宿で角を削った『シェイブド・ダイス』を作った鉄ヤスリ。',
    category: 'upgrade',
    rarity: 'rare',
    iconKey: 'forge',
    tags: ['machine'],
    baseShopCoinPrice: 75,
    hooks: {
      ON_TILE_LAND: (ctx) => {
        const die = ctx.rng.pickOne(ctx.state.player.equippedDice);
        if (!die || die.faces.length === 0) return [];
        const faceIdx = ctx.rng.nextInt(0, die.faces.length - 1);
        const curFace = die.faces[faceIdx];
        return [
          {
            type: 'UPGRADE_DICE_FACE',
            targetDiceInstanceId: die.instanceId,
            faceIndex: faceIdx,
            patch: { steps: curFace.steps + 1 },
          },
          { type: 'EMIT_CALLOUT', message: 'DIE FILED +1', tone: 'positive' },
        ];
      },
    },
  },
  {
    id: 'tile_enchant_prism',
    name: '金箔皿',
    description: '停止：隣接1マスに Golden を塗り、自身は消滅',
    flavorText: '金沢箔の端切れが入った小皿。1度使うと空になる。',
    category: 'upgrade',
    rarity: 'rare',
    iconKey: 'sparkles',
    tags: ['gold'],
    baseShopCoinPrice: 80,
    hooks: {
      ON_TILE_LAND: (ctx) => {
        const { tile } = ctx.payload;
        const neighbors = getAdjacentTiles(ctx.state.board.tiles, tile.index);
        const target = ctx.rng.pickOne(neighbors);
        const effects: GameEffect[] = [];
        if (target) {
          effects.push({
            type: 'ADD_TILE_MODIFIER',
            targetTileInstanceId: target.instanceId,
            modifier: { type: 'golden' },
          });
        }
        effects.push({
          type: 'DESTROY_TILE',
          targetTileInstanceId: tile.instanceId,
          replacementTileDefId: 'tile_dusty_floor',
        });
        return effects;
      },
    },
  },
  {
    id: 'tile_shady_dealer',
    name: '裏口の男',
    description: '停止：3択の取引',
    flavorText: 'ドアの隙間から手だけ出してくる仲買人。顔は一度も見たことがない。',
    category: 'event',
    rarity: 'uncommon',
    iconKey: 'question',
    tags: ['gamble', 'shop'],
    baseShopCoinPrice: 55,
    hooks: {
      ON_TILE_LAND: (ctx) => {
        const lv = ctx.payload.tile.level;
        return [
          {
            type: 'PROMPT_TILE_CHOICE',
            title: '裏口の隙間',
            description: 'ノックの後にメモが差し込まれた。',
            options: [
              {
                id: 'dealer_safe_chips',
                label: '端金を受け取る',
                description: `+${20 * lv}🪙`,
                effects: [{ type: 'ADD_COINS', amount: 20 * lv }],
              },
              {
                id: 'dealer_buy_tickets',
                label: 'チケットを買う',
                description: `-35🪙 / +2🎟️`,
                minCoinsRequired: 35,
                effects: [
                  { type: 'LOSE_COINS', amount: 35 },
                  { type: 'ADD_TICKETS', amount: 2 },
                ],
              },
              {
                id: 'dealer_blood_all_in',
                label: '残りロールを1つ売る',
                description: `ロール -1 / ×2.0・+${45 * lv}🪙`,
                effects: [
                  { type: 'MODIFY_ROLLS_REMAINING', delta: -1 },
                  { type: 'MULTIPLY_TURN_MULT', factor: 2.0 },
                  { type: 'ADD_COINS', amount: 45 * lv },
                ],
              },
            ],
          },
        ];
      },
    },
  },
  {
    id: 'tile_chloe_jackpot_stage',
    name: '古い精算機',
    description: '停止：3択の出力切替',
    flavorText: '閉店したパチンコホールから引き取られた昭和末期の景品計数機。',
    category: 'event',
    rarity: 'legendary',
    iconKey: 'crown',
    tags: ['clover', 'gold', 'multiplier'],
    baseShopCoinPrice: 120,
    hooks: {
      ON_TILE_LAND: (ctx) => {
        const lv = ctx.payload.tile.level;
        return [
          {
            type: 'PROMPT_TILE_CHOICE',
            title: '古い精算機',
            description: 'レバーが3本並んでいる。',
            options: [
              {
                id: 'chloe_golden_shower',
                label: '現金払出',
                description: `+${65 * lv}🪙`,
                effects: [{ type: 'ADD_COINS', amount: 65 * lv }],
              },
              {
                id: 'chloe_clover_fever',
                label: '景品券発行',
                description: `+2🎟️`,
                effects: [{ type: 'ADD_TICKETS', amount: 2 }],
              },
              {
                id: 'chloe_board_overclock',
                label: '電圧直結',
                description: `-25🪙 / ×2.2`,
                effects: [
                  { type: 'LOSE_COINS', amount: 25 },
                  { type: 'MULTIPLY_TURN_MULT', factor: 2.2 },
                ],
              },
            ],
          },
        ];
      },
    },
  },
];
