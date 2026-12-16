import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import type { Request, Response } from 'express';
import { GoogleGenAI } from '@google/genai';
import { ALLOWED_BASE_VOICES, ALLOWED_BRIEFING_FORMATS } from './src/types/voice.ts';
import type { BaseVoice, BriefingFormat, FxPresetId } from './src/types/voice.ts';
import {
  classifyGeminiQuotaError,
  formatRetryWaitKorean,
  getBriefingFormatInstruction,
  stripVocalTagsForLite,
} from './src/utils/voicePrompt.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';
const FLASH_TTS_MODEL = 'gemini-3.8-flash-tts';
const LITE_TTS_MODEL = 'gemini-3.8-flash-lite-tts';

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

// Audio transcription and TTS require v1beta; fail fast on 429 instead of stalling ~30s on retries.
const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
    retryOptions: { attempts: 1 },
  },
});

const VOICE_SET = new Set<string>(ALLOWED_BASE_VOICES);
const BRIEFING_FORMAT_SET = new Set<string>(ALLOWED_BRIEFING_FORMATS);
const FX_LIST: readonly FxPresetId[] = [
  'clean',
  'radio',
  'megaphone',
  'phone',
  'robot',
  'cave',
  'lofi',
  'whisper',
];
const FX_SET = new Set<string>(FX_LIST);
const ALLOWED_AUDIO_MIMES = new Set([
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/x-wav',
  'audio/wave',
  'audio/mp4',
  'audio/m4a',
  'audio/x-m4a',
  'audio/ogg',
  'audio/webm',
  'audio/flac',
]);

interface CachedAudio {
  audioBase64: string;
  mimeType: string;
  model: string;
}

const MAX_CACHE_ITEMS = 48;
const ttsCache = new Map<string, CachedAudio>();

function cacheGet(key: string): CachedAudio | undefined {
  const hit = ttsCache.get(key);
  if (!hit) return undefined;
  ttsCache.delete(key);
  ttsCache.set(key, hit);
  return hit;
}

function cacheSet(key: string, value: CachedAudio): void {
  if (ttsCache.has(key)) ttsCache.delete(key);
  ttsCache.set(key, value);
  if (ttsCache.size > MAX_CACHE_ITEMS) {
    const oldest = ttsCache.keys().next().value;
    if (oldest) ttsCache.delete(oldest);
  }
}

function clamp(n: number, min: number, max: number, fallback: number): number {
  const v = Number(n);
  if (!Number.isFinite(v)) return fallback;
  return Math.max(min, Math.min(max, v));
}

function normalizeBaseVoice(raw: unknown, fallback: BaseVoice = 'Puck'): BaseVoice {
  if (typeof raw === 'string' && VOICE_SET.has(raw)) {
    return raw as BaseVoice;
  }
  return fallback;
}

function normalizeFx(raw: unknown): FxPresetId {
  if (typeof raw === 'string' && FX_SET.has(raw)) {
    return raw as FxPresetId;
  }
  return 'clean';
}

// Track upstream daily-quota windows per (API-key fingerprint, model) so exhausted
// Free Tier models respond immediately without repeated upstream 429 stalls.
const modelCooldownUntil = new Map<string, number>();

function getCooldownKey(model: string): string {
  const rawKey = process.env.GEMINI_API_KEY || '';
  const fp = crypto.createHash('sha256').update(rawKey).digest('hex').slice(0, 12);
  return `${fp}:${model}`;
}

function getModelCooldownSec(model: string): number {
  const key = getCooldownKey(model);
  const until = modelCooldownUntil.get(key);
  if (!until) return 0;
  const remaining = Math.ceil((until - Date.now()) / 1000);
  if (remaining <= 0) {
    modelCooldownUntil.delete(key);
    return 0;
  }
  return remaining;
}

function setModelDailyCooldown(model: string, retryAfterSec: number | null): void {
  const clamped = Math.max(60, Math.min(86_400, retryAfterSec ?? 3600));
  modelCooldownUntil.set(getCooldownKey(model), Date.now() + clamped * 1000);
}

