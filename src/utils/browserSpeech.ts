import type { EmotionId, VoiceGender, VoiceSettings } from '../types/voice.ts';
import { normalizeKoreanSpeech } from './koreanNorm.ts';
import { stripVocalTagsForLite } from './voicePrompt.ts';

export interface BrowserVoiceOption {
  voiceURI: string;
  name: string;
  lang: string;
  localService: boolean;
}

const PREFERRED_KO_VOICE_PATTERNS = [
  /natural/i,
  /google.*한국/i,
  /google.*ko/i,
  /sunhi/i,
  /injoon/i,
  /yuna/i,
  /sora/i,
  /hyunsu/i,
  /bongjin/i,
  /seohyeon/i,
  /jimin/i,
  /heami/i,
];

const MALE_VOICE_HINT = /injoon|bongjin|hyunsu|gookmin|male|남성|남자|minsu|준서|인준|봉진|현수|국민/i;
const FEMALE_VOICE_HINT = /sunhi|heami|yuna|sora|seohyeon|jimin|soonbok|yujin|female|여성|여자|유나|소라|선희|혜미|서현|지민|순복|유진/i;

const EMOTION_SPEECH_DELTA: Record<EmotionId, { pitch: number; rate: number }> = {
  neutral: { pitch: 0, rate: 0 },
  joy: { pitch: 0.14, rate: 0.08 },
  sad: { pitch: -0.16, rate: -0.12 },
  anger: { pitch: 0.08, rate: 0.14 },
  calm: { pitch: -0.06, rate: -0.09 },
  excited: { pitch: 0.22, rate: 0.18 },
  surprise: { pitch: 0.26, rate: 0.1 },
  fear: { pitch: 0.16, rate: 0.06 },
};

function clamp(n: number, min: number, max: number): number {
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, n));
}

export function isKoreanVoice(voice: Pick<BrowserVoiceOption, 'lang' | 'name'>): boolean {
  return /^ko(?:-|_|$)/i.test(voice.lang.trim()) || /한국|korean/i.test(voice.name);
}

export function guessVoiceGender(voice: Pick<BrowserVoiceOption, 'name'>): VoiceGender | null {
  if (MALE_VOICE_HINT.test(voice.name)) return 'm';
  if (FEMALE_VOICE_HINT.test(voice.name)) return 'f';
  return null;
}

function voiceQualityScore(voice: BrowserVoiceOption): number {
  if (!isKoreanVoice(voice)) return -100;
  for (let i = 0; i < PREFERRED_KO_VOICE_PATTERNS.length; i += 1) {
    if (PREFERRED_KO_VOICE_PATTERNS[i].test(voice.name)) {
      return 100 - i;
    }
  }
  return voice.localService ? 10 : 20;
}

export function sortKoreanVoices(voices: BrowserVoiceOption[]): BrowserVoiceOption[] {
  return [...voices].sort((a, b) => {
    const diff = voiceQualityScore(b) - voiceQualityScore(a);
    if (diff !== 0) return diff;
    return a.name.localeCompare(b.name, 'ko');
  });
}

export function pickAutoBrowserVoice(
  voices: BrowserVoiceOption[],
  gender: VoiceGender,
  personaIndex: number,
  excludeUri?: string | null,
): BrowserVoiceOption | null {
  if (voices.length === 0) return null;
  const sorted = sortKoreanVoices(voices);
  const korean = sorted.filter(isKoreanVoice);
  const pool = korean.length > 0 ? korean : sorted;
  const withoutExcluded = excludeUri && pool.length > 1 ? pool.filter((v) => v.voiceURI !== excludeUri) : pool;
  const genderMatches = withoutExcluded.filter((v) => guessVoiceGender(v) === gender);
  const candidates =
    genderMatches.length > 0
      ? genderMatches
      : withoutExcluded.length > 0
        ? withoutExcluded
        : pool;
  const safeIndex = Math.abs(Math.floor(personaIndex)) % candidates.length;
  return candidates[safeIndex] ?? candidates[0] ?? null;
}

export function computeSpeechUtteranceParams(
  settings: Pick<VoiceSettings, 'pitch' | 'speed' | 'emotion' | 'emotionIntensity' | 'pause'>,
  extraPitchOffset = 0,
): { rate: number; pitch: number; pauseMs: number } {
  const intensity = settings.emotion === 'neutral' ? 0 : clamp(settings.emotionIntensity / 100, 0.1, 1);
  const delta = EMOTION_SPEECH_DELTA[settings.emotion] ?? EMOTION_SPEECH_DELTA.neutral;
  const semitoneFactor = Math.pow(2, clamp(settings.pitch, -6, 6) / 14);
  const rawPitch = semitoneFactor + delta.pitch * intensity + extraPitchOffset;
  const rawRate = clamp(settings.speed, 0.5, 1.5) + delta.rate * intensity;
  const pauseMs = Math.round(clamp(settings.pause, 0.5, 1.8) * 280);
  return {
    rate: Number(clamp(rawRate, 0.55, 1.85).toFixed(2)),
    pitch: Number(clamp(rawPitch, 0.45, 1.85).toFixed(2)),
    pauseMs: clamp(pauseMs, 140, 620),
  };
}

export function prepareFreeSpeechText(raw: string, useNorm: boolean): string {
  const cleaned = stripVocalTagsForLite(raw);
  const normalized = useNorm ? normalizeKoreanSpeech(cleaned) : cleaned;
  return normalized.replace(/\s+/g, ' ').trim();
}

export function splitIntoSpeechChunks(text: string, maxLen = 140): string[] {
  const trimmed = text.replace(/\r\n/g, '\n').trim();
  if (!trimmed) return [];
  const rawSegments = trimmed
    .split(/(?<=[.?!。？！…])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  for (const seg of rawSegments) {
    if (seg.length <= maxLen) {
      const prev = chunks[chunks.length - 1];
      if (prev && prev.length + 1 + seg.length <= maxLen) {
        chunks[chunks.length - 1] = `${prev} ${seg}`;
      } else {
        chunks.push(seg);
      }
      continue;
    }
    const subParts = seg.split(/(?<=[,;·:])\s+/);
    let current = '';
    for (const part of subParts) {
      if (part.length > maxLen) {
        if (current) {
          chunks.push(current.trim());
          current = '';
        }
        for (let i = 0; i < part.length; i += maxLen) {
          chunks.push(part.slice(i, i + maxLen).trim());
        }
      } else if (current.length + 1 + part.length <= maxLen) {
        current = current ? `${current} ${part}` : part;
      } else {
        if (current) chunks.push(current.trim());
        current = part;
      }
    }
    if (current.trim()) chunks.push(current.trim());
  }
  return chunks.filter(Boolean);
}

export function isBrowserSpeechSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof window.SpeechSynthesisUtterance !== 'undefined'
  );
}

export function readBrowserVoices(): BrowserVoiceOption[] {
  if (!isBrowserSpeechSupported()) return [];
  try {
    const raw = window.speechSynthesis.getVoices() || [];
    return sortKoreanVoices(
      raw.map((v) => ({
        voiceURI: v.voiceURI || v.name,
        name: v.name,
        lang: v.lang || '',
        localService: Boolean(v.localService),
      })),
    );
  } catch {
    return [];
  }
}
