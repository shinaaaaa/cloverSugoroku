/**
 * @file src/audio/sfxSynthesizer.ts
 * @description
 * 『CloverSugoroku』の全 PresentationEvent および UI 操作に対応するプロシージャル効果音（SE）シンセサイザー。
 * 外部音声ファイルを一切使わず、16bit チップチューン波形・FM変調・物理モデル風ノイズ合成で
 * コイン連鎖のピッチ上昇、ダイス叩きつけ、ATMガシャン音、スロット・ジャックポットファンファーレを生成する。
 */

import type { PresentationEvent, RollComboType } from '../types/game';
import {
  clamp,
  getSynthResources,
  midiToFreq,
  type PulseDuty,
} from './synthPrimitives';

export type UiClickKind = 'click' | 'buy' | 'error' | 'cashout' | 'start';

/** コンボ連鎖で気持ちよく駆け上がるメジャー・ペンタトニック＋オクターブ音階オフセット */
const COMBO_PITCH_OFFSETS: readonly number[] = [
  0, 2, 4, 7, 9,
  12, 14, 16, 19, 21,
  24, 26, 28, 31, 33, 36,
];

/** 単発チップトーン（パルス波／三角波／サイン波／ノコギリ波）を簡潔に予約発音するヘルパー */
function playTone(
  ctx: BaseAudioContext,
  dest: AudioNode,
  time: number,
  duration: number,
  freqStart: number,
  options: {
    readonly freqEnd?: number;
    readonly wave?: OscillatorType | PulseDuty;
    readonly gain?: number;
    readonly attack?: number;
  } = {}
): void {
  const res = getSynthResources(ctx);
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();

  const wave = options.wave ?? '25';
  if (wave === '12.5' || wave === '25' || wave === '50') {
    osc.setPeriodicWave(res.pulseWaves[wave]);
  } else {
    osc.type = wave;
  }

  const safeStart = Math.max(20, freqStart);
  const stopTime = time + Math.max(0.015, duration);
  osc.frequency.setValueAtTime(safeStart, time);
  if (options.freqEnd !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, options.freqEnd), stopTime);
  }

  const peak = clamp(options.gain ?? 0.25, 0.001, 1.0, 0.25);
  const attack = Math.min(duration * 0.4, options.attack ?? 0.003);

  amp.gain.setValueAtTime(0.0001, time);
  amp.gain.linearRampToValueAtTime(peak, time + attack);
  amp.gain.exponentialRampToValueAtTime(0.0001, stopTime);

  osc.connect(amp);
  amp.connect(dest);

  osc.start(time);
  osc.stop(stopTime + 0.008);
}

/** フィルタ付きノイズバースト（ダイス衝突音、ガシャン金属音、破壊音など）を予約発音するヘルパー */
function playNoiseBurst(
  ctx: BaseAudioContext,
  dest: AudioNode,
  time: number,
  duration: number,
  options: {
    readonly metallic?: boolean;
    readonly filterType?: BiquadFilterType;
    readonly freqStart?: number;
    readonly freqEnd?: number;
    readonly q?: number;
    readonly gain?: number;
    readonly distort?: boolean;
  } = {}
): void {
  const res = getSynthResources(ctx);
  const src = ctx.createBufferSource();
  src.buffer = options.metallic ? res.metallicNoiseBuffer : res.whiteNoiseBuffer;

  const filter = ctx.createBiquadFilter();
  filter.type = options.filterType ?? 'bandpass';
  const fStart = options.freqStart ?? 1800;
  const stopTime = time + Math.max(0.012, duration);
  filter.frequency.setValueAtTime(fStart, time);
  if (options.freqEnd !== undefined) {
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, options.freqEnd), stopTime);
  }
  filter.Q.setValueAtTime(options.q ?? 1.8, time);

  const amp = ctx.createGain();
  const peak = clamp(options.gain ?? 0.3, 0.001, 1.0, 0.3);
  amp.gain.setValueAtTime(0.0001, time);
  amp.gain.linearRampToValueAtTime(peak, time + 0.002);
  amp.gain.exponentialRampToValueAtTime(0.0001, stopTime);

  src.connect(filter);
  if (options.distort) {
    const shaper = ctx.createWaveShaper();
    shaper.curve = res.industrialGritCurve;
    filter.connect(shaper);
    shaper.connect(amp);
  } else {
    filter.connect(amp);
  }
  amp.connect(dest);

  src.start(time, 0, duration + 0.015);
}

