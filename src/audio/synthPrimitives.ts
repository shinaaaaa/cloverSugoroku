/**
 * @file src/audio/synthPrimitives.ts
 * @description
 * Web Audio API のみで動作するプロシージャル音源プリミティブ群。
 * - 16bit チップチューン用カスタム PeriodicWave（12.5% / 25% / 50% パルス波）
 * - インダストリアル／ファンク用 WaveShaper サチュレーションカーブ
 * - ホワイトノイズ＆LFSR風メタリックノイズバッファ生成
 * - 『Buckshot Roulette』直系のズンドコ4つ打ちキック（サイドチェインダッキング連動）、
 *   歪みFM/ノコギリ波スラップベース、スネア/クラップ、ハイハット、チップリード、アルペジオ合成
 */

export type PulseDuty = '12.5' | '25' | '50';

export interface SynthResources {
  readonly pulseWaves: Readonly<Record<PulseDuty, PeriodicWave>>;
  readonly whiteNoiseBuffer: AudioBuffer;
  readonly metallicNoiseBuffer: AudioBuffer;
  readonly softClipCurve: Float32Array;
  readonly industrialGritCurve: Float32Array;
  readonly acidClipCurve: Float32Array;
}

const resourceCache = new WeakMap<BaseAudioContext, SynthResources>();

/** MIDIノート番号を周波数(Hz)へ変換する */
export function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/** 数値を [min, max] に安全にクランプする（NaN対策込み） */
export function clamp(value: number, min: number, max: number, fallback = min): number {
  if (!Number.isFinite(value)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, value));
}

/** フーリエ級数から指定デューティ比のパルス波 PeriodicWave を生成する */
function createPulsePeriodicWave(ctx: BaseAudioContext, dutyCycle: number): PeriodicWave {
  const harmonics = 48;
  const real = new Float32Array(harmonics + 1);
  const imag = new Float32Array(harmonics + 1);
  real[0] = 0;
  imag[0] = 0;

  for (let n = 1; n <= harmonics; n++) {
    // 矩形/パルス波のフーリエ係数
    const coeff = (2 / (n * Math.PI)) * Math.sin(n * Math.PI * dutyCycle);
    real[n] = coeff;
    // 微小な位相成分を加えてアナログ/16bit DAC特有の太さを付与
    imag[n] = (2 / (n * Math.PI)) * (1 - Math.cos(n * Math.PI * dutyCycle)) * 0.15;
  }

  return ctx.createPeriodicWave(real, imag, { disableNormalization: false });
}

/** 非対称・倍音付加型の WaveShaper ディストーションカーブを生成する */
function createDistortionCurve(drive: number, asymmetry: number): Float32Array {
  const samples = 1024;
  const curve = new Float32Array(samples);
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / (samples - 1) - 1;
    const shifted = x + asymmetry * 0.12 * (1 - x * x);
    curve[i] = Math.tanh(shifted * drive) / Math.tanh(drive);
  }
  return curve;
}

/** ホワイトノイズおよび16bitチップ風短周期メタリックノイズバッファを生成する */
function createNoiseBuffers(ctx: BaseAudioContext): {
  whiteNoiseBuffer: AudioBuffer;
  metallicNoiseBuffer: AudioBuffer;
} {
  const sampleRate = ctx.sampleRate || 44100;

  // 1.5秒ホワイトノイズ（決定論的LFSR乱数で毎回安定した音質を保証）
  const whiteLen = Math.max(256, Math.floor(sampleRate * 1.5));
  const whiteNoiseBuffer = ctx.createBuffer(1, whiteLen, sampleRate);
  const whiteData = whiteNoiseBuffer.getChannelData(0);
  let seed = 0x5eedcafe;
  for (let i = 0; i < whiteLen; i++) {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    whiteData[i] = ((seed >>> 0) / 0xffffffff) * 2 - 1;
  }

  // 短周期メタリック・ビットノイズ（NES/PSG短周期モード風ハイハット・チップベルアタック用）
  const metalLen = Math.max(256, Math.floor(sampleRate * 0.5));
  const metallicNoiseBuffer = ctx.createBuffer(1, metalLen, sampleRate);
  const metalData = metallicNoiseBuffer.getChannelData(0);
  let lfsr = 0x7fff;
  const holdSamples = Math.max(1, Math.round(sampleRate / 18000));
  let currentVal = 1;
  for (let i = 0; i < metalLen; i++) {
    if (i % holdSamples === 0) {
      const bit = ((lfsr >> 0) ^ (lfsr >> 6)) & 1;
      lfsr = (lfsr >> 1) | (bit << 14);
      // 短周期感を出すため93ステップ周期で折り返しつつ微細変調
      currentVal = (lfsr & 1) === 1 ? 0.92 : -0.92;
    }
    metalData[i] = currentVal;
  }

  return { whiteNoiseBuffer, metallicNoiseBuffer };
}

