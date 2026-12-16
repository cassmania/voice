import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_DIALOGUE,
  DEFAULT_EMOTION,
  DEFAULT_EMOTION_INTENSITY,
  DEFAULT_VOICE_PERSONAS,
  EMOTION_OPTIONS,
  FX_PRESETS,
  SAMPLE_SCRIPTS,
  createSettingsFromPersona,
} from './data/voices.ts';
import type {
  AdaptedBriefingMeta,
  BriefingFormat,
  DesignedVoiceDraft,
  DialogueLine,
  HistoryTake,
  SavedVoicePreset,
  ScriptMode,
  StudioTier,
  TtsEngine,
  VoicePersona,
  VoiceSettings,
} from './types/voice.ts';
import { normalizeKoreanSpeech } from './utils/koreanNorm.ts';
import {
  buildStyleDirection,
  computeLivePlaybackRate,
  hasVoiceDirectionChanged,
  isBriefingUpToDate,
  normalizeVoiceSettings,
  resolveBriefingSource,
  sanitizeFilename,
  stripVocalTagsForLite,
  validateScriptInput,
} from './utils/voicePrompt.ts';
import { base64ToUint8Array, estimateWavDurationSec, extractWaveformPeaks } from './utils/wavEncode.ts';
import { renderProcessedAudio } from './utils/audioDsp.ts';
import {
  clearHistoryTakes,
  deleteHistoryTake,
  getCachedPreviewBlob,
  loadHistoryTakes,
  loadSavedPresets,
  putCachedPreviewBlob,
  putHistoryTake,
  savePresetsToStorage,
} from './utils/storage.ts';
import {
  computeSpeechUtteranceParams,
  isBrowserSpeechSupported,
  isKoreanVoice,
  pickAutoBrowserVoice,
  prepareFreeSpeechText,
  readBrowserVoices,
  splitIntoSpeechChunks,
  type BrowserVoiceOption,
} from './utils/browserSpeech.ts';
import { CharacterRoster } from './components/CharacterRoster.tsx';
import { ScriptWorkbench } from './components/ScriptWorkbench.tsx';
import { VoiceDirector } from './components/VoiceDirector.tsx';
import { WaveformPlayer } from './components/WaveformPlayer.tsx';
import { VoiceLab } from './components/VoiceLab.tsx';
import { VaultSection } from './components/VaultSection.tsx';
import { ProFeaturesSection } from './components/ProFeaturesSection.tsx';

interface SpeechQueueItem {
  text: string;
  voiceUri: string | null;
  rate: number;
  pitch: number;
  pauseMs: number;
  label: string;
  detail: string;
  lineId?: string | null;
}

function presetToPersona(preset: SavedVoicePreset): VoicePersona {
  return {
    id: preset.id,
    name: preset.name,
    shortName: preset.name.trim().slice(0, 12),
    gender: preset.gender,
    ageLabel: preset.ageLabel || '커스텀',
    category: 'story',
    categoryLabel: '내 목소리',
    tagline: preset.tagline || '직접 저장한 나만의 목소리',
    sampleLine: preset.sampleLine || '저장해 둔 내 목소리로 대본을 읽어 봅니다.',
    baseVoice: preset.baseVoice,
    stylePrompt: preset.stylePrompt,
    defaults: {
      speed: preset.settings.speed,
      pitch: preset.settings.pitch,
      tone: preset.settings.tone,
      energy: preset.settings.energy,
      rasp: preset.settings.rasp,
      pause: preset.settings.pause,
      fx: preset.settings.fx,
    },
    glyph: 'spark',
    isCustom: true,
  };
}

