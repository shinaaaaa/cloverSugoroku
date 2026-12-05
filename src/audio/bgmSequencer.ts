/**
 * @file src/audio/bgmSequencer.ts
 * @description
 * Web Audio API 定石の Lookahead Scheduler（先読みスケジューラ）による高精度 BGM シーケンサー。
 * - `setInterval` (25ms) はあくまでスケジュール窓の監視のみに使用し、実際の発音時刻はすべて
 *   `audioCtx.currentTime` のサンプル精度タイムスタンプで予約するため、リズムのヨレが一切発生しない。
 * - バックグラウンドタブ復帰時のバースト発音防止ガード搭載。
 * - モード切替時のスムーズなローパスフィルター・モーフィング（Shop の壁越し重低音演出など）と
 *   `comboIntensity` によるリアルタイム32分アルペジオ増強を統合制御。
 */

import {
  evaluateTrackStep,
  TRACK_CONFIGS,
  type ActiveBgmMode,
} from './bgmPatterns';
import {
  clamp,
  triggerChipChordStab,
  triggerChipLead,
  triggerClubSnareClap,
  triggerDopamineArpNote,
  triggerFunkSlapBass,
  triggerHiHat,
  triggerIndustrialKick,
} from './synthPrimitives';

const LOOKAHEAD_INTERVAL_MS = 25;
const SCHEDULE_AHEAD_SEC = 0.12;

export class BgmSequencer {
  private ctx: AudioContext | null = null;
  private bgmOutGain: GainNode | null = null;
  private bgmFilter: BiquadFilterNode | null = null;
  private drumBus: GainNode | null = null;
  private duckingBus: GainNode | null = null;

  private mode: 'off' | ActiveBgmMode = 'off';
  private comboIntensity = 0;

  private currentStep = 0;
  private nextNoteTime = 0;
  private timerId: ReturnType<typeof setInterval> | null = null;

  /** AudioContext とマスターBGM出力先ノードをバインドする */
  public attachContext(ctx: AudioContext, destination: AudioNode): void {
    if (this.ctx === ctx && this.bgmOutGain) {
      return;
    }

    this.stopTimer();
    this.ctx = ctx;

    const bgmOutGain = ctx.createGain();
    bgmOutGain.gain.setValueAtTime(0.88, ctx.currentTime);

    const bgmFilter = ctx.createBiquadFilter();
    bgmFilter.type = 'lowpass';
    bgmFilter.frequency.setValueAtTime(17500, ctx.currentTime);
    bgmFilter.Q.setValueAtTime(0.8, ctx.currentTime);

    const drumBus = ctx.createGain();
    drumBus.gain.setValueAtTime(1.0, ctx.currentTime);

    const duckingBus = ctx.createGain();
    duckingBus.gain.setValueAtTime(1.0, ctx.currentTime);

    drumBus.connect(bgmFilter);
    duckingBus.connect(bgmFilter);
    bgmFilter.connect(bgmOutGain);
    bgmOutGain.connect(destination);

    this.bgmOutGain = bgmOutGain;
    this.bgmFilter = bgmFilter;
    this.drumBus = drumBus;
    this.duckingBus = duckingBus;

    if (this.mode !== 'off') {
      this.applyTrackFilter(this.mode, true);
      this.ensureRunning();
    }
  }

  public setMode(nextMode: 'off' | ActiveBgmMode): void {
    const prevMode = this.mode;
    this.mode = nextMode;

    if (nextMode === 'off') {
      this.stopTimer();
      if (this.ctx && this.bgmOutGain) {
        const now = this.ctx.currentTime;
        this.bgmOutGain.gain.cancelScheduledValues(now);
        this.bgmOutGain.gain.setTargetAtTime(0.0001, now, 0.03);
      }
      return;
    }

    // Lounge <-> Hype 間の遷移は小節内のグルーヴ位置を維持し、それ以外は頭拍からインパクト良く開始
    const keepGroovePhase =
      (prevMode === 'lounge' && nextMode === 'hype') ||
      (prevMode === 'hype' && nextMode === 'lounge');
    if (!keepGroovePhase) {
      this.currentStep = 0;
    }

    if (this.ctx && this.bgmOutGain) {
      const now = this.ctx.currentTime;
      this.bgmOutGain.gain.cancelScheduledValues(now);
      this.bgmOutGain.gain.setTargetAtTime(0.88, now, 0.04);
      this.applyTrackFilter(nextMode, prevMode === 'off');
      this.ensureRunning();
    }
  }