/** AudioContext ごとにキャッシュされた波形・ノイズ・歪みリソースを取得する */
export function getSynthResources(ctx: BaseAudioContext): SynthResources {
  const cached = resourceCache.get(ctx);
  if (cached) {
    return cached;
  }

  const { whiteNoiseBuffer, metallicNoiseBuffer } = createNoiseBuffers(ctx);
  const resources: SynthResources = {
    pulseWaves: {
      '12.5': createPulsePeriodicWave(ctx, 0.125),
      '25': createPulsePeriodicWave(ctx, 0.25),
      '50': createPulsePeriodicWave(ctx, 0.5),
    },
    whiteNoiseBuffer,
    metallicNoiseBuffer,
    softClipCurve: createDistortionCurve(2.2, 0.2),
    industrialGritCurve: createDistortionCurve(4.8, 0.45),
    acidClipCurve: createDistortionCurve(7.5, 0.65),
  };

  resourceCache.set(ctx, resources);
  return resources;
}

/**
 * 1. 『Buckshot Roulette』直系 909 / インダストリアル 4つ打ちキック
 * ピッチエンベロープの効いた重低音サブボディ＋アタッククリック＋サチュレーションに加え、
 * BGMのダッキングバス（ベース・コード・リード）へ擬似サイドチェインダッキングを掛ける。
 */
export function triggerIndustrialKick(
  ctx: BaseAudioContext,
  dest: AudioNode,
  duckingGainParam: AudioParam | null,
  time: number,
  velocity = 1.0,
  mode: 'club' | 'muffled' | 'boss' = 'club'
): void {
  const res = getSynthResources(ctx);
  const vel = clamp(velocity, 0, 1.4, 1);

  // --- サブ〜ローミッドのメインキックボディ ---
  const bodyOsc = ctx.createOscillator();
  const bodyGain = ctx.createGain();
  const shaper = ctx.createWaveShaper();

  bodyOsc.type = 'triangle';
  const startFreq = mode === 'boss' ? 195 : mode === 'muffled' ? 145 : 172;
  const subFreq = mode === 'boss' ? 44 : 47;

  bodyOsc.frequency.setValueAtTime(startFreq, time);
  bodyOsc.frequency.exponentialRampToValueAtTime(76, time + 0.036);
  bodyOsc.frequency.exponentialRampToValueAtTime(subFreq, time + 0.16);
  bodyOsc.frequency.exponentialRampToValueAtTime(34, time + 0.34);

  shaper.curve = mode === 'boss' ? res.industrialGritCurve : res.softClipCurve;
  shaper.oversample = '2x';

  const peakGain = (mode === 'boss' ? 0.96 : 0.88) * vel;
  bodyGain.gain.setValueAtTime(0.0001, time);
  bodyGain.gain.linearRampToValueAtTime(peakGain, time + 0.003);
  bodyGain.gain.exponentialRampToValueAtTime(peakGain * 0.58, time + 0.09);
  bodyGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.35);

  bodyOsc.connect(shaper);
  shaper.connect(bodyGain);
  bodyGain.connect(dest);

  bodyOsc.start(time);
  bodyOsc.stop(time + 0.36);

  // --- アタックトランジェント（ビータークリック音） ---
  if (mode !== 'muffled') {
    const clickOsc = ctx.createOscillator();
    const clickGain = ctx.createGain();
    clickOsc.type = 'square';
    clickOsc.frequency.setValueAtTime(mode === 'boss' ? 1150 : 880, time);
    clickOsc.frequency.exponentialRampToValueAtTime(95, time + 0.018);

    clickGain.gain.setValueAtTime(0.28 * vel, time);
    clickGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.02);

    clickOsc.connect(clickGain);
    clickGain.connect(dest);
    clickOsc.start(time);
    clickOsc.stop(time + 0.024);
  }

  // --- EDM サイドチェイン・ダッキング（重くうねるクラブポンプ感） ---
  if (duckingGainParam) {
    const duckDepth = mode === 'boss' ? 0.12 : mode === 'muffled' ? 0.24 : 0.15;
    duckingGainParam.cancelScheduledValues(time);
    duckingGainParam.setValueAtTime(1.0, time);
    duckingGainParam.linearRampToValueAtTime(duckDepth, time + 0.006);
    duckingGainParam.exponentialRampToValueAtTime(1.0, time + 0.19);
  }
}