function extractGeminiError(err: unknown): { status: number; rawBody: string } {
  const e = err as {
    statusCode?: number;
    status?: number;
    message?: string;
    cause?: { statusCode?: number; body?: string; message?: string };
  };
  const status = e?.cause?.statusCode ?? e?.statusCode ?? e?.status ?? 500;
  const rawBody = e?.cause?.body ?? e?.cause?.message ?? e?.message ?? '';
  return { status, rawBody };
}

function sendDailyQuota(res: Response, retryAfterSec: number | null, quotaLabel = '요청'): void {
  const waitText = retryAfterSec ? ` 약 ${formatRetryWaitKorean(retryAfterSec)} 뒤에 다시 이용할 수 있어요.` : '';
  res.status(429).json({
    error: `오늘 무료 ${quotaLabel} 한도를 모두 사용했어요.${waitText} 유료 등급으로 업그레이드하거나 Settings > Secrets 패널에서 결제가 연결된 API 키를 선택하면 한도를 늘릴 수 있어요.`,
    code: 'DAILY_QUOTA',
    retryAfterSec: retryAfterSec ?? undefined,
  });
}

function sendGeminiError(
  res: Response,
  err: unknown,
  fallbackMessage: string,
  opts?: { quotaLabel?: string; allowLiteSwitchHint?: boolean },
): void {
  const { status, rawBody } = extractGeminiError(err);
  const quota = classifyGeminiQuotaError(status, rawBody);

  if (quota.kind === 'DAILY_QUOTA') {
    console.warn('[api] Gemini daily quota reached:', status, rawBody.slice(0, 240));
    sendDailyQuota(res, quota.retryAfterSec, opts?.quotaLabel ?? '요청');
    return;
  }

  if (quota.kind === 'RATE_LIMIT') {
    console.warn('[api] Gemini rate limit:', status, rawBody.slice(0, 240));
    const waitHint = quota.retryAfterSec
      ? opts?.allowLiteSwitchHint
        ? ` 약 ${formatRetryWaitKorean(quota.retryAfterSec)} 뒤에 다시 시도하거나 빠른 엔진으로 전환해 보세요.`
        : ` 약 ${formatRetryWaitKorean(quota.retryAfterSec)} 뒤에 다시 시도해 주세요.`
      : opts?.allowLiteSwitchHint
        ? ' 잠시 후 다시 시도하거나 빠른 엔진으로 전환해 보세요.'
        : ' 잠시 후 다시 시도해 주세요.';
    res.status(429).json({
      error: `잠시 요청 한도에 도달했어요.${waitHint} 더 넉넉한 한도가 필요하면 Settings > Secrets 패널에서 결제가 연결된 API 키를 선택해 주세요.`,
      code: 'RATE_LIMIT',
      retryAfterSec: quota.retryAfterSec ?? 20,
    });
    return;
  }

  console.error('[api] Gemini error:', status, rawBody.slice(0, 320));

  if (status === 403 || status === 401 || /API_KEY_INVALID|PERMISSION_DENIED/i.test(rawBody)) {
    res.status(status === 401 ? 401 : 403).json({
      error: 'API 키 인증에 실패했어요. Settings > Secrets 패널에서 GEMINI_API_KEY를 확인해 주세요.',
      code: 'AUTH_ERROR',
    });
    return;
  }

  if (status >= 400 && status < 500) {
    res.status(400).json({
      error: fallbackMessage,
      code: 'BAD_REQUEST',
    });
    return;
  }

  res.status(502).json({
    error: `${fallbackMessage} 잠시 후 다시 시도해 주세요.`,
    code: 'UPSTREAM_ERROR',
  });
}

function requireApiKey(res: Response): boolean {
  if (!process.env.GEMINI_API_KEY) {
    res.status(500).json({
      error: '서버에 GEMINI_API_KEY가 설정되어 있지 않아요. Settings > Secrets 패널을 확인해 주세요.',
      code: 'MISSING_KEY',
    });
    return false;
  }
  return true;
}

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '12mb' }));

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true });
});

