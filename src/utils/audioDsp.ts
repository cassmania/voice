import type { AcousticStats, FxPresetId, VoiceSettings } from '../types/voice.ts';
import { encodeMonoWav } from './wavEncode.ts';

function makeSoftClipCurve(amount: number): Float32Array<ArrayBuffer> {
  const n = 2048;
  const curve = new Float32Array(new ArrayBuffer(n * 4));
  const k = Math.max(1, amount);
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / n - 1;
    curve[i] = ((1 + k) * x) / (1 + k * Math.abs(x));
  }
  return curve;
}

function createImpulseResponse(ctx: BaseAudioContext, seconds: number, decay: number): AudioBuffer {
  const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let seed = 1337;
  const nextRand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed / 1073741823.5) - 1;
  };
  for (let i = 0; i < length; i++) {
    const env = Math.pow(1 - i / length, decay);
    data[i] = nextRand() * env * 0.5;
  }
  return buffer;
}

function buildFxChain(
  ctx: OfflineAudioContext,
  source: AudioBufferSourceNode,
  fx: FxPresetId,
  tone: number,
  duration: number,
): AudioNode {
  let tail: AudioNode = source;

  // Base tilt EQ controlled by tone slider (-6 warm .. +6 bright)
  if (Math.abs(tone) >= 0.25) {
    const lowShelf = ctx.createBiquadFilter();
    lowShelf.type = 'lowshelf';
    lowShelf.frequency.value = 320;
    lowShelf.gain.value = -tone * 0.55;

    const highShelf = ctx.createBiquadFilter();
    highShelf.type = 'highshelf';
    highShelf.frequency.value = 3200;
    highShelf.gain.value = tone * 0.85;

    tail.connect(lowShelf);
    lowShelf.connect(highShelf);
    tail = highShelf;
  }

  switch (fx) {
    case 'radio': {
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 110;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 5400;
      const warmth = ctx.createBiquadFilter();
      warmth.type = 'peaking';
      warmth.frequency.value = 260;
      warmth.gain.value = 3.5;
      const presence = ctx.createBiquadFilter();
      presence.type = 'peaking';
      presence.frequency.value = 2600;
      presence.gain.value = 2.5;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -24;
      comp.ratio.value = 6;
      comp.attack.value = 0.005;
      comp.release.value = 0.14;
      tail.connect(hp);
      hp.connect(lp);
      lp.connect(warmth);
      warmth.connect(presence);
      presence.connect(comp);
      tail = comp;
      break;
    }
    case 'megaphone': {
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 620;
      const bp = ctx.createBiquadFilter();
      bp.type = 'peaking';
      bp.frequency.value = 1850;
      bp.Q.value = 1.4;
      bp.gain.value = 8;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 3100;
      const shaper = ctx.createWaveShaper();
      shaper.curve = makeSoftClipCurve(18);
      shaper.oversample = '2x';
      const trim = ctx.createGain();
      trim.gain.value = 0.72;
      tail.connect(hp);
      hp.connect(bp);
      bp.connect(shaper);
      shaper.connect(lp);
      lp.connect(trim);
      tail = trim;
      break;
    }
    case 'phone': {
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 380;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 2900;
      const shaper = ctx.createWaveShaper();
      shaper.curve = makeSoftClipCurve(6);
      tail.connect(hp);
      hp.connect(lp);
      lp.connect(shaper);
      tail = shaper;
      break;
    }
    case 'lofi': {
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 4200;
      const warm = ctx.createBiquadFilter();
      warm.type = 'lowshelf';
      warm.frequency.value = 280;
      warm.gain.value = 2.8;
      const shaper = ctx.createWaveShaper();
      shaper.curve = makeSoftClipCurve(3.5);
      const dry = ctx.createGain();
      dry.gain.value = 0.85;
      const wet = ctx.createGain();
      wet.gain.value = 0.16;
      const conv = ctx.createConvolver();
      conv.buffer = createImpulseResponse(ctx, 0.55, 4.2);
      const sum = ctx.createGain();
      tail.connect(warm);
      warm.connect(shaper);
      shaper.connect(lp);
      lp.connect(dry);
      lp.connect(conv);
      conv.connect(wet);
      dry.connect(sum);
      wet.connect(sum);
      tail = sum;
      break;
    }
    case 'whisper': {
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 95;
      const air = ctx.createBiquadFilter();
      air.type = 'highshelf';
      air.frequency.value = 5200;
      air.gain.value = 4.2;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -28;
      comp.ratio.value = 4.5;
      const gain = ctx.createGain();
      gain.gain.value = 1.1;
      tail.connect(hp);
      hp.connect(air);
      air.connect(comp);
      comp.connect(gain);
      tail = gain;
      break;
    }
    case 'cave': {
      const dry = ctx.createGain();
      dry.gain.value = 0.72;
      const wet = ctx.createGain();
      wet.gain.value = 0.42;
      const conv = ctx.createConvolver();
      conv.buffer = createImpulseResponse(ctx, 1.45, 2.6);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 3400;
      const low = ctx.createBiquadFilter();
      low.type = 'lowshelf';
      low.frequency.value = 220;
      low.gain.value = 3;
      const sum = ctx.createGain();
      tail.connect(low);
      low.connect(dry);
      low.connect(conv);
      conv.connect(lp);
      lp.connect(wet);
      dry.connect(sum);
      wet.connect(sum);
      tail = sum;
      break;
    }
    case 'robot': {
      // Metallic ring modulation + short slapback comb delay
      const carrier = ctx.createOscillator();
      carrier.type = 'sine';
      carrier.frequency.value = 68;
      const modGain = ctx.createGain();
      modGain.gain.value = 0.52;
      const ring = ctx.createGain();
      ring.gain.value = 0.48;
      carrier.connect(modGain);
      modGain.connect(ring.gain);
      carrier.start(0);
      carrier.stop(duration + 0.5);

      const delay = ctx.createDelay(0.05);
      delay.delayTime.value = 0.011;
      const fb = ctx.createGain();
      fb.gain.value = 0.36;
      delay.connect(fb);
      fb.connect(delay);

      const sum = ctx.createGain();
      const dry = ctx.createGain();
      dry.gain.value = 0.65;
      const wet = ctx.createGain();
      wet.gain.value = 0.45;
      tail.connect(ring);
      ring.connect(dry);
      ring.connect(delay);
      delay.connect(wet);
      dry.connect(sum);
      wet.connect(sum);
      tail = sum;
      break;
    }
    case 'clean':
    default:
      break;
  }

  // Gentle master limiter so FX never clip
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -2;
  limiter.knee.value = 6;
  limiter.ratio.value = 12;
  limiter.attack.value = 0.002;
  limiter.release.value = 0.08;
  tail.connect(limiter);
  return limiter;
}