/**
 * 2. EDM ベースハウス／エレクトロ・ユニゾンノコギリ波＋純サブサインベース
 */
export function triggerFunkSlapBass(
  ctx: BaseAudioContext,
  dest: AudioNode,
  time: number,
  duration: number,
  midiNote: number,
  options: {
    readonly accent?: boolean;
    readonly slapPop?: boolean;
    readonly gritMode?: 'funk' | 'shop' | 'acid_boss';
    readonly velocity?: number;
  } = {}
): void {
  const res = getSynthResources(ctx);
  const freq = midiToFreq(midiNote);
  const vel = clamp(options.velocity ?? 0.88, 0, 1.3, 0.88);
  const accent = options.accent ?? false;
  const slapPop = options.slapPop ?? false;
  const gritMode = options.gritMode ?? 'funk';

  // ユニゾン・デチューン Sawtooth 2基 ＋ 重低音 Sine サブベース
  const sawA = ctx.createOscillator();
  const sawB = ctx.createOscillator();
  const subOsc = ctx.createOscillator();
  const fmMod = ctx.createOscillator();
  const fmModGain = ctx.createGain();

  const filter = ctx.createBiquadFilter();
  const shaper = ctx.createWaveShaper();
  const ampGain = ctx.createGain();

  sawA.type = 'sawtooth';
  sawB.type = 'sawtooth';
  sawA.frequency.setValueAtTime(freq, time);
  sawB.frequency.setValueAtTime(freq, time);
  sawA.detune.setValueAtTime(-14, time);
  sawB.detune.setValueAtTime(14, time);

  if (slapPop) {
    sawA.frequency.setValueAtTime(freq * 1.15, time);
    sawA.frequency.exponentialRampToValueAtTime(freq, time + 0.024);
    sawB.frequency.setValueAtTime(freq * 1.15, time);
    sawB.frequency.exponentialRampToValueAtTime(freq, time + 0.024);
  }

  subOsc.type = 'sine';
  subOsc.frequency.setValueAtTime(freq, time);
  const subGain = ctx.createGain();
  subGain.gain.setValueAtTime(gritMode === 'shop' ? 0.62 : 0.52, time);

  // EDM Donk / Bass-House FM アタック
  fmMod.type = 'sine';
  fmMod.frequency.setValueAtTime(freq * (gritMode === 'acid_boss' ? 2.0 : 3.0), time);
  const fmPeak =
    (slapPop ? 2.8 : accent ? 1.9 : 1.1) *
    freq *
    (gritMode === 'shop' ? 0.4 : gritMode === 'acid_boss' ? 1.4 : 1.05);
  fmModGain.gain.setValueAtTime(fmPeak, time);
  fmModGain.gain.exponentialRampToValueAtTime(Math.max(6, freq * 0.1), time + 0.055);

  filter.type = 'lowpass';
  filter.Q.setValueAtTime(
    gritMode === 'acid_boss' ? 7.2 : accent || slapPop ? 3.8 : 2.2,
    time
  );
  const cutoffPeak =
    gritMode === 'shop'
      ? accent
        ? 1050
        : 680
      : gritMode === 'acid_boss'
        ? accent || slapPop
          ? 4400
          : 2400
        : slapPop
          ? 3600
          : accent
            ? 2700
            : 1650;
  const cutoffFloor = gritMode === 'shop' ? 150 : gritMode === 'acid_boss' ? 250 : 190;
  filter.frequency.setValueAtTime(cutoffPeak, time);
  filter.frequency.exponentialRampToValueAtTime(
    cutoffFloor,
    time + Math.min(duration * 0.85, 0.16)
  );

  shaper.curve =
    gritMode === 'acid_boss'
      ? res.acidClipCurve
      : gritMode === 'shop'
        ? res.softClipCurve
        : res.industrialGritCurve;
  shaper.oversample = '2x';

  const stopTime = time + Math.max(0.035, duration);
  const peakAmp = 0.36 * vel * (accent ? 1.15 : 0.96);
  ampGain.gain.setValueAtTime(0.0001, time);
  ampGain.gain.linearRampToValueAtTime(peakAmp, time + 0.004);
  ampGain.gain.setValueAtTime(peakAmp * 0.86, time + 0.018);
  ampGain.gain.exponentialRampToValueAtTime(0.0001, stopTime);

  fmMod.connect(fmModGain);
  fmModGain.connect(sawA.frequency);
  fmModGain.connect(sawB.frequency);

  sawA.connect(filter);
  sawB.connect(filter);
  filter.connect(shaper);
  shaper.connect(ampGain);

  // サブサインは歪ませずクリーンにローを支える
  subOsc.connect(subGain);
  subGain.connect(ampGain);
  ampGain.connect(dest);

  fmMod.start(time);
  sawA.start(time);
  sawB.start(time);
  subOsc.start(time);
  fmMod.stop(stopTime + 0.01);
  sawA.stop(stopTime + 0.01);
  sawB.stop(stopTime + 0.01);
  subOsc.stop(stopTime + 0.01);
}