/** 重厚なインダストリアルATM「ガシャン！！」機械スタンプ音 */
function playMechanicalVaultStamp(ctx: BaseAudioContext, dest: AudioNode, time: number): void {
  // 1. 重い鉄塊の低音インパクト
  playTone(ctx, dest, time, 0.22, 155, {
    freqEnd: 36,
    wave: 'triangle',
    gain: 0.55,
  });
  // 2. ガシャン！という金属クランチノイズ
  playNoiseBurst(ctx, dest, time, 0.16, {
    metallic: false,
    filterType: 'bandpass',
    freqStart: 2400,
    freqEnd: 680,
    q: 2.2,
    gain: 0.48,
    distort: true,
  });
  // 3. ラッチが噛み合う金属高域クラック（35ms後）
  playNoiseBurst(ctx, dest, time + 0.038, 0.09, {
    metallic: true,
    filterType: 'highpass',
    freqStart: 4200,
    q: 3.0,
    gain: 0.32,
  });
  playTone(ctx, dest, time + 0.038, 0.08, 1320, {
    freqEnd: 660,
    wave: '12.5',
    gain: 0.22,
  });
}

/** レジスター「チャリーン！！」金属ベル音 */
function playCashRegisterBell(ctx: BaseAudioContext, dest: AudioNode, time: number): void {
  // 非整数倍音の2重ベルでリアル＆爽快なレジスターベルを合成
  playTone(ctx, dest, time, 0.42, 2349.3, { wave: 'sine', gain: 0.28 }); // D7
  playTone(ctx, dest, time, 0.34, 4978.0, { wave: 'triangle', gain: 0.18 }); // D#8 overtone
  playTone(ctx, dest, time + 0.045, 0.48, 3136.0, { wave: 'sine', gain: 0.26 }); // G7
}

export class SfxSynthesizer {
  /** 同一ミリ秒に大量連鎖した際、位相干渉を防いで粒立ちを良くする微小オフセット管理 */
  private lastScheduledTime = 0;

  private computeStaggeredStart(ctx: BaseAudioContext, minGapSec = 0.012): number {
    const now = ctx.currentTime + 0.002;
    if (now >= this.lastScheduledTime + minGapSec) {
      this.lastScheduledTime = now;
      return now;
    }
    const staggered = Math.min(now + 0.08, this.lastScheduledTime + minGapSec);
    this.lastScheduledTime = staggered;
    return staggered;
  }