export async function renderProcessedAudio(
  rawBlob: Blob,
  settings: Pick<VoiceSettings, 'fx' | 'tone' | 'pitch' | 'speed'>,
): Promise<{ blob: Blob; samples: Float32Array; durationSec: number }> {
  const arrayBuffer = await rawBlob.arrayBuffer();
  const sampleRate = 24000;
  const decodeCtx = new OfflineAudioContext(1, 1, sampleRate);
  const decoded = await decodeCtx.decodeAudioData(arrayBuffer.slice(0));

  const pitchSemitones = Math.max(-6, Math.min(6, settings.pitch || 0));
  const rateFromPitch = Math.pow(2, pitchSemitones / 12);
  const needsDsp = settings.fx !== 'clean' || Math.abs(settings.tone) >= 0.25 || Math.abs(pitchSemitones) >= 0.25;

  if (!needsDsp) {
    const channel = decoded.getChannelData(0);
    return {
      blob: rawBlob,
      samples: new Float32Array(channel),
      durationSec: decoded.duration,
    };
  }

  const tailPad = settings.fx === 'cave' ? 1.4 : settings.fx === 'lofi' ? 0.5 : 0.12;
  const effectiveDuration = decoded.duration / rateFromPitch;
  const outLength = Math.max(1, Math.ceil((effectiveDuration + tailPad) * decoded.sampleRate));

  const offline = new OfflineAudioContext(1, outLength, decoded.sampleRate);
  const source = offline.createBufferSource();
  source.buffer = decoded;
  source.playbackRate.value = rateFromPitch;

  const endNode = buildFxChain(offline, source, settings.fx, settings.tone, effectiveDuration);
  endNode.connect(offline.destination);
  source.start(0);

  const rendered = await offline.startRendering();
  const samples = rendered.getChannelData(0);

  // Soft peak normalize to -1 dBFS so megaphone/radio levels stay consistent
  let peak = 0;
  for (let i = 0; i < samples.length; i++) {
    const a = Math.abs(samples[i]);
    if (a > peak) peak = a;
  }
  const normalized = new Float32Array(samples.length);
  const scale = peak > 0.01 ? Math.min(1.6, 0.89 / peak) : 1;
  for (let i = 0; i < samples.length; i++) {
    normalized[i] = samples[i] * scale;
  }

  const wavBytes = encodeMonoWav(normalized, decoded.sampleRate);
  const wavBuffer = wavBytes.buffer.slice(wavBytes.byteOffset, wavBytes.byteOffset + wavBytes.byteLength) as ArrayBuffer;
  return {
    blob: new Blob([wavBuffer], { type: 'audio/wav' }),
    samples: normalized,
    durationSec: normalized.length / decoded.sampleRate,
  };
}