function draftToPreset(draft: DesignedVoiceDraft): SavedVoicePreset {
  return {
    id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: draft.name,
    tagline: draft.tagline,
    gender: draft.gender,
    ageLabel: draft.ageLabel,
    baseVoice: draft.baseVoice,
    stylePrompt: draft.stylePrompt,
    sampleLine: draft.sampleLine,
    settings: {
      emotion: DEFAULT_EMOTION,
      emotionIntensity: DEFAULT_EMOTION_INTENSITY,
      speed: draft.speed,
      pitch: draft.pitch,
      tone: draft.tone,
      energy: draft.energy,
      rasp: draft.rasp,
      pause: draft.pause,
      fx: draft.fx,
      customDirection: '',
      blendVoiceId: null,
      blendRatio: 35,
    },
    createdAt: Date.now(),
  };
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

interface ActiveTrack {
  mode: ScriptMode;
  voiceKey: string;
  title: string;
  voiceLabel: string;
  engine: TtsEngine;
  rawBlob: Blob;
  processedBlob: Blob;
  durationSec: number;
  peaks: number[];
  generatedSettings: VoiceSettings;
  generatedPartnerSettings?: VoiceSettings;
}

function applyAudioPlaybackRate(el: HTMLAudioElement, rate: number): void {
  const withPitch = el as HTMLAudioElement & {
    mozPreservesPitch?: boolean;
    webkitPreservesPitch?: boolean;
  };
  withPitch.preservesPitch = true;
  if ('mozPreservesPitch' in withPitch) withPitch.mozPreservesPitch = true;
  if ('webkitPreservesPitch' in withPitch) withPitch.webkitPreservesPitch = true;
  el.defaultPlaybackRate = rate;
  el.playbackRate = rate;
}

export default function App() {
  const [tier, setTier] = useState<StudioTier>('free');
  const [savedPresets, setSavedPresets] = useState<SavedVoicePreset[]>(() => loadSavedPresets());
  const [history, setHistory] = useState<HistoryTake[]>([]);

  const allPersonas = useMemo<VoicePersona[]>(
    () => [...DEFAULT_VOICE_PERSONAS, ...savedPresets.map(presetToPersona)],
    [savedPresets],
  );

  const [selectedId, setSelectedId] = useState<string>(DEFAULT_VOICE_PERSONAS[0].id);
  const [partnerId, setPartnerId] = useState<string>(DEFAULT_VOICE_PERSONAS[2].id);
  const [ephemeralPersona, setEphemeralPersona] = useState<VoicePersona | null>(null);
  const [activeSpeaker, setActiveSpeaker] = useState<'A' | 'B'>('A');

  const findPersonaById = useCallback(
    (id: string): VoicePersona | undefined => {
      if (ephemeralPersona && ephemeralPersona.id === id) return ephemeralPersona;
      return allPersonas.find((p) => p.id === id);
    },
    [allPersonas, ephemeralPersona],
  );

  const resolvePersonaSettings = useCallback(
    (persona: VoicePersona): VoiceSettings => {
      if (persona.isCustom) {
        const preset = savedPresets.find((p) => p.id === persona.id);
        if (preset) return normalizeVoiceSettings(preset.settings);
      }
      return createSettingsFromPersona(persona);
    },
    [savedPresets],
  );

  const selectedPersona = useMemo(
    () => findPersonaById(selectedId) ?? DEFAULT_VOICE_PERSONAS[0],
    [findPersonaById, selectedId],
  );

  const partnerPersona = useMemo(
    () => findPersonaById(partnerId) ?? DEFAULT_VOICE_PERSONAS[2],
    [findPersonaById, partnerId],
  );

  const [settings, setSettings] = useState<VoiceSettings>(() =>
    createSettingsFromPersona(DEFAULT_VOICE_PERSONAS[0]),
  );
  const [partnerSettings, setPartnerSettings] = useState<VoiceSettings>(() =>
    createSettingsFromPersona(DEFAULT_VOICE_PERSONAS[2]),
  );
  const [mode, setMode] = useState<ScriptMode>('single');
  const [text, setText] = useState<string>(SAMPLE_SCRIPTS[0].text);
  const [dialogue, setDialogue] = useState<DialogueLine[]>(DEFAULT_DIALOGUE);
  const [useNorm, setUseNorm] = useState<boolean>(true);
  const [engine, setEngine] = useState<TtsEngine>('flash');

  const [validationError, setValidationError] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState<{
    message: string;
    code?: string;
    retryAfterSec?: number;
  } | null>(null);
  const [retryCountdown, setRetryCountdown] = useState(0);

  const [rewriting, setRewriting] = useState(false);
  const [rewriteError, setRewriteError] = useState<string | null>(null);
  const [briefingFormat, setBriefingFormat] = useState<BriefingFormat>('standard');
  const [autoBriefOnSwitch, setAutoBriefOnSwitch] = useState(false);
  const [adaptedMeta, setAdaptedMeta] = useState<AdaptedBriefingMeta | null>(null);
  const rewriteSeqRef = useRef(0);

  // Main player state
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const activeUrlRef = useRef<string | null>(null);
  const [activeTrack, setActiveTrack] = useState<ActiveTrack | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isRenderingFx, setIsRenderingFx] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [playbackError, setPlaybackError] = useState<string | null>(null);

  // Sample preview state
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const previewUrlRef = useRef<string | null>(null);
  const [previewingId, setPreviewingId] = useState<string | null>(null);
  const [previewLoadingId, setPreviewLoadingId] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);

  // Free browser speech state
  const browserSpeechSupported = useMemo(() => isBrowserSpeechSupported(), []);
  const [browserVoices, setBrowserVoices] = useState<BrowserVoiceOption[]>(() => readBrowserVoices());
  const [browserVoiceUriA, setBrowserVoiceUriA] = useState<string>('');
  const [browserVoiceUriB, setBrowserVoiceUriB] = useState<string>('');
  const [freeSpeaking, setFreeSpeaking] = useState(false);
  const [speakingLineId, setSpeakingLineId] = useState<string | null>(null);
  const [freeStatus, setFreeStatus] = useState<{
    speaking: boolean;
    label: string;
    detail: string;
  } | null>(null);
  const speechSessionRef = useRef(0);
  const speechTimerRef = useRef<number | null>(null);
  const activeUtteranceRef = useRef<SpeechSynthesisUtterance | null>(null);

  const syncBrowserVoices = useCallback((): BrowserVoiceOption[] => {
    const next = readBrowserVoices();
    setBrowserVoices((prev) => {
      if (
        prev.length === next.length &&
        prev.every(
          (v, i) =>
            v.voiceURI === next[i]?.voiceURI &&
            v.name === next[i]?.name &&
            v.lang === next[i]?.lang,
        )
      ) {
        return prev;
      }
      return next;
    });
    return next;
  }, []);

  // Load browser speech voices (handles async voiceschanged in Chromium/Edge)
  useEffect(() => {
    if (!browserSpeechSupported) return;
    syncBrowserVoices();
    const synth = window.speechSynthesis;
    const handleVoicesChanged = () => {
      syncBrowserVoices();
    };
    synth.addEventListener?.('voiceschanged', handleVoicesChanged);
    const fallbackTimer = window.setTimeout(handleVoicesChanged, 300);
    return () => {
      window.clearTimeout(fallbackTimer);
      synth.removeEventListener?.('voiceschanged', handleVoicesChanged);
    };
  }, [browserSpeechSupported, syncBrowserVoices]);

  // Load persisted IndexedDB history on mount
  useEffect(() => {
    loadHistoryTakes().then(setHistory).catch(() => {});
  }, []);

  // Retry countdown timer on 429
  useEffect(() => {
    if (retryCountdown <= 0) return;
    const timer = window.setInterval(() => {
      setRetryCountdown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [retryCountdown]);

  // Cleanup object URLs and speech synthesis on unmount
  useEffect(() => {
    return () => {
      speechSessionRef.current += 1;
      if (speechTimerRef.current !== null) {
        window.clearTimeout(speechTimerRef.current);
        speechTimerRef.current = null;
      }
      activeUtteranceRef.current = null;
      if (isBrowserSpeechSupported()) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // Ignore cancel errors during teardown.
        }
      }
      if (activeUrlRef.current) URL.revokeObjectURL(activeUrlRef.current);
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    };
  }, []);

  const stopFreeSpeech = useCallback(() => {
    speechSessionRef.current += 1;
    if (speechTimerRef.current !== null) {
      window.clearTimeout(speechTimerRef.current);
      speechTimerRef.current = null;
    }
    activeUtteranceRef.current = null;
    if (isBrowserSpeechSupported()) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore cancel errors in restricted browsers.
      }
    }
    setFreeSpeaking(false);
    setSpeakingLineId(null);
    setFreeStatus(null);
  }, []);

  const stopPreview = useCallback(() => {
    stopFreeSpeech();
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      previewAudioRef.current.currentTime = 0;
    }
    setPreviewingId(null);
  }, [stopFreeSpeech]);

  const handleTierChange = useCallback(
    (nextTier: StudioTier, scrollToId?: string) => {
      stopPreview();
      if (audioRef.current) {
        audioRef.current.pause();
        setIsPlaying(false);
      }
      setGenError(null);
      setPreviewError(null);
      setPlaybackError(null);
      setRetryCountdown(0);
      setTier(nextTier);
      if (scrollToId) {
        window.setTimeout(() => {
          document.getElementById(scrollToId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 40);
      }
    },
    [stopPreview],
  );

  const resolveFreeVoice = useCallback(
    (
      voices: BrowserVoiceOption[],
      persona: VoicePersona,
      manualUri: string,
      excludeUri?: string | null,
    ): BrowserVoiceOption | null => {
      if (manualUri) {
        const explicit = voices.find((v) => v.voiceURI === manualUri);
        if (explicit) return explicit;
      }
      const idx = Math.max(0, allPersonas.findIndex((p) => p.id === persona.id));
      return pickAutoBrowserVoice(voices, persona.gender, idx, excludeUri);
    },
    [allPersonas],
  );

  const speakQueue = useCallback(
    (
      items: SpeechQueueItem[],
      options: {
        isMainPlayer: boolean;
        onStart?: () => void;
        onError: (msg: string) => void;
        onComplete?: () => void;
      },
    ): boolean => {
      if (!isBrowserSpeechSupported()) {
        options.onError(
          '이 브라우저는 무료 음성 읽기를 지원하지 않아요. Chrome·Edge를 이용하거나 유료 AI 모드로 전환해 주세요.',
        );
        return false;
      }
      const voicesNow = syncBrowserVoices();
      if (!voicesNow.some(isKoreanVoice)) {
        options.onError(
          '이 브라우저에 설치된 한국어 음성이 없어요. Chrome·Edge 등 한국어 음성이 설치된 브라우저를 쓰거나, 상단에서 유료 AI 모드로 전환해 주세요.',
        );
        return false;
      }
      if (items.length === 0) return false;

      if (audioRef.current) {
        audioRef.current.pause();
        setIsPlaying(false);
      }
      if (previewAudioRef.current) {
        previewAudioRef.current.pause();
        previewAudioRef.current.currentTime = 0;
      }

      const sid = ++speechSessionRef.current;
      if (speechTimerRef.current !== null) {
        window.clearTimeout(speechTimerRef.current);
        speechTimerRef.current = null;
      }
      activeUtteranceRef.current = null;
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore cancel errors before starting a fresh utterance.
      }

      if (options.isMainPlayer) {
        setFreeSpeaking(true);
      }
      options.onStart?.();

      const speakIndex = (idx: number) => {
        if (sid !== speechSessionRef.current) return;
        const item = items[idx];
        if (!item) {
          activeUtteranceRef.current = null;
          if (options.isMainPlayer) {
            setFreeSpeaking(false);
            setSpeakingLineId(null);
            setFreeStatus(null);
          }
          options.onComplete?.();
          return;
        }

        if (options.isMainPlayer) {
          setSpeakingLineId(item.lineId ?? null);
          setFreeStatus({
            speaking: true,
            label: item.label,
            detail: item.detail,
          });
        }

        const utter = new SpeechSynthesisUtterance(item.text);
        activeUtteranceRef.current = utter;
        const liveVoices = window.speechSynthesis.getVoices() || [];
        const matched = item.voiceUri
          ? liveVoices.find((v) => (v.voiceURI || v.name) === item.voiceUri) ?? null
          : null;
        if (matched) {
          utter.voice = matched;
        }
        utter.lang = matched?.lang || 'ko-KR';
        utter.rate = item.rate;
        utter.pitch = item.pitch;

        utter.onend = () => {
          if (sid !== speechSessionRef.current) return;
          if (idx + 1 >= items.length || item.pauseMs <= 0) {
            speakIndex(idx + 1);
          } else {
            speechTimerRef.current = window.setTimeout(() => {
              speechTimerRef.current = null;
              speakIndex(idx + 1);
            }, item.pauseMs);
          }
        };

        utter.onerror = (e: SpeechSynthesisErrorEvent) => {
          if (sid !== speechSessionRef.current) return;
          if (e?.error === 'canceled' || e?.error === 'interrupted') return;
          activeUtteranceRef.current = null;
          if (options.isMainPlayer) {
            setFreeSpeaking(false);
            setSpeakingLineId(null);
            setFreeStatus(null);
          }
          options.onError('무료 음성을 재생하지 못했어요. 브라우저 소리 설정을 확인해 주세요.');
        };

        try {
          window.speechSynthesis.speak(utter);
        } catch {
          if (sid === speechSessionRef.current) {
            activeUtteranceRef.current = null;
            if (options.isMainPlayer) {
              setFreeSpeaking(false);
              setSpeakingLineId(null);
              setFreeStatus(null);
            }
            options.onError('무료 음성을 재생하지 못했어요. 브라우저 소리 설정을 확인해 주세요.');
          }
        }
      };

      speakIndex(0);
      return true;
    },
    [syncBrowserVoices],
  );

  const mountAudioBlob = useCallback((blob: Blob, autoPlay: boolean, playbackRate = 1) => {
    const el = audioRef.current;
    if (!el) return;
    if (activeUrlRef.current) URL.revokeObjectURL(activeUrlRef.current);
    const url = URL.createObjectURL(blob);
    activeUrlRef.current = url;
    el.src = url;
    applyAudioPlaybackRate(el, playbackRate);
    el.currentTime = 0;
    setCurrentTime(0);
    setPlaybackError(null);
    if (autoPlay) {
      el.play()
        .then(() => setIsPlaying(true))
        .catch(() => {
          setIsPlaying(false);
          setPlaybackError('자동 재생이 브라우저에서 막혔어요. 왼쪽 재생 버튼을 눌러 들어 보세요.');
        });
    } else {
      setIsPlaying(false);
    }
  }, []);

  const buildDspSettings = useCallback(
    (trackMode: ScriptMode, base: VoiceSettings): Pick<VoiceSettings, 'fx' | 'tone' | 'pitch' | 'speed'> =>
      trackMode === 'dialogue'
        ? { fx: base.fx, tone: 0, pitch: 0, speed: 1 }
        : { fx: base.fx, tone: base.tone, pitch: base.pitch, speed: base.speed },
    [],
  );

  // Re-apply Web Audio FX/tone/pitch instantly to the currently loaded take without re-calling API
  const rawBlobRef = useRef<Blob | null>(null);
  const lastDspKeyRef = useRef<string>('');
  useEffect(() => {
    if (!activeTrack || !rawBlobRef.current || rawBlobRef.current !== activeTrack.rawBlob) return;
    const dsp = buildDspSettings(activeTrack.mode, settings);
    const dspKey = `${activeTrack.mode}:${dsp.fx}:${dsp.tone}:${dsp.pitch}`;
    if (dspKey === lastDspKeyRef.current) return;
    lastDspKeyRef.current = dspKey;
    const raw = activeTrack.rawBlob;
    let cancelled = false;
    setIsRenderingFx(true);
    const timer = window.setTimeout(async () => {
      try {
        const rendered = await renderProcessedAudio(raw, dsp);
        if (cancelled) return;
        const peaks = extractWaveformPeaks(rendered.samples, 76);
        setActiveTrack((prev) =>
          prev && prev.rawBlob === raw
            ? {
                ...prev,
                processedBlob: rendered.blob,
                durationSec: rendered.durationSec,
                peaks,
              }
            : prev,
        );
        const liveRate =
          activeTrack.mode === 'dialogue'
            ? 1
            : computeLivePlaybackRate(settings.speed, activeTrack.generatedSettings.speed);
        mountAudioBlob(rendered.blob, false, liveRate);
      } catch {
        // Keep previous audio on decode failure.
      } finally {
        if (!cancelled) setIsRenderingFx(false);
      }
    }, 180);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.fx, settings.tone, settings.pitch]);

  // Apply relative playback speed immediately while keeping pitch intact (single-speaker only)
  useEffect(() => {
    const el = audioRef.current;
    if (!el || !activeTrack) return;
    const rate =
      activeTrack.mode === 'dialogue'
        ? 1
        : computeLivePlaybackRate(settings.speed, activeTrack.generatedSettings.speed);
    applyAudioPlaybackRate(el, rate);
  }, [settings.speed, activeTrack]);

  const runRewrite = useCallback(
    async (opts?: {
      persona?: VoicePersona;
      partner?: VoicePersona;
      format?: BriefingFormat;
      settingsOverride?: VoiceSettings;
    }): Promise<{ mode: ScriptMode; text?: string; dialogue?: DialogueLine[] } | null> => {
      const targetPersona = opts?.persona ?? selectedPersona;
      const targetPartner = opts?.partner ?? partnerPersona;
      const targetFormat = opts?.format ?? briefingFormat;
      const targetSettings = opts?.settingsOverride ?? settings;

      const sourceText = resolveBriefingSource(adaptedMeta, mode, text, dialogue);
      if (!sourceText) {
        setRewriteError('각색할 대본을 먼저 입력해 주세요.');
        return null;
      }

      const seq = ++rewriteSeqRef.current;
      const preservedSource = adaptedMeta?.sourceText?.trim() || sourceText;
      const preservedDialogue =
        adaptedMeta?.sourceDialogue ??
        (mode === 'dialogue' ? dialogue.map((l) => ({ ...l })) : undefined);

      setRewriteError(null);
      setRewriting(true);
      try {
        const res = await fetch('/api/rewrite-script', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mode,
            text: sourceText,
            briefingFormat: targetFormat,
            characterName: targetPersona.name,
            characterTagline: targetPersona.tagline,
            stylePrompt: targetPersona.stylePrompt,
            emotionLabel:
              targetSettings.emotion !== 'neutral'
                ? EMOTION_OPTIONS.find((e) => e.id === targetSettings.emotion)?.label
                : undefined,
            emotionIntensity:
              targetSettings.emotion !== 'neutral' ? targetSettings.emotionIntensity : undefined,
            partnerName: targetPartner.name,
            partnerTagline: targetPartner.tagline,
            partnerStylePrompt: targetPartner.stylePrompt,
          }),
        });
        const data = await res.json();
        if (seq !== rewriteSeqRef.current) return null;
        if (!res.ok) {
          setRewriteError(data?.error || '말투 각색에 실패했어요.');
          return null;
        }
        if (mode === 'single' && typeof data.text === 'string') {
          setText(data.text);
          setAdaptedMeta({
            mode: 'single',
            personaId: targetPersona.id,
            personaName: targetPersona.shortName,
            format: targetFormat,
            sourceText: preservedSource,
          });
          setValidationError(null);
          return { mode: 'single', text: data.text };
        }
        if (mode === 'dialogue' && Array.isArray(data.lines)) {
          const nextLines: DialogueLine[] = data.lines.map(
            (l: { speaker: 'A' | 'B'; text: string }, idx: number) => ({
              id: `rw-${Date.now()}-${idx}`,
              speaker: l.speaker === 'B' ? 'B' : 'A',
              text: l.text,
            }),
          );
          setDialogue(nextLines);
          setAdaptedMeta({
            mode: 'dialogue',
            personaId: targetPersona.id,
            personaName: targetPersona.shortName,
            partnerId: targetPartner.id,
            partnerName: targetPartner.shortName,
            format: targetFormat,
            sourceText: preservedSource,
            sourceDialogue: preservedDialogue,
          });
          setValidationError(null);
          return { mode: 'dialogue', dialogue: nextLines };
        }
        return null;
      } catch {
        if (seq === rewriteSeqRef.current) {
          setRewriteError('서버와 연결하지 못했어요. 잠시 후 다시 시도해 주세요.');
        }
        return null;
      } finally {
        if (seq === rewriteSeqRef.current) {
          setRewriting(false);
        }
      }
    },
    [adaptedMeta, briefingFormat, dialogue, mode, partnerPersona, selectedPersona, settings, text],
  );

  const handleSelectPersona = useCallback(
    (persona: VoicePersona, skipAutoBrief = false) => {
      const changed = persona.id !== selectedId;
      setSelectedId(persona.id);
      const nextSettings = resolvePersonaSettings(persona);
      setSettings(nextSettings);
      setPartnerSettings((prev) => ({ ...prev, fx: nextSettings.fx }));
      setGenError(null);
      setRewriteError(null);
      setPreviewError(null);

      if (changed && !skipAutoBrief && autoBriefOnSwitch) {
        const hasSource = Boolean(resolveBriefingSource(adaptedMeta, mode, text, dialogue));
        if (hasSource) {
          void runRewrite({ persona, settingsOverride: nextSettings });
        }
      }
    },
    [
      adaptedMeta,
      autoBriefOnSwitch,
      dialogue,
      mode,
      resolvePersonaSettings,
      runRewrite,
      selectedId,
      text,
    ],
  );

  const handleSelectPartner = useCallback(
    (idOrPersona: string | VoicePersona, skipAutoBrief = false) => {
      const nextPartner =
        typeof idOrPersona === 'string' ? findPersonaById(idOrPersona) : idOrPersona;
      if (!nextPartner) return;
      const changed = nextPartner.id !== partnerId;
      setPartnerId(nextPartner.id);
      const nextPartnerSettings = {
        ...resolvePersonaSettings(nextPartner),
        fx: settings.fx,
      };
      setPartnerSettings(nextPartnerSettings);
      setGenError(null);
      setRewriteError(null);
      setPreviewError(null);

      if (changed && !skipAutoBrief && autoBriefOnSwitch && mode === 'dialogue') {
        const hasSource = Boolean(resolveBriefingSource(adaptedMeta, mode, text, dialogue));
        if (hasSource) {
          void runRewrite({ partner: nextPartner });
        }
      }
    },
    [
      adaptedMeta,
      autoBriefOnSwitch,
      dialogue,
      findPersonaById,
      mode,
      partnerId,
      resolvePersonaSettings,
      runRewrite,
      settings.fx,
      text,
    ],
  );

  const handleSwapSpeakers = useCallback(() => {
    const prevPrimary = selectedPersona;
    const prevPartner = partnerPersona;
    const sharedFx = settings.fx;
    const nextPrimarySettings = { ...partnerSettings, fx: sharedFx };
    const nextPartnerSettings = { ...settings, fx: sharedFx };
    setSelectedId(prevPartner.id);
    setPartnerId(prevPrimary.id);
    setSettings(nextPrimarySettings);
    setPartnerSettings(nextPartnerSettings);
    const prevUriA = browserVoiceUriA;
    setBrowserVoiceUriA(browserVoiceUriB);
    setBrowserVoiceUriB(prevUriA);
    setGenError(null);
    setRewriteError(null);
    setPreviewError(null);

    if (autoBriefOnSwitch) {
      const hasSource = Boolean(resolveBriefingSource(adaptedMeta, mode, text, dialogue));
      if (hasSource) {
        void runRewrite({
          persona: prevPartner,
          partner: prevPrimary,
          settingsOverride: nextPrimarySettings,
        });
      }
    }
  }, [
    adaptedMeta,
    autoBriefOnSwitch,
    browserVoiceUriA,
    browserVoiceUriB,
    dialogue,
    mode,
    partnerPersona,
    partnerSettings,
    runRewrite,
    selectedPersona,
    settings,
    text,
  ]);

  const handleRandomMix = () => {
    const pool = DEFAULT_VOICE_PERSONAS;
    const primary = pool[Math.floor(Math.random() * pool.length)];
    const emotionChoices = EMOTION_OPTIONS.filter((e) => e.id !== 'neutral');
    const emotion =
      Math.random() < 0.7
        ? emotionChoices[Math.floor(Math.random() * emotionChoices.length)].id
        : DEFAULT_EMOTION;
    setSelectedId(primary.id);
    setActiveSpeaker('A');
    setMode('single');

    if (tier === 'free') {
      setSettings({
        ...createSettingsFromPersona(primary),
        emotion,
        emotionIntensity: 60 + Math.floor(Math.random() * 7) * 5,
        blendVoiceId: null,
        fx: 'clean',
      });
    } else {
      const others = pool.filter((p) => p.id !== primary.id);
      const secondary = others[Math.floor(Math.random() * others.length)];
      const fxChoices = FX_PRESETS.filter((f) => f.id !== 'clean');
      const fx =
        Math.random() < 0.65
          ? fxChoices[Math.floor(Math.random() * fxChoices.length)].id
          : primary.defaults.fx;
      setSettings({
        ...createSettingsFromPersona(primary),
        emotion,
        emotionIntensity: 60 + Math.floor(Math.random() * 7) * 5,
        blendVoiceId: secondary.id,
        blendRatio: 25 + Math.floor(Math.random() * 6) * 5,
        fx,
      });
    }
    setGenError(null);
    document.getElementById('workbench')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handlePreview = async (persona: VoicePersona) => {
    setPreviewError(null);
    if (previewingId === persona.id) {
      stopPreview();
      return;
    }

    stopPreview();
    if (audioRef.current) {
      audioRef.current.pause();
      setIsPlaying(false);
    }

    const savedPreset = persona.isCustom ? savedPresets.find((p) => p.id === persona.id) : undefined;
    const previewSettings = savedPreset
      ? normalizeVoiceSettings(savedPreset.settings)
      : createSettingsFromPersona(persona);

    if (tier === 'free') {
      const sampleText = prepareFreeSpeechText(persona.sampleLine, true);
      if (!sampleText) return;
      const voicesNow = syncBrowserVoices();
      const manualUri =
        persona.id === selectedPersona.id
          ? browserVoiceUriA
          : persona.id === partnerPersona.id
            ? browserVoiceUriB
            : '';
      const voice = resolveFreeVoice(voicesNow, persona, manualUri);
      const params = computeSpeechUtteranceParams(previewSettings);
      speakQueue(
        [
          {
            text: sampleText,
            voiceUri: voice?.voiceURI ?? null,
            rate: params.rate,
            pitch: params.pitch,
            pauseMs: 0,
            label: persona.name,
            detail: voice?.name ?? '기본 한국어 음성',
          },
        ],
        {
          isMainPlayer: false,
          onStart: () => setPreviewingId(persona.id),
          onError: (msg) => {
            setPreviewingId(null);
            setPreviewError(msg);
          },
          onComplete: () => setPreviewingId(null),
        },
      );
      return;
    }

    const cacheKey = `v2:${persona.id}:${persona.baseVoice}:${previewSettings.emotion}:${previewSettings.emotionIntensity}:${persona.sampleLine}`;
    const playPreviewBlob = async (rawBlob: Blob) => {
      try {
        const processed = await renderProcessedAudio(rawBlob, {
          fx: previewSettings.fx,
          tone: previewSettings.tone,
          pitch: previewSettings.pitch,
          speed: previewSettings.speed,
        });
        const el = previewAudioRef.current;
        if (!el) return;
        if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
        const url = URL.createObjectURL(processed.blob);
        previewUrlRef.current = url;
        el.src = url;
        el.currentTime = 0;
        await el.play();
        setPreviewingId(persona.id);
      } catch {
        setPreviewingId(null);
        setPreviewError('미리듣기를 재생할 수 없어요. 브라우저 소리 설정을 확인해 주세요.');
      }
    };

    const cached = await getCachedPreviewBlob(cacheKey);
    if (cached) {
      await playPreviewBlob(cached);
      return;
    }

    setPreviewLoadingId(persona.id);
    try {
      const style = buildStyleDirection(persona, previewSettings);
      const cleanLine = persona.sampleLine.replace(/<[a-zA-Z_-]+>|\|[a-zA-Z_-]+\|/g, '').trim();
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'single',
          engine: 'lite',
          voice: persona.baseVoice,
          style,
          text: normalizeKoreanSpeech(cleanLine || persona.sampleLine),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPreviewError(data?.error || '미리듣기를 만들지 못했어요.');
        return;
      }
      const bytes = base64ToUint8Array(data.audioBase64 as string);
      const ab = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
      const blob = new Blob([ab], { type: 'audio/wav' });
      await putCachedPreviewBlob(cacheKey, blob);
      await playPreviewBlob(blob);
    } catch {
      setPreviewError('미리듣기 요청에 실패했어요. 잠시 후 다시 시도해 주세요.');
    } finally {
      setPreviewLoadingId(null);
    }
  };

  const handleRestoreOriginal = useCallback(() => {
    if (!adaptedMeta) return;
    if (adaptedMeta.mode === 'dialogue' && adaptedMeta.sourceDialogue) {
      setDialogue(adaptedMeta.sourceDialogue);
    } else if (adaptedMeta.mode === 'single') {
      setText(adaptedMeta.sourceText);
    }
    setAdaptedMeta(null);
    setRewriteError(null);
    setValidationError(null);
  }, [adaptedMeta]);

  const handleGenerate = async (
    overrideEngine?: TtsEngine,
    overrideScript?: { text?: string; dialogue?: DialogueLine[] },
  ) => {
    if (generating) return;
    const activeText = overrideScript?.text ?? text;
    const activeDialogue = overrideScript?.dialogue ?? dialogue;
    const errMsg = validateScriptInput(mode, activeText, activeDialogue);
    setValidationError(errMsg);
    if (errMsg) return;

    stopPreview();
    setGenError(null);

    if (tier === 'free') {
      const voicesNow = syncBrowserVoices();
      const items: SpeechQueueItem[] = [];

      if (mode === 'single') {
        const prepared = prepareFreeSpeechText(activeText, useNorm);
        if (!prepared) {
          setValidationError('읽을 수 있는 대본을 입력해 주세요.');
          return;
        }
        const chunks = splitIntoSpeechChunks(prepared);
        const voice = resolveFreeVoice(voicesNow, selectedPersona, browserVoiceUriA);
        const params = computeSpeechUtteranceParams(settings);
        const voiceTitle = voice?.name ?? '기본 한국어 음성';
        chunks.forEach((chunk, idx) => {
          items.push({
            text: chunk,
            voiceUri: voice?.voiceURI ?? null,
            rate: params.rate,
            pitch: params.pitch,
            pauseMs: params.pauseMs,
            label: selectedPersona.name,
            detail:
              chunks.length > 1
                ? `${voiceTitle} · ${idx + 1}/${chunks.length}구간`
                : `${voiceTitle} · 속도 ${params.rate.toFixed(2)}배`,
          });
        });
      } else {
        const preparedLines = activeDialogue
          .map((line) => ({ line, spoken: prepareFreeSpeechText(line.text, useNorm) }))
          .filter((entry) => entry.spoken.length > 0);
        if (preparedLines.length === 0) {
          setValidationError('읽을 수 있는 대사를 입력해 주세요.');
          return;
        }
        const voiceA = resolveFreeVoice(voicesNow, selectedPersona, browserVoiceUriA);
        const voiceB = resolveFreeVoice(
          voicesNow,
          partnerPersona,
          browserVoiceUriB,
          browserVoiceUriB ? null : voiceA?.voiceURI ?? null,
        );
        const sameVoice = Boolean(voiceA && voiceB && voiceA.voiceURI === voiceB.voiceURI);
        const paramsA = computeSpeechUtteranceParams(settings, sameVoice ? -0.16 : 0);
        const paramsB = computeSpeechUtteranceParams(partnerSettings, sameVoice ? 0.16 : 0);
        preparedLines.forEach(({ line, spoken }, idx) => {
          const isA = line.speaker === 'A';
          const who = isA ? selectedPersona : partnerPersona;
          const voice = isA ? voiceA : voiceB;
          const params = isA ? paramsA : paramsB;
          items.push({
            text: spoken,
            voiceUri: voice?.voiceURI ?? null,
            rate: params.rate,
            pitch: params.pitch,
            pauseMs: Math.min(620, params.pauseMs + 100),
            label: `${isA ? 'A' : 'B'} · ${who.shortName}`,
            detail: `${voice?.name ?? '기본 한국어 음성'} · ${idx + 1}/${preparedLines.length}줄`,
            lineId: line.id,
          });
        });
      }

      speakQueue(items, {
        isMainPlayer: true,
        onError: (msg) => setGenError({ message: msg }),
      });
      return;
    }

    setGenerating(true);

    const chosenEngine: TtsEngine = mode === 'dialogue' ? 'flash' : overrideEngine ?? engine;
    const secondary = settings.blendVoiceId
      ? allPersonas.find((p) => p.id === settings.blendVoiceId) ?? null
      : null;

    try {
      let body: Record<string, unknown>;
      let voiceLabel: string;
      let rawTitle: string;

      if (mode === 'single') {
        const baseText = useNorm ? normalizeKoreanSpeech(activeText) : activeText.trim();
        const preparedText =
          chosenEngine === 'lite' ? stripVocalTagsForLite(baseText) || baseText : baseText;
        const style = buildStyleDirection(selectedPersona, settings, secondary);
        body = {
          mode: 'single',
          engine: chosenEngine,
          voice: selectedPersona.baseVoice,
          style,
          text: preparedText,
        };
        voiceLabel = secondary
          ? `${selectedPersona.shortName} + ${secondary.shortName}`
          : selectedPersona.name;
        rawTitle = activeText.replace(/<[a-zA-Z_-]+>|\|[a-zA-Z_-]+\|/g, '').replace(/\s+/g, ' ').trim();
      } else {
        const activeLines = activeDialogue
          .filter((l) => l.text.trim().length > 0)
          .map((l) => ({
            speaker: l.speaker,
            text: useNorm ? normalizeKoreanSpeech(l.text) : l.text.trim(),
          }));
        body = {
          mode: 'dialogue',
          engine: 'flash',
          speakers: {
            A: {
              voice: selectedPersona.baseVoice,
              style: buildStyleDirection(selectedPersona, settings),
            },
            B: {
              voice: partnerPersona.baseVoice,
              style: buildStyleDirection(partnerPersona, partnerSettings),
            },
          },
          lines: activeLines,
        };
        voiceLabel = `${selectedPersona.shortName} × ${partnerPersona.shortName}`;
        rawTitle = activeDialogue
          .map((l) => l.text)
          .join(' ')
          .replace(/<[a-zA-Z_-]+>|\|[a-zA-Z_-]+\|/g, '')
          .replace(/\s+/g, ' ')
          .trim();
      }

      const localCacheKey = `gen:v1:${JSON.stringify(body)}`;
      let rawBlob = await getCachedPreviewBlob(localCacheKey);
      let fallbackDur = 0;
      let usedEngine: TtsEngine = chosenEngine;

      if (!rawBlob) {
        const res = await fetch('/api/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        const data = await res.json();
        if (!res.ok) {
          setGenError({
            message: data?.error || '음성을 만들지 못했어요.',
            code: data?.code,
            retryAfterSec: data?.retryAfterSec,
          });
          if (data?.code === 'RATE_LIMIT' && data?.retryAfterSec) {
            setRetryCountdown(Number(data.retryAfterSec));
          } else {
            setRetryCountdown(0);
          }
          return;
        }

        if (data?.model === 'gemini-3.8-flash-lite-tts') {
          usedEngine = 'lite';
        }
        const bytes = base64ToUint8Array(data.audioBase64 as string);
        const ab = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
        rawBlob = new Blob([ab], { type: 'audio/wav' });
        fallbackDur = estimateWavDurationSec(bytes);
        await putCachedPreviewBlob(localCacheKey, rawBlob);
      } else {
        const buf = new Uint8Array(await rawBlob.arrayBuffer());
        fallbackDur = estimateWavDurationSec(buf);
      }

      let processedBlob = rawBlob;
      let durationSec = fallbackDur;
      let peaks = Array.from({ length: 76 }, () => 0.35);
      const dsp = buildDspSettings(mode, settings);

      try {
        const rendered = await renderProcessedAudio(rawBlob, dsp);
        processedBlob = rendered.blob;
        durationSec = rendered.durationSec || fallbackDur;
        peaks = extractWaveformPeaks(rendered.samples, 76);
      } catch {
        // Fallback to raw WAV blob directly if offline decode fails.
      }

      const snapshot = { ...settings };
      const partnerSnapshot = mode === 'dialogue' ? { ...partnerSettings } : undefined;
      const title = rawTitle.length > 42 ? `${rawTitle.slice(0, 42)}…` : rawTitle || '새 음성';
      const voiceKey =
        mode === 'single' ? selectedPersona.id : `${selectedPersona.id}::${partnerPersona.id}`;
      rawBlobRef.current = rawBlob;
      lastDspKeyRef.current = `${mode}:${dsp.fx}:${dsp.tone}:${dsp.pitch}`;
      setActiveTrack({
        mode,
        voiceKey,
        title,
        voiceLabel,
        engine: usedEngine,
        rawBlob,
        processedBlob,
        durationSec,
        peaks,
        generatedSettings: snapshot,
        generatedPartnerSettings: partnerSnapshot,
      });
      mountAudioBlob(processedBlob, true, 1);

      const take: HistoryTake = {
        id: `take-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title,
        mode,
        voiceLabel,
        voiceId: selectedPersona.id,
        partnerVoiceId: mode === 'dialogue' ? partnerPersona.id : undefined,
        fx: settings.fx,
        engine: usedEngine,
        text: activeText,
        dialogue: mode === 'dialogue' ? activeDialogue : undefined,
        durationSec,
        createdAt: Date.now(),
        audioBlob: rawBlob,
        settings: snapshot,
        partnerSettings: partnerSnapshot,
      };
      await putHistoryTake(take);
      setHistory((prev) => [take, ...prev].slice(0, 30));
    } catch {
      setGenError({ message: '서버와 연결하지 못했어요. 잠시 후 다시 시도해 주세요.' });
    } finally {
      setGenerating(false);
    }
  };

  const handleBriefAndSpeak = async () => {
    if (rewriting || generating || freeSpeaking) return;
    if (
      isBriefingUpToDate(adaptedMeta, {
        mode,
        personaId: selectedPersona.id,
        partnerId: partnerPersona.id,
        format: briefingFormat,
      })
    ) {
      await handleGenerate();
      return;
    }
    const errMsg = adaptedMeta
      ? null
      : validateScriptInput(mode, text, dialogue);
    if (errMsg) {
      setValidationError(errMsg);
      return;
    }
    const result = await runRewrite();
    if (result) {
      await handleGenerate(undefined, result);
    }
  };

  const editingPartner = mode === 'dialogue' && activeSpeaker === 'B';
  const directorPersona = editingPartner ? partnerPersona : selectedPersona;
  const directorSettings = editingPartner ? { ...partnerSettings, fx: settings.fx } : settings;

  const handleSavePreset = (name: string) => {
    const secondary =
      !editingPartner && directorSettings.blendVoiceId
        ? allPersonas.find((p) => p.id === directorSettings.blendVoiceId) ?? null
        : null;
    const preset: SavedVoicePreset = {
      id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name,
      tagline: secondary
        ? `${directorPersona.shortName} ${100 - directorSettings.blendRatio}% + ${secondary.shortName} ${directorSettings.blendRatio}%`
        : directorPersona.tagline,
      gender: directorPersona.gender,
      ageLabel: directorPersona.ageLabel,
      baseVoice: directorPersona.baseVoice,
      stylePrompt: secondary
        ? `${directorPersona.stylePrompt.trim()} Blend delivery: ${100 - directorSettings.blendRatio}% primary character essence fused with ${directorSettings.blendRatio}% influence from this secondary persona (${secondary.stylePrompt.trim()}).`
        : directorPersona.stylePrompt,
      sampleLine: directorPersona.sampleLine,
      settings: { ...directorSettings, blendVoiceId: null },
      createdAt: Date.now(),
    };
    const next = [preset, ...savedPresets];
    setSavedPresets(next);
    savePresetsToStorage(next);
    if (editingPartner) {
      setPartnerId(preset.id);
    } else {
      setSelectedId(preset.id);
    }
    if (ephemeralPersona && ephemeralPersona.id === directorPersona.id) {
      setEphemeralPersona(null);
    }
  };

  const handleApplyDraft = (draft: DesignedVoiceDraft, saveToo: boolean) => {
    const preset = draftToPreset(draft);
    const persona = presetToPersona(preset);
    if (saveToo) {
      const next = [preset, ...savedPresets];
      setSavedPresets(next);
      savePresetsToStorage(next);
      setEphemeralPersona(null);
    } else {
      setEphemeralPersona(persona);
    }
    setSelectedId(persona.id);
    setActiveSpeaker('A');
    setSettings({ ...preset.settings });
    setMode('single');
    setText(draft.sampleLine);
    setAdaptedMeta(null);
    setGenError(null);
    document.getElementById('workbench')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleLoadPreset = (preset: SavedVoicePreset) => {
    const normalized = normalizeVoiceSettings(preset.settings);
    if (mode === 'dialogue' && activeSpeaker === 'B') {
      setPartnerId(preset.id);
      setPartnerSettings({ ...normalized, fx: settings.fx });
    } else {
      setSelectedId(preset.id);
      setSettings(normalized);
      setPartnerSettings((prev) => ({ ...prev, fx: normalized.fx }));
    }
    document.getElementById('workbench')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleDeletePreset = (id: string) => {
    const next = savedPresets.filter((p) => p.id !== id);
    setSavedPresets(next);
    savePresetsToStorage(next);
    if (selectedId === id) {
      handleSelectPersona(DEFAULT_VOICE_PERSONAS[0], true);
    }
    if (partnerId === id) {
      const fallback =
        DEFAULT_VOICE_PERSONAS.find((p) => p.id !== selectedId && p.id !== DEFAULT_VOICE_PERSONAS[0].id) ??
        DEFAULT_VOICE_PERSONAS[2];
      handleSelectPartner(fallback, true);
    }
  };

  const handlePlayTake = async (take: HistoryTake) => {
    stopPreview();
    setMode(take.mode);
    setActiveSpeaker('A');
    if (take.mode === 'dialogue' && take.dialogue) {
      setDialogue(take.dialogue);
      if (take.partnerVoiceId) setPartnerId(take.partnerVoiceId);
    } else {
      setText(take.text);
    }
    setAdaptedMeta(null);
    const found = findPersonaById(take.voiceId);
    if (found) setSelectedId(found.id);
    const restored = normalizeVoiceSettings(take.settings);
    setSettings(restored);
    let restoredPartner: VoiceSettings | undefined;
    if (take.mode === 'dialogue') {
      const partnerObj = take.partnerVoiceId ? findPersonaById(take.partnerVoiceId) : partnerPersona;
      restoredPartner = take.partnerSettings
        ? { ...normalizeVoiceSettings(take.partnerSettings), fx: restored.fx }
        : { ...resolvePersonaSettings(partnerObj ?? DEFAULT_VOICE_PERSONAS[2]), fx: restored.fx };
      setPartnerSettings(restoredPartner);
    }

    let processedBlob = take.audioBlob;
    let durationSec = take.durationSec;
    let peaks = Array.from({ length: 76 }, () => 0.35);
    const dsp = buildDspSettings(take.mode, restored);
    try {
      const rendered = await renderProcessedAudio(take.audioBlob, dsp);
      processedBlob = rendered.blob;
      durationSec = rendered.durationSec || take.durationSec;
      peaks = extractWaveformPeaks(rendered.samples, 76);
    } catch {
      // Play raw blob if decode fails.
    }

    const voiceKey =
      take.mode === 'single'
        ? found?.id ?? take.voiceId
        : `${found?.id ?? take.voiceId}::${take.partnerVoiceId ?? partnerPersona.id}`;
    rawBlobRef.current = take.audioBlob;
    lastDspKeyRef.current = `${take.mode}:${dsp.fx}:${dsp.tone}:${dsp.pitch}`;
    setActiveTrack({
      mode: take.mode,
      voiceKey,
      title: take.title,
      voiceLabel: take.voiceLabel,
      engine: take.engine,
      rawBlob: take.audioBlob,
      processedBlob,
      durationSec,
      peaks,
      generatedSettings: restored,
      generatedPartnerSettings: restoredPartner,
    });
    mountAudioBlob(processedBlob, true, 1);
    document.getElementById('workbench')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  const handleDownloadTake = async (take: HistoryTake) => {
    try {
      const rendered = await renderProcessedAudio(take.audioBlob, buildDspSettings(take.mode, take.settings));
      triggerBlobDownload(rendered.blob, `${sanitizeFilename(take.voiceLabel)}.wav`);
    } catch {
      triggerBlobDownload(take.audioBlob, `${sanitizeFilename(take.voiceLabel)}.wav`);
    }
  };

  const handleDeleteTake = async (id: string) => {
    await deleteHistoryTake(id);
    setHistory((prev) => prev.filter((t) => t.id !== id));
  };

  const handleClearHistory = async () => {
    await clearHistoryTakes();
    setHistory([]);
  };

  const handleTogglePlay = () => {
    const el = audioRef.current;
    if (!el || !activeTrack) return;
    stopPreview();
    if (el.paused) {
      el.play()
        .then(() => {
          setIsPlaying(true);
          setPlaybackError(null);
        })
        .catch(() => {
          setPlaybackError('재생하지 못했어요. 스피커 연결과 브라우저 소리 허용 상태를 확인해 주세요.');
        });
    } else {
      el.pause();
      setIsPlaying(false);
    }
  };

  const handleSeek = (ratio: number) => {
    const el = audioRef.current;
    if (!el || !activeTrack || !Number.isFinite(el.duration || activeTrack.durationSec)) return;
    const target = ratio * (el.duration || activeTrack.durationSec);
    el.currentTime = target;
    setCurrentTime(target);
  };

  const activeFxLabel = FX_PRESETS.find((f) => f.id === settings.fx)?.label ?? '스튜디오';
  const activeEmotionLabel = EMOTION_OPTIONS.find((e) => e.id === settings.emotion)?.label ?? '기본';
  const livePlaybackRate =
    activeTrack && activeTrack.mode === 'single'
      ? computeLivePlaybackRate(settings.speed, activeTrack.generatedSettings.speed)
      : 1;
  const currentVoiceKey =
    mode === 'single' ? selectedPersona.id : `${selectedPersona.id}::${partnerPersona.id}`;
  const needsRegenerate = activeTrack
    ? activeTrack.mode !== mode ||
      activeTrack.voiceKey !== currentVoiceKey ||
      hasVoiceDirectionChanged(settings, activeTrack.generatedSettings) ||
      (mode === 'dialogue' &&
        (Math.abs(settings.pitch - activeTrack.generatedSettings.pitch) >= 0.01 ||
          hasVoiceDirectionChanged(partnerSettings, activeTrack.generatedPartnerSettings) ||
          Math.abs(partnerSettings.pitch - (activeTrack.generatedPartnerSettings?.pitch ?? 0)) >= 0.01))
    : false;
  const activeSummaryTail = tier === 'free' ? '무료 브라우저 음성' : activeFxLabel;
  const activeDirectionSummary =
    mode === 'dialogue'
      ? `A ${selectedPersona.shortName} × B ${partnerPersona.shortName} · ${activeSummaryTail}`
      : [
          settings.emotion === 'neutral' ? '감정 기본' : `${activeEmotionLabel} ${settings.emotionIntensity}%`,
          settings.pitch === 0 ? '높낮이 기본' : `높낮이 ${settings.pitch > 0 ? '+' : ''}${settings.pitch} 반음`,
          `속도 ${settings.speed.toFixed(2)}배`,
          activeSummaryTail,
        ].join(' · ');

  const trackEmotionLabel =
    activeTrack && activeTrack.generatedSettings.emotion !== 'neutral'
      ? EMOTION_OPTIONS.find((e) => e.id === activeTrack.generatedSettings.emotion)?.label
      : null;
  const activeMeta = activeTrack
    ? [
        activeTrack.voiceLabel,
        trackEmotionLabel
          ? `${trackEmotionLabel} ${activeTrack.generatedSettings.emotionIntensity}%`
          : null,
        activeFxLabel,
        Math.abs(livePlaybackRate - 1) >= 0.02 ? `재생 ${livePlaybackRate.toFixed(2)}배` : null,
        activeTrack.engine === 'flash' ? '고표현 엔진' : '빠른 엔진',
      ]
        .filter(Boolean)
        .join(' · ')
    : '';

  return (
    <div className="min-h-screen bg-white text-[#14161a]">
      {/* Strict 3-zone Top Bar Contract (compact h-14 = 56px on mobile, <= 7% of 844px) */}
      <header className="sticky top-0 z-30 border-b border-[#dfe3e6] bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex h-14 max-w-[1200px] items-center justify-between gap-8 px-4 sm:h-16 sm:px-6">
          <a
            href="#top"
            className="font-serif text-lg font-bold tracking-tight text-[#14161a] whitespace-nowrap shrink-0"
          >
            목소리 공방
          </a>

          <nav
            aria-label="주요 메뉴"
            className="hidden items-center gap-7 text-sm font-medium text-[#525a62] md:flex"
          >
            <a href="#characters" className="whitespace-nowrap shrink-0 transition-colors hover:text-[#14161a]">
              캐릭터
            </a>
            <a href="#workbench" className="whitespace-nowrap shrink-0 transition-colors hover:text-[#14161a]">
              작업실
            </a>
            {tier === 'paid' && (
              <a href="#voice-lab" className="whitespace-nowrap shrink-0 transition-colors hover:text-[#14161a]">
                보이스 설계
              </a>
            )}
            <a href="#vault" className="whitespace-nowrap shrink-0 transition-colors hover:text-[#14161a]">
              보관함
            </a>
            {tier === 'free' && (
              <button
                type="button"
                onClick={() => handleTierChange('paid', 'workbench')}
                className="cursor-pointer whitespace-nowrap shrink-0 transition-colors hover:text-[#14161a] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0b5d63]"
              >
                유료 AI
              </button>
            )}
          </nav>

          <a
            href="#workbench"
            className="inline-flex min-h-[38px] shrink-0 items-center justify-center rounded-md bg-[#0b5d63] px-4 py-2 text-xs font-semibold text-white whitespace-nowrap transition-colors hover:bg-[#08494e] sm:text-sm"
          >
            {tier === 'free' ? '무료로 읽기' : '음성 만들기'}
          </a>
        </div>
      </header>

      <main id="top" className="mx-auto max-w-[1200px] px-4 pt-9 pb-20 sm:px-6 sm:pt-12">
        {/* Compact editorial hero header */}
        <section className="border-b border-[#dfe3e6] pb-8 sm:pb-10">
          <div className="max-w-3xl">
            <h1 className="font-serif text-[clamp(2rem,4vw,3.1rem)] font-bold leading-[1.16] tracking-tight text-[#14161a] [text-wrap:balance] break-keep">
              뻔하지 않은 한국어 음성 생성기
            </h1>
            <p className="mt-3 text-[15px] leading-relaxed text-[#525a62] sm:text-base break-keep">
              {tier === 'free'
                ? '무료 음성은 브라우저 내장 음성으로 횟수 제한 없이 바로 읽습니다. 캐릭터 말투 각색·2인 대화·숫자 발음 변환은 무료로 쓰고, AI 성우 연기·음향 효과·WAV 저장은 유료 AI에서 따로 이용하세요.'
                : 'Gemini AI 성우가 연기 태그, 2인 티키타카 대화, 공간 음향 효과까지 입혀 WAV 파일로 만듭니다. 평소 작업은 무료 음성 탭에서 횟수 제한 없이 이어갈 수 있어요.'}
            </p>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2.5">
            <div
              role="tablist"
              aria-label="이용 버전 선택"
              data-testid="studio-tier-tabs"
              className="inline-flex items-center gap-1 rounded-lg bg-[#eef1f2] p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={tier === 'free'}
                onClick={() => handleTierChange('free')}
                className={`min-h-[38px] shrink-0 cursor-pointer rounded px-4 py-1.5 text-sm font-semibold whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0b5d63] ${
                  tier === 'free'
                    ? 'bg-[#0b5d63] text-white'
                    : 'text-[#525a62] hover:text-[#14161a]'
                }`}
              >
                무료 음성
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tier === 'paid'}
                onClick={() => handleTierChange('paid')}
                className={`min-h-[38px] shrink-0 cursor-pointer rounded px-4 py-1.5 text-sm font-semibold whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14161a] ${
                  tier === 'paid'
                    ? 'bg-[#14161a] text-white'
                    : 'text-[#525a62] hover:text-[#14161a]'
                }`}
              >
                유료 AI
              </button>
            </div>
            <p className="text-xs text-[#525a62] break-keep">
              {tier === 'free'
                ? '브라우저 내장 음성 · 무제한 무료 · API 키 불필요'
                : 'Gemini AI 성우 · 무료 키 하루 10회 체험 · 결제 키 권장'}
            </p>
          </div>
        </section>

        {/* Character Roster */}
        <div className="pt-9 sm:pt-10">
          <CharacterRoster
            tier={tier}
            personas={allPersonas}
            customCount={savedPresets.length}
            mode={mode}
            selectedId={selectedPersona.id}
            partnerId={partnerPersona.id}
            activeSpeaker={activeSpeaker}
            onActiveSpeakerChange={setActiveSpeaker}
            previewingId={previewingId}
            previewLoadingId={previewLoadingId}
            previewError={previewError}
            onSelect={(persona) => {
              if (mode === 'dialogue' && activeSpeaker === 'B') {
                handleSelectPartner(persona);
              } else {
                handleSelectPersona(persona);
              }
            }}
            onPreview={handlePreview}
            onRandomMix={handleRandomMix}
            onJumpToLab={() => handleTierChange('paid', 'voice-lab')}
          />
        </div>

        {/* Script + Voice Director 2-column workbench */}
        <section
          id="workbench"
          aria-labelledby="h-script"
          className="scroll-mt-20 pt-12"
        >
          <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12 lg:gap-10">
            <div className="lg:col-span-7">
              <ScriptWorkbench
                tier={tier}
                mode={mode}
                onModeChange={(next) => {
                  stopFreeSpeech();
                  setMode(next);
                  setActiveSpeaker('A');
                  setAdaptedMeta(null);
                  setValidationError(null);
                  setRewriteError(null);
                  setPreviewError(null);
                }}
                engine={engine}
                text={text}
                onTextChange={(v, opts) => {
                  setText(v);
                  if (!opts?.keepAdapted) setAdaptedMeta(null);
                  if (validationError) setValidationError(null);
                }}
                dialogue={dialogue}
                onDialogueChange={(lines, opts) => {
                  setDialogue(lines);
                  if (!opts?.keepAdapted) setAdaptedMeta(null);
                  if (validationError) setValidationError(null);
                }}
                useNorm={useNorm}
                onUseNormChange={setUseNorm}
                primaryPersona={selectedPersona}
                partnerPersona={partnerPersona}
                activeSpeaker={activeSpeaker}
                onActiveSpeakerChange={setActiveSpeaker}
                allPersonas={allPersonas}
                onSelectPrimary={(persona) => handleSelectPersona(persona)}
                onPartnerChange={(id) => handleSelectPartner(id)}
                onSwapSpeakers={handleSwapSpeakers}
                onPreviewPersona={handlePreview}
                previewingId={previewingId}
                previewLoadingId={previewLoadingId}
                previewError={previewError}
                briefingFormat={briefingFormat}
                onBriefingFormatChange={setBriefingFormat}
                autoBriefOnSwitch={autoBriefOnSwitch}
                onAutoBriefOnSwitchChange={setAutoBriefOnSwitch}
                adaptedMeta={adaptedMeta}
                onRestoreOriginal={handleRestoreOriginal}
                onRewrite={() => runRewrite()}
                onBriefAndSpeak={handleBriefAndSpeak}
                rewriting={rewriting}
                generating={generating || freeSpeaking}
                speakingLineId={speakingLineId}
                rewriteError={rewriteError}
                validationError={validationError}
                activeDirectionSummary={activeDirectionSummary}
              />
            </div>

            <div className="lg:col-span-5">
              <VoiceDirector
                tier={tier}
                onTierChange={(nextTier) => handleTierChange(nextTier)}
                persona={directorPersona}
                primaryPersona={selectedPersona}
                partnerPersona={partnerPersona}
                activeSpeaker={activeSpeaker}
                onActiveSpeakerChange={setActiveSpeaker}
                allPersonas={allPersonas}
                settings={directorSettings}
                onSettingsChange={(patch) => {
                  if (editingPartner) {
                    setPartnerSettings((prev) => ({ ...prev, ...patch }));
                    if (patch.fx !== undefined) {
                      setSettings((prev) => ({ ...prev, fx: patch.fx! }));
                    }
                  } else {
                    setSettings((prev) => ({ ...prev, ...patch }));
                    if (patch.fx !== undefined) {
                      setPartnerSettings((prev) => ({ ...prev, fx: patch.fx! }));
                    }
                  }
                }}
                onReset={() => {
                  if (editingPartner) {
                    setPartnerSettings({
                      ...createSettingsFromPersona(partnerPersona),
                      fx: settings.fx,
                    });
                    setBrowserVoiceUriB('');
                  } else {
                    const reset = createSettingsFromPersona(selectedPersona);
                    setSettings(reset);
                    setPartnerSettings((prev) => ({ ...prev, fx: reset.fx }));
                    setBrowserVoiceUriA('');
                  }
                }}
                onSavePreset={handleSavePreset}
                mode={mode}
                engine={engine}
                onEngineChange={setEngine}
                onGenerate={handleGenerate}
                generating={generating}
                needsRegenerate={needsRegenerate}
                livePlaybackRate={livePlaybackRate}
                browserVoices={browserVoices}
                selectedVoiceUri={editingPartner ? browserVoiceUriB : browserVoiceUriA}
                onSelectedVoiceUriChange={(uri) => {
                  if (editingPartner) {
                    setBrowserVoiceUriB(uri);
                  } else {
                    setBrowserVoiceUriA(uri);
                  }
                }}
                freeSpeaking={freeSpeaking}
                onStopFreeSpeech={stopFreeSpeech}
                browserSpeechSupported={browserSpeechSupported}
                error={genError}
                retryCountdown={retryCountdown}
              />
            </div>
          </div>

          <WaveformPlayer
            tier={tier}
            hasAudio={Boolean(activeTrack)}
            title={activeTrack?.title ?? ''}
            meta={activeMeta}
            peaks={activeTrack?.peaks ?? []}
            isPlaying={isPlaying}
            isRenderingFx={isRenderingFx}
            currentTime={currentTime}
            duration={activeTrack?.durationSec ?? 0}
            playbackError={playbackError}
            freeStatus={freeStatus}
            onStopFree={stopFreeSpeech}
            onTogglePlay={handleTogglePlay}
            onSeek={handleSeek}
            onDownload={() => {
              if (!activeTrack) return;
              triggerBlobDownload(
                activeTrack.processedBlob,
                `${sanitizeFilename(activeTrack.voiceLabel)}_${activeFxLabel}.wav`,
              );
            }}
          />
        </section>

        {/* Custom Voice Lab (paid AI tier only) */}
        {tier === 'paid' && (
          <div className="pt-14">
            <VoiceLab onApplyDraft={handleApplyDraft} />
          </div>
        )}

        {/* Saved presets & history vault */}
        <div className="pt-14">
          <VaultSection
            tier={tier}
            presets={savedPresets}
            history={history}
            onLoadPreset={handleLoadPreset}
            onDeletePreset={handleDeletePreset}
            onPlayTake={handlePlayTake}
            onDownloadTake={handleDownloadTake}
            onDeleteTake={handleDeleteTake}
            onClearHistory={handleClearHistory}
          />
        </div>

        {/* Separated Paid AI feature overview (free tier only) */}
        {tier === 'free' && (
          <div className="pt-14">
            <ProFeaturesSection onOpenPaid={() => handleTierChange('paid', 'workbench')} />
          </div>
        )}
      </main>

      <footer className="border-t border-[#dfe3e6] py-7">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-3 px-4 text-xs text-[#525a62] sm:px-6">
          <span>목소리 공방 · 개성 넘치는 한국어 음성 생성기</span>
          <span>내 목소리와 최근 기록은 이 브라우저 안에만 저장됩니다.</span>
        </div>
      </footer>

      {/* Hidden native audio elements */}
      <audio
        ref={audioRef}
        preload="auto"
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onEnded={() => {
          setIsPlaying(false);
          setCurrentTime(0);
        }}
        onPause={() => setIsPlaying(false)}
        onPlay={() => setIsPlaying(true)}
      />
      <audio
        ref={previewAudioRef}
        preload="auto"
        onEnded={() => setPreviewingId(null)}
        onPause={() => setPreviewingId(null)}
      />
    </div>
  );
}
