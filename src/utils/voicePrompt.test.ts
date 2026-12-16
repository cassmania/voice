import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyEmotionToneSuggestion,
  buildStyleDirection,
  classifyGeminiQuotaError,
  computeLivePlaybackRate,
  countSpeakableChars,
  detectActiveTonePreset,
  formatRetryWaitKorean,
  formatTimecode,
  getBriefingFormatInstruction,
  getDialogueSpeakerNotice,
  groupPersonasForSelect,
  hasVoiceDirectionChanged,
  isBriefingUpToDate,
  normalizeVoiceSettings,
  parseRetrySeconds,
  resolveBriefingSource,
  sanitizeFilename,
  stripVocalTagsForLite,
  validateScriptInput,
} from './voicePrompt';
import type { AdaptedBriefingMeta, VoicePersona, VoiceSettings } from '../types/voice';

const baseSettings: VoiceSettings = {
  emotion: 'neutral',
  emotionIntensity: 70,
  speed: 1.0,
  pitch: 0,
  tone: 0,
  energy: 50,
  rasp: 30,
  pause: 1.0,
  fx: 'clean',
  customDirection: '',
  blendVoiceId: null,
  blendRatio: 35,
};

test('buildStyleDirection composes primary, blend, modifiers, and director note', () => {
  const dir = buildStyleDirection(
    { name: '느와르 탐정', stylePrompt: 'Gravelly noir baritone' },
    {
      ...baseSettings,
      speed: 1.28,
      energy: 92,
      rasp: 85,
      blendVoiceId: 'host',
      blendRatio: 40,
      customDirection: '끝말을 살짝 올리며 비꼬듯이',
    },
    { name: '쇼호스트', stylePrompt: 'Excited retro TV host' },
  );
  assert.match(dir, /Gravelly noir baritone/);
  assert.doesNotMatch(dir, /Emotional expression/);
  assert.match(dir, /60% primary character essence fused with 40% influence/);
  assert.match(dir, /Excited retro TV host/);
  assert.match(dir, /rapid, urgent/);
  assert.match(dir, /highly theatrical/);
  assert.match(dir, /heavy gravelly rasp/);
  assert.match(dir, /끝말을 살짝 올리며 비꼬듯이/);
});

test('buildStyleDirection embeds scaled emotion direction when emotion is selected', () => {
  const joyful = buildStyleDirection(
    { name: '국밥집 이모', stylePrompt: 'Warm gruff owner' },
    { ...baseSettings, emotion: 'joy', emotionIntensity: 90, speed: 0.65, pitch: -4.5 },
  );
  assert.match(joyful, /Emotional expression \(intense, unmistakable, 90% intensity\): joyful/);
  assert.match(joyful, /extremely slow/);
  assert.match(joyful, /very deep, low resonant/);

  const subtleSad = buildStyleDirection(
    { name: '책방 주인', stylePrompt: 'Soft keeper' },
    { ...baseSettings, emotion: 'sad', emotionIntensity: 25 },
  );
  assert.match(subtleSad, /subtle, understated, 25% intensity.*sorrowful/);
});

test('applyEmotionToneSuggestion is deterministic and clamped', () => {
  const defaults = { speed: 1.05, pitch: -1, tone: -1, energy: 78, rasp: 72, pause: 0.9, fx: 'clean' as const };
  const angryA = applyEmotionToneSuggestion(defaults, 'anger', 70);
  const angryB = applyEmotionToneSuggestion(defaults, 'anger', 70);
  assert.deepEqual(angryA, angryB);
  assert.equal(angryA.energy, 100);
  assert.equal(angryA.rasp, 90);
  assert.ok(angryA.speed > defaults.speed);

  const backToNeutral = applyEmotionToneSuggestion(defaults, 'neutral', 100);
  assert.equal(backToNeutral.pitch, defaults.pitch);
  assert.equal(backToNeutral.speed, defaults.speed);
});