/**
 * 3. キレのあるインダストリアル・ファンク スネア＆クラップ
 */
export function triggerClubSnareClap(
  ctx: BaseAudioContext,
  dest: AudioNode,
  time: number,
  velocity = 1.0,
  isGhost = false
): void {
  const res = getSynthResources(ctx);
  const vel = clamp(velocity, 0, 1.3, 1);

  // スネア胴鳴り（16bit〜909ハイブリッド）
  const bodyOsc = ctx.createOscillator();
  const bodyGain = ctx.createGain();
  bodyOsc.type = 'triangle';
  bodyOsc.frequency.setValueAtTime(isGhost ? 240 : 215, time);
  bodyOsc.frequency.exponentialRampToValueAtTime(108, time + 0.075);

  bodyGain.gain.setValueAtTime((isGhost ? 0.14 : 0.36) * vel, time);
  bodyGain.gain.exponentialRampToValueAtTime(0.0001, time + (isGhost ? 0.065 : 0.11));

  bodyOsc.connect(bodyGain);
  bodyGain.connect(dest);
  bodyOsc.start(time);
  bodyOsc.stop(time + 0.12);

  // クラップ＆スナッピーノイズ
  const noiseSrc = ctx.createBufferSource();
  noiseSrc.buffer = res.whiteNoiseBuffer;

  const bandFilter = ctx.createBiquadFilter();
  bandFilter.type = 'bandpass';
  bandFilter.frequency.setValueAtTime(isGhost ? 2200 : 1650, time);
  bandFilter.Q.setValueAtTime(1.1, time);

  const shaper = ctx.createWaveShaper();
  shaper.curve = res.softClipCurve;

  const noiseGain = ctx.createGain();
  const dur = isGhost ? 0.065 : 0.175;
  if (isGhost) {
    noiseGain.gain.setValueAtTime(0.16 * vel, time);
    noiseGain.gain.exponentialRampToValueAtTime(0.0001, time + dur);
  } else {
    // クラップ特有のマルチアタック（0ms / 11ms / 22ms）でファンクのハンドクラップ感を演出
    noiseGain.gain.setValueAtTime(0.32 * vel, time);
    noiseGain.gain.linearRampToValueAtTime(0.12 * vel, time + 0.009);
    noiseGain.gain.linearRampToValueAtTime(0.38 * vel, time + 0.012);
    noiseGain.gain.linearRampToValueAtTime(0.14 * vel, time + 0.02);
    noiseGain.gain.linearRampToValueAtTime(0.42 * vel, time + 0.024);
    noiseGain.gain.exponentialRampToValueAtTime(0.0001, time + dur);
  }

  noiseSrc.connect(bandFilter);
  bandFilter.connect(shaper);
  shaper.connect(noiseGain);
  noiseGain.connect(dest);

  noiseSrc.start(time, 0, dur + 0.02);
}

