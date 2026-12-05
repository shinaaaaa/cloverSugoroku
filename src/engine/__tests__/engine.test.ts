import { describe, expect, it } from 'vitest';
import { defaultRegistry } from '../../data';
import { GAME_RULES_CONSTANTS, type GameState } from '../../types/game';
import { gameEngine } from '../index';

describe('CloverSugoroku GameEngine integration with defaultRegistry', () => {
  it('initializes a 24-tile run with Clover Tea & Loaded Dice and advances into PRE_ROLL', () => {
    const init = gameEngine.createInitialState(defaultRegistry, 'test_seed_01');
    expect(init.nextState.board.tiles).toHaveLength(
      GAME_RULES_CONSTANTS.BOARD_TILE_COUNT,
    );
    expect(init.nextState.phase).toBe('ROUND_START');
    expect(init.nextState.player.coins).toBe(0);
    expect(init.nextState.player.consumables).toHaveLength(1);

    const step2 = gameEngine.dispatch(
      init.nextState,
      { type: 'ADVANCE_ROUND_START' },
      defaultRegistry,
    );
    expect(step2.nextState.phase).toBe('PRE_ROLL');
  });

  it('executes dice rolls deterministically and emits sequential PresentationEvents', () => {
    const s1 = gameEngine.createInitialState(defaultRegistry, 'deterministic_42').nextState;
    const s2 = gameEngine.dispatch(s1, { type: 'ADVANCE_ROUND_START' }, defaultRegistry).nextState;

    const rollA = gameEngine.dispatch(s2, { type: 'ROLL_DICE' }, defaultRegistry);
    const rollB = gameEngine.dispatch(s2, { type: 'ROLL_DICE' }, defaultRegistry);

    expect(rollA.nextState.player.positionIndex).toBe(
      rollB.nextState.player.positionIndex,
    );
    expect(rollA.events.some((e) => e.type === 'DICE_ROLLED')).toBe(true);
    expect(rollA.events.some((e) => e.type === 'PLAYER_STEPPED')).toBe(true);
  });

  it('supports Early Cash-Out ticket conversion, CloverPit quota deduction, interest, and tile upgrade on duplicate placement', () => {
    let state: GameState = gameEngine.createInitialState(
      defaultRegistry,
      'cashout_seed',
    ).nextState;
    state = gameEngine.dispatch(
      state,
      { type: 'ADVANCE_ROUND_START' },
      defaultRegistry,
    ).nextState;

    // Give player 215 coins on Round 1 (target 65) with 4 rolls remaining
    state = {
      ...state,
      player: { ...state.player, coins: 215 },
      round: { ...state.round, rollsRemaining: 4 },
    };

    const cashout = gameEngine.dispatch(
      state,
      { type: 'CASH_OUT_EARLY' },
      defaultRegistry,
    );
    expect(cashout.rejectedReason).toBeUndefined();
    expect(cashout.nextState.phase).toBe('REWARD_DRAFT');
    // 215 - 65 quota = 150 excess + 15 interest = 165 coins
    expect(cashout.nextState.player.coins).toBe(165);
    // 2 initial + 4 early cashout + 1 clear reward = 7 tickets
    expect(cashout.nextState.player.tickets).toBe(7);

    const draftOpt = cashout.nextState.rewardDraft!.tileDraftOptions[0];
    // Place draftOpt at index 1, then test upgrading if same
    const existingIdx = cashout.nextState.board.tiles.findIndex(
      (t, idx) => idx > 0 && t.definitionId === draftOpt,
    );
    const targetIndex = existingIdx > 0 ? existingIdx : 1;
    const prevLevel = cashout.nextState.board.tiles[targetIndex].level;

    const afterDraft = gameEngine.dispatch(
      cashout.nextState,
      {
        type: 'PICK_REWARD_TILE',
        tileDefId: draftOpt,
        targetBoardIndex: targetIndex,
      },
      defaultRegistry,
    );
    expect(afterDraft.nextState.phase).toBe('SHOP');
    if (existingIdx > 0) {
      expect(afterDraft.nextState.board.tiles[targetIndex].level).toBe(
        prevLevel + 1,
      );
    } else {
      expect(afterDraft.nextState.board.tiles[targetIndex].definitionId).toBe(
        draftOpt,
      );
    }

    // Buy a relic in the shop using tickets, then leave shop and verify position carry-over
    const relicOffer = afterDraft.nextState.shop!.offers.find(
      (o) => o.item.itemKind === 'relic' && o.currentPrice <= afterDraft.nextState.player.tickets,
    );
    expect(relicOffer).toBeDefined();
    const afterBuy = gameEngine.dispatch(
      afterDraft.nextState,
      { type: 'BUY_SHOP_OFFER', offerId: relicOffer!.offerId },
      defaultRegistry,
    );
    expect(afterBuy.nextState.player.relics).toHaveLength(1);

    const movedState: GameState = {
      ...afterBuy.nextState,
      player: { ...afterBuy.nextState.player, positionIndex: 14 },
    };
    const round2 = gameEngine.dispatch(
      movedState,
      { type: 'LEAVE_SHOP' },
      defaultRegistry,
    );
    expect(round2.nextState.round.roundNumber).toBe(2);
    expect(round2.nextState.player.positionIndex).toBe(14);
  });

  it('rescues quota shortfall via Chloe Unopening Key relic', () => {
    let state = gameEngine.createInitialState(defaultRegistry, 'key_rescue').nextState;
    state = gameEngine.dispatch(state, { type: 'ADVANCE_ROUND_START' }, defaultRegistry).nextState;

    state = {
      ...state,
      player: {
        ...state.player,
        coins: 10, // way below 100
        relics: [
          {
            instanceId: 'relic_key_1',
            definitionId: 'relic_chloe_unopening_key',
            slotIndex: 0,
            isDisabled: false,
            triggerCountThisTurn: 0,
            triggerCountThisRound: 0,
            triggerCountTotal: 0,
            state: {},
          },
        ],
      },
      round: {
        ...state.round,
        rollsRemaining: 1,
      },
    };

    const res = gameEngine.dispatch(state, { type: 'ROLL_DICE' }, defaultRegistry);
    // Should NOT be GAME_OVER even if roll didn't earn 90 coins!
    expect(res.nextState.phase).not.toBe('GAME_OVER');
  });
});