app.post('/api/tts', async (req: Request, res: Response) => {
  if (!requireApiKey(res)) return;

  try {
    const body = req.body ?? {};
    const mode = body.mode === 'dialogue' ? 'dialogue' : 'single';
    const requestedEngine = body.engine === 'lite' ? 'lite' : 'flash';

    if (mode === 'single') {
      const text = typeof body.text === 'string' ? body.text.trim() : '';
      const style = typeof body.style === 'string' ? body.style.trim().slice(0, 1400) : '';
      const voice = typeof body.voice === 'string' ? body.voice.trim() : '';

      if (!text) {
        res.status(400).json({ error: '읽을 대본을 입력해 주세요.' });
        return;
      }
      if (text.length > 3200) {
        res.status(400).json({ error: '한 번에 2,500자 이내로 입력해 주세요.' });
        return;
      }
      if (!VOICE_SET.has(voice)) {
        res.status(400).json({ error: '지원하지 않는 기본 목소리예요.' });
        return;
      }

      const synthesizeSingle = async (
        model: typeof FLASH_TTS_MODEL | typeof LITE_TTS_MODEL,
        spokenText: string,
      ): Promise<{ payload: CachedAudio; cached: boolean } | null> => {
        const key = crypto
          .createHash('sha256')
          .update(JSON.stringify({ mode, model, voice, style, text: spokenText }))
          .digest('hex');
        const hit = cacheGet(key);
        if (hit) return { payload: hit, cached: true };

        const interaction = await audioAi.interactions.create(
          {
            model,
            input: [
              {
                type: 'text',
                text: spokenText,
                annotations: style
                  ? [
                      {
                        type: 'speech_metadata',
                        style,
                      },
                    ]
                  : undefined,
              },
            ],
            response_format: { type: 'audio' },
            generation_config: {
              speech_config: [
                {
                  language: 'ko-KR',
                  voice,
                },
              ],
            },
            store: false,
          },
          { maxRetries: 0 },
        );

        const audio = interaction.output_audio;
        if (!audio?.data) return null;
        const payload: CachedAudio = {
          audioBase64: audio.data,
          mimeType: audio.mime_type || 'audio/wav',
          model,
        };
        cacheSet(key, payload);
        return { payload, cached: false };
      };

      const primaryModel = requestedEngine === 'lite' ? LITE_TTS_MODEL : FLASH_TTS_MODEL;
      const liteText = stripVocalTagsForLite(text) || text;
      const primaryCacheKey = crypto
        .createHash('sha256')
        .update(JSON.stringify({ mode, model: primaryModel, voice, style, text }))
        .digest('hex');
      const primaryCached = cacheGet(primaryCacheKey);
      if (primaryCached) {
        res.json({ ...primaryCached, cached: true });
        return;
      }

      if (primaryModel === LITE_TTS_MODEL) {
        const liteCd = getModelCooldownSec(LITE_TTS_MODEL);
        if (liteCd > 0) {
          sendDailyQuota(res, liteCd, '음성 생성');
          return;
        }
        try {
          const result = await synthesizeSingle(LITE_TTS_MODEL, liteText);
          if (!result) {
            res.status(502).json({ error: '음성 데이터를 받지 못했어요. 문장을 조금 바꿔 다시 시도해 주세요.' });
            return;
          }
          res.json({ ...result.payload, cached: result.cached });
          return;
        } catch (err) {
          const { status, rawBody } = extractGeminiError(err);
          const quota = classifyGeminiQuotaError(status, rawBody);
          if (quota.kind === 'DAILY_QUOTA') setModelDailyCooldown(LITE_TTS_MODEL, quota.retryAfterSec);
          sendGeminiError(res, err, '음성을 만드는 중 문제가 생겼어요.', { quotaLabel: '음성 생성' });
          return;
        }
      }

      // Flash requested: try flash unless in daily cooldown, falling back to lite if lite has quota.
      const flashCd = getModelCooldownSec(FLASH_TTS_MODEL);
      const liteCd = getModelCooldownSec(LITE_TTS_MODEL);
      if (flashCd > 0) {
        if (liteCd > 0) {
          sendDailyQuota(res, Math.min(flashCd, liteCd), '음성 생성');
          return;
        }
        try {
          const fallback = await synthesizeSingle(LITE_TTS_MODEL, liteText);
          if (fallback) {
            res.json({ ...fallback.payload, cached: fallback.cached, fallbackFrom: 'flash' });
            return;
          }
        } catch (liteErr) {
          const { status, rawBody } = extractGeminiError(liteErr);
          const quota = classifyGeminiQuotaError(status, rawBody);
          if (quota.kind === 'DAILY_QUOTA') setModelDailyCooldown(LITE_TTS_MODEL, quota.retryAfterSec);
          sendGeminiError(res, liteErr, '음성을 만드는 중 문제가 생겼어요.', { quotaLabel: '음성 생성' });
          return;
        }
        res.status(502).json({ error: '음성 데이터를 받지 못했어요. 문장을 조금 바꿔 다시 시도해 주세요.' });
        return;
      }

      try {
        const result = await synthesizeSingle(FLASH_TTS_MODEL, text);
        if (!result) {
          res.status(502).json({ error: '음성 데이터를 받지 못했어요. 문장을 조금 바꿔 다시 시도해 주세요.' });
          return;
        }
        res.json({ ...result.payload, cached: result.cached });
        return;
      } catch (flashErr) {
        const { status, rawBody } = extractGeminiError(flashErr);
        const quota = classifyGeminiQuotaError(status, rawBody);
        if (quota.kind === 'DAILY_QUOTA') setModelDailyCooldown(FLASH_TTS_MODEL, quota.retryAfterSec);

        if (quota.kind !== null && getModelCooldownSec(LITE_TTS_MODEL) === 0) {
          console.warn('[api] Flash TTS limited; attempting lite fallback.');
          try {
            const fallback = await synthesizeSingle(LITE_TTS_MODEL, liteText);
            if (fallback) {
              res.json({ ...fallback.payload, cached: fallback.cached, fallbackFrom: 'flash' });
              return;
            }
          } catch (liteErr) {
            const liteInfo = extractGeminiError(liteErr);
            const liteQuota = classifyGeminiQuotaError(liteInfo.status, liteInfo.rawBody);
            if (liteQuota.kind === 'DAILY_QUOTA') {
              setModelDailyCooldown(LITE_TTS_MODEL, liteQuota.retryAfterSec);
            }
            sendGeminiError(res, liteErr, '음성을 만드는 중 문제가 생겼어요.', { quotaLabel: '음성 생성' });
            return;
          }
        }

        sendGeminiError(res, flashErr, '음성을 만드는 중 문제가 생겼어요.', {
          quotaLabel: '음성 생성',
          allowLiteSwitchHint: getModelCooldownSec(LITE_TTS_MODEL) === 0,
        });
        return;
      }
    }

    // 2-speaker dialogue mode (flagship gemini-3.8-flash-tts)
    const speakers = body.speakers ?? {};
    const voiceA = typeof speakers?.A?.voice === 'string' ? speakers.A.voice.trim() : '';
    const voiceB = typeof speakers?.B?.voice === 'string' ? speakers.B.voice.trim() : '';
    const styleA = typeof speakers?.A?.style === 'string' ? speakers.A.style.trim().slice(0, 900) : '';
    const styleB = typeof speakers?.B?.style === 'string' ? speakers.B.style.trim().slice(0, 900) : '';
    const rawLines = Array.isArray(body.lines) ? body.lines : [];

    if (!VOICE_SET.has(voiceA) || !VOICE_SET.has(voiceB)) {
      res.status(400).json({ error: '두 화자의 목소리를 올바르게 선택해 주세요.' });
      return;
    }

    const lines: Array<{ speaker: 'A' | 'B'; text: string }> = [];
    let totalChars = 0;
    for (const item of rawLines.slice(0, 40)) {
      const sp = item?.speaker === 'B' ? 'B' : 'A';
      const txt = typeof item?.text === 'string' ? item.text.trim() : '';
      if (!txt) continue;
      totalChars += txt.length;
      lines.push({ speaker: sp, text: txt });
    }

    if (lines.length === 0) {
      res.status(400).json({ error: '대화 대사를 한 줄 이상 입력해 주세요.' });
      return;
    }
    if (totalChars > 3200) {
      res.status(400).json({ error: '대화 대사는 합쳐서 2,500자 이내로 입력해 주세요.' });
      return;
    }

    const model = FLASH_TTS_MODEL;
    const cacheKey = crypto
      .createHash('sha256')
      .update(JSON.stringify({ mode, model, voiceA, voiceB, styleA, styleB, lines }))
      .digest('hex');

    const cached = cacheGet(cacheKey);
    if (cached) {
      res.json({ ...cached, cached: true, speakers: { A: voiceA, B: voiceB } });
      return;
    }

    const flashCd = getModelCooldownSec(FLASH_TTS_MODEL);
    if (flashCd > 0) {
      sendDailyQuota(res, flashCd, '음성 생성');
      return;
    }

    const inputBlocks = lines.map((line) => ({
      type: 'text' as const,
      text: `${line.speaker === 'A' ? 'SpeakerA' : 'SpeakerB'}: ${line.text}`,
      annotations: [
        {
          type: 'speech_metadata' as const,
          speaker: line.speaker === 'A' ? 'SpeakerA' : 'SpeakerB',
          style:
            (line.speaker === 'A' ? styleA : styleB) ||
            'Expressive natural Korean conversational speaker',
        },
      ],
    }));

    const interaction = await audioAi.interactions.create(
      {
        model,
        input: inputBlocks,
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: {
            speakers: [
              { speaker: 'SpeakerA', voice: voiceA },
              { speaker: 'SpeakerB', voice: voiceB },
            ],
          } as unknown as Array<{ language?: string; voice?: string }>,
        },
        store: false,
      },
      { maxRetries: 0 },
    );

    const audio = interaction.output_audio;
    if (!audio?.data) {
      res.status(502).json({ error: '대화 음성을 만들지 못했어요. 대사를 다듬어 다시 시도해 주세요.' });
      return;
    }

    const payload: CachedAudio = {
      audioBase64: audio.data,
      mimeType: audio.mime_type || 'audio/wav',
      model,
    };
    cacheSet(cacheKey, payload);
    res.json({ ...payload, cached: false, speakers: { A: voiceA, B: voiceB } });
  } catch (err) {
    const { status, rawBody } = extractGeminiError(err);
    const quota = classifyGeminiQuotaError(status, rawBody);
    if (quota.kind === 'DAILY_QUOTA') setModelDailyCooldown(FLASH_TTS_MODEL, quota.retryAfterSec);
    sendGeminiError(res, err, '음성을 만드는 중 문제가 생겼어요.', { quotaLabel: '음성 생성' });
  }
});

