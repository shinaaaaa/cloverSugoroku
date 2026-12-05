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

  // --- 擬似サイドチェイン・ダッキング（「ズン・ドコ」のうねりを生む核） ---
  if (duckingGainParam) {
    const duckDepth = mode === 'boss' ? 0.22 : mode === 'muffled' ? 0.34 : 0.27;
    duckingGainParam.cancelScheduledValues(time);
    duckingGainParam.setValueAtTime(1.0, time);
    duckingGainParam.linearRampToValueAtTime(duckDepth, time + 0.008);
    duckingGainParam.exponentialRampToValueAtTime(1.0, time + 0.145);
  }
}

/**
 * 2. ゴリゴリの歪みノコギリ波 × FMスラップ・ファンクベース
 * キック裏（16分ウラ）のオクターブスラップでフィルターとFM変調が鋭く弾け、
 * 「ズン・ドコ・ズン・ドコ」のインダストリアル・ファンクグルーヴを作る。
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
  const vel = clamp(options.velocity ?? 0.85, 0, 1.3, 0.85);
  const accent = options.accent ?? false;
  const slapPop = options.slapPop ?? false;
  const gritMode = options.gritMode ?? 'funk';

  // キャリア（ノコギリ波で太い倍音）＋ サブオシレータ（矩形波で芯を補強）
  const carrier = ctx.createOscillator();
  const subOsc = ctx.createOscillator();
  // FMモジュレータ（スラップの金属的なアタック倍音を付与）
  const fmMod = ctx.createOscillator();
  const fmModGain = ctx.createGain();

  const filter = ctx.createBiquadFilter();
  const shaper = ctx.createWaveShaper();
  const ampGain = ctx.createGain();

  carrier.type = 'sawtooth';
  carrier.frequency.setValueAtTime(freq, time);
  if (slapPop) {
    // プル/スラップ特有の瞬間ピッチベンドダウン
    carrier.frequency.setValueAtTime(freq * 1.18, time);
    carrier.frequency.exponentialRampToValueAtTime(freq, time + 0.022);
  }

  subOsc.type = 'square';
  subOsc.frequency.setValueAtTime(freq, time);
  const subGain = ctx.createGain();
  subGain.gain.setValueAtTime(gritMode === 'shop' ? 0.45 : 0.28, time);

  // FMスラップアタック（キャリア周波数の2倍音で瞬間変調）
  fmMod.type = 'sine';
  fmMod.frequency.setValueAtTime(freq * (gritMode === 'acid_boss' ? 1.5 : 2.0), time);
  const fmPeak =
    (slapPop ? 2.6 : accent ? 1.7 : 0.9) *
    freq *
    (gritMode === 'shop' ? 0.45 : gritMode === 'acid_boss' ? 1.35 : 1.0);
  fmModGain.gain.setValueAtTime(fmPeak, time);
  fmModGain.gain.exponentialRampToValueAtTime(Math.max(8, freq * 0.15), time + 0.065);

  // レゾナント・ローパスフィルター（ワウ／アシッド・エンベロープ）
  filter.type = 'lowpass';
  filter.Q.setValueAtTime(
    gritMode === 'acid_boss' ? 8.5 : accent || slapPop ? 4.4 : 2.6,
    time
  );
  const cutoffPeak =
    gritMode === 'shop'
      ? accent
        ? 1150
        : 760
      : gritMode === 'acid_boss'
        ? accent || slapPop
          ? 4200
          : 2300
        : slapPop
          ? 3400
          : accent
            ? 2500
            : 1450;
  const cutoffFloor = gritMode === 'shop' ? 180 : gritMode === 'acid_boss' ? 290 : 230;
  filter.frequency.setValueAtTime(cutoffPeak, time);
  filter.frequency.exponentialRampToValueAtTime(
    cutoffFloor,
    time + Math.min(duration * 0.85, 0.15)
  );

  shaper.curve =
    gritMode === 'acid_boss'
      ? res.acidClipCurve
      : gritMode === 'shop'
        ? res.softClipCurve
        : res.industrialGritCurve;
  shaper.oversample = '2x';

  const peakAmp = 0.44 * vel * (accent ? 1.15 : 0.95);
  const stopTime = time + Math.max(0.035, duration);
  ampGain.gain.setValueAtTime(0.0001, time);
  ampGain.gain.linearRampToValueAtTime(peakAmp, time + 0.004);
  ampGain.gain.setValueAtTime(peakAmp * 0.85, time + 0.018);
  ampGain.gain.exponentialRampToValueAtTime(0.0001, stopTime);

  fmMod.connect(fmModGain);
  fmModGain.connect(carrier.frequency);

  carrier.connect(filter);
  subOsc.connect(subGain);
  subGain.connect(filter);

  filter.connect(shaper);
  shaper.connect(ampGain);
  ampGain.connect(dest);

  fmMod.start(time);
  carrier.start(time);
  subOsc.start(time);

  fmMod.stop(stopTime + 0.01);
  carrier.stop(stopTime + 0.01);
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
 * 4. 16分シンコペーション・ハイハット（クローズド／オープン）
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

  // ホワイトノイズ＋メタリックLFSRノイズのブレンドでチップ×クラブの質感を両立
  const whiteSrc = ctx.createBufferSource();
  whiteSrc.buffer = res.whiteNoiseBuffer;

  const metalSrc = ctx.createBufferSource();
  metalSrc.buffer = res.metallicNoiseBuffer;

  const hpFilter = ctx.createBiquadFilter();
  hpFilter.type = 'highpass';
  hpFilter.frequency.setValueAtTime(open ? 6800 : 8200, time);
  hpFilter.Q.setValueAtTime(1.4, time);

  const amp = ctx.createGain();
  const dur = open ? 0.165 : 0.038;
  const peak = (open ? 0.22 : 0.17) * vel;

  amp.gain.setValueAtTime(0.0001, time);
  amp.gain.linearRampToValueAtTime(peak, time + 0.002);
  amp.gain.exponentialRampToValueAtTime(0.0001, time + dur);

  const metalMix = ctx.createGain();
  metalMix.gain.setValueAtTime(0.38, time);

  whiteSrc.connect(hpFilter);
  metalSrc.connect(metalMix);
  metalMix.connect(hpFilter);
  hpFilter.connect(amp);
  amp.connect(dest);

  whiteSrc.start(time, 0, dur + 0.01);
  metalSrc.start(time, 0, dur + 0.01);
}

/**
 * 5. 16bit チップチューン・パルスリード（デューティ比切替・ポルタメント・ビブラート対応）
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
  const res = getSynthResources(ctx);
  const duty = options.duty ?? '25';
  const vel = clamp(options.velocity ?? 0.75, 0, 1.2, 0.75);
  const targetFreq = midiToFreq(midiNote);
  const stopTime = time + Math.max(0.03, duration);

  const osc = ctx.createOscillator();
  osc.setPeriodicWave(res.pulseWaves[duty]);

  if (options.slideFromMidi !== undefined) {
    osc.frequency.setValueAtTime(midiToFreq(options.slideFromMidi), time);
    osc.frequency.exponentialRampToValueAtTime(
      targetFreq,
      time + Math.min(0.045, duration * 0.45)
    );
  } else {
    // チップチューン特有の極短ピッチスナップ（1フレームだけ半音上から入る装飾感）
    osc.frequency.setValueAtTime(targetFreq * 1.03, time);
    osc.frequency.exponentialRampToValueAtTime(targetFreq, time + 0.012);
  }

  // ビブラートLFO（ロングトーン時に心地よく揺れる）
  let lfo: OscillatorNode | null = null;
  if (options.vibrato && duration >= 0.16) {
    lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(6.5, time);
    lfoGain.gain.setValueAtTime(0, time);
    lfoGain.gain.linearRampToValueAtTime(targetFreq * 0.014, time + 0.09);
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);
    lfo.start(time);
    lfo.stop(stopTime + 0.01);
  }

  const amp = ctx.createGain();
  const peak = 0.21 * vel;
  amp.gain.setValueAtTime(0.0001, time);
  amp.gain.linearRampToValueAtTime(peak, time + 0.004);
  amp.gain.exponentialRampToValueAtTime(peak * 0.68, time + Math.min(0.07, duration * 0.5));
  amp.gain.exponentialRampToValueAtTime(0.0001, stopTime);

  osc.connect(amp);
  amp.connect(dest);

  osc.start(time);
  osc.stop(stopTime + 0.01);

  // Hype/サビ用の1オクターブ上三角波レイヤー（耳に痛くならずキラメキ倍増）
  if (options.octaveDouble) {
    const triOsc = ctx.createOscillator();
    const triGain = ctx.createGain();
    triOsc.type = 'triangle';
    triOsc.frequency.setValueAtTime(targetFreq * 2, time);
    triGain.gain.setValueAtTime(0.0001, time);
    triGain.gain.linearRampToValueAtTime(peak * 0.42, time + 0.005);
    triGain.gain.exponentialRampToValueAtTime(0.0001, stopTime);

    triOsc.connect(triGain);
    triGain.connect(dest);
    triOsc.start(time);
    triOsc.stop(stopTime + 0.01);
  }
}

/**
 * 6. ファンキー・チップブラス／エレクトロコード・スタブ
 * マイナー9thやドリアン・コードのカッティングやショップの浮遊感コードを担当。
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
  const res = getSynthResources(ctx);
  const style = options.style ?? 'funk_stab';
  const vel = clamp(options.velocity ?? 0.7, 0, 1.2, 0.7);
  const stopTime = time + Math.max(0.04, duration);

  const chordBus = ctx.createGain();
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';

  if (style === 'lounge_pad') {
    filter.frequency.setValueAtTime(1550, time);
    filter.frequency.exponentialRampToValueAtTime(680, stopTime);
    filter.Q.setValueAtTime(1.8, time);
  } else if (style === 'boss_hit') {
    filter.frequency.setValueAtTime(4200, time);
    filter.frequency.exponentialRampToValueAtTime(950, stopTime);
    filter.Q.setValueAtTime(3.2, time);
  } else {
    // ファンキー・ブラススタブのワウ感
    filter.frequency.setValueAtTime(900, time);
    filter.frequency.exponentialRampToValueAtTime(3200, time + 0.022);
    filter.frequency.exponentialRampToValueAtTime(980, stopTime);
    filter.Q.setValueAtTime(2.4, time);
  }

  const perVoiceGain = (0.19 * vel) / Math.sqrt(midiNotes.length);
  chordBus.gain.setValueAtTime(0.0001, time);
  chordBus.gain.linearRampToValueAtTime(
    perVoiceGain,
    time + (style === 'lounge_pad' ? 0.025 : 0.005)
  );
  chordBus.gain.exponentialRampToValueAtTime(0.0001, stopTime);

  chordBus.connect(filter);
  filter.connect(dest);

  midiNotes.forEach((note, idx) => {
    const osc = ctx.createOscillator();
    if (style === 'lounge_pad') {
      osc.setPeriodicWave(res.pulseWaves[idx % 2 === 0 ? '50' : '25']);
    } else if (style === 'boss_hit') {
      osc.type = 'sawtooth';
    } else {
      osc.setPeriodicWave(res.pulseWaves['25']);
    }
    // わずかなデチューンで16bitステレオコーラス風の広がりを作る
    const detuneCents = (idx - (midiNotes.length - 1) / 2) * 5.5;
    osc.frequency.setValueAtTime(midiToFreq(note), time);
    osc.detune.setValueAtTime(detuneCents, time);

    osc.connect(chordBus);
    osc.start(time);
    osc.stop(stopTime + 0.01);
  });
}

/**
 * 7. ドーパミン高速チップアルペジエーター（12.5% ナローパルス＋高域キラメキ）
 * `comboIntensity` に応じて32分音符まで加速し、倍率爆発時のトランス感を生む。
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

  const res = getSynthResources(ctx);
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();

  osc.setPeriodicWave(res.pulseWaves['12.5']);
  const freq = midiToFreq(midiNote);
  osc.frequency.setValueAtTime(freq, time);

  const stopTime = time + Math.max(0.022, duration);
  const peak = (0.045 + clIntensity * 0.135);

  amp.gain.setValueAtTime(0.0001, time);
  amp.gain.linearRampToValueAtTime(peak, time + 0.002);
  amp.gain.exponentialRampToValueAtTime(0.0001, stopTime);

  osc.connect(amp);
  amp.connect(dest);

  osc.start(time);
  osc.stop(stopTime + 0.008);

  // 高コンボ時（intensity > 0.65）はさらに5度/オクターブ上のクリスタル倍音を極薄ブレンド
  if (clIntensity > 0.65) {
    const bellOsc = ctx.createOscillator();
    const bellGain = ctx.createGain();
    bellOsc.type = 'triangle';
    bellOsc.frequency.setValueAtTime(freq * 2, time);
    const bellPeak = (clIntensity - 0.65) * 0.16;
    bellGain.gain.setValueAtTime(0.0001, time);
    bellGain.gain.linearRampToValueAtTime(bellPeak, time + 0.002);
    bellGain.gain.exponentialRampToValueAtTime(0.0001, time + Math.min(0.045, duration));

    bellOsc.connect(bellGain);
    bellGain.connect(dest);
    bellOsc.start(time);
    bellOsc.stop(time + Math.min(0.05, duration + 0.008));
  }
}