  /** PresentationEvent に応じたドーパミン効果音を合成・再生する */
  public playEvent(
    ctx: BaseAudioContext,
    dest: AudioNode,
    event: PresentationEvent,
    comboStep = 0
  ): void {
    const safeCombo = Math.max(0, Math.floor(Number.isFinite(comboStep) ? comboStep : 0));

    switch (event.type) {
      case 'COINS_CHANGED': {
        this.playCoinsChanged(ctx, dest, event.delta, event.appliedMultiplier, safeCombo);
        break;
      }
      case 'MULTIPLIER_CHANGED': {
        this.playMultiplierChanged(
          ctx,
          dest,
          event.previousValue,
          event.newValue,
          event.scope,
          safeCombo
        );
        break;
      }
      case 'DICE_ROLLED': {
        this.playDiceRolled(
          ctx,
          dest,
          event.roll.individualRolls.length,
          event.roll.finalTotalSteps,
          event.roll.combos
        );
        break;
      }
      case 'DICE_REROLLED': {
        const t = this.computeStaggeredStart(ctx, 0.015);
        // シュッ！（スナップ）→ カッ！（ダイス再着地）
        playTone(ctx, dest, t, 0.055, 420, { freqEnd: 1120, wave: '25', gain: 0.22 });
        playNoiseBurst(ctx, dest, t + 0.05, 0.045, {
          filterType: 'bandpass',
          freqStart: 2800,
          q: 2.5,
          gain: 0.34,
        });
        playTone(ctx, dest, t + 0.05, 0.06, 260, { freqEnd: 95, wave: 'triangle', gain: 0.3 });
        break;
      }
      case 'STEPS_MODIFIED': {
        const t = this.computeStaggeredStart(ctx, 0.01);
        const up = event.toSteps >= event.fromSteps;
        playTone(ctx, dest, t, 0.11, up ? 360 : 680, {
          freqEnd: up ? 880 : 280,
          wave: '25',
          gain: 0.22,
        });
        break;
      }
      case 'PLAYER_STEPPED': {
        // コマが1マス進む軽快な16bitホップ音（歩数進行につれてほんのりピッチ上昇）
        const t = ctx.currentTime + 0.002;
        const progress =
          event.totalSteps > 1 ? (event.stepNumber - 1) / (event.totalSteps - 1) : 0;
        const baseFreq = 290 + clamp(progress, 0, 1, 0) * 160;
        playTone(ctx, dest, t, 0.052, baseFreq, {
          freqEnd: baseFreq * 1.65,
          wave: 'triangle',
          gain: 0.24,
        });
        playTone(ctx, dest, t, 0.036, baseFreq * 2, {
          freqEnd: baseFreq * 2.5,
          wave: '25',
          gain: 0.11,
        });
        break;
      }
      case 'PLAYER_WARPED': {
        // キュイーーーン・シュパッ！空間ワープスイープ
        const t = this.computeStaggeredStart(ctx, 0.02);
        playTone(ctx, dest, t, 0.24, 220, { freqEnd: 1760, wave: '12.5', gain: 0.24 });
        playTone(ctx, dest, t + 0.02, 0.24, 330, { freqEnd: 2640, wave: 'triangle', gain: 0.2 });
        playNoiseBurst(ctx, dest, t + 0.14, 0.12, {
          metallic: true,
          filterType: 'highpass',
          freqStart: 5000,
          gain: 0.18,
        });
        break;
      }
      case 'TILE_TRIGGERED': {
        const t = this.computeStaggeredStart(ctx, 0.014);
        const pitchLift = Math.min(14, safeCombo * 2);
        if (event.reason === 'retrigger') {
          // リトリガー連鎖時は鋭く跳ねる2連チップピン！
          const f = midiToFreq(79 + pitchLift);
          playTone(ctx, dest, t, 0.045, f, { wave: '12.5', gain: 0.22 });
          playTone(ctx, dest, t + 0.038, 0.08, f * 1.5, { wave: '25', gain: 0.25 });
        } else if (event.reason === 'pass') {
          const f = midiToFreq(74 + pitchLift);
          playTone(ctx, dest, t, 0.065, f, { freqEnd: f * 1.25, wave: '25', gain: 0.19 });
        } else {
          // 停止発動・隣接発動
          const f = midiToFreq(72 + pitchLift);
          playTone(ctx, dest, t, 0.09, f, { freqEnd: f * 1.33, wave: '50', gain: 0.24 });
        }
        break;
      }
      case 'RELIC_TRIGGERED': {
        this.playRelicTriggered(ctx, dest, event.slotIndex, safeCombo);
        break;
      }
      case 'LAP_COMPLETED': {
        this.playLapCompleted(ctx, dest, event.exactStopOnStart);
        break;
      }
      case 'TICKETS_CHANGED': {
        const t = this.computeStaggeredStart(ctx, 0.015);
        if (event.delta > 0) {
          // クローバーチケット獲得：キラめくエメラルド4音アルペジオ
          const notes = [79, 83, 86, 91]; // G5 - B5 - D6 - G6
          notes.forEach((midi, idx) => {
            playTone(ctx, dest, t + idx * 0.035, 0.14, midiToFreq(midi), {
              wave: idx % 2 === 0 ? '25' : 'triangle',
              gain: 0.22,
            });
          });
        } else if (event.delta < 0) {
          // チケット消費：小気味よいチケット刻印音
          playNoiseBurst(ctx, dest, t, 0.05, {
            filterType: 'bandpass',
            freqStart: 3200,
            gain: 0.22,
          });
          playTone(ctx, dest, t + 0.02, 0.07, 620, { freqEnd: 410, wave: '25', gain: 0.18 });
        }
        break;
      }
      case 'ROLLS_REMAINING_CHANGED': {
        if (event.delta > 0) {
          const t = this.computeStaggeredStart(ctx, 0.015);
          // 1UP風ボーナスロール獲得チャイム
          const notes = [76, 79, 88, 84, 86, 91];
          notes.forEach((midi, idx) => {
            playTone(ctx, dest, t + idx * 0.04, 0.08, midiToFreq(midi), {
              wave: '25',
              gain: 0.2,
            });
          });
        }
        break;
      }
      case 'EARLY_CASHOUT_EXECUTED': {
        const t = this.computeStaggeredStart(ctx, 0.02);
        // ガシャン！！重厚ATMスタンプ ＋ チケット連続排出音
        playMechanicalVaultStamp(ctx, dest, t);
        const ticketBeeps = clamp(event.ticketsAwarded, 1, 6, 2);
        for (let i = 0; i < ticketBeeps; i++) {
          const beepTime = t + 0.13 + i * 0.048;
          playTone(ctx, dest, beepTime, 0.09, midiToFreq(79 + i * 2), {
            wave: '12.5',
            gain: 0.24,
          });
        }
        break;
      }
      case 'QUOTA_SETTLED': {
        this.playQuotaSettled(ctx, dest, event.settlement.cleared);
        break;
      }
      case 'TILE_MUTATED': {
        const t = this.computeStaggeredStart(ctx, 0.015);
        if (event.mutation === 'destroyed') {
          playNoiseBurst(ctx, dest, t, 0.2, {
            filterType: 'lowpass',
            freqStart: 1800,
            freqEnd: 180,
            gain: 0.42,
            distort: true,
          });
        } else {
          // カンッ！＋キラリ（鍛冶・タイル強化音）
          playTone(ctx, dest, t, 0.09, 1480, { freqEnd: 1460, wave: 'triangle', gain: 0.28 });
          playTone(ctx, dest, t + 0.045, 0.16, 1975, { wave: '12.5', gain: 0.22 });
        }
        break;
      }
      case 'ITEM_DESTROYED': {
        const t = this.computeStaggeredStart(ctx, 0.015);
        playNoiseBurst(ctx, dest, t, 0.18, {
          metallic: true,
          filterType: 'bandpass',
          freqStart: 3600,
          freqEnd: 420,
          gain: 0.36,
          distort: true,
        });
        playTone(ctx, dest, t, 0.18, 220, { freqEnd: 52, wave: 'sawtooth', gain: 0.32 });
        break;
      }
      case 'CALLOUT_MESSAGE': {
        this.playCallout(ctx, dest, event.tone);
        break;
      }
      case 'PHASE_CHANGED': {
        if (event.to === 'RUN_VICTORY') {
          this.playJackpotFanfare(ctx, dest);
        } else if (event.to === 'GAME_OVER') {
          this.playPowerDownDefeat(ctx, dest, ctx.currentTime + 0.01);
        } else if (event.to === 'ROUND_START') {
          const t = ctx.currentTime + 0.005;
          playTone(ctx, dest, t, 0.12, 587.3, { wave: '25', gain: 0.2 });
          playTone(ctx, dest, t + 0.07, 0.22, 880, { wave: '25', gain: 0.24 });
        }
        break;
      }
    }
  }