const VOICE_DRAFT_SCHEMA = {
  type: 'object',
  properties: {
    name: { type: 'string', description: 'Short punchy Korean character voice name (under 18 chars).' },
    tagline: { type: 'string', description: 'One vivid Korean sentence describing the vocal vibe (under 42 chars).' },
    gender: { type: 'string', enum: ['f', 'm'] },
    ageLabel: { type: 'string', description: 'Short Korean perceived age label like 30대 느낌 or 연령 미상.' },
    baseVoice: { type: 'string', enum: [...ALLOWED_BASE_VOICES] },
    stylePrompt: {
      type: 'string',
      description:
        'Vivid English voice-acting direction (35-65 words) describing timbre, rasp, cadence, pitch contour, rhythm, and attitude for a Korean TTS voice actor. Avoid clichés like clear news anchor.',
    },
    sampleLine: {
      type: 'string',
      description:
        'One hilarious or iconic Korean audition line (18-65 chars) matching the character. May include one tag like <laugh>, <gasp>, <breath>, or <sigh>.',
    },
    summary: { type: 'string', description: 'Friendly 1-sentence Korean summary of why this voice feels unique.' },
    speed: { type: 'number', description: 'Speaking speed multiplier between 0.78 and 1.35.' },
    pitch: { type: 'number', description: 'Semitone shift between -4 and 4.' },
    tone: { type: 'number', description: 'EQ tilt between -4 and 4 (negative warm, positive crisp).' },
    energy: { type: 'number', description: 'Acting energy 0 to 100.' },
    rasp: { type: 'number', description: 'Vocal rasp/huskiness 0 to 100.' },
    pause: { type: 'number', description: 'Pause length multiplier 0.6 to 1.6.' },
    fx: { type: 'string', enum: [...FX_LIST] },
  },
  required: [
    'name',
    'tagline',
    'gender',
    'ageLabel',
    'baseVoice',
    'stylePrompt',
    'sampleLine',
    'summary',
    'speed',
    'pitch',
    'tone',
    'energy',
    'rasp',
    'pause',
    'fx',
  ],
};

