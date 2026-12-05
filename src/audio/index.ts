/**
 * @file src/audio/index.ts
 * @description
 * 『CloverSugoroku』Web Audio プロシージャルシンセ＆BGM/SE 統合コントローラ公開エントリポイント。
 * - 外部音声アセット（mp3/wav）ゼロ依存
 * - Autoplay Policy 準拠の遅延初期化＆ヘッドレス環境（Vitest / Node / SSR）完全防御（例外ゼロ保証）
 * - Lookahead Scheduler によるヨレのないズンドコ・チップファンク BGM ＆ コンボ連動ドーパミン SE
 */

import type { PresentationEvent } from '../types/game';
import { BgmSequencer } from './bgmSequencer';
import { SfxSynthesizer } from './sfxSynthesizer';
import { clamp } from './synthPrimitives';

export type BgmTrackMode = 'off' | 'lounge' | 'hype' | 'shop' | 'boss';

export interface ISoundController {
  unlock(): void;
  setMuted(muted: boolean): void;
  isMuted(): boolean;
  setVolume(volume0to1: number): void;
  getVolume(): number;
  setBgmMode(mode: BgmTrackMode): void;
  getBgmMode(): BgmTrackMode;
  setComboIntensity(intensity0to1: number): void;
  playEventSfx(event: PresentationEvent, comboStep?: number): void;
  playUiClick(kind?: 'click' | 'buy' | 'error' | 'cashout' | 'start'): void;
}

type AudioContextConstructor = new () => AudioContext;

function resolveAudioContextCtor(): AudioContextConstructor | null {
  if (typeof globalThis === 'undefined') {
    return null;
  }
  const scope = globalThis as unknown as {
    AudioContext?: AudioContextConstructor;
    webkitAudioContext?: AudioContextConstructor;
  };
  const ctor = scope.AudioContext ?? scope.webkitAudioContext;
  return typeof ctor === 'function' ? ctor : null;
}

const VALID_BGM_MODES: ReadonlySet<BgmTrackMode> = new Set<BgmTrackMode>([
  'off',
  'lounge',
  'hype',
  'shop',
  'boss',
]);

class WebAudioSoundController implements ISoundController {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private mixBus: AudioNode | null = null;
  private sfxGain: GainNode | null = null;

  private readonly bgmSequencer = new BgmSequencer();
  private readonly sfxSynth = new SfxSynthesizer();

  private muted = false;
  private volume = 0.75;
  private bgmMode: BgmTrackMode = 'off';

