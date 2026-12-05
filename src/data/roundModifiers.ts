import type { GameEffect, RoundModifier, RoundModifierId } from '../types/game';
import { toRecordById } from './helpers';

export const allRoundModifiers: readonly RoundModifier[] = [
  {
    id: 'mod_muddy_floor',
    name: '泥濘のラシャ床',
    description:
      '毎ロールの最終移動歩数が -1 される（最低1歩は保証）。加速コイルや複数ダイスで足を取られる前に駆け抜けろ！',
    iconKey: 'footprints',
    hooks: {
      ON_STEPS_CALCULATED: (ctx) => {
        if (ctx.payload.currentSteps <= 1) return [];
        return [
          { type: 'MODIFY_ROLL_STEPS', delta: -1 },
          { type: 'EMIT_CALLOUT', message: 'MUDDY -1 STEP', tone: 'warning' },
        ];
      },
    },
  },
  {
    id: 'mod_heavy_tax_week',
    name: '重税取り立て週間',
    description:
      '毎ターン開始時、現在所持コインの8%（最低5🪙・最大40🪙）をショバ代として徴収される！短期決戦か高倍率で押し切れ！',
    iconKey: 'coins',
    hooks: {
      ON_TURN_START: (ctx) => {
        if (ctx.state.player.coins <= 0) return [];
        const tax = Math.min(40, Math.max(5, Math.floor(ctx.state.player.coins * 0.08)));
        return [
          { type: 'LOSE_COINS', amount: tax },
          { type: 'EMIT_CALLOUT', message: `BOSS TAX -${tax}🪙`, tone: 'warning' },
        ];
      },
    },
  },
  {
    id: 'mod_odd_seal',
    name: '奇数封印の呪印',
    description:
      'ダイスの最終移動歩数が『奇数』の時、そのターンの倍率が×0.5に半減する！偶数ダイスや歩数補正アイテムで回避せよ！',
    iconKey: 'lock',
    hooks: {
      ON_STEPS_CALCULATED: (ctx) => {
        if (Math.abs(ctx.payload.currentSteps) % 2 !== 1) return [];
        return [
          { type: 'MULTIPLY_TURN_MULT', factor: 0.5 },
          { type: 'EMIT_CALLOUT', message: 'ODD SEAL ×0.5!', tone: 'danger' },
        ];
      },
    },
  },
  {
    id: 'mod_even_dampener',
    name: '偶数減衰フィールド',
    description:
      'ダイスの最終移動歩数が『偶数』の時、そのターンの倍率が×0.65に減衰する！奇数ビルドや高倍率加算でねじ伏せろ！',
    iconKey: 'shield',
    hooks: {
      ON_STEPS_CALCULATED: (ctx) => {
        if (ctx.payload.currentSteps === 0 || Math.abs(ctx.payload.currentSteps) % 2 !== 0) {
          return [];
        }
        return [
          { type: 'MULTIPLY_TURN_MULT', factor: 0.65 },
          { type: 'EMIT_CALLOUT', message: 'EVEN DAMP ×0.65', tone: 'warning' },
        ];
      },
    },
  },
  {
    id: 'mod_ruthless_collector',
    name: 'クロエの冷徹な取り立て',
    description:
      '早期精算を行うと残り1ロールにつき25🪙の早期解約手数料を徴収される！代わりに残り1ロール（最終ターン）まで粘ればそのターンの倍率×1.5！',
    iconKey: 'heart_crack',
    hooks: {
      ON_EARLY_CASHOUT: (ctx) => {
        const fee = Math.min(100, ctx.payload.unusedRolls * 25);
        if (fee <= 0) return [];
        return [
          { type: 'LOSE_COINS', amount: fee },
          { type: 'EMIT_CALLOUT', message: `EARLY FEE -${fee}🪙`, tone: 'danger' },
        ];
      },
      ON_TURN_START: (ctx) => {
        if (ctx.payload.rollsRemaining !== 1) return [];
        return [
          { type: 'MULTIPLY_TURN_MULT', factor: 1.5 },
          { type: 'EMIT_CALLOUT', message: 'FINAL ROLL ×1.5!', tone: 'jackpot' },
        ];
      },
    },
  },
  {
    id: 'mod_cursed_mist',
    name: '退廃の氷結呪霧',
    description:
      'ラウンド開始時、盤面上のランダムなマス3個が1ラウンドの間『凍結（frozen：効果不発）』状態に封じられる！',
    iconKey: 'skull',
    hooks: {
      ON_ROUND_START: (ctx) => {
        const candidates = ctx.state.board.tiles.filter(
          (t) => t.index !== 0 && !t.modifiers.some((m) => m.type === 'frozen'),
        );
        const effects: GameEffect[] = [];
        const chosenIds = new Set<string>();
        const freezeCount = Math.min(3, candidates.length);
        for (let i = 0; i < freezeCount; i++) {
          const pool = candidates.filter((c) => !chosenIds.has(c.instanceId));
          const picked = ctx.rng.pickOne(pool);
          if (picked) {
            chosenIds.add(picked.instanceId);
            effects.push({
              type: 'ADD_TILE_MODIFIER',
              targetTileInstanceId: picked.instanceId,
              modifier: { type: 'frozen', durationRounds: 1 },
            });
          }
        }
        if (effects.length > 0) {
          effects.push({
            type: 'EMIT_CALLOUT',
            message: '3 TILES FROZEN!',
            tone: 'danger',
          });
        }
        return effects;
      },
    },
  },
  {
    id: 'mod_rusty_gears',
    name: '錆びついた砂時計',
    description:
      'ラウンド開始時のダイスロール回数が -1（基本4ロール）に減少するが、緊張感でラウンド基礎倍率が+0.3x上昇した状態で開幕する！',
    iconKey: 'hourglass',
    hooks: {
      ON_ROUND_START: () => [
        { type: 'MODIFY_ROLLS_REMAINING', delta: -1 },
        { type: 'ADD_ROUND_MULT', delta: 0.3 },
        { type: 'EMIT_CALLOUT', message: 'SHORT DEADLINE -1 ROLL!', tone: 'danger' },
      ],
    },
  },
  {
    id: 'mod_high_stakes_table',
    name: 'ハイステークス・テーブル',
    description:
      '毎ターン開始時にターン倍率が×0.75から始まるハンデを負うが、スタートを通過（周回達成）するたびラウンド基礎倍率が+0.35x跳ね上がる！',
    iconKey: 'flame',
    hooks: {
      ON_TURN_START: () => [{ type: 'MULTIPLY_TURN_MULT', factor: 0.75 }],
      ON_LAP_COMPLETE: () => [
        { type: 'ADD_ROUND_MULT', delta: 0.35 },
        { type: 'EMIT_CALLOUT', message: 'HIGH STAKES +0.35x!', tone: 'positive' },
      ],
    },
  },
];

export const roundModifierCatalog: Readonly<Record<RoundModifierId, RoundModifier>> =
  toRecordById(allRoundModifiers);