function sanitizeDraft(raw: Record<string, unknown>) {
  const gender = raw.gender === 'f' ? 'f' : 'm';
  const fallbackVoice: BaseVoice = gender === 'f' ? 'Kore' : 'Puck';
  return {
    name: String(raw.name || '나만의 개성 캐릭터').trim().slice(0, 28),
    tagline: String(raw.tagline || '직접 설계한 독특한 말투와 음색').trim().slice(0, 70),
    gender,
    ageLabel: String(raw.ageLabel || '30대 느낌').trim().slice(0, 14),
    baseVoice: normalizeBaseVoice(raw.baseVoice, fallbackVoice),
    stylePrompt: String(raw.stylePrompt || 'Distinctive expressive Korean voice actor.').trim().slice(0, 600),
    sampleLine: String(raw.sampleLine || '안녕, 오늘 들려줄 이야기는 꽤 특별해.').trim().slice(0, 140),
    summary: String(raw.summary || '선택한 콘셉트에 맞춰 음색과 호흡을 설계했어요.').trim().slice(0, 140),
    speed: Number(clamp(Number(raw.speed), 0.65, 1.5, 1.0).toFixed(2)),
    pitch: Number((Math.round(clamp(Number(raw.pitch), -5, 5, 0) * 2) / 2).toFixed(1)),
    tone: Number((Math.round(clamp(Number(raw.tone), -5, 5, 0) * 2) / 2).toFixed(1)),
    energy: Math.round(clamp(Number(raw.energy), 5, 100, 60)),
    rasp: Math.round(clamp(Number(raw.rasp), 0, 100, 30)),
    pause: Number(clamp(Number(raw.pause), 0.55, 1.7, 1.0).toFixed(2)),
    fx: normalizeFx(raw.fx),
  };
}