test('detectActiveTonePreset identifies matching preset or null on custom values', () => {
  const defaults = { pitch: -1, speed: 1.05, tone: -1 };
  assert.equal(detectActiveTonePreset(defaults, defaults), 'default');
  assert.equal(detectActiveTonePreset({ pitch: -2.5, speed: 0.88, tone: -2 }, defaults), 'deep');
  assert.equal(detectActiveTonePreset({ pitch: 2, speed: 1.12, tone: 2 }, defaults), 'bright');
  assert.equal(detectActiveTonePreset({ pitch: 0.5, speed: 1.25, tone: 3 }, defaults), 'crisp');
  assert.equal(detectActiveTonePreset({ pitch: 3.5, speed: 1.32, tone: 0 }, defaults), null);
});

test('normalizeVoiceSettings safely backfills legacy records and clamps bounds', () => {
  const legacy = normalizeVoiceSettings({ speed: 2.5, pitch: -99, energy: 40, fx: 'radio' });
  assert.equal(legacy.emotion, 'neutral');
  assert.equal(legacy.emotionIntensity, 70);
  assert.equal(legacy.speed, 1.5);
  assert.equal(legacy.pitch, -6);
  assert.equal(legacy.fx, 'radio');

  const invalid = normalizeVoiceSettings({ emotion: 'unknown' as VoiceSettings['emotion'], fx: 'bogus' as VoiceSettings['fx'] });
  assert.equal(invalid.emotion, 'neutral');
  assert.equal(invalid.fx, 'clean');
});

test('computeLivePlaybackRate and hasVoiceDirectionChanged behave cleanly', () => {
  assert.equal(computeLivePlaybackRate(1.2, 1.0), 1.2);
  assert.equal(computeLivePlaybackRate(0.6, 1.2), 0.5);
  assert.equal(computeLivePlaybackRate(1.5, 0.5), 2);
  assert.equal(computeLivePlaybackRate(NaN, 1.0), 1);

  assert.equal(hasVoiceDirectionChanged(baseSettings, null), false);
  assert.equal(hasVoiceDirectionChanged({ ...baseSettings, fx: 'radio', pitch: 3, tone: -2 }, baseSettings), false);
  assert.equal(hasVoiceDirectionChanged({ ...baseSettings, emotion: 'anger' }, baseSettings), true);
  assert.equal(hasVoiceDirectionChanged({ ...baseSettings, speed: 1.2 }, baseSettings), true);
  assert.equal(hasVoiceDirectionChanged({ ...baseSettings, emotionIntensity: 95 }, baseSettings), false);
});

test('formatTimecode, sanitizeFilename, and parseRetrySeconds work cleanly', () => {
  assert.equal(formatTimecode(0), '0:00');
  assert.equal(formatTimecode(73.8), '1:13');
  assert.equal(formatTimecode(-5), '0:00');
  assert.equal(sanitizeFilename('시장 국밥집 이모 / take#1!'), '시장_국밥집_이모_take_1');
  assert.equal(parseRetrySeconds('Please retry in 34.2s or upgrade'), 35);
  assert.equal(parseRetrySeconds('Please retry in 8h49m59s or upgrade'), 8 * 3600 + 49 * 60 + 59);
  assert.equal(parseRetrySeconds('Please retry in 12m3s'), 723);
  assert.equal(parseRetrySeconds('No retry info'), null);
  assert.equal(formatRetryWaitKorean(35), '35초');
  assert.equal(formatRetryWaitKorean(125), '3분');
  assert.equal(formatRetryWaitKorean(8 * 3600 + 50 * 60), '8시간 50분');
  assert.match(getDialogueSpeakerNotice({ id: 'a', baseVoice: 'Puck' }, { id: 'a', baseVoice: 'Puck' }) ?? '', /같은 캐릭터/);
  assert.match(getDialogueSpeakerNotice({ id: 'a', baseVoice: 'Puck' }, { id: 'b', baseVoice: 'Puck' }) ?? '', /같은 기본 성대/);
  assert.equal(getDialogueSpeakerNotice({ id: 'a', baseVoice: 'Puck' }, { id: 'b', baseVoice: 'Kore' }), null);
});

