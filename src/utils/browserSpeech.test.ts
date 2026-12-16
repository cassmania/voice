import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeSpeechUtteranceParams,
  guessVoiceGender,
  isKoreanVoice,
  pickAutoBrowserVoice,
  prepareFreeSpeechText,
  sortKoreanVoices,
  splitIntoSpeechChunks,
  type BrowserVoiceOption,
} from './browserSpeech';

const sampleVoices: BrowserVoiceOption[] = [
  { voiceURI: 'en-us', name: 'Samantha', lang: 'en-US', localService: true },
  { voiceURI: 'ko-plain', name: 'Korean Basic', lang: 'ko-KR', localService: true },
  { voiceURI: 'ko-injoon', name: 'Microsoft InJoon Online (Natural) - Korean', lang: 'ko-KR', localService: false },
  { voiceURI: 'ko-sunhi', name: 'Microsoft SunHi Online (Natural) - Korean', lang: 'ko-KR', localService: false },
];

test('sortKoreanVoices prioritizes preferred Korean voices and guessVoiceGender matches hints', () => {
  assert.equal(isKoreanVoice(sampleVoices[0]), false);
  assert.equal(isKoreanVoice(sampleVoices[2]), true);
  const sorted = sortKoreanVoices(sampleVoices);
  assert.ok(isKoreanVoice(sorted[0]));
  assert.equal(sorted[sorted.length - 1].voiceURI, 'en-us');
  assert.equal(guessVoiceGender(sampleVoices[2]), 'm');
  assert.equal(guessVoiceGender(sampleVoices[3]), 'f');
  assert.equal(guessVoiceGender(sampleVoices[1]), null);
});

test('pickAutoBrowserVoice matches gender and avoids repeating Speaker A voice when possible', () => {
  assert.equal(pickAutoBrowserVoice([], 'f', 0), null);
  const male = pickAutoBrowserVoice(sampleVoices, 'm', 0);
  assert.equal(male?.voiceURI, 'ko-injoon');
  const female = pickAutoBrowserVoice(sampleVoices, 'f', 0, male?.voiceURI);
  assert.equal(female?.voiceURI, 'ko-sunhi');
  const altMale = pickAutoBrowserVoice(sampleVoices, 'm', 0, 'ko-injoon');
  assert.notEqual(altMale?.voiceURI, 'ko-injoon');

  const singleOnly: BrowserVoiceOption[] = [sampleVoices[1]];
  assert.equal(pickAutoBrowserVoice(singleOnly, 'f', 0, 'ko-plain')?.voiceURI, 'ko-plain');
});

test('computeSpeechUtteranceParams maps pitch, speed, emotion, and extra offset within safe bounds', () => {
  const neutral = computeSpeechUtteranceParams({
    pitch: 0,
    speed: 1.0,
    emotion: 'neutral',
    emotionIntensity: 100,
    pause: 1.0,
  });
  assert.deepEqual(neutral, { rate: 1, pitch: 1, pauseMs: 280 });

  const excited = computeSpeechUtteranceParams(
    { pitch: 2, speed: 1.15, emotion: 'excited', emotionIntensity: 100, pause: 0.7 },
    0.15,
  );
  assert.ok(excited.pitch > neutral.pitch && excited.pitch <= 1.85);
  assert.ok(excited.rate > neutral.rate && excited.rate <= 1.85);
  assert.ok(excited.pauseMs < neutral.pauseMs);

  const clampedLow = computeSpeechUtteranceParams(
    { pitch: -6, speed: 0.5, emotion: 'sad', emotionIntensity: 100, pause: 2.5 },
    -1,
  );
  assert.equal(clampedLow.pitch, 0.45);
  assert.ok(clampedLow.rate >= 0.55);
  assert.equal(clampedLow.pauseMs, 504);
});

test('prepareFreeSpeechText and splitIntoSpeechChunks strip vocal tags and keep chunks bounded', () => {
  const clean = prepareFreeSpeechText('BTC +12% <laugh> <sigh> |mhm|!', true);
  assert.ok(!clean.includes('<laugh>'));
  assert.ok(!clean.includes('|mhm|'));
  assert.match(clean, /비티씨/);
  assert.match(clean, /퍼센트/);

  const longText = '첫 번째 문장입니다. 두 번째 문장도 길게 이어서 작성해 봅니다. 세 번째 문장은 마지막입니다!';
  const chunks = splitIntoSpeechChunks(longText, 30);
  assert.ok(chunks.length >= 2);
  for (const c of chunks) {
    assert.ok(c.length <= 30, `chunk too long: ${c.length}`);
  }
});