app.post('/api/design-voice', async (req: Request, res: Response) => {
  if (!requireApiKey(res)) return;

  try {
    const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
    if (!prompt) {
      res.status(400).json({ error: '원하는 캐릭터나 목소리 느낌을 입력해 주세요.' });
      return;
    }
    if (prompt.length > 500) {
      res.status(400).json({ error: '설명은 500자 이내로 입력해 주세요.' });
      return;
    }

    const interaction = await ai.interactions.create({
      model: 'gemini-4-hydrogen',
      system_instruction:
        'You are a bold, witty Korean voice-casting director for shorts, podcasts, and games. ' +
        'Design vivid, unforgettable, non-cliché fictional voice personas. Never imitate or impersonate real named living individuals; turn requests into original fictional archetypes. ' +
        'Available base voices: Male -> Puck (cheeky/playful), Charon (deep/resonant), Fenrir (bold/intense), Algenib (gravelly/raspy), Sadachbia (folksy/lively). ' +
        'Female -> Kore (firm/sharp), Zephyr (bright/agile), Gacrux (mature/husky), Despina (velvety/smooth).',
      input: `Create a distinctive Korean voice persona for this user concept: "${prompt}"`,
      generation_config: { thinking_level: 'low' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: VOICE_DRAFT_SCHEMA,
      },
      store: false,
    });

    const parsed = JSON.parse(interaction.output_text?.trim() || '{}');
    res.json({ draft: sanitizeDraft(parsed) });
  } catch (err) {
    sendGeminiError(res, err, '캐릭터 목소리를 설계하지 못했어요.', { quotaLabel: 'AI 목소리 설계' });
  }
});

