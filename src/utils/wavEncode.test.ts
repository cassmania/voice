import test from 'node:test';
import assert from 'node:assert/strict';
import {
  base64ToUint8Array,
  encodeMonoWav,
  estimateWavDurationSec,
  extractWaveformPeaks,
  uint8ArrayToBase64,
} from './wavEncode';

test('encodeMonoWav produces a valid 44-byte RIFF/WAVE header and clamps samples', () => {
  const samples = new Float32Array([0, 0.5, -0.5, 2.0, -2.0]);
  const wav = encodeMonoWav(samples, 24000);
  assert.equal(wav.byteLength, 44 + samples.length * 2);
  const header = String.fromCharCode(...wav.subarray(0, 4));
  const wave = String.fromCharCode(...wav.subarray(8, 12));
  assert.equal(header, 'RIFF');
  assert.equal(wave, 'WAVE');

  const view = new DataView(wav.buffer);
  assert.equal(view.getUint32(24, true), 24000);
  assert.equal(view.getInt16(44 + 6, true), 32767);
  assert.equal(view.getInt16(44 + 8, true), -32768);
});

test('estimateWavDurationSec computes duration accurately', () => {
  const wav = encodeMonoWav(new Float32Array(24000), 24000);
  assert.equal(estimateWavDurationSec(wav), 1);
  assert.equal(estimateWavDurationSec(new Uint8Array(10)), 0);
});

test('extractWaveformPeaks normalizes into [0.08, 1]', () => {
  const samples = new Float32Array(400);
  for (let i = 0; i < 400; i++) samples[i] = i < 200 ? 0.1 : 0.8;
  const peaks = extractWaveformPeaks(samples, 10);
  assert.equal(peaks.length, 10);
  assert.ok(peaks.every((p) => p >= 0.08 && p <= 1));
  assert.ok(peaks[9] > peaks[0]);
});

test('base64 roundtrip preserves bytes', () => {
  const original = new Uint8Array([0, 1, 127, 128, 255, 42]);
  const encoded = uint8ArrayToBase64(original);
  const decoded = base64ToUint8Array(encoded);
  assert.deepEqual([...decoded], [...original]);
});
