import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeKoreanSpeech, readNative, readSino } from './koreanNorm';

test('reads Korean sino and native numbers accurately', () => {
  assert.equal(readSino('0'), '영');
  assert.equal(readSino('10000'), '만');
  assert.equal(readSino('48300'), '사만팔천삼백');
  assert.equal(readNative(4, true), '네');
  assert.equal(readNative(20, true), '스무');
});

test('normalizes coinchart market briefing numbers, units, and tickers', () => {
  const input =
    '비트코인은 현재 48,300달러이고, 4시간봉 RSI는 62입니다. 거래량은 12.5% 늘었고 FOMC는 12월 17일 오후 2시, 3~5개 구간입니다.';
  const out = normalizeKoreanSpeech(input);
  assert.match(out, /사만팔천삼백 달러/);
  assert.match(out, /네 시간봉/);
  assert.match(out, /알에스아이/);
  assert.match(out, /육십이/);
  assert.match(out, /십이 점 오 퍼센트/);
  assert.match(out, /에프오엠씨/);
  assert.match(out, /두 시/);
  assert.match(out, /세에서 다섯 개/);
});

test('handles special Korean month readings and currency prefixes', () => {
  const out = normalizeKoreanSpeech('6월과 10월에 $48.3K 돌파, -2.5% 조정.');
  assert.match(out, /유월/);
  assert.match(out, /시월/);
  assert.match(out, /사만팔천삼백 달러/);
  assert.match(out, /마이너스 이 점 오 퍼센트/);
});

test('preserves Gemini TTS vocal tags and backchanneling cues verbatim', () => {
  const input = '야 <laugh> RSI가 62라는데 |mhm| 3개만 사자 <sigh>!';
  const out = normalizeKoreanSpeech(input);
  assert.ok(out.includes('<laugh>'));
  assert.ok(out.includes('|mhm|'));
  assert.ok(out.includes('<sigh>'));
  assert.match(out, /알에스아이/);
  assert.match(out, /세 개/);
});