  /** UIボタン・ショップ・精算クリック音を合成・再生する */
  public playUiClick(
    ctx: BaseAudioContext,
    dest: AudioNode,
    kind: UiClickKind = 'click'
  ): void {
    const t = ctx.currentTime + 0.002;

    switch (kind) {
      case 'click': {
        // 小気味よい16bitメカニカルカーソルティック
        playTone(ctx, dest, t, 0.028, 980, { freqEnd: 1420, wave: '25', gain: 0.18 });
        playNoiseBurst(ctx, dest, t, 0.014, {
          filterType: 'highpass',
          freqStart: 6000,
          gain: 0.12,
        });
        break;
      }
      case 'buy': {
        // ショップ購入：チャリン！レジベル＋コイン輝き
        playCashRegisterBell(ctx, dest, t);
        playTone(ctx, dest, t + 0.02, 0.1, midiToFreq(84), { wave: '25', gain: 0.2 });
        playTone(ctx, dest, t + 0.065, 0.16, midiToFreq(91), { wave: '25', gain: 0.22 });
        break;
      }
      case 'error': {
        // 購入不可／操作拒否：ブブッ！重低音チップブザー
        playTone(ctx, dest, t, 0.075, 165, { freqEnd: 145, wave: 'sawtooth', gain: 0.28 });
        playTone(ctx, dest, t + 0.09, 0.11, 130, { freqEnd: 108, wave: 'sawtooth', gain: 0.3 });
        break;
      }
      case 'cashout': {
        // レバーガチャン＋キャッシュベル
        playMechanicalVaultStamp(ctx, dest, t);
        playCashRegisterBell(ctx, dest, t + 0.09);
        break;
      }
      case 'start': {
        // アーケード筐体 INSERT COIN / RUN START ファンファーレ！
        const notes = [65, 69, 72, 77, 81, 89]; // F4 - A4 - C5 - F5 - A5 - F6
        notes.forEach((midi, idx) => {
          playTone(ctx, dest, t + idx * 0.042, 0.18, midiToFreq(midi), {
            wave: idx >= 4 ? '12.5' : '25',
            gain: 0.25,
          });
        });
        break;
      }
    }
  }