app.post('/api/rewrite-script', async (req: Request, res: Response) => {
  if (!requireApiKey(res)) return;

  try {
    const body = req.body ?? {};
    const mode = body.mode === 'dialogue' ? 'dialogue' : 'single';
    const text = typeof body.text === 'string' ? body.text.trim() : '';
    const characterName = typeof body.characterName === 'string' ? body.characterName.trim().slice(0, 60) : '';
    const characterTagline =
      typeof body.characterTagline === 'string' ? body.characterTagline.trim().slice(0, 140) : '';
    const stylePrompt = typeof body.stylePrompt === 'string' ? body.stylePrompt.trim().slice(0, 600) : '';
    const emotionLabel = typeof body.emotionLabel === 'string' ? body.emotionLabel.trim().slice(0, 20) : '';
    const emotionIntensity = Math.round(clamp(Number(body.emotionIntensity), 10, 100, 70));
    const emotionLine = emotionLabel ? `\nTarget emotion: ${emotionLabel} (intensity ${emotionIntensity}%)` : '';
    const rawFormat = typeof body.briefingFormat === 'string' ? body.briefingFormat.trim() : 'standard';
    const briefingFormat: BriefingFormat = BRIEFING_FORMAT_SET.has(rawFormat)
      ? (rawFormat as BriefingFormat)
      : 'standard';
    const formatInstruction = getBriefingFormatInstruction(briefingFormat);

    if (!text) {
      res.status(400).json({ error: '각색할 대본을 먼저 입력해 주세요.' });
      return;
    }
    if (text.length > 2000) {
      res.status(400).json({ error: '말투 각색은 2,000자 이내의 대본에서 지원해요.' });
      return;
    }

    if (mode === 'single') {
      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        system_instruction:
          'You are a sharp Korean broadcast, comedy & audio-drama briefing writer. Turn the input notes or script into a vivid spoken briefing delivered in the exact Korean voice, catchphrases, rhythm, quirks, and attitude of the given character. ' +
          `${formatInstruction} ` +
          'If a target emotion is specified, color the wording and exclamation rhythm with that emotion naturally. ' +
          'Keep EVERY number, price, percentage, date, time, ticker, and core fact completely accurate—never invent fake figures. ' +
          'Sprinkling 1-3 natural vocal cues from [<laugh>, <gasp>, <breath>, <sigh>] is encouraged where funny or dramatic. ' +
          'Output ONLY the rewritten Korean briefing script with no labels, quotes, or markdown.',
        input:
          `Character: ${characterName}\nVibe: ${characterTagline}\nVoice direction: ${stylePrompt}${emotionLine}\n\n` +
          `Source briefing:\n${text}`,
        generation_config: { thinking_level: 'low' },
        store: false,
      });

      const rewritten = interaction.output_text?.trim();
      if (!rewritten) {
        res.status(502).json({ error: '대본 각색 결과가 비어 있어요. 다시 시도해 주세요.' });
        return;
      }
      res.json({ text: rewritten });
      return;
    }

    const partnerName = typeof body.partnerName === 'string' ? body.partnerName.trim().slice(0, 60) : '화자 B';
    const partnerTagline =
      typeof body.partnerTagline === 'string' ? body.partnerTagline.trim().slice(0, 140) : '';
    const partnerStylePrompt =
      typeof body.partnerStylePrompt === 'string' ? body.partnerStylePrompt.trim().slice(0, 400) : '';
    const dialogueCountGuide =
      briefingFormat === 'short'
        ? 'a tight 4-line spoken briefing banter'
        : briefingFormat === 'hook'
          ? 'a punchy 4-6 line briefing opening with an immediate hook on line 1'
          : 'a punchy 5-8 line spoken briefing banter with an opening greeting and brief wrap-up';

    const interaction = await ai.interactions.create({
      model: 'gemini-4-hydrogen',
      system_instruction:
        `You are a witty Korean podcast & shorts briefing writer. Turn the given text/dialogue into ${dialogueCountGuide} between Speaker A and Speaker B matching their distinct personas. ` +
        'Keep every key number, price, percentage, date, ticker, and core fact accurate—never invent fake figures. Use occasional <laugh>, <gasp>, <breath>, <sigh>, |yeah|, or |mhm| cues naturally.',
      input:
        `Speaker A: ${characterName} (${characterTagline})${stylePrompt ? ` | Style: ${stylePrompt}` : ''}${emotionLine}\n` +
        `Speaker B: ${partnerName} (${partnerTagline})${partnerStylePrompt ? ` | Style: ${partnerStylePrompt}` : ''}\n\n` +
        `Source briefing:\n${text}`,
      generation_config: { thinking_level: 'low' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            lines: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  speaker: { type: 'string', enum: ['A', 'B'] },
                  text: { type: 'string' },
                },
                required: ['speaker', 'text'],
              },
            },
          },
          required: ['lines'],
        },
      },
      store: false,
    });

    const parsed = JSON.parse(interaction.output_text?.trim() || '{"lines":[]}');
    const lines = Array.isArray(parsed.lines)
      ? parsed.lines
          .slice(0, 12)
          .map((l: { speaker?: string; text?: string }) => ({
            speaker: l.speaker === 'B' ? 'B' : 'A',
            text: String(l.text || '').trim(),
          }))
          .filter((l: { text: string }) => l.text.length > 0)
      : [];

    if (lines.length === 0) {
      res.status(502).json({ error: '대화 각색 결과가 비어 있어요. 다시 시도해 주세요.' });
      return;
    }
    res.json({ lines });
  } catch (err) {
    sendGeminiError(res, err, '말투 각색 중 문제가 생겼어요.', { quotaLabel: 'AI 대본 각색' });
  }
});

