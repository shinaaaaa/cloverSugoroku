import { create } from 'zustand';
import { gameEngine } from '../engine';
import { defaultRegistry } from '../data';
import { soundController, type BgmTrackMode } from '../audio';
import {
  GAME_RULES_CONSTANTS,
  type ConsumableDefId,
  type ConsumableInstanceId,
  type EffectSource,
  type GameDataRegistry,
  type GameState,
  type PlayerAction,
  type PresentationEvent,
  type RelicInstanceId,
  type RollResult,
  type ShopOfferId,
  type TileDefId,
} from '../types/game';
import {
  type ChloeExpression,
  type ChloeOutfit,
  getChloeEndlessLine,
  getChloeOutfitToggleLine,
  getChloePhaseArrivalLine,
  getChloeReactionForEvent,
  getChloeRejectedLine,
  getChloeRollSummaryLine,
  getChloeShopPurchaseLine,
  getChloeSmallTalkLine,
  getChloeSplashLine,
} from '../ui/dealer/chloeDialogue';
import { getComboLabel, getPerimeterGridPosition } from '../ui/utils/iconMapper';

export type PlaybackSpeed = '1x' | '2x' | '4x' | 'SKIP';

export type TargetingMode =
  | { readonly kind: 'none' }
  | { readonly kind: 'reward_tile'; readonly tileDefId: TileDefId }
  | {
      readonly kind: 'shop_tile_pack';
      readonly offerId: ShopOfferId;
      readonly tileDefId: TileDefId;
      readonly price: number;
    }
  | {
      readonly kind: 'consumable_tile';
      readonly consumableInstanceId: ConsumableInstanceId;
      readonly consumableDefId: ConsumableDefId;
    }
  | {
      readonly kind: 'consumable_dice';
      readonly consumableInstanceId: ConsumableInstanceId;
      readonly consumableDefId: ConsumableDefId;
    }
  | {
      readonly kind: 'consumable_relic';
      readonly consumableInstanceId: ConsumableInstanceId;
      readonly consumableDefId: ConsumableDefId;
    };

export type FloatingVfxTone =
  | 'coins'
  | 'loss'
  | 'mult'
  | 'ticket'
  | 'retrigger'
  | 'info';

export interface FloatingVfxItem {
  readonly id: number;
  readonly text: string;
  readonly tone: FloatingVfxTone;
  readonly xPercent: number;
  readonly yPercent: number;
  readonly size: 'sm' | 'md' | 'lg';
}

export interface CutinBanner {
  readonly id: number;
  readonly text: string;
}

export interface InspectedLoreItem {
  readonly kind: 'relic' | 'consumable' | 'tile' | 'dice';
  readonly name: string;
  readonly rarity: string;
  readonly description: string;
  readonly flavorText?: string;
  readonly chloeComment?: string;
}

const BONUS_UNLOCK_STORAGE_KEY = 'clover_sugoroku_bonus_outfit_v1';