  /**
   * COINS_CHANGED:
   * - delta > 0: comboStep に応じてペンタトニックスケールでグングン上昇する極上16bitコインチャイム！
   * - delta < 0: 重く鈍いインダストリアル・ダメージバス音。
   */
  private playCoinsChanged(
    ctx: BaseAudioContext,
    dest: AudioNode,
    delta: number,
    appliedMultiplier: number | undefined,
    comboStep: number
  ): void {
    if (delta === 0) return;
    const t = this.computeStaggeredStart(ctx, 0.016);

    if (delta < 0) {
      // 重く鈍いダメージバス衝撃音（歪みローエンド＋ノイズ）
      const res = getSynthResources(ctx);
      const osc = ctx.createOscillator();
      const shaper = ctx.createWaveShaper();
      const gain = ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(138, t);
      osc.frequency.exponentialRampToValueAtTime(36, t + 0.24);

      shaper.curve = res.industrialGritCurve;
      gain.gain.setValueAtTime(0.42, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);

      osc.connect(shaper);
      shaper.connect(gain);
      gain.connect(dest);
      osc.start(t);
      osc.stop(t + 0.26);

      playNoiseBurst(ctx, dest, t, 0.14, {
        filterType: 'lowpass',
        freqStart: 720,
        freqEnd: 140,
        gain: 0.34,
        distort: true,
      });
      return;
    }

    // --- delta > 0: 脳汁16bitコインチャイム！ ---
    // ペンタトニック階段＋高コンボ時のさらなる半音エクスタシー上昇（耳に痛くならない上限 MIDI 105 保護付き）
    const scaleOffset =
      comboStep < COMBO_PITCH_OFFSETS.length
        ? COMBO_PITCH_OFFSETS[comboStep]
        : COMBO_PITCH_OFFSETS[COMBO_PITCH_OFFSETS.length - 1] +
          Math.min(6, comboStep - COMBO_PITCH_OFFSETS.length + 1);

    const graceMidi = Math.min(100, 76 + scaleOffset); // E5 起点でグングン上昇
    const mainMidi = Math.min(105, graceMidi + 5);      // 完全4度上のキラメキ解決音 (A5〜)

    const graceFreq = midiToFreq(graceMidi);
    const mainFreq = midiToFreq(mainMidi);

    // 1音目（装飾音：38ms）→ 2音目（伸びやかなクリスタルパルス音）
    playTone(ctx, dest, t, 0.045, graceFreq, { wave: '25', gain: 0.26 });
    playTone(ctx, dest, t + 0.038, 0.22, mainFreq, { wave: '25', gain: 0.3 });
    // 三角波の倍音ボディを重ねて16bitアーケード筐体の太い鳴りにする
    playTone(ctx, dest, t + 0.038, 0.24, mainFreq * 0.5, { wave: 'triangle', gain: 0.18 });

    // 高コンボ中または大量コイン／高倍率時は3音目のキラキラ高次倍音スパークルを追加！
    if (comboStep >= 3 || delta >= 25 || (appliedMultiplier ?? 1) >= 2.0) {
      const sparkleMidi = Math.min(108, mainMidi + 4);
      playTone(ctx, dest, t + 0.076, 0.18, midiToFreq(sparkleMidi), {
        wave: '12.5',
        gain: 0.2,
      });
    }
  }