  public getMode(): 'off' | ActiveBgmMode {
    return this.mode;
  }

  public setComboIntensity(intensity0to1: number): void {
    this.comboIntensity = clamp(intensity0to1, 0, 1, 0);
    // コンボ倍率が高いときは Shop 以外でローパスをさらに微開して煌びやかさをブースト
    if (this.ctx && this.bgmFilter && this.mode !== 'off' && this.mode !== 'shop') {
      const baseCfg = TRACK_CONFIGS[this.mode];
      const boostedCutoff = Math.min(20000, baseCfg.filterCutoffHz + this.comboIntensity * 2000);
      this.bgmFilter.frequency.setTargetAtTime(boostedCutoff, this.ctx.currentTime, 0.08);
    }
  }

  public getComboIntensity(): number {
    return this.comboIntensity;
  }

  /** AudioContext がアンロック／再開された際にスケジューラを起動または同期する */
  public syncPlaybackState(isMuted: boolean): void {
    if (isMuted || this.mode === 'off' || !this.ctx) {
      this.stopTimer();
      return;
    }
    this.ensureRunning();
  }

  public dispose(): void {
    this.stopTimer();
    this.ctx = null;
    this.bgmOutGain = null;
    this.bgmFilter = null;
    this.drumBus = null;
    this.duckingBus = null;
  }

  private applyTrackFilter(activeMode: ActiveBgmMode, immediate: boolean): void {
    if (!this.ctx || !this.bgmFilter) return;
    const cfg = TRACK_CONFIGS[activeMode];
    const now = this.ctx.currentTime;

    this.bgmFilter.frequency.cancelScheduledValues(now);
    this.bgmFilter.Q.cancelScheduledValues(now);

    if (immediate) {
      this.bgmFilter.frequency.setValueAtTime(cfg.filterCutoffHz, now);
      this.bgmFilter.Q.setValueAtTime(cfg.filterQ, now);
    } else {
      // Shop入退場時にクラブの扉が開閉するような気持ち良いフィルタースイープ！
      this.bgmFilter.frequency.setTargetAtTime(cfg.filterCutoffHz, now, 0.12);
      this.bgmFilter.Q.setTargetAtTime(cfg.filterQ, now, 0.12);
    }
  }

  private ensureRunning(): void {
    if (!this.ctx || this.mode === 'off') return;
    if (this.timerId !== null) return;

    const now = this.ctx.currentTime;
    this.nextNoteTime = now + 0.025;

    this.tickScheduler();
    this.timerId = setInterval(() => {
      this.tickScheduler();
    }, LOOKAHEAD_INTERVAL_MS);
  }

  private stopTimer(): void {
    if (this.timerId !== null) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
  }

  private tickScheduler(): void {
    if (!this.ctx || !this.drumBus || !this.duckingBus || this.mode === 'off') {
      return;
    }
    if (this.ctx.state === 'closed') {
      this.stopTimer();
      return;
    }
    // Autoplay Policy で suspended 中は無理にノートを溜め込まず待機する
    if (this.ctx.state === 'suspended') {
      this.nextNoteTime = this.ctx.currentTime + 0.03;
      return;
    }

    const now = this.ctx.currentTime;
    // タブ非アクティブ復帰などで大幅に遅れていた場合は現在時刻へ安全にリスナップ
    if (this.nextNoteTime < now - 0.12) {
      this.nextNoteTime = now + 0.015;
    }

    const activeMode = this.mode;
    const cfg = TRACK_CONFIGS[activeMode];
    const stepDurationSec = 60 / cfg.bpm / 4; // 16分音符1ステップの秒数

    while (this.nextNoteTime < now + SCHEDULE_AHEAD_SEC) {
      try {
        this.scheduleStep(activeMode, this.currentStep, this.nextNoteTime, stepDurationSec);
      } catch {
        // 部分モック環境等でもスケジューラ全体が死なないよう防御
      }
      this.nextNoteTime += stepDurationSec;
      this.currentStep = (this.currentStep + 1) % cfg.totalSteps;
    }
  }