function estimateFramePitch(frame: Float32Array, sampleRate: number): number | null {
  const size = frame.length;
  let rms = 0;
  for (let i = 0; i < size; i++) rms += frame[i] * frame[i];
  rms = Math.sqrt(rms / size);
  if (rms < 0.018) return null;

  const minLag = Math.floor(sampleRate / 380);
  const maxLag = Math.min(size - 1, Math.floor(sampleRate / 65));
  let bestLag = -1;
  let bestCorr = 0;

  for (let lag = minLag; lag <= maxLag; lag++) {
    let corr = 0;
    let normA = 0;
    let normB = 0;
    for (let i = 0; i < size - lag; i++) {
      const a = frame[i];
      const b = frame[i + lag];
      corr += a * b;
      normA += a * a;
      normB += b * b;
    }
    const denom = Math.sqrt(normA * normB);
    if (denom > 0) {
      const r = corr / denom;
      if (r > bestCorr) {
        bestCorr = r;
        bestLag = lag;
      }
    }
  }

  if (bestLag < 0 || bestCorr < 0.58) return null;
  return sampleRate / bestLag;
}

export async function analyzeAudioAcoustics(file: File): Promise<AcousticStats> {
  const buffer = await file.arrayBuffer();
  const ctx = new OfflineAudioContext(1, 1, 24000);
  const decoded = await ctx.decodeAudioData(buffer.slice(0));
  const data = decoded.getChannelData(0);
  const sr = decoded.sampleRate;

  const maxSamples = Math.min(data.length, sr * 25);
  const frameSize = 1024;
  const hop = 512;
  const pitches: number[] = [];
  let zcrSum = 0;
  let voicedFrames = 0;
  let syllablePeaks = 0;
  let prevEnergy = 0;
  let rising = false;

  for (let i = 0; i + frameSize < maxSamples; i += hop) {
    const frame = data.subarray(i, i + frameSize);
    let energy = 0;
    let zcr = 0;
    for (let j = 1; j < frameSize; j++) {
      energy += frame[j] * frame[j];
      if ((frame[j] >= 0) !== (frame[j - 1] >= 0)) zcr++;
    }
    energy = Math.sqrt(energy / frameSize);
    if (energy > 0.02) {
      voicedFrames++;
      zcrSum += zcr / frameSize;
      if (energy > prevEnergy * 1.15) {
        rising = true;
      } else if (rising && energy < prevEnergy * 0.88 && energy > 0.035) {
        syllablePeaks++;
        rising = false;
      }
      if (voicedFrames % 2 === 0) {
        const f0 = estimateFramePitch(frame, sr);
        if (f0) pitches.push(f0);
      }
    }
    prevEnergy = energy;
  }

  pitches.sort((a, b) => a - b);
  const pitchHz = pitches.length ? Math.round(pitches[Math.floor(pitches.length * 0.5)]) : 155;
  const lowP = pitches.length ? pitches[Math.floor(pitches.length * 0.15)] : pitchHz - 20;
  const highP = pitches.length ? pitches[Math.floor(pitches.length * 0.85)] : pitchHz + 25;
  const pitchRangeHz = Math.max(10, Math.round(highP - lowP));

  const avgZcr = voicedFrames > 0 ? zcrSum / voicedFrames : 0.06;
  const brightnessHz = Math.round(Math.min(4800, Math.max(700, avgZcr * sr * 0.55)));
  const brightnessLabel = brightnessHz >= 2400 ? '또렷·밝음' : brightnessHz <= 1350 ? '따뜻·묵직함' : '균형 잡힘';

  const voicedSec = Math.max(0.5, (voicedFrames * hop) / sr);
  const rate = syllablePeaks / voicedSec;
  const speechRateLabel = rate >= 4.2 ? '빠른 편' : rate <= 2.3 ? '느긋한 편' : '보통';

  return {
    pitchHz,
    pitchRangeHz,
    brightnessLabel,
    brightnessHz,
    speechRateLabel,
    durationSec: decoded.duration,
  };
}

export function playTestBeep(): void {
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return;
  const ctx = new AudioCtx();
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(523.25, ctx.currentTime);
  osc.frequency.exponentialRampToValueAtTime(659.25, ctx.currentTime + 0.16);
  gain.gain.setValueAtTime(0.001, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.14, ctx.currentTime + 0.03);
  gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.34);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + 0.35);
  osc.onended = () => {
    ctx.close().catch(() => {});
  };
}