  /** MULTIPLIER_CHANGED: ギュイーン！と駆け上がるFMシンセ・パワーアップ音 */
  private playMultiplierChanged(
    ctx: BaseAudioContext,
    dest: AudioNode,
    previousValue: number,
    newValue: number,
    scope: 'turn' | 'round',
    comboStep: number
  ): void {
    const t = this.computeStaggeredStart(ctx, 0.015);
    if (newValue <= previousValue) {
      // ターン終了リセット時は邪魔にならない極小ダウンブリップ
      playTone(ctx, dest, t, 0.06, 440, { freqEnd: 260, wave: 'triangle', gain: 0.09 });
      return;
    }

    // ギュイーン！！FMキャリア＋モジュレータ上昇スイープ
    const multLevelBoost = Math.min(12, Math.floor((newValue - 1) * 2) + comboStep);
    const startFreq = midiToFreq(60 + multLevelBoost);
    const endFreq = midiToFreq(76 + multLevelBoost + (scope === 'round' ? 5 : 0));
    const dur = scope === 'round' ? 0.3 : 0.22;

    const carrier = ctx.createOscillator();
    const mod = ctx.createOscillator();
    const modGain = ctx.createGain();
    const amp = ctx.createGain();

    carrier.type = 'sawtooth';
    carrier.frequency.setValueAtTime(startFreq, t);
    carrier.frequency.exponentialRampToValueAtTime(endFreq, t + dur);

    mod.type = 'sine';
    mod.frequency.setValueAtTime(startFreq * 1.5, t);
    mod.frequency.exponentialRampToValueAtTime(endFreq * 2.0, t + dur);

    modGain.gain.setValueAtTime(startFreq * 1.8, t);
    modGain.gain.exponentialRampToValueAtTime(endFreq * 0.4, t + dur);

    amp.gain.setValueAtTime(0.0001, t);
    amp.gain.linearRampToValueAtTime(0.28, t + 0.015);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.02);

    mod.connect(modGain);
    modGain.connect(carrier.frequency);
    carrier.connect(amp);
    amp.connect(dest);

    mod.start(t);
    carrier.start(t);
    mod.stop(t + dur + 0.03);
    carrier.stop(t + dur + 0.03);