test('validateScriptInput rejects empty and oversized scripts', () => {
  assert.ok(validateScriptInput('single', '   ', []));
  assert.equal(validateScriptInput('single', '안녕', []), null);
  assert.ok(validateScriptInput('single', '가'.repeat(2600), []));
  assert.ok(validateScriptInput('dialogue', '', [{ id: '1', speaker: 'A', text: '   ' }]));
  assert.equal(validateScriptInput('dialogue', '', [{ id: '1', speaker: 'A', text: '안녕' }]), null);
});

test('countSpeakableChars excludes vocal cues', () => {
  assert.equal(countSpeakableChars('안녕 <laugh> |mhm|!', 'single', []), 4);
});

test('briefing helpers format instructions, check freshness, and preserve original source', () => {
  assert.match(getBriefingFormatInstruction('short'), /120–190 Korean characters/);
  assert.match(getBriefingFormatInstruction('hook'), /attention-grabbing 1-sentence hook/);
  assert.match(getBriefingFormatInstruction('standard'), /spoken briefing/);

  const meta: AdaptedBriefingMeta = {
    mode: 'single',
    personaId: 'noir-detective',
    personaName: '느와르 탐정',
    format: 'short',
    sourceText: '비트코인 48,300달러',
  };
  assert.equal(isBriefingUpToDate(meta, { mode: 'single', personaId: 'noir-detective', format: 'short' }), true);
  assert.equal(isBriefingUpToDate(meta, { mode: 'single', personaId: 'gukbap-auntie', format: 'short' }), false);
  assert.equal(isBriefingUpToDate(meta, { mode: 'single', personaId: 'noir-detective', format: 'hook' }), false);
  assert.equal(isBriefingUpToDate(null, { mode: 'single', personaId: 'noir-detective', format: 'short' }), false);

  assert.equal(resolveBriefingSource(meta, 'single', '비 오는 밤, 48,300달러...', []), '비트코인 48,300달러');
  assert.equal(resolveBriefingSource(null, 'single', '  새 브리핑  ', []), '새 브리핑');
  assert.equal(
    resolveBriefingSource(null, 'dialogue', '', [
      { id: '1', speaker: 'A', text: '안녕' },
      { id: '2', speaker: 'B', text: '   ' },
      { id: '3', speaker: 'B', text: '반가워' },
    ]),
    'A: 안녕\nB: 반가워',
  );
});

test('groupPersonasForSelect separates featured, directory, and custom personas', () => {
  const mk = (id: string, extra: Partial<VoicePersona> = {}) =>
    ({ id, name: id, ...extra }) as VoicePersona;
  const grouped = groupPersonasForSelect([
    mk('f1', { featured: true }),
    mk('d1'),
    mk('c1', { isCustom: true }),
    mk('f2', { featured: true, isCustom: true }),
  ]);
  assert.deepEqual(grouped.featured.map((p) => p.id), ['f1']);
  assert.deepEqual(grouped.directory.map((p) => p.id), ['d1']);
  assert.deepEqual(grouped.custom.map((p) => p.id), ['c1', 'f2']);
});

test('classifyGeminiQuotaError, retry rollover, and stripVocalTagsForLite work cleanly', () => {
  assert.equal(parseRetrySeconds('Please retry in 8h.'), 28800);
  assert.equal(parseRetrySeconds('Please retry in 8h32m37s.'), 30757);
  assert.equal(formatRetryWaitKorean(7190), '2시간');
  assert.equal(formatRetryWaitKorean(30757), '8시간 33분');

  const daily = classifyGeminiQuotaError(
    429,
    'Rate limit exceeded for model gemini-3.8-flash-tts (limit: 10 requests per day on Free Tier). Please retry in 8h32m37s',
  );
  assert.deepEqual(daily, { kind: 'DAILY_QUOTA', retryAfterSec: 30757 });

  const rpm = classifyGeminiQuotaError(429, 'RESOURCE_EXHAUSTED: please retry in 18s');
  assert.deepEqual(rpm, { kind: 'RATE_LIMIT', retryAfterSec: 18 });

  const other = classifyGeminiQuotaError(500, 'Internal error');
  assert.deepEqual(other, { kind: null, retryAfterSec: null });

  assert.equal(stripVocalTagsForLite('안녕 <laugh> <sigh> |mhm| 반가워'), '안녕 … 반가워');
});
