import { ALLOWED_EMOTIONS } from '../types/voice.ts';
import type {
  AdaptedBriefingMeta,
  BriefingFormat,
  DialogueLine,
  EmotionId,
  FxPresetId,
  ScriptMode,
  TonePresetId,
  VoicePersona,
  VoiceSettings,
} from '../types/voice.ts';

const EMOTION_SET = new Set<string>(ALLOWED_EMOTIONS);

const EMOTION_DESCRIPTIONS: Record<Exclude<EmotionId, 'neutral'>, string> = {
  joy: 'joyful, bright, warm, genuinely smiling and cheerful vocal delivery',
  sad: 'sorrowful, tender, downcast, slightly choked and melancholic vocal delivery',
  anger: 'angry, sharp, forceful, tense, frustrated and emphatic vocal delivery',
  calm: 'serene, composed, steady, reassuring and evenly paced vocal delivery',
  excited: 'thrilled, bubbly, energetic, bouncy and eagerly animated vocal delivery',
  surprise: 'startled, astonished, wide-eyed, with crisp upward inflection and sudden disbelief',
  fear: 'anxious, uneasy, hesitant, tense and slightly trembling vocal delivery',
};

const EMOTION_TONE_DELTAS: Record<
  Exclude<EmotionId, 'neutral'>,
  { pitch: number; speed: number; tone: number; energy: number; rasp: number; pause: number }
> = {
  joy: { pitch: 1, speed: 0.06, tone: 1.5, energy: 12, rasp: -8, pause: -0.08 },
  sad: { pitch: -1.5, speed: -0.1, tone: -1.5, energy: -22, rasp: 5, pause: 0.2 },
  anger: { pitch: -0.5, speed: 0.1, tone: 1.5, energy: 24, rasp: 18, pause: -0.12 },
  calm: { pitch: -0.5, speed: -0.07, tone: -1, energy: -20, rasp: -12, pause: 0.15 },
  excited: { pitch: 1.5, speed: 0.14, tone: 2, energy: 22, rasp: -5, pause: -0.15 },
  surprise: { pitch: 2, speed: 0.08, tone: 1.5, energy: 18, rasp: 0, pause: -0.05 },
  fear: { pitch: 0.5, speed: -0.04, tone: -0.5, energy: -12, rasp: 12, pause: 0.18 },
};

const TONE_PRESET_VALUES: Record<
  Exclude<TonePresetId, 'default'>,
  { pitch: number; speed: number; tone: number }
> = {
  deep: { pitch: -2.5, speed: 0.88, tone: -2 },
  bright: { pitch: 2, speed: 1.12, tone: 2 },
  crisp: { pitch: 0.5, speed: 1.25, tone: 3 },
};

const VALID_FX = new Set<string>([
  'clean',
  'radio',
  'megaphone',
  'phone',
  'robot',
  'cave',
  'lofi',
  'whisper',
]);