app.post('/api/analyze-sample', async (req: Request, res: Response) => {
  if (!requireApiKey(res)) return;

  try {
    const body = req.body ?? {};
    const audioBase64 = typeof body.audioBase64 === 'string' ? body.audioBase64.trim() : '';
    const mimeType = typeof body.mimeType === 'string' ? body.mimeType.trim().toLowerCase() : 'audio/wav';
    const acoustics = body.acoustics ?? {};

    if (!audioBase64) {
      res.status(400).json({ error: '분석할 음성 파일을 올려 주세요.' });
      return;
    }
    if (audioBase64.length > 8_500_000) {
      res.status(400).json({ error: '파일 크기가 너무 커요. 60초 이내(약 6MB 이하) 녹음을 올려 주세요.' });
      return;
    }
    const normalizedMime = mimeType === 'audio/m4a' || mimeType === 'audio/x-m4a' ? 'audio/mp4' : mimeType === 'audio/x-wav' || mimeType === 'audio/wave' ? 'audio/wav' : mimeType;
    if (!ALLOWED_AUDIO_MIMES.has(mimeType)) {
      res.status(400).json({ error: 'mp3, wav, m4a, ogg, webm, flac 오디오 파일만 분석할 수 있어요.' });
      return;
    }

    const statsText = `Measured browser acoustics — median pitch: ${Math.round(Number(acoustics.pitchHz) || 0)} Hz, pitch range: ${Math.round(Number(acoustics.pitchRangeHz) || 0)} Hz, brightness centroid: ${Math.round(Number(acoustics.brightnessHz) || 0)} Hz (${String(acoustics.brightnessLabel || '보통')}), speaking pace: ${String(acoustics.speechRateLabel || '보통')}.`;

    const interaction = await ai.interactions.create({
      model: 'gemini-4-hydrogen',
      system_instruction:
        'You are an audio style analyst. Listen to the uploaded voice clip and describe ONLY its general speaking style, cadence, register, rasp, warmth, rhythm, and mood so a synthetic base voice can capture a similar vibe. ' +
        'Do NOT attempt to identify the speaker, guess a real person, or clone personal biometric identity. ' +
        'Available synthetic base voices: Male -> Puck, Charon, Fenrir, Algenib, Sadachbia. Female -> Kore, Zephyr, Gacrux, Despina.',
      input: [
        {
          type: 'audio',
          mime_type: normalizedMime,
          data: audioBase64,
        },
        {
          type: 'text',
          text: `${statsText}\nCreate a matching synthetic voice-style profile capturing the general delivery vibe (not identity cloning).`,
        },
      ],
      generation_config: { thinking_level: 'low' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: VOICE_DRAFT_SCHEMA,
      },
      store: false,
    });

    const parsed = JSON.parse(interaction.output_text?.trim() || '{}');
    res.json({ draft: sanitizeDraft(parsed) });
  } catch (err) {
    sendGeminiError(res, err, '녹음 스타일을 분석하지 못했어요.', { quotaLabel: 'AI 스타일 분석' });
  }
});

async function startServer() {
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir, { index: false }));
    app.use((req: Request, res: Response) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: '요청한 API 경로를 찾을 수 없어요.' });
        return;
      }
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`목소리 공방 서버 실행 중: http://0.0.0.0:${PORT} (${IS_PROD ? 'production' : 'development'})`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