/**
 * 4. 909 クラブ EDM ハイハット（クローズド／オープン）
 */
export function triggerHiHat(
  ctx: BaseAudioContext,
  dest: AudioNode,
  time: number,
  open = false,
  velocity = 0.7
): void {
  const res = getSynthResources(ctx);
  const vel = clamp(velocity, 0, 1.2, 0.7);

  const whiteSrc = ctx.createBufferSource();
  whiteSrc.buffer = res.whiteNoiseBuffer;

  const hpFilter = ctx.createBiquadFilter();
  hpFilter.type = 'highpass';
  hpFilter.frequency.setValueAtTime(open ? 7400 : 9200, time);
  hpFilter.Q.setValueAtTime(1.1, time);

  const amp = ctx.createGain();
  const dur = open ? 0.19 : 0.042;
  const peak = (open ? 0.24 : 0.16) * vel;

  amp.gain.setValueAtTime(0.0001, time);
  amp.gain.linearRampToValueAtTime(peak, time + 0.002);
  amp.gain.exponentialRampToValueAtTime(0.0001, time + dur);

  whiteSrc.connect(hpFilter);
  hpFilter.connect(amp);
  amp.connect(dest);

  whiteSrc.start(time, 0, dur + 0.01);
}

/**
 * 5. EDM デチューン・スーパーソウ（Supersaw）プラック／リード
 */
export function triggerChipLead(
  ctx: BaseAudioContext,
  dest: AudioNode,
  time: number,
  duration: number,
  midiNote: number,
  options: {
    readonly duty?: PulseDuty;
    readonly velocity?: number;
    readonly slideFromMidi?: number;
    readonly vibrato?: boolean;
    readonly octaveDouble?: boolean;
  } = {}
): void {
  const vel = clamp(options.velocity ?? 0.75, 0, 1.2, 0.75);
  const targetFreq = midiToFreq(midiNote);
  const stopTime = time + Math.max(0.035, duration);

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  const brightCutoff = options.duty === '12.5' ? 6200 : 4800;
  filter.frequency.setValueAtTime(brightCutoff, time);
  filter.frequency.exponentialRampToValueAtTime(1150, stopTime);
  filter.Q.setValueAtTime(2.4, time);

  const amp = ctx.createGain();
  const peak = 0.115 * vel;
  amp.gain.setValueAtTime(0.0001, time);
  amp.gain.linearRampToValueAtTime(peak, time + 0.004);
  amp.gain.exponentialRampToValueAtTime(peak * 0.62, time + Math.min(0.08, duration * 0.5));
  amp.gain.exponentialRampToValueAtTime(0.0001, stopTime);

  filter.connect(amp);
  amp.connect(dest);

  const detunes = options.octaveDouble ? [-18, 0, 18] : [-13, 13];
  for (const cents of detunes) {
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.detune.setValueAtTime(cents, time);
    if (options.slideFromMidi !== undefined) {
      osc.frequency.setValueAtTime(midiToFreq(options.slideFromMidi), time);
      osc.frequency.exponentialRampToValueAtTime(
        targetFreq,
        time + Math.min(0.045, duration * 0.45)
      );
    } else {
      osc.frequency.setValueAtTime(targetFreq, time);
    }
    osc.connect(filter);
    osc.start(time);
    osc.stop(stopTime + 0.01);
  }

  if (options.octaveDouble) {
    const topOsc = ctx.createOscillator();
    const topGain = ctx.createGain();
    topOsc.type = 'sawtooth';
    topOsc.frequency.setValueAtTime(targetFreq * 2, time);
    topOsc.detune.setValueAtTime(9, time);
    topGain.gain.setValueAtTime(0.0001, time);
    topGain.gain.linearRampToValueAtTime(peak * 0.48, time + 0.004);
    topGain.gain.exponentialRampToValueAtTime(0.0001, stopTime);

    topOsc.connect(topGain);
    topGain.connect(filter);
    topOsc.start(time);
    topOsc.stop(stopTime + 0.01);
  }
}

