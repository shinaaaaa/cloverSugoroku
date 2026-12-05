/**
 * @file src/audio/__tests__/audio.test.ts
 * @description
 * Web Audio プロシージャルシンセ＆BGM/SEコントローラの単体テストスイート。
 * 1. AudioContext 未定義（ヘッドレス/SSR）環境での完全 no-op ＆状態管理検証
 * 2. AudioContext モック環境での Lookahead Scheduler・コンボ連動アルペジオ・Shopフィルター検証
 * 3. 全 PresentationEvent ＆ UIクリック種別の発音検証（コイン連続コンボのピッチ上昇検証含む）
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EffectSource, PresentationEvent } from '../../types/game';
import {
  createSoundController,
  soundController,
  type BgmTrackMode,
  type ISoundController,
} from '../index';
import { evaluateTrackStep, TRACK_CONFIGS } from '../bgmPatterns';

// ============================================================================
// Web Audio API モック実装
// ============================================================================

interface RecordedParamCall {
  readonly method: string;
  readonly value: number;
  readonly time: number;
}

class MockAudioParam {
  public value = 1;
  public readonly calls: RecordedParamCall[] = [];

  public setValueAtTime(value: number, time: number): this {
    this.value = value;
    this.calls.push({ method: 'setValueAtTime', value, time });
    return this;
  }

  public linearRampToValueAtTime(value: number, time: number): this {
    this.value = value;
    this.calls.push({ method: 'linearRampToValueAtTime', value, time });
    return this;
  }

  public exponentialRampToValueAtTime(value: number, time: number): this {
    this.value = value;
    this.calls.push({ method: 'exponentialRampToValueAtTime', value, time });
    return this;
  }

  public setTargetAtTime(target: number, time: number, _timeConstant: number): this {
    this.value = target;
    this.calls.push({ method: 'setTargetAtTime', value: target, time });
    return this;
  }

  public cancelScheduledValues(time: number): this {
    this.calls.push({ method: 'cancelScheduledValues', value: this.value, time });
    return this;
  }
}

class MockAudioNode {
  public readonly connectedTo: unknown[] = [];
  public connect(dest: unknown): unknown {
    this.connectedTo.push(dest);
    return dest;
  }
  public disconnect(): void {
    this.connectedTo.length = 0;
  }
}

class MockGainNode extends MockAudioNode {
  public readonly gain = new MockAudioParam();
}

class MockBiquadFilterNode extends MockAudioNode {
  public type: BiquadFilterType = 'lowpass';
  public readonly frequency = new MockAudioParam();
  public readonly Q = new MockAudioParam();
}

class MockWaveShaperNode extends MockAudioNode {
  public curve: Float32Array | null = null;
  public oversample: OverSampleType = 'none';
}

class MockDynamicsCompressorNode extends MockAudioNode {
  public readonly threshold = new MockAudioParam();
  public readonly knee = new MockAudioParam();
  public readonly ratio = new MockAudioParam();
  public readonly attack = new MockAudioParam();
  public readonly release = new MockAudioParam();
}

class MockOscillatorNode extends MockAudioNode {
  public type: OscillatorType = 'sine';
  public usedPeriodicWave = false;
  public readonly frequency = new MockAudioParam();
  public readonly detune = new MockAudioParam();
  public startTime: number | null = null;
  public stopTime: number | null = null;

  public setPeriodicWave(_wave: unknown): void {
    this.usedPeriodicWave = true;
  }

  public start(when = 0): void {
    this.startTime = when;
  }

  public stop(when = 0): void {
    this.stopTime = when;
  }
}

class MockAudioBufferSourceNode extends MockAudioNode {
  public buffer: unknown = null;
  public startTime: number | null = null;

  public start(when = 0): void {
    this.startTime = when;
  }

  public stop(): void {
    // no-op
  }
}

class MockAudioContext {
  public static instances: MockAudioContext[] = [];

  public state: AudioContextState = 'suspended';
  public currentTime = 0;
  public readonly sampleRate = 44100;
  public readonly destination = new MockAudioNode();

  public readonly oscillators: MockOscillatorNode[] = [];
  public readonly gains: MockGainNode[] = [];
  public readonly filters: MockBiquadFilterNode[] = [];
  public readonly shapers: MockWaveShaperNode[] = [];
  public readonly bufferSources: MockAudioBufferSourceNode[] = [];
  public resumeCount = 0;

  public constructor() {
    MockAudioContext.instances.push(this);
  }

  public resume(): Promise<void> {
    this.resumeCount += 1;
    this.state = 'running';
    return Promise.resolve();
  }

  public createGain(): MockGainNode {
    const node = new MockGainNode();
    this.gains.push(node);
    return node;
  }

  public createOscillator(): MockOscillatorNode {
    const node = new MockOscillatorNode();
    this.oscillators.push(node);
    return node;
  }

  public createBiquadFilter(): MockBiquadFilterNode {
    const node = new MockBiquadFilterNode();
    this.filters.push(node);
    return node;
  }

  public createWaveShaper(): MockWaveShaperNode {
    const node = new MockWaveShaperNode();
    this.shapers.push(node);
    return node;
  }

  public createDynamicsCompressor(): MockDynamicsCompressorNode {
    return new MockDynamicsCompressorNode();
  }

  public createPeriodicWave(real: Float32Array, imag: Float32Array): object {
    return { realLength: real.length, imagLength: imag.length };
  }

  public createBuffer(channels: number, length: number, sampleRate: number): AudioBuffer {
    const channelArrays = Array.from({ length: channels }, () => new Float32Array(length));
    return {
      length,
      numberOfChannels: channels,
      sampleRate,
      duration: length / sampleRate,
      getChannelData: (ch: number) => channelArrays[ch] ?? new Float32Array(length),
      copyFromChannel: () => {},
      copyToChannel: () => {},
    } as unknown as AudioBuffer;
  }

  public createBufferSource(): MockAudioBufferSourceNode {
    const node = new MockAudioBufferSourceNode();
    this.bufferSources.push(node);
    return node;
  }
}

const SYSTEM_SOURCE: EffectSource = { kind: 'system', reason: 'test' };

const ALL_PRESENTATION_EVENTS: readonly PresentationEvent[] = [
  { type: 'PHASE_CHANGED', from: 'ROUND_START', to: 'PRE_ROLL' },
  { type: 'PHASE_CHANGED', from: 'QUOTA_EVALUATION', to: 'RUN_VICTORY' },
  { type: 'PHASE_CHANGED', from: 'QUOTA_EVALUATION', to: 'GAME_OVER' },
  { type: 'PHASE_CHANGED', from: 'SHOP', to: 'ROUND_START' },
  {
    type: 'DICE_ROLLED',
    roll: {
      individualRolls: [
        {
          diceInstanceId: 'd1',
          diceDefId: 'basic_d6',
          rolledFaceIndex: 5,
          face: { faceIndex: 5, steps: 6, faceType: 'normal' },
          effectiveSteps: 6,
          rerollCount: 0,
        },
      ],
      rawTotalSteps: 6,
      finalTotalSteps: 6,
      combos: ['lucky_seven'],
      direction: 1,
    },
  },
  {
    type: 'DICE_REROLLED',
    diceInstanceId: 'd1',
    previousFace: { faceIndex: 0, steps: 1, faceType: 'normal' },
    newFace: { faceIndex: 5, steps: 6, faceType: 'gold' },
    source: SYSTEM_SOURCE,
  },
  { type: 'STEPS_MODIFIED', fromSteps: 4, toSteps: 8, source: SYSTEM_SOURCE },
  { type: 'PLAYER_STEPPED', fromIndex: 0, toIndex: 1, stepNumber: 1, totalSteps: 4 },
  { type: 'PLAYER_WARPED', fromIndex: 3, toIndex: 12, source: SYSTEM_SOURCE },
  { type: 'LAP_COMPLETED', lapCount: 1, exactStopOnStart: false },
  { type: 'LAP_COMPLETED', lapCount: 2, exactStopOnStart: true },
  {
    type: 'TILE_TRIGGERED',
    tileInstanceId: 't1',
    tileDefId: 'coin_tile',
    tileIndex: 2,
    reason: 'land',
  },
  {
    type: 'TILE_TRIGGERED',
    tileInstanceId: 't1',
    tileDefId: 'coin_tile',
    tileIndex: 2,
    reason: 'retrigger',
  },
  {
    type: 'RELIC_TRIGGERED',
    relicInstanceId: 'r1',
    relicDefId: 'lucky_clover',
    slotIndex: 0,
    hook: 'ON_TILE_LAND',
  },
  {
    type: 'COINS_CHANGED',
    delta: 50,
    newTotal: 150,
    appliedMultiplier: 2.5,
    source: SYSTEM_SOURCE,
  },
  {
    type: 'COINS_CHANGED',
    delta: -20,
    newTotal: 130,
    source: SYSTEM_SOURCE,
  },
  {
    type: 'TICKETS_CHANGED',
    delta: 2,
    newTotal: 5,
    source: SYSTEM_SOURCE,
  },
  {
    type: 'TICKETS_CHANGED',
    delta: -1,
    newTotal: 4,
    source: SYSTEM_SOURCE,
  },
  {
    type: 'MULTIPLIER_CHANGED',
    scope: 'turn',
    previousValue: 1.0,
    newValue: 2.5,
    source: SYSTEM_SOURCE,
  },
  {
    type: 'ROLLS_REMAINING_CHANGED',
    delta: 1,
    newRemaining: 4,
    source: SYSTEM_SOURCE,
  },
  {
    type: 'EARLY_CASHOUT_EXECUTED',
    unusedRolls: 2,
    ticketsAwarded: 3,
  },
  {
    type: 'TILE_MUTATED',
    tileIndex: 5,
    tileInstanceId: 't5',
    mutation: 'upgraded',
    source: SYSTEM_SOURCE,
  },
  {
    type: 'TILE_MUTATED',
    tileIndex: 5,
    tileInstanceId: 't5',
    mutation: 'destroyed',
    source: SYSTEM_SOURCE,
  },
  {
    type: 'ITEM_DESTROYED',
    itemKind: 'relic',
    instanceId: 'r2',
    defId: 'fragile_charm',
  },
  {
    type: 'CALLOUT_MESSAGE',
    message: 'JACKPOT!!',
    tone: 'jackpot',
    source: SYSTEM_SOURCE,
  },
  {
    type: 'CALLOUT_MESSAGE',
    message: 'NICE!',
    tone: 'positive',
    source: SYSTEM_SOURCE,
  },
  {
    type: 'CALLOUT_MESSAGE',
    message: 'WATCH OUT',
    tone: 'warning',
    source: SYSTEM_SOURCE,
  },
  {
    type: 'CALLOUT_MESSAGE',
    message: 'CURSED!',
    tone: 'danger',
    source: SYSTEM_SOURCE,
  },
  {
    type: 'QUOTA_SETTLED',
    settlement: {
      cleared: true,
      waivedByRelic: false,
      coinsBeforeDeduction: 200,
      coinsDeducted: 100,
      excessCoins: 100,
      interestEarned: 10,
      earlyCashoutTickets: 1,
      roundClearRewardTickets: 2,
    },
  },
  {
    type: 'QUOTA_SETTLED',
    settlement: {
      cleared: false,
      waivedByRelic: false,
      coinsBeforeDeduction: 60,
      coinsDeducted: 60,
      excessCoins: 0,
      interestEarned: 0,
      earlyCashoutTickets: 0,
      roundClearRewardTickets: 0,
    },
  },
];

// ============================================================================
// テスト本体
// ============================================================================

describe('CloverSugoroku Procedural Audio Engine', () => {
  const globalScope = globalThis as unknown as {
    AudioContext?: unknown;
    webkitAudioContext?: unknown;
  };
  let originalAudioContext: unknown;
  let originalWebkitAudioContext: unknown;

  beforeEach(() => {
    originalAudioContext = globalScope.AudioContext;
    originalWebkitAudioContext = globalScope.webkitAudioContext;
    MockAudioContext.instances = [];
    vi.useFakeTimers();
  });

  afterEach(() => {
    soundController.setBgmMode('off');
    soundController.setMuted(false);
    soundController.setVolume(0.75);
    soundController.setComboIntensity(0);
    globalScope.AudioContext = originalAudioContext;
    globalScope.webkitAudioContext = originalWebkitAudioContext;
    vi.useRealTimers();
  });

  describe('1. Headless / Undefined AudioContext Environment (Defensive No-Op)', () => {
    beforeEach(() => {
      delete globalScope.AudioContext;
      delete globalScope.webkitAudioContext;
    });

    it('executes every ISoundController method safely without throwing when AudioContext is undefined', () => {
      const ctrl: ISoundController = createSoundController();

      expect(() => ctrl.unlock()).not.toThrow();
      expect(ctrl.isMuted()).toBe(false);

      ctrl.setMuted(true);
      expect(ctrl.isMuted()).toBe(true);
      ctrl.setMuted(false);
      expect(ctrl.isMuted()).toBe(false);

      ctrl.setVolume(1.8);
      expect(ctrl.getVolume()).toBe(1);
      ctrl.setVolume(-0.5);
      expect(ctrl.getVolume()).toBe(0);
      ctrl.setVolume(Number.NaN);
      expect(ctrl.getVolume()).toBe(0);
      ctrl.setVolume(0.6);
      expect(ctrl.getVolume()).toBeCloseTo(0.6);

      const modes: BgmTrackMode[] = ['lounge', 'hype', 'shop', 'boss', 'off'];
      for (const mode of modes) {
        expect(() => ctrl.setBgmMode(mode)).not.toThrow();
        expect(ctrl.getBgmMode()).toBe(mode);
      }

      expect(() => ctrl.setComboIntensity(0.85)).not.toThrow();

      for (const ev of ALL_PRESENTATION_EVENTS) {
        expect(() => ctrl.playEventSfx(ev, 2)).not.toThrow();
      }

      for (const kind of ['click', 'buy', 'error', 'cashout', 'start'] as const) {
        expect(() => ctrl.playUiClick(kind)).not.toThrow();
      }
    });

    it('exports the singleton soundController adhering to ISoundController', () => {
      expect(soundController).toBeDefined();
      expect(typeof soundController.unlock).toBe('function');
      expect(typeof soundController.playEventSfx).toBe('function');
      expect(typeof soundController.playUiClick).toBe('function');

      soundController.setBgmMode('lounge');
      expect(soundController.getBgmMode()).toBe('lounge');
      soundController.setBgmMode('off');
      expect(soundController.getBgmMode()).toBe('off');
    });
  });

  describe('2. Mock AudioContext — BGM Lookahead Scheduler & Adaptive Dopamine Synth', () => {
    beforeEach(() => {
      globalScope.AudioContext = MockAudioContext;
    });

    it('unlocks suspended AudioContext and schedules Zundoko kick, FM slap bass, and chip riffs accurately', () => {
      const ctrl = createSoundController();
      ctrl.unlock();

      expect(MockAudioContext.instances.length).toBe(1);
      const ctx = MockAudioContext.instances[0];
      expect(ctx.state).toBe('running');
      expect(ctx.resumeCount).toBeGreaterThanOrEqual(1);

      const oscBefore = ctx.oscillators.length;
      ctrl.setBgmMode('lounge');
      expect(ctrl.getBgmMode()).toBe('lounge');

      // Lookahead Scheduler が即座に最初のステップ群を予約発音する
      expect(ctx.oscillators.length).toBeGreaterThan(oscBefore);
      expect(ctx.shapers.length).toBeGreaterThan(0); // WaveShaper 歪みが適用されている

      // 時間を進めて次々とステップがスケジュールされることを確認
      const countAtStart = ctx.oscillators.length;
      ctx.currentTime = 0.25;
      vi.advanceTimersByTime(50);
      expect(ctx.oscillators.length).toBeGreaterThan(countAtStart);

      ctrl.setBgmMode('off');
    });

    it('switches cleanly across lounge, hype, shop (lowpass muffled), boss, and off', () => {
      const ctrl = createSoundController();
      ctrl.unlock();
      const ctx = MockAudioContext.instances[0];

      ctrl.setBgmMode('shop');
      expect(ctrl.getBgmMode()).toBe('shop');
      // BGM マスターローパスフィルター（ctx.filters[0]）が Shop 用の深めカットオフ(840Hz)へ遷移する
      const bgmFilter = ctx.filters[0];
      const lastShopCutoff = bgmFilter.frequency.value;
      expect(lastShopCutoff).toBeLessThanOrEqual(1000);

      ctrl.setBgmMode('boss');
      expect(ctrl.getBgmMode()).toBe('boss');
      expect(bgmFilter.frequency.value).toBeGreaterThan(15000);

      ctrl.setBgmMode('hype');
      expect(ctrl.getBgmMode()).toBe('hype');
      expect(bgmFilter.frequency.value).toBeGreaterThan(15000);

      // Mute 時はマスターゲインが 0 になりスケジューラタイマーが停止する
      ctrl.setMuted(true);
      const masterGain = ctx.gains[0];
      expect(masterGain.gain.value).toBe(0);

      const oscWhileMuted = ctx.oscillators.length;
      ctx.currentTime += 1.0;
      vi.advanceTimersByTime(200);
      expect(ctx.oscillators.length).toBe(oscWhileMuted);

      // Unmute で復帰する
      ctrl.setMuted(false);
      expect(masterGain.gain.value).toBeCloseTo(ctrl.getVolume());
      ctx.currentTime += 0.2;
      vi.advanceTimersByTime(50);
      expect(ctx.oscillators.length).toBeGreaterThan(oscWhileMuted);

      ctrl.setBgmMode('off');
    });

    it('boosts 32nd-note high-frequency dopamine arpeggios when comboIntensity increases', () => {
      const ctrlLow = createSoundController();
      ctrlLow.unlock();
      const ctxLow = MockAudioContext.instances[0];
      ctrlLow.setComboIntensity(0.0);
      ctrlLow.setBgmMode('lounge');
      const lowComboOscCount = ctxLow.oscillators.length;
      ctrlLow.setBgmMode('off');

      const ctrlHigh = createSoundController();
      ctrlHigh.unlock();
      const ctxHigh = MockAudioContext.instances[1];
      ctrlHigh.setComboIntensity(0.95);
      ctrlHigh.setBgmMode('lounge');
      const highComboOscCount = ctxHigh.oscillators.length;
      ctrlHigh.setBgmMode('off');

      // 高コンボ時は16分表＋32分裏＋クリスタル倍音レイヤーが追加発音される
      expect(highComboOscCount).toBeGreaterThan(lowComboOscCount);
    });

    it('defines valid 16-bar (256-step) patterns across all 4 BGM modes', () => {
      expect(TRACK_CONFIGS.lounge.bpm).toBe(130);
      expect(TRACK_CONFIGS.hype.bpm).toBe(134);
      expect(TRACK_CONFIGS.shop.bpm).toBe(118);
      expect(TRACK_CONFIGS.boss.bpm).toBe(140);

      for (const mode of ['lounge', 'hype', 'shop', 'boss'] as const) {
        let kickHits = 0;
        let offbeatBassHits = 0;
        for (let step = 0; step < 256; step++) {
          const plan = evaluateTrackStep(mode, step, 0.5);
          if (plan.kickVelocity > 0) kickHits++;
          if (step % 4 === 2 && plan.bass) offbeatBassHits++;
        }
        // 全モードで4つ打ちキックとウラ拍ベース（「ズン・ドコ」）がしっかり刻まれている
        expect(kickHits).toBeGreaterThanOrEqual(64);
        expect(offbeatBassHits).toBeGreaterThanOrEqual(48);
      }
    });
  });

  describe('3. Dopamine SFX Synthesis (Pitch-Climbing Coins, Dice Slam, ATM Stamp, Jackpot)', () => {
    beforeEach(() => {
      globalScope.AudioContext = MockAudioContext;
    });

    it('raises coin chime pitch progressively as comboStep increases', () => {
      const ctrl = createSoundController();
      ctrl.unlock();
      const ctx = MockAudioContext.instances[0];

      const getFirstCoinFreq = (comboStep: number): number => {
        const startIdx = ctx.oscillators.length;
        ctrl.playEventSfx(
          {
            type: 'COINS_CHANGED',
            delta: 10,
            newTotal: 100,
            source: SYSTEM_SOURCE,
          },
          comboStep
        );
        const created = ctx.oscillators.slice(startIdx);
        expect(created.length).toBeGreaterThanOrEqual(3);
        return created[0].frequency.value;
      };

      const freqStep0 = getFirstCoinFreq(0);
      const freqStep2 = getFirstCoinFreq(2);
      const freqStep5 = getFirstCoinFreq(5);
      const freqStep9 = getFirstCoinFreq(9);

      expect(freqStep2).toBeGreaterThan(freqStep0);
      expect(freqStep5).toBeGreaterThan(freqStep2);
      expect(freqStep9).toBeGreaterThan(freqStep5);
    });

    it('adds slot-reach sparkle chords when DICE_ROLLED includes combos', () => {
      const ctrl = createSoundController();
      ctrl.unlock();
      const ctx = MockAudioContext.instances[0];

      const baseStart = ctx.oscillators.length;
      ctrl.playEventSfx({
        type: 'DICE_ROLLED',
        roll: {
          individualRolls: [],
          rawTotalSteps: 5,
          finalTotalSteps: 5,
          combos: [],
          direction: 1,
        },
      });
      const plainOscCount = ctx.oscillators.length - baseStart;

      const comboStart = ctx.oscillators.length;
      ctrl.playEventSfx({
        type: 'DICE_ROLLED',
        roll: {
          individualRolls: [],
          rawTotalSteps: 7,
          finalTotalSteps: 7,
          combos: ['pair', 'lucky_seven'],
          direction: 1,
        },
      });
      const comboOscCount = ctx.oscillators.length - comboStart;

      expect(comboOscCount).toBeGreaterThan(plainOscCount + 3);
    });

    it('synthesizes every PresentationEvent and UiClick variant without errors', () => {
      const ctrl = createSoundController();
      ctrl.unlock();
      const ctx = MockAudioContext.instances[0];

      for (const ev of ALL_PRESENTATION_EVENTS) {
        const beforeOsc = ctx.oscillators.length;
        const beforeNoise = ctx.bufferSources.length;
        ctrl.playEventSfx(ev, 1);
        if (ev.type === 'PHASE_CHANGED' && ev.to === 'PRE_ROLL') {
          continue;
        }
        expect(ctx.oscillators.length + ctx.bufferSources.length).toBeGreaterThan(
          beforeOsc + beforeNoise
        );
      }

      for (const kind of ['click', 'buy', 'error', 'cashout', 'start'] as const) {
        const before = ctx.oscillators.length;
        ctrl.playUiClick(kind);
        expect(ctx.oscillators.length).toBeGreaterThan(before);
      }
    });
  });
});