    // スイープ頂点でピキーン！と光るロックオンベル
    playTone(ctx, dest, t + dur * 0.78, 0.16, endFreq * 2, {
      wave: '12.5',
      gain: 0.22,
    });
  }

  /** DICE_ROLLED: カラカラッ→ダンッ！物理アタック音 ＋ 役成立時スロットリーチ和音 */
  private playDiceRolled(
    ctx: BaseAudioContext,
    dest: AudioNode,
    diceCount: number,
    totalSteps: number,
    combos: readonly RollComboType[]
  ): void {
    const t = this.computeStaggeredStart(ctx, 0.02);
    const bounceCount = Math.min(5, 2 + Math.max(1, diceCount));

    // 1. カラカラッ！（テーブル上で跳ねる硬質アクリル・クラック連打）
    for (let i = 0; i < bounceCount; i++) {
      const bt = t + i * 0.028;
      const clickFreq = 1900 + ((i * 370 + totalSteps * 80) % 1400);
      playNoiseBurst(ctx, dest, bt, 0.024, {
        filterType: 'bandpass',
        freqStart: clickFreq,
        q: 3.5,
        gain: 0.24,
      });
      playTone(ctx, dest, bt, 0.022, 480 + i * 90, {
        freqEnd: 210,
        wave: 'triangle',
        gain: 0.18,
      });
    }

    // 2. ダンッ！！（出目確定のテーブル叩きつけ重低音）
    const slamTime = t + bounceCount * 0.028 + 0.012;
    playTone(ctx, dest, slamTime, 0.15, 168, {
      freqEnd: 46,
      wave: 'triangle',
      gain: 0.5,
    });
    playNoiseBurst(ctx, dest, slamTime, 0.075, {
      filterType: 'bandpass',
      freqStart: 1450,
      freqEnd: 480,
      q: 1.6,
      gain: 0.38,
      distort: true,
    });

    // 3. 役（ゾロ目・ラッキー7・ストレート等）成立時はスロットリーチ風キラメキ和音！
    if (combos.length > 0) {
      const chordTime = slamTime + 0.05;
      const isHighCombo = combos.some(
        (c) => c === 'triple' || c === 'lucky_seven' || c === 'straight'
      );
      const chordMidi = isHighCombo
        ? [77, 81, 84, 88, 91, 96] // FMaj9#11 キラメキスロット和音！
        : combos.includes('snake_eyes')
          ? [77, 80, 84, 88, 92]   // Fm(Maj9) 妖しいピンゾロ和音
          : [77, 81, 84, 89];      // F Major スロットチャイム

      chordMidi.forEach((midi, idx) => {
        playTone(ctx, dest, chordTime + idx * 0.026, 0.26, midiToFreq(midi), {
          wave: idx % 2 === 0 ? '12.5' : '25',
          gain: 0.22,
        });
      });
    }
  }

  /** RELIC_TRIGGERED: レリックがピコンッ！と跳ねる高域FMチップベル音（左→右スロット順で音階上昇） */
  private playRelicTriggered(
    ctx: BaseAudioContext,
    dest: AudioNode,
    slotIndex: number,
    comboStep: number
  ): void {
    const t = this.computeStaggeredStart(ctx, 0.015);
    const semiOffset = Math.min(24, Math.max(0, slotIndex) * 2 + comboStep * 2);
    const baseMidi = Math.min(102, 79 + semiOffset); // G5〜
    const baseFreq = midiToFreq(baseMidi);

    // ピコンッ！（短3度下からの瞬間跳躍＋12.5%パルスベル）
    playTone(ctx, dest, t, 0.032, baseFreq * 0.84, {
      freqEnd: baseFreq,
      wave: '12.5',
      gain: 0.24,
    });
    playTone(ctx, dest, t + 0.026, 0.14, baseFreq * 1.25, {
      wave: '12.5',
      gain: 0.26,
    });
    playTone(ctx, dest, t + 0.026, 0.16, baseFreq * 2.5, {
      wave: 'sine',
      gain: 0.12,
    });
  }

  /** LAP_COMPLETED: PAYDAYゲート通過の豪華アルペジオファンファーレ！ */
  private playLapCompleted(
    ctx: BaseAudioContext,
    dest: AudioNode,
    exactStopOnStart: boolean
  ): void {
    const t = this.computeStaggeredStart(ctx, 0.02);
    const fanfareNotes = exactStopOnStart
      ? [77, 81, 84, 88, 89, 93, 96, 101] // ぴったり停止2倍PAYDAYは超豪華8音ファンファーレ！
      : [77, 81, 84, 89, 93, 96];         // 通過PAYDAY 6音ファンファーレ

    fanfareNotes.forEach((midi, idx) => {
      const noteTime = t + idx * 0.042;
      const isLast = idx === fanfareNotes.length - 1;
      const dur = isLast ? 0.36 : 0.14;
      playTone(ctx, dest, noteTime, dur, midiToFreq(midi), {
        wave: '25',
        gain: isLast ? 0.3 : 0.24,
      });
      playTone(ctx, dest, noteTime, dur, midiToFreq(midi - 12), {
        wave: 'triangle',
        gain: 0.16,
      });
    });
  }

  /** QUOTA_SETTLED: ガシャン！！ATM徴収スタンプ ＋ クリア時レジ＆ファンファーレ／失敗時ダーク電源落ち */
  private playQuotaSettled(
    ctx: BaseAudioContext,
    dest: AudioNode,
    cleared: boolean
  ): void {
    const t = this.computeStaggeredStart(ctx, 0.02);
    playMechanicalVaultStamp(ctx, dest, t);

    if (cleared) {
      // クリア：爽快なレジスター「チャリーン！」＋ 勝利コードファンファーレ
      playCashRegisterBell(ctx, dest, t + 0.14);
      const victoryNotes = [72, 77, 81, 84, 89, 93]; // C5 - F5 - A5 - C6 - F6 - A6
      victoryNotes.forEach((midi, idx) => {
        const nt = t + 0.2 + idx * 0.048;
        const isLast = idx === victoryNotes.length - 1;
        playTone(ctx, dest, nt, isLast ? 0.42 : 0.16, midiToFreq(midi), {
          wave: idx % 2 === 0 ? '25' : '12.5',
          gain: 0.26,
        });
      });
    } else {
      // ノルマ未達：ダークな電源落ちダウンピッチ音
      this.playPowerDownDefeat(ctx, dest, t + 0.16);
    }
  }

  /** ノルマ未達／ゲームオーバー時の『Buckshot Roulette』風ダーク電源落ち音 */
  private playPowerDownDefeat(ctx: BaseAudioContext, dest: AudioNode, startTime: number): void {
    const res = getSynthResources(ctx);
    const osc = ctx.createOscillator();
    const sub = ctx.createOscillator();
    const shaper = ctx.createWaveShaper();
    const amp = ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(185, startTime);
    osc.frequency.exponentialRampToValueAtTime(28, startTime + 0.65);

    sub.type = 'square';
    sub.frequency.setValueAtTime(92.5, startTime);
    sub.frequency.exponentialRampToValueAtTime(22, startTime + 0.65);

    shaper.curve = res.industrialGritCurve;

    amp.gain.setValueAtTime(0.38, startTime);
    amp.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.68);

    osc.connect(shaper);
    sub.connect(shaper);
    shaper.connect(amp);
    amp.connect(dest);

    osc.start(startTime);
    sub.start(startTime);
    osc.stop(startTime + 0.7);
    sub.stop(startTime + 0.7);
  }

  /** CALLOUT_MESSAGE 演出トーン別のジングル */
  private playCallout(
    ctx: BaseAudioContext,
    dest: AudioNode,
    tone: 'neutral' | 'positive' | 'jackpot' | 'warning' | 'danger'
  ): void {
    if (tone === 'jackpot') {
      this.playJackpotFanfare(ctx, dest);
      return;
    }

    const t = this.computeStaggeredStart(ctx, 0.015);
    if (tone === 'positive') {
      playTone(ctx, dest, t, 0.09, midiToFreq(77), { wave: '25', gain: 0.22 });
      playTone(ctx, dest, t + 0.055, 0.18, midiToFreq(84), { wave: '25', gain: 0.25 });
    } else if (tone === 'warning') {
      playTone(ctx, dest, t, 0.08, 440, { wave: '12.5', gain: 0.22 });
      playTone(ctx, dest, t + 0.09, 0.1, 415.3, { wave: '12.5', gain: 0.22 });
    } else if (tone === 'danger') {
      playTone(ctx, dest, t, 0.18, 196, { freqEnd: 98, wave: 'sawtooth', gain: 0.32 });
      playNoiseBurst(ctx, dest, t, 0.12, {
        filterType: 'lowpass',
        freqStart: 900,
        gain: 0.26,
        distort: true,
      });
    } else {
      playTone(ctx, dest, t, 0.045, 740, { wave: 'triangle', gain: 0.15 });
    }
  }

  /** 脳汁スロット・ジャックポット大ファンファーレ！！ */
  private playJackpotFanfare(ctx: BaseAudioContext, dest: AudioNode): void {
    const t = this.computeStaggeredStart(ctx, 0.02);

    // 1. レジスターベル一閃
    playCashRegisterBell(ctx, dest, t);

    // 2. スロット筐体32分音符カスケード・ブラスファンファーレ (F Lydian 輝きスケール！)
    const run = [
      77, 81, 84, 88, 89, 93, 96, 100,
      89, 93, 96, 101,
    ];
    run.forEach((midi, idx) => {
      const nt = t + 0.04 + idx * 0.042;
      const isFinale = idx === run.length - 1;
      const dur = isFinale ? 0.55 : 0.13;
      playTone(ctx, dest, nt, dur, midiToFreq(midi), {
        wave: idx % 2 === 0 ? '25' : '12.5',
        gain: isFinale ? 0.34 : 0.25,
      });
      if (idx >= 8) {
        // クライマックスは3度下のハモリパートを重ねて王道アーケード大当たり感を爆発させる！
        playTone(ctx, dest, nt, dur, midiToFreq(midi - 4), {
          wave: '25',
          gain: 0.2,
        });
      }
    });
  }
}
