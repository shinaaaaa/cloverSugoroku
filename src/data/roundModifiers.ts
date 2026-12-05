import type { GameEffect, RoundModifier, RoundModifierId } from '../../types/game';
import { toRecordById } from './helpers';

export const allRoundModifiers: readonly RoundModifier[] = [
  {
    id: 'mod_muddy_floor',
    name: '湿った床',
    description: '毎ロールの移動歩数 -1（最低1）',
    iconKey: 'compass',
    hooks: {
      ON_STEPS_CALCULATED: (ctx) => {
        if (ctx.payload.currentSteps <= 1) return [];
        return [{ type: 'MODIFY_ROLL_STEPS', delta: -1 }];
      },
    },
  },
  {
    id: 'mod_heavy_tax_week',
    name: '場所代徴収',
    description: '毎ターン開始時、所持金の10%を失う',
    iconKey: 'coins',
    hooks: {
      ON_TURN_START: (ctx) => {
        if (ctx.state.player.coins <= 0) return [];
        const tax = Math.max(6, Math.floor(ctx.state.player.coins * 0.1));
        return [{ type: 'LOSE_COINS', amount: tax }];
      },
    },
  },
  {
    id: 'mod_odd_seal',
    name: '奇数減衰',
    description: '奇数歩のターンは倍率 ×0.5',
    iconKey: 'lock',
    hooks: {
      ON_STEPS_CALCULATED: (ctx) => {
        if (Math.abs(ctx.payload.currentSteps) % 2 !== 1) return [];
        return [{ type: 'MULTIPLY_TURN_MULT', factor: 0.5 }];
      },
    },
  },
  {
    id: 'mod_even_dampener',
    name: '偶数減衰',
    description: '偶数歩のターンは倍率 ×0.5',
    iconKey: 'shield',
    hooks: {
      ON_STEPS_CALCULATED: (ctx) => {
        if (
          ctx.payload.currentSteps === 0 ||
          Math.abs(ctx.payload.currentSteps) % 2 !== 0
        ) {
          return [];
        }
        return [{ type: 'MULTIPLY_TURN_MULT', factor: 0.5 }];
      },
    },
  },
  {
    id: 'mod_ruthless_collector',
    name: '違約金',
    description: '早上がり精算時、残り1ロールにつき -40🪙',
    iconKey: 'heart_crack',
    hooks: {
      ON_EARLY_CASHOUT: (ctx) => {
        const fee = ctx.payload.unusedRolls * 40;
        if (fee <= 0) return [];
        return [{ type: 'LOSE_COINS', amount: fee }];
      },
    },
  },
  {
    id: 'mod_cursed_mist',
    name: '停電区画',
    description: '開始時、ランダムな4マスが凍結（不発）',
    iconKey: 'skull',
    hooks: {
      ON_ROUND_START: (ctx) => {
        const candidates = ctx.state.board.tiles.filter(
          (t) => t.index !== 0 && !t.modifiers.some((m) => m.type === 'frozen'),
        );
        const effects: GameEffect[] = [];
        const chosenIds = new Set<string>();
        const freezeCount = Math.min(4, candidates.length);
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
        return effects;
      },
    },
  },
  {
    id: 'mod_rusty_gears',
    name: '時短営業',
    description: 'このラウンドのロール回数 -1',
    iconKey: 'hourglass',
    hooks: {
      ON_ROUND_START: () => [{ type: 'MODIFY_ROLLS_REMAINING', delta: -1 }],
    },
  },
  {
    id: 'mod_high_stakes_table',
    name: '低圧電源',
    description: '毎ターン開始時、倍率 ×0.7',
    iconKey: 'flame',
    hooks: {
      ON_TURN_START: () => [{ type: 'MULTIPLY_TURN_MULT', factor: 0.7 }],
    },
  },
];

export const roundModifierCatalog: Readonly<Record<RoundModifierId, RoundModifier>> =
  toRecordById(allRoundModifiers);