/**
 * 6. EDM スーパーソウ・コードスタブ／ディープハウスパッド
 */
export function triggerChipChordStab(
  ctx: BaseAudioContext,
  dest: AudioNode,
  time: number,
  duration: number,
  midiNotes: readonly number[],
  options: {
    readonly style?: 'funk_stab' | 'lounge_pad' | 'boss_hit';
    readonly velocity?: number;
  } = {}
): void {
  if (midiNotes.length === 0) return;
  const style = options.style ?? 'funk_stab';
  const vel = clamp(options.velocity ?? 0.72, 0, 1.2, 0.72);
  const stopTime = time + Math.max(0.045, duration);

  const chordBus = ctx.createGain();
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';

  if (style === 'lounge_pad') {
    filter.frequency.setValueAtTime(1750, time);
    filter.frequency.exponentialRampToValueAtTime(620, stopTime);
    filter.Q.setValueAtTime(1.5, time);
  } else if (style === 'boss_hit') {
    filter.frequency.setValueAtTime(5400, time);
    filter.frequency.exponentialRampToValueAtTime(1100, stopTime);
    filter.Q.setValueAtTime(3.0, time);
  } else {
    // EDM Future-House / Electro コードプラック
    filter.frequency.setValueAtTime(4400, time);
    filter.frequency.exponentialRampToValueAtTime(880, stopTime);
    filter.Q.setValueAtTime(2.1, time);
  }

  const perVoiceGain = (0.125 * vel) / Math.sqrt(midiNotes.length);
  chordBus.gain.setValueAtTime(0.0001, time);
  chordBus.gain.linearRampToValueAtTime(
    perVoiceGain,
    time + (style === 'lounge_pad' ? 0.022 : 0.004)
  );
  chordBus.gain.exponentialRampToValueAtTime(0.0001, stopTime);

  chordBus.connect(filter);
  filter.connect(dest);

  midiNotes.forEach((note) => {
    for (const spread of [-12, 12]) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(midiToFreq(note), time);
      osc.detune.setValueAtTime(spread, time);
      osc.connect(chordBus);
      osc.start(time);
      osc.stop(stopTime + 0.01);
    }
  });
}

/**
 * 7. EDM トランス／レイヴ・ソウプラック・アルペジエーター
 * `comboIntensity` が高まるほどローパスフィルターが大きく開き、高揚感を引き上げる。
 */
export function triggerDopamineArpNote(
  ctx: BaseAudioContext,
  dest: AudioNode,
  time: number,
  duration: number,
  midiNote: number,
  intensity: number
): void {
  const clIntensity = clamp(intensity, 0, 1, 0);
  if (clIntensity <= 0.01) return;

  const freq = midiToFreq(midiNote);
  const stopTime = time + Math.max(0.028, duration * 1.15);

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  const peakCutoff = 1500 + clIntensity * 5600;
  filter.frequency.setValueAtTime(peakCutoff, time);
  filter.frequency.exponentialRampToValueAtTime(650, stopTime);
  filter.Q.setValueAtTime(2.6, time);

  const amp = ctx.createGain();
  const peak = 0.038 + clIntensity * 0.11;
  amp.gain.setValueAtTime(0.0001, time);
  amp.gain.linearRampToValueAtTime(peak, time + 0.002);
  amp.gain.exponentialRampToValueAtTime(0.0001, stopTime);

  filter.connect(amp);
  amp.connect(dest);

  for (const det of [-10, 10]) {
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, time);
    osc.detune.setValueAtTime(det, time);
    osc.connect(filter);
    osc.start(time);
    osc.stop(stopTime + 0.008);
  }
}