function readBonusUnlockFromStorage(): boolean {
  try {
    return localStorage.getItem(BONUS_UNLOCK_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function saveBonusUnlockToStorage(): void {
  try {
    localStorage.setItem(BONUS_UNLOCK_STORAGE_KEY, '1');
  } catch {
    // Ignore private-mode storage errors
  }
}

interface GameStoreState {
  readonly registry: GameDataRegistry;
  readonly hasEnteredLounge: boolean;
  readonly gameState: GameState;

  // Async Presentation Playback
  readonly playbackSpeed: PlaybackSpeed;
  readonly isPlayingEvents: boolean;
  readonly playbackRunToken: number;

  // Progressive Visual Overrides while Playing Events
  readonly isDiceSpinning: boolean;
  readonly displayPositionIndex: number | null;
  readonly displayCoins: number | null;
  readonly displayTickets: number | null;
  readonly displayTurnMult: number | null;
  readonly displayRoundMult: number | null;
  readonly displayRollsRemaining: number | null;
  readonly displayRoll: RollResult | null;
  readonly activeTriggeredTileIndex: number | null;
  readonly activeTriggeredRelicId: RelicInstanceId | null;
  readonly mutatedTileIndex: number | null;
  readonly lastRollCoinsDelta: number | null;
  readonly liveRollCoins: number | null;
  readonly liveRollPulseSeq: number;

  // Upper-Trip Dopamine Visual State (0.0 .. 1.0)
  readonly tripDose: number;

  // VFX & Camera Shake
  readonly floatingVfx: readonly FloatingVfxItem[];
  readonly activeCutinBanner: CutinBanner | null;
  readonly screenShake: 'none' | 'light' | 'heavy';

  // Dealer Chloé State & Outfit
  readonly chloeExpression: ChloeExpression;
  readonly chloeSpeech: string;
  readonly chloeSpeechSeq: number;
  readonly chloeOutfit: ChloeOutfit;
  readonly isBonusOutfitUnlocked: boolean;

  // Interactive UI Modes & Inspectors
  readonly targetingMode: TargetingMode;
  readonly selectedTileIndex: number;
  readonly inspectedDiceIndex: number;
  readonly inspectedLore: InspectedLoreItem | null;
  readonly isRulesOpen: boolean;
  readonly isDraftMinimizedToBoard: boolean;
  readonly isShopMinimizedToBoard: boolean;

  // Audio Mirror
  readonly isMuted: boolean;
  readonly volume: number;
  readonly bgmMode: BgmTrackMode;

  // Actions
  enterLounge: () => void;
  startNewRun: (seed?: string) => void;
  dispatchAction: (action: PlayerAction) => Promise<boolean>;
  setPlaybackSpeed: (speed: PlaybackSpeed) => void;
  setTargetingMode: (mode: TargetingMode) => void;
  cancelTargetingMode: () => void;
  setSelectedTileIndex: (index: number) => void;
  setInspectedDiceIndex: (index: number) => void;
  setInspectedLore: (item: InspectedLoreItem | null) => void;
  setRulesOpen: (open: boolean) => void;
  setDraftMinimizedToBoard: (minimized: boolean) => void;
  setShopMinimizedToBoard: (minimized: boolean) => void;
  toggleChloeOutfit: () => void;
  pokeChloe: () => void;
  toggleMute: () => void;
  changeVolume: (volume: number) => void;
}

let nextVfxId = 1;

function sleep(ms: number): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getSpeedFactor(speed: PlaybackSpeed): number {
  switch (speed) {
    case '1x':
      return 1;
    case '2x':
      return 0.48;
    case '4x':
      return 0.22;
    case 'SKIP':
      return 0;
  }
}

function resolveDesiredBgmMode(state: GameState, tripDose: number): BgmTrackMode {
  if (state.phase === 'SHOP') {
    return 'shop';
  }
  const isBoss =
    Boolean(state.round.activeModifier) ||
    GAME_RULES_CONSTANTS.BOSS_ROUND_NUMBERS.includes(state.round.roundNumber);
  if (
    isBoss &&
    (state.phase === 'PRE_ROLL' ||
      state.phase === 'ROLLING_AND_MOVING' ||
      state.phase === 'TILE_CHOICE')
  ) {
    return 'boss';
  }
  if (
    (state.round.turnMultiplier >= 2.5 ||
      state.player.coins >= state.round.targetCoins ||
      tripDose >= 0.55) &&
    state.phase === 'PRE_ROLL'
  ) {
    return 'hype';
  }
  return 'lounge';
}

function computeSourceCoords(
  source?: EffectSource,
  fallbackTileIndex?: number,
): { readonly xPercent: number; readonly yPercent: number } {
  const jitterX = (Math.random() - 0.5) * 4.2;
  const jitterY = (Math.random() - 0.5) * 3.4;

  if (source?.kind === 'tile') {
    const pos = getPerimeterGridPosition(source.tileIndex);
    return {
      xPercent: 10 + ((pos.col - 1) / 6) * 46 + jitterX,
      yPercent: 18 + ((pos.row - 1) / 6) * 64 + jitterY,
    };
  }

  if (typeof fallbackTileIndex === 'number') {
    const pos = getPerimeterGridPosition(fallbackTileIndex);
    return {
      xPercent: 10 + ((pos.col - 1) / 6) * 46 + jitterX,
      yPercent: 18 + ((pos.row - 1) / 6) * 64 + jitterY,
    };
  }

  if (source?.kind === 'relic') {
    return {
      xPercent: 77 + jitterX,
      yPercent: 22 + Math.min(5, source.slotIndex) * 5 + jitterY,
    };
  }

  return {
    xPercent: 40 + jitterX,
    yPercent: 44 + jitterY,
  };
}

function getEventBaseDelayMs(event: PresentationEvent): number {
  switch (event.type) {
    case 'DICE_ROLLED':
      return 270;
    case 'DICE_REROLLED':
      return 220;
    case 'STEPS_MODIFIED':
      return 165;
    case 'PLAYER_STEPPED':
      return 115;
    case 'PLAYER_WARPED':
      return 240;
    case 'LAP_COMPLETED':
      return 320;
    case 'TILE_TRIGGERED':
      return event.reason === 'pass' ? 130 : 210;
    case 'RELIC_TRIGGERED':
      return 155;
    case 'COINS_CHANGED':
      return 135;
    case 'TICKETS_CHANGED':
      return 160;
    case 'MULTIPLIER_CHANGED':
      return 155;
    case 'EARLY_CASHOUT_EXECUTED':
      return 400;
    case 'TILE_MUTATED':
      return 200;
    case 'ITEM_DESTROYED':
      return 220;
    case 'CALLOUT_MESSAGE':
      return 170;
    case 'QUOTA_SETTLED':
      return 340;
    case 'ROLLS_REMAINING_CHANGED':
    case 'PHASE_CHANGED':
      return 35;
  }
}

/**
 * CloverPit式の「ジャラジャラ、ジャラジャラー！」連続獲得チャンク分割ヘルパー
 * 大きなコイン獲得を複数の小刻みなチャンクに分割して連続チャイム・数字ポップアップを鳴らす。
 */
function splitCoinGainIntoBursts(totalGain: number): number[] {
  if (totalGain < 12) return [totalGain];
  const burstCount =
    totalGain >= 300 ? 8 : totalGain >= 100 ? 6 : totalGain >= 36 ? 4 : 3;
  const baseChunk = Math.floor(totalGain / burstCount);
  const remainder = totalGain - baseChunk * burstCount;
  const chunks: number[] = [];
  for (let i = 0; i < burstCount; i++) {
    chunks.push(i === burstCount - 1 ? baseChunk + remainder : baseChunk);
  }
  return chunks;
}

const initialStep = gameEngine.createInitialState(defaultRegistry);
const splashLine = getChloeSplashLine();

export const useGameStore = create<GameStoreState>((set, get) => {
  const pushVfx = (item: Omit<FloatingVfxItem, 'id'>): void => {
    const id = nextVfxId++;
    set((s) => ({
      floatingVfx: [...s.floatingVfx.slice(-24), { ...item, id }],
    }));
    setTimeout(() => {
      set((s) => ({
        floatingVfx: s.floatingVfx.filter((v) => v.id !== id),
      }));
    }, 1150);
  };

  const showBanner = (text: string): void => {
    const id = nextVfxId++;
    set({ activeCutinBanner: { id, text } });
    setTimeout(() => {
      set((s) =>
        s.activeCutinBanner?.id === id ? { activeCutinBanner: null } : {},
      );
    }, 1300);
  };

  const triggerShake = (level: 'light' | 'heavy'): void => {
    set({ screenShake: level });
    setTimeout(
      () => {
        set((s) => (s.screenShake === level ? { screenShake: 'none' } : {}));
      },
      level === 'heavy' ? 420 : 250,
    );
  };

  const applyBgm = (mode: BgmTrackMode): void => {
    try {
      soundController.setBgmMode(mode);
      set({ bgmMode: mode });
    } catch {
      // Ignore audio context edge cases prior to user gesture
    }
  };

  return {
    registry: defaultRegistry,
    hasEnteredLounge: false,
    gameState: initialStep.nextState,

    playbackSpeed: '1x',
    isPlayingEvents: false,
    playbackRunToken: 1,

    isDiceSpinning: false,
    displayPositionIndex: null,
    displayCoins: null,
    displayTickets: null,
    displayTurnMult: null,
    displayRoundMult: null,
    displayRollsRemaining: null,
    displayRoll: null,
    activeTriggeredTileIndex: null,
    activeTriggeredRelicId: null,
    mutatedTileIndex: null,
    lastRollCoinsDelta: null,
    liveRollCoins: null,
    liveRollPulseSeq: 0,

    tripDose: 0.08,

    floatingVfx: [],
    activeCutinBanner: null,
    screenShake: 'none',

    chloeExpression: splashLine.expression,
    chloeSpeech: splashLine.text,
    chloeSpeechSeq: 1,
    chloeOutfit: 'normal',
    isBonusOutfitUnlocked: readBonusUnlockFromStorage(),

    targetingMode: { kind: 'none' },
    selectedTileIndex: initialStep.nextState.player.positionIndex,
    inspectedDiceIndex: 0,
    inspectedLore: null,
    isRulesOpen: false,
    isDraftMinimizedToBoard: false,
    isShopMinimizedToBoard: false,

    isMuted: false,
    volume: 0.75,
    bgmMode: 'lounge',

    enterLounge: () => {
      try {
        soundController.unlock();
        soundController.setVolume(get().volume);
        soundController.setMuted(get().isMuted);
        soundController.playUiClick('start');
      } catch {
        // Safe fallback if WebAudio unavailable
      }
      applyBgm('lounge');
      const current = get().gameState;
      const arrival = getChloePhaseArrivalLine(current);
      set((s) => ({
        hasEnteredLounge: true,
        chloeExpression: arrival.expression,
        chloeSpeech: arrival.text,
        chloeSpeechSeq: s.chloeSpeechSeq + 1,
      }));
    },

    startNewRun: (seed?: string) => {
      try {
        soundController.unlock();
        soundController.playUiClick('start');
        soundController.setComboIntensity(0);
      } catch {
        // Ignore
      }
      const fresh = gameEngine.createInitialState(defaultRegistry, seed);
      const arrival = getChloePhaseArrivalLine(fresh.nextState);
      applyBgm('lounge');

      set((s) => ({
        playbackRunToken: s.playbackRunToken + 1,
        isPlayingEvents: false,
        gameState: fresh.nextState,
        isDiceSpinning: false,
        displayPositionIndex: null,
        displayCoins: null,
        displayTickets: null,
        displayTurnMult: null,
        displayRoundMult: null,
        displayRollsRemaining: null,
        displayRoll: null,
        activeTriggeredTileIndex: null,
        activeTriggeredRelicId: null,
        mutatedTileIndex: null,
        lastRollCoinsDelta: null,
        liveRollCoins: null,
        liveRollPulseSeq: 0,
        tripDose: 0.08,
        targetingMode: { kind: 'none' },
        selectedTileIndex: fresh.nextState.player.positionIndex,
        inspectedDiceIndex: 0,
        inspectedLore: null,
        isDraftMinimizedToBoard: false,
        isShopMinimizedToBoard: false,
        chloeExpression: arrival.expression,
        chloeSpeech: arrival.text,
        chloeSpeechSeq: s.chloeSpeechSeq + 1,
      }));
    },

    dispatchAction: async (action: PlayerAction): Promise<boolean> => {
      const store = get();
      if (store.isPlayingEvents) {
        return false;
      }

      if (action.type === 'START_RUN') {
        store.startNewRun(action.seed);
        return true;
      }

      const prevState = store.gameState;
      const stepResult = gameEngine.dispatch(prevState, action, defaultRegistry);

      if (stepResult.rejectedReason) {
        try {
          soundController.playUiClick('error');
        } catch {
          // Ignore
        }
        const rejected = getChloeRejectedLine();
        pushVfx({
          text: stepResult.rejectedReason,
          tone: 'loss',
          xPercent: 44,
          yPercent: 34,
          size: 'md',
        });
        set((s) => ({
          chloeExpression: rejected.expression,
          chloeSpeech: rejected.text,
          chloeSpeechSeq: s.chloeSpeechSeq + 1,
        }));
        return false;
      }

      // Check if Clover Tea or food consumable increases tripDose or triggers Chloe comment
      let usedConsumableComment: string | undefined;
      if (action.type === 'USE_CONSUMABLE') {
        const usedInst = prevState.player.consumables.find(
          (c) => c.instanceId === action.consumableInstanceId,
        );
        const usedDef = usedInst
          ? defaultRegistry.consumables[usedInst.definitionId]
          : undefined;
        if (usedDef?.chloeComment) {
          usedConsumableComment = usedDef.chloeComment;
        }
        if (usedInst?.definitionId === 'cons_clover_tea') {
          set((s) => ({ tripDose: Math.min(1, s.tripDose + 0.22) }));
        }
      }

      try {
        if (action.type === 'BUY_SHOP_OFFER') {
          soundController.playUiClick('buy');
        } else if (action.type === 'CASH_OUT_EARLY') {
          soundController.playUiClick('cashout');
        } else if (
          action.type === 'ADVANCE_ROUND_START' ||
          action.type === 'ENTER_ENDLESS_MODE'
        ) {
          soundController.playUiClick('start');
        } else {
          soundController.playUiClick('click');
        }
      } catch {
        // Ignore
      }

      set({
        targetingMode: { kind: 'none' },
        isDraftMinimizedToBoard: false,
        isShopMinimizedToBoard: false,
      });

      const { nextState, events } = stepResult;

      // Unlock bonus outfit permanently if RUN_VICTORY reached!
      if (nextState.phase === 'RUN_VICTORY' && !get().isBonusOutfitUnlocked) {
        saveBonusUnlockToStorage();
        set({ isBonusOutfitUnlocked: true });
      }

      if (events.length === 0) {
        const nextBgm = resolveDesiredBgmMode(nextState, get().tripDose);
        if (nextBgm !== get().bgmMode) {
          applyBgm(nextBgm);
        }
        set({ gameState: nextState });
        return true;
      }

      const token = get().playbackRunToken;
      const isRollAction = action.type === 'ROLL_DICE';

      set((s) => ({
        isPlayingEvents: true,
        isDiceSpinning: isRollAction,
        displayPositionIndex: prevState.player.positionIndex,
        displayCoins: prevState.player.coins,
        displayTickets: prevState.player.tickets,
        displayTurnMult: prevState.round.turnMultiplier,
        displayRoundMult: prevState.round.roundMultiplier,
        displayRollsRemaining: isRollAction
          ? Math.max(0, prevState.round.rollsRemaining - 1)
          : prevState.round.rollsRemaining,
        displayRoll: prevState.lastRoll ?? null,
        liveRollCoins: isRollAction ? 0 : s.liveRollCoins,
      }));

      if (isRollAction) {
        const factor = getSpeedFactor(get().playbackSpeed);
        await sleep(Math.round(320 * factor));
      }

      let comboStep = 0;
      let rollCoinsAccumulator = 0;
      let runningRollGain = 0;
      let peakTurnMultInRoll = prevState.round.turnMultiplier;
      let spokeSpecificLandLine = false;

      for (const ev of events) {
        if (get().playbackRunToken !== token) {
          return false;
        }

        const currentSpeed = get().playbackSpeed;
        const speedFactor = getSpeedFactor(currentSpeed);

        if (
          ev.type === 'TILE_TRIGGERED' ||
          ev.type === 'RELIC_TRIGGERED' ||
          (ev.type === 'COINS_CHANGED' && ev.delta > 0) ||
          ev.type === 'MULTIPLIER_CHANGED' ||
          ev.type === 'LAP_COMPLETED' ||
          ev.type === 'EARLY_CASHOUT_EXECUTED'
        ) {
          comboStep += 1;
          try {
            soundController.setComboIntensity(Math.min(1, comboStep / 8));
          } catch {
            // Ignore
          }
          // Escalate upper-trip feel slightly with every dopamine chain
          if (comboStep >= 3) {
            set((s) => ({
              tripDose: Math.min(1, s.tripDose + 0.015),
            }));
          }
        }

        // Special CloverPit multi-hit "ジャラジャラ、ジャラジャラー！" burst for positive coin gains!
        if (
          ev.type === 'COINS_CHANGED' &&
          ev.delta > 0 &&
          currentSpeed !== 'SKIP' &&
          ev.delta >= 12
        ) {
          rollCoinsAccumulator += ev.delta;
          const chunks = splitCoinGainIntoBursts(ev.delta);
          let runningTotal = ev.newTotal - ev.delta;
          const baseCoords = computeSourceCoords(
            ev.source,
            get().displayPositionIndex ?? prevState.player.positionIndex,
          );
          const isBig =
            ev.delta >= Math.max(40, prevState.round.targetCoins * 0.2);

          for (let i = 0; i < chunks.length; i++) {
            if (get().playbackRunToken !== token) return false;
            const cVal = chunks[i];
            runningTotal += cVal;
            runningRollGain += cVal;
            comboStep += 1;
            set((s) => ({
              displayCoins: runningTotal,
              liveRollCoins: runningRollGain,
              liveRollPulseSeq: s.liveRollPulseSeq + 1,
            }));

            try {
              soundController.setComboIntensity(Math.min(1, comboStep / 8));
              soundController.playEventSfx(
                {
                  ...ev,
                  delta: cVal,
                  newTotal: runningTotal,
                },
                comboStep,
              );
            } catch {
              // Ignore
            }

            const isFinalChunk = i === chunks.length - 1;
            pushVfx({
              text: isFinalChunk
                ? `+${ev.delta}🪙!!`
                : `+${cVal}🪙`,
              tone: 'coins',
              xPercent: baseCoords.xPercent + (i - chunks.length / 2) * 1.9,
              yPercent: baseCoords.yPercent - i * 1.8,
              size: isFinalChunk ? (isBig ? 'lg' : 'md') : 'sm',
            });

            if (isFinalChunk && isBig) {
              triggerShake('heavy');
            } else if (i % 2 === 0) {
              triggerShake('light');
            }

            const microDelay = Math.max(
              18,
              Math.round(58 * getSpeedFactor(get().playbackSpeed)),
            );
            await sleep(microDelay);
          }
          continue;
        }

        if (
          currentSpeed !== 'SKIP' ||
          ev.type === 'DICE_ROLLED' ||
          ev.type === 'QUOTA_SETTLED' ||
          ev.type === 'EARLY_CASHOUT_EXECUTED'
        ) {
          try {
            soundController.playEventSfx(ev, comboStep);
          } catch {
            // Ignore
          }
        }

        switch (ev.type) {
          case 'DICE_ROLLED': {
            set({
              isDiceSpinning: false,
              displayRoll: ev.roll,
            });
            if (ev.roll.combos.length > 0) {
              const comboText = ev.roll.combos.map(getComboLabel).join(' · ');
              showBanner(comboText);
              triggerShake('light');
            }
            break;
          }

          case 'DICE_REROLLED': {
            pushVfx({
              text: `REROLL ${ev.previousFace.steps}→${ev.newFace.steps}`,
              tone: 'info',
              xPercent: 42,
              yPercent: 42,
              size: 'sm',
            });
            break;
          }

          case 'STEPS_MODIFIED': {
            const diff = ev.toSteps - ev.fromSteps;
            const coords = computeSourceCoords(ev.source);
            pushVfx({
              text: `STEPS ${diff >= 0 ? `+${diff}` : diff} (→${ev.toSteps})`,
              tone: diff >= 0 ? 'info' : 'loss',
              ...coords,
              size: 'sm',
            });
            break;
          }

          case 'PLAYER_STEPPED': {
            set({
              displayPositionIndex: ev.toIndex,
              selectedTileIndex: ev.toIndex,
            });
            break;
          }

          case 'PLAYER_WARPED': {
            set({
              displayPositionIndex: ev.toIndex,
              selectedTileIndex: ev.toIndex,
            });
            const coords = computeSourceCoords(undefined, ev.toIndex);
            pushVfx({
              text: 'WARP!',
              tone: 'info',
              ...coords,
              size: 'md',
            });
            triggerShake('light');
            break;
          }

          case 'LAP_COMPLETED': {
            showBanner(
              ev.exactStopOnStart
                ? `PAYDAY EXACT ×2! (LAP ${ev.lapCount})`
                : `LAP ${ev.lapCount} PAYDAY!`,
            );
            triggerShake(ev.exactStopOnStart ? 'heavy' : 'light');
            break;
          }

          case 'TILE_TRIGGERED': {
            set({ activeTriggeredTileIndex: ev.tileIndex });
            if (ev.reason === 'retrigger' || ev.reason === 'adjacent') {
              const coords = computeSourceCoords(undefined, ev.tileIndex);
              pushVfx({
                text: ev.reason === 'retrigger' ? 'RETRIGGER!' : 'LINK!',
                tone: 'retrigger',
                ...coords,
                size: 'md',
              });
            }
            break;
          }

          case 'RELIC_TRIGGERED': {
            set({ activeTriggeredRelicId: ev.relicInstanceId });
            break;
          }

          case 'COINS_CHANGED': {
            if (ev.source.kind !== 'system') {
              rollCoinsAccumulator += ev.delta;
              runningRollGain += ev.delta;
            }
            set((s) => ({
              displayCoins: ev.newTotal,
              liveRollCoins:
                ev.source.kind !== 'system' ? runningRollGain : s.liveRollCoins,
              liveRollPulseSeq: s.liveRollPulseSeq + 1,
            }));
            if (ev.delta !== 0) {
              const coords = computeSourceCoords(
                ev.source,
                get().displayPositionIndex ?? prevState.player.positionIndex,
              );
              pushVfx({
                text: `${ev.delta > 0 ? `+${ev.delta}` : ev.delta}🪙`,
                tone: ev.delta > 0 ? 'coins' : 'loss',
                ...coords,
                size: Math.abs(ev.delta) >= 25 ? 'lg' : 'md',
              });
              if (ev.delta < 0) {
                triggerShake('light');
              }
            }
            break;
          }

          case 'TICKETS_CHANGED': {
            set({ displayTickets: ev.newTotal });
            if (ev.delta !== 0) {
              const coords = computeSourceCoords(ev.source);
              pushVfx({
                text: `${ev.delta > 0 ? `+${ev.delta}` : ev.delta}🎟️`,
                tone: ev.delta > 0 ? 'ticket' : 'loss',
                ...coords,
                size: 'md',
              });
            }
            break;
          }

          case 'MULTIPLIER_CHANGED': {
            if (ev.scope === 'turn') {
              set({ displayTurnMult: ev.newValue });
              peakTurnMultInRoll = Math.max(peakTurnMultInRoll, ev.newValue);
            } else {
              set({ displayRoundMult: ev.newValue });
            }
            const coords = computeSourceCoords(ev.source);
            pushVfx({
              text: `${ev.scope === 'round' ? 'BASE ' : ''}×${ev.newValue.toFixed(2)} MULT!`,
              tone: 'mult',
              ...coords,
              size: ev.newValue >= 2.5 ? 'lg' : 'md',
            });
            if (ev.newValue >= 2.5) {
              triggerShake('light');
            }
            break;
          }

          case 'ROLLS_REMAINING_CHANGED': {
            set({ displayRollsRemaining: ev.newRemaining });
            if (ev.delta > 0) {
              pushVfx({
                text: `+${ev.delta} 🎲 ROLL!`,
                tone: 'info',
                xPercent: 45,
                yPercent: 38,
                size: 'md',
              });
            }
            break;
          }

          case 'EARLY_CASHOUT_EXECUTED': {
            showBanner(`EARLY CASH OUT! +${ev.ticketsAwarded}🎟️`);
            triggerShake('heavy');
            break;
          }

          case 'TILE_MUTATED': {
            set({
              mutatedTileIndex: ev.tileIndex,
              selectedTileIndex: ev.tileIndex,
            });
            const coords = computeSourceCoords(undefined, ev.tileIndex);
            const label =
              ev.mutation === 'upgraded'
                ? 'LV UP!'
                : ev.mutation === 'transformed'
                  ? 'CONVERTED!'
                  : ev.mutation === 'modifier_added'
                    ? 'ENCHANTED!'
                    : 'BROKEN!';
            pushVfx({
              text: label,
              tone: ev.mutation === 'destroyed' ? 'loss' : 'retrigger',
              ...coords,
              size: 'md',
            });
            break;
          }

          case 'ITEM_DESTROYED': {
            pushVfx({
              text: 'SHATTERED!',
              tone: 'loss',
              xPercent: 72,
              yPercent: 28,
              size: 'md',
            });
            triggerShake('light');
            break;
          }

          case 'CALLOUT_MESSAGE': {
            const coords = computeSourceCoords(ev.source);
            pushVfx({
              text: ev.message,
              tone:
                ev.tone === 'danger' || ev.tone === 'warning'
                  ? 'loss'
                  : ev.tone === 'jackpot'
                    ? 'mult'
                    : 'info',
              ...coords,
              size: ev.tone === 'jackpot' ? 'lg' : 'md',
            });
            if (ev.tone === 'jackpot') {
              showBanner(ev.message);
              triggerShake('heavy');
            }
            break;
          }

          case 'QUOTA_SETTLED': {
            if (!ev.settlement.cleared) {
              triggerShake('heavy');
            }
            break;
          }

          case 'PHASE_CHANGED':
            break;
        }

        const reaction = getChloeReactionForEvent(ev, nextState, defaultRegistry);
        if (reaction) {
          if (ev.type === 'TILE_TRIGGERED') {
            spokeSpecificLandLine = true;
          }
          set((s) => ({
            chloeExpression: reaction.expression,
            chloeSpeech: reaction.text,
            chloeSpeechSeq: s.chloeSpeechSeq + 1,
          }));
        }

        const waitMs = Math.round(getEventBaseDelayMs(ev) * speedFactor);
        if (waitMs > 0) {
          await sleep(waitMs);
        }

        if (
          ev.type === 'TILE_TRIGGERED' ||
          ev.type === 'RELIC_TRIGGERED' ||
          ev.type === 'TILE_MUTATED'
        ) {
          set({
            activeTriggeredTileIndex: null,
            activeTriggeredRelicId: null,
            mutatedTileIndex: null,
          });
        }
      }

      if (get().playbackRunToken !== token) {
        return false;
      }

      // Compute natural baseline tripDose progression by round + active turn heat
      const baseRoundTrip = Math.min(0.65, (nextState.round.roundNumber - 1) * 0.08);
      const nextTripDose = Math.max(baseRoundTrip, get().tripDose * 0.92);
      set({ tripDose: nextTripDose });

      const targetBgm = resolveDesiredBgmMode(nextState, nextTripDose);
      if (targetBgm !== get().bgmMode) {
        applyBgm(targetBgm);
      }

      try {
        const restingHeat =
          nextState.phase === 'PRE_ROLL'
            ? Math.min(
                0.85,
                Math.max(
                  nextTripDose * 0.65,
                  (nextState.round.turnMultiplier - 1) / 3.5,
                ),
              )
            : 0;
        soundController.setComboIntensity(restingHeat);
      } catch {
        // Ignore
      }

      // Determine final Chloé dialogue:
      // 1. Phase arrival if phase changed (e.g., REWARD_DRAFT, SHOP, GAME_OVER, RUN_VICTORY)
      // 2. Roll score tier comment (CHLOE_BIBLE.md §7) after every ROLL_DICE!
      // 3. Item-specific chloeComment on buying/using Chloe items!
      let postDialogue =
        nextState.phase !== prevState.phase
          ? getChloePhaseArrivalLine(nextState)
          : null;

      if (!postDialogue && isRollAction && !spokeSpecificLandLine) {
        postDialogue = getChloeRollSummaryLine(
          rollCoinsAccumulator,
          prevState.round.targetCoins,
          peakTurnMultInRoll,
        );
      } else if (usedConsumableComment) {
        postDialogue = { expression: 'idle', text: usedConsumableComment };
      } else if (action.type === 'ENTER_ENDLESS_MODE') {
        postDialogue = getChloeEndlessLine();
      } else if (action.type === 'BUY_SHOP_OFFER' && prevState.shop) {
        const bought = prevState.shop.offers.find(
          (o) => o.offerId === action.offerId,
        );
        let customComment: string | undefined;
        let isCursed = false;
        if (bought?.item.itemKind === 'relic') {
          const def = defaultRegistry.relics[bought.item.defId];
          isCursed = def?.rarity === 'cursed';
          customComment = def?.chloeComment;
        } else if (bought?.item.itemKind === 'consumable') {
          customComment = defaultRegistry.consumables[bought.item.defId]?.chloeComment;
        } else if (bought?.item.itemKind === 'tile_pack') {
          customComment = defaultRegistry.tiles[bought.item.tileDefId]?.chloeComment;
        }
        postDialogue = getChloeShopPurchaseLine(isCursed, customComment);
      } else if (action.type === 'PICK_REWARD_TILE') {
        const def = defaultRegistry.tiles[action.tileDefId];
        if (def?.chloeComment) {
          postDialogue = { expression: 'shop', text: def.chloeComment };
        }
      }

      set((s) => ({
        gameState: nextState,
        isPlayingEvents: false,
        isDiceSpinning: false,
        displayPositionIndex: null,
        displayCoins: null,
        displayTickets: null,
        displayTurnMult: null,
        displayRoundMult: null,
        displayRollsRemaining: null,
        displayRoll: null,
        activeTriggeredTileIndex: null,
        activeTriggeredRelicId: null,
        mutatedTileIndex: null,
        liveRollCoins: null,
        lastRollCoinsDelta: isRollAction ? rollCoinsAccumulator : s.lastRollCoinsDelta,
        selectedTileIndex:
          nextState.player.positionIndex !== prevState.player.positionIndex
            ? nextState.player.positionIndex
            : s.selectedTileIndex,
        inspectedDiceIndex: Math.min(
          s.inspectedDiceIndex,
          Math.max(0, nextState.player.equippedDice.length - 1),
        ),
        ...(postDialogue
          ? {
              chloeExpression: postDialogue.expression,
              chloeSpeech: postDialogue.text,
              chloeSpeechSeq: s.chloeSpeechSeq + 1,
            }
          : {}),
      }));

      return true;
    },

    setPlaybackSpeed: (speed: PlaybackSpeed) => {
      try {
        soundController.playUiClick('click');
      } catch {
        // Ignore
      }
      set({ playbackSpeed: speed });
    },

    setTargetingMode: (mode: TargetingMode) => {
      try {
        soundController.playUiClick('click');
      } catch {
        // Ignore
      }
      set({ targetingMode: mode });
    },

    cancelTargetingMode: () => {
      try {
        soundController.playUiClick('click');
      } catch {
        // Ignore
      }
      set({ targetingMode: { kind: 'none' } });
    },

    setSelectedTileIndex: (index: number) => {
      set({ selectedTileIndex: index });
    },

    setInspectedDiceIndex: (index: number) => {
      try {
        soundController.playUiClick('click');
      } catch {
        // Ignore
      }
      set({ inspectedDiceIndex: index });
    },

    setInspectedLore: (item: InspectedLoreItem | null) => {
      try {
        soundController.playUiClick('click');
      } catch {
        // Ignore
      }
      set({ inspectedLore: item });
    },

    setRulesOpen: (open: boolean) => {
      try {
        soundController.playUiClick('click');
      } catch {
        // Ignore
      }
      set({ isRulesOpen: open });
    },

    setDraftMinimizedToBoard: (minimized: boolean) => {
      try {
        soundController.playUiClick('click');
      } catch {
        // Ignore
      }
      set({ isDraftMinimizedToBoard: minimized });
    },

    setShopMinimizedToBoard: (minimized: boolean) => {
      try {
        soundController.playUiClick('click');
      } catch {
        // Ignore
      }
      set({ isShopMinimizedToBoard: minimized });
    },

    toggleChloeOutfit: () => {
      try {
        soundController.playUiClick('click');
      } catch {
        // Ignore
      }
      const nextOutfit: ChloeOutfit =
        get().chloeOutfit === 'normal' ? 'bonus' : 'normal';
      saveBonusUnlockToStorage();
      const line = getChloeOutfitToggleLine(nextOutfit);
      set((s) => ({
        isBonusOutfitUnlocked: true,
        chloeOutfit: nextOutfit,
        chloeExpression: line.expression,
        chloeSpeech: line.text,
        chloeSpeechSeq: s.chloeSpeechSeq + 1,
      }));
    },

    pokeChloe: () => {
      try {
        soundController.playUiClick('click');
      } catch {
        // Ignore
      }
      const line = getChloeSmallTalkLine(get().gameState);
      set((s) => ({
        chloeExpression: line.expression,
        chloeSpeech: line.text,
        chloeSpeechSeq: s.chloeSpeechSeq + 1,
      }));
    },

    toggleMute: () => {
      const next = !get().isMuted;
      try {
        soundController.unlock();
        soundController.setMuted(next);
      } catch {
        // Ignore
      }
      set({ isMuted: next });
    },

    changeVolume: (volume: number) => {
      const clamped = Math.max(0, Math.min(1, volume));
      try {
        soundController.unlock();
        soundController.setVolume(clamped);
        if (clamped > 0 && get().isMuted) {
          soundController.setMuted(false);
          set({ isMuted: false });
        }
      } catch {
        // Ignore
      }
      set({ volume: clamped });
    },
  };
});