  public unlock(): void {
    try {
      if (!this.ensureAudioGraph() || !this.ctx || !this.masterGain) {
        return;
      }

      this.safeResumeContext();

      // iOS Safari / モバイルブラウザ向けの 1サンプル無音バッファ再生による確実なアンロック
      const silentBuf = this.ctx.createBuffer(1, 1, this.ctx.sampleRate || 44100);
      const src = this.ctx.createBufferSource();
      src.buffer = silentBuf;
      src.connect(this.masterGain);
      src.start(0);

      this.bgmSequencer.syncPlaybackState(this.muted);
    } catch {
      // Autoplay 制限やヘッドレス環境でも絶対に例外を外へ漏らさない
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = Boolean(muted);
    try {
      this.applyMasterVolume();
      this.bgmSequencer.syncPlaybackState(this.muted);
    } catch {
      // no-op
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setVolume(volume0to1: number): void {
    this.volume = clamp(volume0to1, 0, 1, this.volume);
    try {
      this.applyMasterVolume();
    } catch {
      // no-op
    }
  }

  public getVolume(): number {
    return this.volume;
  }

  public setBgmMode(mode: BgmTrackMode): void {
    const safeMode: BgmTrackMode = VALID_BGM_MODES.has(mode) ? mode : 'off';
    this.bgmMode = safeMode;

    try {
      if (safeMode === 'off') {
        this.bgmSequencer.setMode('off');
        return;
      }

      if (!this.muted && this.ensureAudioGraph()) {
        this.safeResumeContext();
      }
      this.bgmSequencer.setMode(safeMode);
      this.bgmSequencer.syncPlaybackState(this.muted);
    } catch {
      // no-op
    }
  }

  public getBgmMode(): BgmTrackMode {
    return this.bgmMode;
  }

  public setComboIntensity(intensity0to1: number): void {
    try {
      this.bgmSequencer.setComboIntensity(clamp(intensity0to1, 0, 1, 0));
    } catch {
      // no-op
    }
  }

  public playEventSfx(event: PresentationEvent, comboStep = 0): void {
    if (this.muted || this.volume <= 0) {
      return;
    }

    try {
      if (!this.ensureAudioGraph() || !this.ctx || !this.sfxGain) {
        return;
      }
      this.safeResumeContext();
      this.sfxSynth.playEvent(this.ctx, this.sfxGain, event, comboStep);
    } catch {
      // no-op
    }
  }

  public playUiClick(
    kind: 'click' | 'buy' | 'error' | 'cashout' | 'start' = 'click'
  ): void {
    if (this.muted || this.volume <= 0) {
      return;
    }

    try {
      if (!this.ensureAudioGraph() || !this.ctx || !this.sfxGain) {
        return;
      }
      this.safeResumeContext();
      this.bgmSequencer.syncPlaybackState(this.muted);
      this.sfxSynth.playUiClick(this.ctx, this.sfxGain, kind);
    } catch {
      // no-op
    }
  }

  /**
   * 必要時に一度だけ Web Audio ノードグラフを構築する。
   * 構成:
   *   [BGM Sequencer] ──┐
   *                     ├──> [Glue DynamicsCompressor] ──> [MasterGain] ──> [ctx.destination]
   *   [SFX Synth] ──────┘
   */
  private ensureAudioGraph(): boolean {
    if (this.ctx && this.ctx.state !== 'closed' && this.masterGain && this.sfxGain) {
      return true;
    }

    const AudioCtx = resolveAudioContextCtor();
    if (!AudioCtx) {
      return false;
    }

    try {
      const ctx = new AudioCtx();
      const masterGain = ctx.createGain();
      const effectiveGain = this.muted ? 0 : this.volume;
      masterGain.gain.setValueAtTime(effectiveGain, ctx.currentTime);
      masterGain.connect(ctx.destination);

      let mixTarget: AudioNode = masterGain;
      // クラブサウンドの音圧を揃えつつクリッピングを防止するマスターコンプレッサー
      if (typeof ctx.createDynamicsCompressor === 'function') {
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.setValueAtTime(-12, ctx.currentTime);
        comp.knee.setValueAtTime(14, ctx.currentTime);
        comp.ratio.setValueAtTime(4.5, ctx.currentTime);
        comp.attack.setValueAtTime(0.004, ctx.currentTime);
        comp.release.setValueAtTime(0.16, ctx.currentTime);
        comp.connect(masterGain);
        mixTarget = comp;
      }

      const sfxGain = ctx.createGain();
      sfxGain.gain.setValueAtTime(0.95, ctx.currentTime);
      sfxGain.connect(mixTarget);

      this.ctx = ctx;
      this.masterGain = masterGain;
      this.mixBus = mixTarget;
      this.sfxGain = sfxGain;

      this.bgmSequencer.attachContext(ctx, this.mixBus);
      if (this.bgmMode !== 'off') {
        this.bgmSequencer.setMode(this.bgmMode);
        this.bgmSequencer.syncPlaybackState(this.muted);
      }

      return true;
    } catch {
      this.ctx = null;
      this.masterGain = null;
      this.mixBus = null;
      this.sfxGain = null;
      return false;
    }
  }

  private safeResumeContext(): void {
    if (!this.ctx || this.ctx.state !== 'suspended') {
      return;
    }
    try {
      const maybePromise = this.ctx.resume?.();
      if (maybePromise && typeof maybePromise.catch === 'function') {
        maybePromise.catch(() => {
          // Autoplay ブロック時は次回のユーザー操作で再試行されるため無視
        });
      }
    } catch {
      // no-op
    }
  }

  private applyMasterVolume(): void {
    if (!this.ctx || !this.masterGain) {
      return;
    }
    const target = this.muted ? 0 : this.volume;
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(target, now, 0.015);
  }
}

/** テスト等で独立したインスタンスを生成するためのファクトリ関数 */
export function createSoundController(): ISoundController {
  return new WebAudioSoundController();
}

/** アプリケーション全体で共有するサウンドコントローラ・シングルトン */
export const soundController: ISoundController = createSoundController();