  private scheduleStep(
    activeMode: ActiveBgmMode,
    stepIndex: number,
    stepTime: number,
    stepDurationSec: number
  ): void {
    const ctx = this.ctx;
    const drumBus = this.drumBus;
    const duckingBus = this.duckingBus;
    if (!ctx || !drumBus || !duckingBus) return;

    const cfg = TRACK_CONFIGS[activeMode];
    const plan = evaluateTrackStep(activeMode, stepIndex, this.comboIntensity);

    // 1. 4つ打ちインダストリアルキック ＋ サイドチェインダッキング
    if (plan.kickVelocity > 0) {
      triggerIndustrialKick(
        ctx,
        drumBus,
        duckingBus.gain,
        stepTime,
        plan.kickVelocity,
        cfg.kickMode
      );
    }

    // 2. スネア／クラップ
    if (plan.snareVelocity > 0) {
      triggerClubSnareClap(
        ctx,
        drumBus,
        stepTime,
        plan.snareVelocity,
        plan.snareGhost
      );
    }

    // 3. 16分ハイハット
    if (plan.hatVelocity > 0) {
      triggerHiHat(ctx, drumBus, stepTime, plan.hatOpen, plan.hatVelocity);
    }

    // 4. 歪みFM/ノコギリ波スラップ・ファンクベース
    if (plan.bass) {
      triggerFunkSlapBass(
        ctx,
        duckingBus,
        stepTime,
        plan.bass.gateSteps * stepDurationSec,
        plan.bass.midi,
        {
          accent: plan.bass.accent,
          slapPop: plan.bass.slapPop,
          gritMode: cfg.bassGrit,
          velocity: plan.bass.velocity,
        }
      );
    }

    // 5. ファンキー・チップコード・スタブ／パッド
    if (plan.chord) {
      triggerChipChordStab(
        ctx,
        duckingBus,
        stepTime,
        plan.chord.gateSteps * stepDurationSec,
        plan.chord.notes,
        {
          style: plan.chord.style,
          velocity: plan.chord.velocity,
        }
      );
    }

    // 6. 16bit パルス・チップチューン・メロディリード
    if (plan.lead) {
      triggerChipLead(
        ctx,
        duckingBus,
        stepTime,
        plan.lead.gateSteps * stepDurationSec,
        plan.lead.midi,
        {
          duty: plan.lead.duty,
          velocity: plan.lead.velocity,
          slideFromMidi: plan.lead.slideFromMidi,
          vibrato: plan.lead.vibrato,
          octaveDouble: plan.lead.octaveDouble,
        }
      );
    }

    // 7. コンボ強度アダプティブ・ドーパミン高速アルペジエーター
    const rawArpIntensity =
      activeMode === 'shop'
        ? this.comboIntensity * 0.45
        : Math.max(plan.baseArpFloor, this.comboIntensity);
    const effectiveArp = clamp(rawArpIntensity, 0, 1, 0);

    if (effectiveArp > 0.06 && plan.arpPrimaryMidi !== undefined) {
      triggerDopamineArpNote(
        ctx,
        duckingBus,
        stepTime,
        stepDurationSec * 0.48,
        plan.arpPrimaryMidi,
        effectiveArp
      );

      // comboIntensity >= 0.45（または Hype + コンボ中）で32分音符の超高速キラメキ裏ノート解禁！
      if (effectiveArp >= 0.45 && plan.arpSubMidi !== undefined) {
        triggerDopamineArpNote(
          ctx,
          duckingBus,
          stepTime + stepDurationSec * 0.5,
          stepDurationSec * 0.44,
          plan.arpSubMidi,
          effectiveArp * 0.92
        );
      }
    }
  }
}