function clampNum(value: unknown, min: number, max: number, fallback: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function roundStep(value: number, step: number): number {
  return Number((Math.round(value / step) * step).toFixed(2));
}

function describeEmotion(emotion: EmotionId | undefined, intensity: number | undefined): string {
  if (!emotion || emotion === 'neutral' || !(emotion in EMOTION_DESCRIPTIONS)) return '';
  const pct = Math.round(clampNum(intensity, 10, 100, 70));
  const level =
    pct >= 85
      ? 'intense, unmistakable'
      : pct >= 60
        ? 'clear, expressive'
        : pct >= 35
          ? 'moderate, noticeable'
          : 'subtle, understated';
  return `Emotional expression (${level}, ${pct}% intensity): ${EMOTION_DESCRIPTIONS[emotion]}.`;
}

function describeSpeed(speed: number): string {
  if (speed <= 0.72) return 'extremely slow, stretched, lingering pace';
  if (speed <= 0.86) return 'very slow, deliberate, unhurried pace';
  if (speed <= 0.94) return 'relaxed, slightly slow pace';
  if (speed >= 1.32) return 'very fast, breathless, rapid-fire pace';
  if (speed >= 1.18) return 'rapid, urgent, fast-talking pace';
  if (speed >= 1.08) return 'brisk, lively, slightly quick pace';
  return 'natural conversational tempo';
}

function describeEnergy(energy: number): string {
  if (energy <= 20) return 'very flat, low-energy, deadpan restraint';
  if (energy <= 40) return 'understated, calm, muted projection';
  if (energy >= 85) return 'highly theatrical, explosive, full-throttle expressiveness';
  if (energy >= 68) return 'animated, punchy, expressive energy';
  return 'balanced expressive warmth';
}

function describeRasp(rasp: number): string {
  if (rasp >= 75) return 'heavy gravelly rasp and weathered smoky grit';
  if (rasp >= 45) return 'noticeable husky texture and slight roughness';
  if (rasp <= 15) return 'crisp, smooth, clean vocal tone';
  return 'natural light vocal texture';
}

function describePitch(pitch: number): string {
  if (pitch <= -4) return 'very deep, low resonant vocal register';
  if (pitch <= -2) return 'noticeably deeper, lower vocal register';
  if (pitch <= -0.8) return 'slightly lowered pitch register';
  if (pitch >= 4) return 'very high, bright elevated vocal register';
  if (pitch >= 2) return 'noticeably brighter, higher vocal register';
  if (pitch >= 0.8) return 'slightly lifted pitch register';
  return '';
}

function describePause(pause: number): string {
  if (pause >= 1.35) return 'generous dramatic pauses between sentences';
  if (pause <= 0.78) return 'tight snappy transitions with minimal pauses';
  return '';
}

export function buildStyleDirection(
  primary: Pick<VoicePersona, 'name' | 'stylePrompt'>,
  settings: VoiceSettings,
  secondary?: Pick<VoicePersona, 'name' | 'stylePrompt'> | null,
): string {
  const parts: string[] = [primary.stylePrompt.trim()];

  const emotionLine = describeEmotion(settings.emotion, settings.emotionIntensity);
  if (emotionLine) {
    parts.push(emotionLine);
  }

  const ratio = Math.max(0, Math.min(80, Math.round(settings.blendRatio || 0)));
  if (secondary && ratio >= 10) {
    const primaryPct = 100 - ratio;
    parts.push(
      `Blend delivery: ${primaryPct}% primary character essence fused with ${ratio}% influence from this secondary persona (${secondary.stylePrompt.trim()}).`,
    );
  }

  const modifiers = [
    describeSpeed(settings.speed),
    describeEnergy(settings.energy),
    describeRasp(settings.rasp),
    describePitch(settings.pitch),
    describePause(settings.pause),
    'Speak natural, idiomatic Korean matching the persona vividly rather than a generic announcer.',
  ].filter(Boolean);

  parts.push(`Delivery adjustments: ${modifiers.join('; ')}.`);

  const extra = settings.customDirection.trim();
  if (extra) {
    parts.push(`Additional director note: ${extra.slice(0, 260)}`);
  }

  return parts.join(' ');
}

export function normalizeVoiceSettings(raw?: Partial<VoiceSettings> | null): VoiceSettings {
  const emotion: EmotionId =
    typeof raw?.emotion === 'string' && EMOTION_SET.has(raw.emotion)
      ? (raw.emotion as EmotionId)
      : 'neutral';
  const fx: FxPresetId =
    typeof raw?.fx === 'string' && VALID_FX.has(raw.fx) ? (raw.fx as FxPresetId) : 'clean';
  return {
    emotion,
    emotionIntensity: Math.round(clampNum(raw?.emotionIntensity, 10, 100, 70)),
    speed: roundStep(clampNum(raw?.speed, 0.5, 1.5, 1.0), 0.01),
    pitch: roundStep(clampNum(raw?.pitch, -6, 6, 0), 0.5),
    tone: roundStep(clampNum(raw?.tone, -6, 6, 0), 0.5),
    energy: Math.round(clampNum(raw?.energy, 5, 100, 60)),
    rasp: Math.round(clampNum(raw?.rasp, 0, 100, 25)),
    pause: roundStep(clampNum(raw?.pause, 0.5, 1.8, 1.0), 0.05),
    fx,
    customDirection: typeof raw?.customDirection === 'string' ? raw.customDirection.slice(0, 200) : '',
    blendVoiceId: typeof raw?.blendVoiceId === 'string' && raw.blendVoiceId ? raw.blendVoiceId : null,
    blendRatio: Math.round(clampNum(raw?.blendRatio, 10, 75, 35)),
  };
}

export function applyEmotionToneSuggestion(
  defaults: VoicePersona['defaults'],
  emotion: EmotionId,
  intensity = 70,
): Pick<VoiceSettings, 'pitch' | 'speed' | 'tone' | 'energy' | 'rasp' | 'pause'> {
  if (emotion === 'neutral') {
    return {
      pitch: defaults.pitch,
      speed: defaults.speed,
      tone: defaults.tone,
      energy: defaults.energy,
      rasp: defaults.rasp,
      pause: defaults.pause,
    };
  }
  const delta = EMOTION_TONE_DELTAS[emotion];
  const scale = clampNum(intensity, 10, 100, 70) / 70;
  return {
    pitch: roundStep(clampNum(defaults.pitch + delta.pitch * scale, -6, 6, defaults.pitch), 0.5),
    speed: roundStep(clampNum(defaults.speed + delta.speed * scale, 0.5, 1.5, defaults.speed), 0.01),
    tone: roundStep(clampNum(defaults.tone + delta.tone * scale, -6, 6, defaults.tone), 0.5),
    energy: Math.round(clampNum(defaults.energy + delta.energy * scale, 5, 100, defaults.energy)),
    rasp: Math.round(clampNum(defaults.rasp + delta.rasp * scale, 0, 100, defaults.rasp)),
    pause: roundStep(clampNum(defaults.pause + delta.pause * scale, 0.5, 1.8, defaults.pause), 0.05),
  };
}

export function detectActiveTonePreset(
  settings: Pick<VoiceSettings, 'pitch' | 'speed' | 'tone'>,
  defaults: Pick<VoiceSettings, 'pitch' | 'speed' | 'tone'>,
): TonePresetId | null {
  const close = (a: number, b: number) => Math.abs(a - b) < 0.015;
  if (
    close(settings.pitch, defaults.pitch) &&
    close(settings.speed, defaults.speed) &&
    close(settings.tone, defaults.tone)
  ) {
    return 'default';
  }
  for (const id of ['deep', 'bright', 'crisp'] as const) {
    const preset = TONE_PRESET_VALUES[id];
    if (
      close(settings.pitch, preset.pitch) &&
      close(settings.speed, preset.speed) &&
      close(settings.tone, preset.tone)
    ) {
      return id;
    }
  }
  return null;
}

export function computeLivePlaybackRate(currentSpeed: number, generatedSpeed: number): number {
  const cur = clampNum(currentSpeed, 0.5, 1.5, 1.0);
  const base = clampNum(generatedSpeed, 0.5, 1.5, 1.0);
  if (base <= 0) return 1.0;
  return Number(clampNum(cur / base, 0.5, 2.0, 1.0).toFixed(3));
}

export function hasVoiceDirectionChanged(
  current: VoiceSettings,
  snapshot: VoiceSettings | null | undefined,
): boolean {
  if (!snapshot) return false;
  return (
    current.emotion !== snapshot.emotion ||
    (current.emotion !== 'neutral' && current.emotionIntensity !== snapshot.emotionIntensity) ||
    Math.abs(current.speed - snapshot.speed) >= 0.01 ||
    current.energy !== snapshot.energy ||
    current.rasp !== snapshot.rasp ||
    Math.abs(current.pause - snapshot.pause) >= 0.01 ||
    current.customDirection.trim() !== snapshot.customDirection.trim() ||
    current.blendVoiceId !== snapshot.blendVoiceId ||
    (current.blendVoiceId !== null && current.blendRatio !== snapshot.blendRatio)
  );
}

export function getBriefingFormatInstruction(format: BriefingFormat): string {
  switch (format) {
    case 'short':
      return (
        'Condense this into a crisp ~25–35 second spoken briefing (roughly 120–190 Korean characters, 3–4 punchy sentences) ' +
        'with a brief in-character greeting, only the most decisive facts, and a tight closing line.'
      );
    case 'hook':
      return (
        'Open with an attention-grabbing 1-sentence hook suited for a short-form vertical video (first 2 seconds), ' +
        'deliver the key facts in brisk, vivid spoken lines, and finish with a memorable in-character sign-off.'
      );
    case 'standard':
    default:
      return (
        'Structure this as a lively spoken briefing keeping length close to the original: ' +
        'a natural in-character opening, smooth spoken transitions between every fact, and a concise in-character wrap-up.'
      );
  }
}

export function isBriefingUpToDate(
  meta: AdaptedBriefingMeta | null | undefined,
  current: { mode: ScriptMode; personaId: string; partnerId?: string; format: BriefingFormat },
): boolean {
  if (!meta) return false;
  if (meta.mode !== current.mode || meta.format !== current.format) return false;
  if (meta.personaId !== current.personaId) return false;
  if (current.mode === 'dialogue' && meta.partnerId !== current.partnerId) return false;
  return true;
}

export function resolveBriefingSource(
  meta: AdaptedBriefingMeta | null | undefined,
  mode: ScriptMode,
  text: string,
  dialogue: DialogueLine[],
): string {
  if (meta?.sourceText && meta.sourceText.trim().length > 0) {
    return meta.sourceText.trim();
  }
  return mode === 'single'
    ? text.trim()
    : dialogue
        .filter((d) => d.text.trim().length > 0)
        .map((d) => `${d.speaker}: ${d.text.trim()}`)
        .join('\n')
        .trim();
}

export function groupPersonasForSelect(personas: VoicePersona[]): {
  featured: VoicePersona[];
  directory: VoicePersona[];
  custom: VoicePersona[];
} {
  const featured: VoicePersona[] = [];
  const directory: VoicePersona[] = [];
  const custom: VoicePersona[] = [];
  for (const persona of personas) {
    if (persona.isCustom) custom.push(persona);
    else if (persona.featured) featured.push(persona);
    else directory.push(persona);
  }
  return { featured, directory, custom };
}

export function formatTimecode(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function sanitizeFilename(raw: string): string {
  const cleaned = raw
    .trim()
    .replace(/[^\p{L}\p{N}_-]+/gu, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '');
  return (cleaned || 'voice_take').slice(0, 48);
}

export function parseRetrySeconds(message: string): number | null {
  const hms = message.match(/retry in\s+(?:(\d+)h)?\s*(?:(\d+)m)?\s*(\d+(?:\.\d+)?)?s/i);
  if (hms && (hms[1] || hms[2] || hms[3])) {
    const hours = hms[1] ? parseInt(hms[1], 10) : 0;
    const mins = hms[2] ? parseInt(hms[2], 10) : 0;
    const secs = hms[3] ? Math.ceil(parseFloat(hms[3])) : 0;
    const total = hours * 3600 + mins * 60 + secs;
    return Number.isFinite(total) && total > 0 ? total : null;
  }
  const hm = message.match(/retry in\s+(?:(\d+)h)?\s*(\d+)m/i);
  if (hm && (hm[1] || hm[2])) {
    const hours = hm[1] ? parseInt(hm[1], 10) : 0;
    const mins = hm[2] ? parseInt(hm[2], 10) : 0;
    const total = hours * 3600 + mins * 60;
    return Number.isFinite(total) && total > 0 ? total : null;
  }
  const h = message.match(/retry in\s+(\d+)h\b/i);
  if (h && h[1]) {
    const total = parseInt(h[1], 10) * 3600;
    return Number.isFinite(total) && total > 0 ? total : null;
  }
  return null;
}

export function formatRetryWaitKorean(seconds: number): string {
  const safe = Math.max(1, Math.ceil(seconds));
  if (safe >= 3600) {
    const totalMins = Math.round(safe / 60);
    const hours = Math.floor(totalMins / 60);
    const mins = totalMins % 60;
    return mins > 0 ? `${hours}시간 ${mins}분` : `${hours}시간`;
  }
  if (safe >= 60) {
    const mins = Math.ceil(safe / 60);
    return `${mins}분`;
  }
  return `${safe}초`;
}

export function classifyGeminiQuotaError(
  status: number,
  rawBody: string,
): { kind: 'DAILY_QUOTA' | 'RATE_LIMIT' | null; retryAfterSec: number | null } {
  const retryAfterSec = parseRetrySeconds(rawBody);
  if (status !== 429 && !/RESOURCE_EXHAUSTED|too_many_requests/i.test(rawBody)) {
    return { kind: null, retryAfterSec };
  }
  const isDaily = /per day|daily/i.test(rawBody) || (retryAfterSec !== null && retryAfterSec >= 600);
  return { kind: isDaily ? 'DAILY_QUOTA' : 'RATE_LIMIT', retryAfterSec };
}

export function stripVocalTagsForLite(text: string): string {
  return text
    .replace(/<(?:sigh|breath)>/gi, '…')
    .replace(/<[a-zA-Z_-]+>|\|[a-zA-Z_-]+\|/g, '')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

export function getDialogueSpeakerNotice(
  speakerA: Pick<VoicePersona, 'id' | 'baseVoice'>,
  speakerB: Pick<VoicePersona, 'id' | 'baseVoice'>,
): string | null {
  if (speakerA.id === speakerB.id) {
    return '화자 A와 B가 같은 캐릭터예요. 서로 다른 목소리로 들리려면 한쪽을 바꿔 보세요.';
  }
  if (speakerA.baseVoice === speakerB.baseVoice) {
    return '두 캐릭터가 같은 기본 성대를 써요. 목소리 차이를 뚜렷하게 하려면 다른 성대 캐릭터를 골라 보세요.';
  }
  return null;
}

export function countSpeakableChars(text: string, mode: 'single' | 'dialogue', dialogue: DialogueLine[]): number {
  const raw = mode === 'dialogue' ? dialogue.map((d) => d.text).join('\n') : text;
  return raw
    .replace(/<[a-zA-Z_-]+>|\|[a-zA-Z_-]+\|/g, '')
    .replace(/\s+/g, ' ')
    .trim().length;
}

export function validateScriptInput(
  mode: 'single' | 'dialogue',
  text: string,
  dialogue: DialogueLine[],
): string | null {
  if (mode === 'single') {
    const trimmed = text.trim();
    if (!trimmed) return '읽을 대본을 먼저 입력해 주세요.';
    if (trimmed.length > 2500) return '한 번에 2,500자까지 만들 수 있어요. 글을 조금 나눠 주세요.';
    return null;
  }
  const activeLines = dialogue.filter((l) => l.text.trim().length > 0);
  if (activeLines.length === 0) return '대화 대사를 한 줄 이상 입력해 주세요.';
  const totalLen = activeLines.reduce((sum, l) => sum + l.text.trim().length, 0);
  if (totalLen > 2500) return '대화 대사는 합쳐서 2,500자까지 만들 수 있어요.';
  return null;
}

export function formatRelativeTime(timestamp: number, now = Date.now()): string {
  const diffSec = Math.max(0, Math.floor((now - timestamp) / 1000));
  if (diffSec < 60) return '방금 전';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}분 전`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}시간 전`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}일 전`;
  const d = new Date(timestamp);
  return `${d.getMonth() + 1}월 ${d.getDate()}일`;
}
