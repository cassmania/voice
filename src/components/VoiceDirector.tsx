import { useEffect, useState } from 'react';
import {
  AlertCircle,
  BookmarkPlus,
  Check,
  ChevronDown,
  ChevronUp,
  Loader2,
  RotateCcw,
  Square,
  Volume2,
} from 'lucide-react';
import type {
  EmotionId,
  FxPresetId,
  ScriptMode,
  StudioTier,
  TtsEngine,
  VoicePersona,
  VoiceSettings,
} from '../types/voice.ts';
import {
  BASE_VOICE_LABELS,
  EMOTION_OPTIONS,
  FX_PRESETS,
  TONE_PRESETS,
} from '../data/voices.ts';
import {
  applyEmotionToneSuggestion,
  detectActiveTonePreset,
  formatRetryWaitKorean,
} from '../utils/voicePrompt.ts';
import { isKoreanVoice, type BrowserVoiceOption } from '../utils/browserSpeech.ts';

interface VoiceDirectorProps {
  tier: StudioTier;
  onTierChange: (tier: StudioTier) => void;
  persona: VoicePersona;
  primaryPersona?: VoicePersona;
  partnerPersona?: VoicePersona;
  activeSpeaker?: 'A' | 'B';
  onActiveSpeakerChange?: (speaker: 'A' | 'B') => void;
  allPersonas: VoicePersona[];
  settings: VoiceSettings;
  onSettingsChange: (patch: Partial<VoiceSettings>) => void;
  onReset: () => void;
  onSavePreset: (name: string) => void;
  mode: ScriptMode;
  engine: TtsEngine;
  onEngineChange: (engine: TtsEngine) => void;
  onGenerate: (overrideEngine?: TtsEngine) => void;
  generating: boolean;
  needsRegenerate: boolean;
  livePlaybackRate: number;
  browserVoices: BrowserVoiceOption[];
  selectedVoiceUri: string;
  onSelectedVoiceUriChange: (uri: string) => void;
  freeSpeaking: boolean;
  onStopFreeSpeech: () => void;
  browserSpeechSupported: boolean;
  error: { message: string; code?: string; retryAfterSec?: number } | null;
  retryCountdown: number;
}

interface SliderRowProps {
  id: string;
  label: string;
  valueText: string;
  value: number;
  min: number;
  max: number;
  step: number;
  leftLabel: string;
  rightLabel: string;
  centerTick?: boolean;
  disabled?: boolean;
  onChange: (val: number) => void;
}

function SliderRow({
  id,
  label,
  valueText,
  value,
  min,
  max,
  step,
  leftLabel,
  rightLabel,
  centerTick = false,
  disabled = false,
  onChange,
}: SliderRowProps) {
  return (
    <div className={disabled ? 'opacity-65' : ''}>
      <div className="mb-1 flex items-baseline justify-between gap-2">
        <label htmlFor={id} className="text-[13px] font-medium text-[#14161a]">
          {label}
        </label>
        <output htmlFor={id} className="font-mono text-xs text-[#525a62] tabular-nums">
          {valueText}
        </output>
      </div>
      <div className="relative flex h-5 items-center">
        {centerTick && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-1/2 h-2.5 w-px -translate-x-1/2 -translate-y-1/2 bg-[#9aa5ae]"
          />
        )}
        <input
          id={id}
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          disabled={disabled}
          onChange={(e) => onChange(parseFloat(e.target.value))}
          className="studio-slider relative z-10"
        />
      </div>
      <div className="mt-0.5 flex justify-between text-[11px] text-[#525a62]">
        <span>{leftLabel}</span>
        <span>{rightLabel}</span>
      </div>
    </div>
  );
}

export function VoiceDirector({
  tier,
  onTierChange,
  persona,
  primaryPersona,
  partnerPersona,
  activeSpeaker = 'A',
  onActiveSpeakerChange,
  allPersonas,
  settings,
  onSettingsChange,
  onReset,
  onSavePreset,
  mode,
  engine,
  onEngineChange,
  onGenerate,
  generating,
  needsRegenerate,
  livePlaybackRate,
  browserVoices,
  selectedVoiceUri,
  onSelectedVoiceUriChange,
  freeSpeaking,
  onStopFreeSpeech,
  browserSpeechSupported,
  error,
  retryCountdown,
}: VoiceDirectorProps) {
  const [savingOpen, setSavingOpen] = useState(false);
  const [presetName, setPresetName] = useState('');
  const [saveDone, setSaveDone] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(
    () => Boolean(settings.blendVoiceId || settings.customDirection.trim()),
  );

  useEffect(() => {
    if (settings.blendVoiceId || settings.customDirection.trim()) {
      setAdvancedOpen(true);
    }
  }, [settings.blendVoiceId, settings.customDirection]);

  const handleSaveSubmit = () => {
    const trimmed = presetName.trim() || `${persona.shortName} 커스텀`;
    onSavePreset(trimmed);
    setPresetName('');
    setSavingOpen(false);
    setSaveDone(true);
    window.setTimeout(() => setSaveDone(false), 2200);
  };

  const handleEmotionSelect = (next: EmotionId) => {
    onSettingsChange({
      emotion: next,
      emotionIntensity: next === 'neutral' ? settings.emotionIntensity : Math.max(10, settings.emotionIntensity || 70),
    });
  };

  const handleApplyEmotionTone = () => {
    const suggested = applyEmotionToneSuggestion(
      persona.defaults,
      settings.emotion,
      settings.emotionIntensity,
    );
    onSettingsChange(suggested);
  };

  const blendCandidates = allPersonas.filter((p) => p.id !== persona.id);
  const effectiveEngine: TtsEngine = mode === 'dialogue' ? 'flash' : engine;
  const activeEmotion = EMOTION_OPTIONS.find((e) => e.id === settings.emotion) ?? EMOTION_OPTIONS[0];
  const isNeutralEmotion = settings.emotion === 'neutral';
  const activeTonePreset = detectActiveTonePreset(settings, persona.defaults);
  const advancedSummary = [
    settings.blendVoiceId && mode === 'single' ? `섞기 ${settings.blendRatio}%` : '',
    settings.customDirection.trim() ? '지시 입력됨' : '',
  ]
    .filter(Boolean)
    .join(' · ');

  const koreanVoices = browserVoices.filter(isKoreanVoice);
  const otherVoices = browserVoices.filter((v) => !isKoreanVoice(v));
  const cleanBaseVoice = (BASE_VOICE_LABELS[persona.baseVoice] ?? persona.baseVoice).replace(/\s*\([남여]\)$/, '');

  return (
    <aside
      aria-labelledby="h-director"
      className="rounded-lg bg-[#f4f6f7] p-5 sm:p-6"
    >
      {/* Quiet paid-tier strip with quick return to free mode */}
      {tier === 'paid' && (
        <div
          data-testid="paid-director-banner"
          className="mb-3.5 flex items-center justify-between gap-2 border-b border-[#d5dde0] pb-2.5 text-xs"
        >
          <span className="font-medium text-[#2d3338]">유료 AI · 무료 키 하루 10회 제한</span>
          <button
            type="button"
            onClick={() => onTierChange('free')}
            className="shrink-0 font-semibold text-[#0b5d63] whitespace-nowrap underline-offset-4 hover:underline"
          >
            무료로 돌아가기
          </button>
        </div>
      )}

      {/* Dialogue speaker A/B director switcher */}
      {mode === 'dialogue' && primaryPersona && partnerPersona && onActiveSpeakerChange && (
        <div
          className="mb-3.5 grid grid-cols-2 gap-1 rounded-md bg-[#e6ecef] p-1"
          role="tablist"
          aria-label="연출할 화자 선택"
          data-testid="director-speaker-tabs"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeSpeaker === 'A'}
            onClick={() => onActiveSpeakerChange('A')}
            className={`min-h-[36px] truncate rounded px-2.5 py-1 text-xs font-semibold whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#0b5d63] ${
              activeSpeaker === 'A'
                ? 'bg-[#0b5d63] text-white shadow-[0_1px_2px_rgba(20,22,26,0.08)]'
                : 'text-[#2d3338] hover:text-[#14161a]'
            }`}
          >
            A · {primaryPersona.shortName}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeSpeaker === 'B'}
            onClick={() => onActiveSpeakerChange('B')}
            className={`min-h-[36px] truncate rounded px-2.5 py-1 text-xs font-semibold whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#0b5d63] ${
              activeSpeaker === 'B'
                ? 'bg-[#14161a] text-white shadow-[0_1px_2px_rgba(20,22,26,0.08)]'
                : 'text-[#2d3338] hover:text-[#14161a]'
            }`}
          >
            B · {partnerPersona.shortName}
          </button>
        </div>
      )}

      {/* Selected persona header */}
      <div className="flex items-start justify-between gap-3 border-b border-[#dfe3e6] pb-3.5">
        <div className="min-w-0">
          <h2 id="h-director" className="font-serif text-xl font-bold text-[#14161a] truncate">
            {persona.name}
          </h2>
          <p className="mt-1 text-xs text-[#525a62]">
            {mode === 'dialogue' && (
              <>
                <span className={`font-semibold ${activeSpeaker === 'A' ? 'text-[#0b5d63]' : 'text-[#14161a]'}`}>
                  화자 {activeSpeaker} 연출
                </span>
                <span aria-hidden="true"> · </span>
              </>
            )}
            {persona.gender === 'f' ? '여성' : '남성'}
            <span aria-hidden="true"> · </span>
            {persona.ageLabel}
            <span aria-hidden="true"> · </span>
            {tier === 'free' ? '브라우저 무료 음성' : cleanBaseVoice}
          </p>
        </div>
        <button
          type="button"
          onClick={onReset}
          aria-label="설정 기본값으로 되돌리기"
          className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded px-2 py-1 text-xs font-medium text-[#525a62] whitespace-nowrap transition-colors hover:bg-white hover:text-[#14161a]"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>기본값</span>
        </button>
      </div>

      {/* Free mode: OS/browser voice picker */}
      {tier === 'free' && (
        <div className="mt-4 border-b border-[#dfe3e6] pb-4" data-testid="free-voice-picker">
          <div className="flex items-baseline justify-between gap-2">
            <label htmlFor="browser-voice-select" className="text-[13px] font-semibold text-[#14161a]">
              {mode === 'dialogue' ? `화자 ${activeSpeaker} 브라우저 음성` : '브라우저 음성'}
            </label>
            <span className="text-xs text-[#525a62] tabular-nums">
              {!browserSpeechSupported
                ? '미지원 브라우저'
                : koreanVoices.length > 0
                  ? `한국어 ${koreanVoices.length}개 · 무료 무제한`
                  : '한국어 음성 없음'}
            </span>
          </div>
          <select
            id="browser-voice-select"
            value={selectedVoiceUri}
            disabled={!browserSpeechSupported}
            onChange={(e) => onSelectedVoiceUriChange(e.target.value)}
            className="mt-1.5 min-h-[40px] w-full rounded-md border border-[#d3dadd] bg-white px-3 text-sm text-[#14161a] focus:border-[#0b5d63] focus:outline-none disabled:opacity-60"
          >
            <option value="">자동 (캐릭터 맞춤)</option>
            {koreanVoices.length > 0 && (
              <optgroup label="한국어 음성">
                {koreanVoices.map((v) => (
                  <option key={v.voiceURI} value={v.voiceURI}>
                    {v.name}
                  </option>
                ))}
              </optgroup>
            )}
            {otherVoices.length > 0 && (
              <optgroup label="기타 언어 음성">
                {otherVoices.map((v) => (
                  <option key={v.voiceURI} value={v.voiceURI}>
                    {v.name} ({v.lang})
                  </option>
                ))}
              </optgroup>
            )}
          </select>
        </div>
      )}

      {/* Emotion expression selector + intensity slider */}
      <div className="mt-4">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-[13px] font-semibold text-[#14161a]">감정 표현</span>
          <span className="truncate text-xs text-[#525a62]">{activeEmotion.hint}</span>
        </div>
        <div
          className="mt-2 grid grid-cols-4 gap-1.5"
          role="group"
          aria-label="감정 표현 선택"
          data-testid="emotion-options"
        >
          {EMOTION_OPTIONS.map((item) => {
            const active = settings.emotion === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={active}
                onClick={() => handleEmotionSelect(item.id)}
                className={`min-h-[40px] rounded border px-1.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#0b5d63] ${
                  active
                    ? 'border-[#0b5d63] bg-[#0b5d63] text-white'
                    : 'border-[#d3dadd] bg-white text-[#2d3338] hover:border-[#0b5d63]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        <div className="mt-3">
          <div className="mb-1 flex items-center justify-between gap-2">
            <div className="flex items-baseline gap-2.5">
              <label
                htmlFor="slider-emotion-intensity"
                className={`text-[13px] font-medium ${isNeutralEmotion ? 'text-[#525a62]' : 'text-[#14161a]'}`}
              >
                감정 강도
              </label>
              {!isNeutralEmotion && (
                <button
                  type="button"
                  onClick={handleApplyEmotionTone}
                  className="text-xs font-medium text-[#0b5d63] whitespace-nowrap underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0b5d63]"
                >
                  어울리는 톤 맞추기
                </button>
              )}
            </div>
            <output
              htmlFor="slider-emotion-intensity"
              className="font-mono text-xs text-[#525a62] tabular-nums"
            >
              {isNeutralEmotion ? '미사용' : `${settings.emotionIntensity}%`}
            </output>
          </div>
          <div className="relative flex h-5 items-center">
            <input
              id="slider-emotion-intensity"
              type="range"
              min={10}
              max={100}
              step={5}
              value={settings.emotionIntensity}
              disabled={isNeutralEmotion}
              onChange={(e) => onSettingsChange({ emotionIntensity: Number(e.target.value) })}
              className="studio-slider"
            />
          </div>
          <div className="mt-0.5 flex justify-between text-[11px] text-[#525a62]">
            {isNeutralEmotion ? (
              <span>감정을 선택하면 강도를 조절할 수 있어요</span>
            ) : (
              <>
                <span>은은하게</span>
                <span>강렬하게</span>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Voice tone & speed presets + sliders */}
      <div className="mt-4 border-t border-[#dfe3e6] pt-4">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-[13px] font-semibold text-[#14161a]">음성 톤 · 속도</span>
          <span className="truncate text-xs text-[#525a62] tabular-nums">
            {tier === 'free'
              ? mode === 'dialogue'
                ? '화자별 높낮이·속도·쉼 반영'
                : '높낮이·속도·쉼 다음 재생에 반영'
              : mode === 'dialogue'
                ? '생성 시 화자별 말투 지시에 반영'
                : Math.abs(livePlaybackRate - 1) >= 0.02
                  ? `미리듣기 속도 ${livePlaybackRate.toFixed(2)}배`
                  : '높낮이·속도·음색 즉시 반영'}
          </span>
        </div>

        <div
          className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-4"
          role="group"
          aria-label="음성 톤 프리셋"
          data-testid="tone-presets"
        >
          {TONE_PRESETS.map((preset) => {
            const active = activeTonePreset === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  if (preset.id === 'default') {
                    onSettingsChange({
                      pitch: persona.defaults.pitch,
                      speed: persona.defaults.speed,
                      tone: persona.defaults.tone,
                    });
                  } else {
                    onSettingsChange({
                      pitch: preset.pitch ?? persona.defaults.pitch,
                      speed: preset.speed ?? persona.defaults.speed,
                      tone: preset.tone ?? persona.defaults.tone,
                    });
                  }
                }}
                className={`min-h-[40px] rounded border px-1.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#0b5d63] ${
                  active
                    ? 'border-[#0b5d63] bg-white text-[#0b5d63]'
                    : 'border-[#d3dadd] bg-[#eef2f4] text-[#2d3338] hover:border-[#0b5d63] hover:bg-white'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>

        <div className="mt-3.5 grid grid-cols-1 gap-x-5 gap-y-3 sm:grid-cols-2">
          <SliderRow
            id="slider-pitch"
            label="높낮이"
            valueText={settings.pitch === 0 ? '기본' : `${settings.pitch > 0 ? '+' : ''}${settings.pitch} 반음`}
            value={settings.pitch}
            min={-6}
            max={6}
            step={0.5}
            leftLabel="낮게"
            rightLabel="높게"
            centerTick
            onChange={(pitch) => onSettingsChange({ pitch })}
          />
          <SliderRow
            id="slider-speed"
            label="속도"
            valueText={`${settings.speed.toFixed(2)}배`}
            value={settings.speed}
            min={0.5}
            max={1.5}
            step={0.01}
            leftLabel="느리게"
            rightLabel="빠르게"
            centerTick
            onChange={(speed) => onSettingsChange({ speed })}
          />
          {tier === 'paid' && (
            <SliderRow
              id="slider-tone"
              label="음색 밝기"
              valueText={settings.tone === 0 ? '기본' : `${settings.tone > 0 ? '+' : ''}${settings.tone} dB`}
              value={settings.tone}
              min={-6}
              max={6}
              step={0.5}
              leftLabel="따뜻하게"
              rightLabel="또렷하게"
              centerTick
              onChange={(tone) => onSettingsChange({ tone })}
            />
          )}
          <div className={tier === 'free' ? 'sm:col-span-2' : ''}>
            <SliderRow
              id="slider-pause"
              label="문장 사이 쉼"
              valueText={`${settings.pause.toFixed(2)}배`}
              value={settings.pause}
              min={0.5}
              max={1.8}
              step={0.05}
              leftLabel="짧게"
              rightLabel="길게"
              onChange={(pause) => onSettingsChange({ pause })}
            />
          </div>
          {tier === 'paid' && (
            <>
              <SliderRow
                id="slider-energy"
                label="에너지·과장"
                valueText={`${settings.energy}%`}
                value={settings.energy}
                min={5}
                max={100}
                step={1}
                leftLabel="영혼 없음"
                rightLabel="극과몰입"
                onChange={(energy) => onSettingsChange({ energy })}
              />
              <SliderRow
                id="slider-rasp"
                label="거칠기·허스키"
                valueText={`${settings.rasp}%`}
                value={settings.rasp}
                min={0}
                max={100}
                step={1}
                leftLabel="매끈하게"
                rightLabel="걸걸하게"
                onChange={(rasp) => onSettingsChange({ rasp })}
              />
            </>
          )}
        </div>
      </div>

      {/* Paid AI-only: extra director note, character blend, FX rack, and engine switch */}
      {tier === 'paid' && (
        <div data-testid="paid-director-controls">
          <div className="mt-4 border-t border-[#dfe3e6] pt-3">
            <button
              type="button"
              aria-expanded={advancedOpen}
              aria-controls="advanced-direction-panel"
              onClick={() => setAdvancedOpen((v) => !v)}
              className="flex min-h-[38px] w-full items-center justify-between gap-2 text-left text-[13px] font-medium text-[#14161a] transition-colors hover:text-[#0b5d63] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0b5d63]"
            >
              <span>{mode === 'single' ? '추가 연기 지시 · 캐릭터 섞기' : '추가 연기 지시'}</span>
              <span className="flex shrink-0 items-center gap-1.5 text-xs font-normal text-[#525a62]">
                {advancedSummary && (
                  <span className="text-[#0b5d63] tabular-nums">{advancedSummary}</span>
                )}
                {advancedOpen ? (
                  <ChevronUp className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <ChevronDown className="h-4 w-4" aria-hidden="true" />
                )}
              </span>
            </button>

            {advancedOpen && (
              <div id="advanced-direction-panel" className="mt-2.5 space-y-3.5 pb-1">
                <div>
                  <label htmlFor="custom-direction" className="block text-xs font-medium text-[#525a62]">
                    직접 연기 지시 (선택)
                  </label>
                  <input
                    id="custom-direction"
                    type="text"
                    maxLength={200}
                    value={settings.customDirection}
                    onChange={(e) => onSettingsChange({ customDirection: e.target.value })}
                    placeholder="예: 끝말을 살짝 올리며 비꼬듯이, 살짝 코맹맹이로"
                    className="mt-1.5 min-h-[42px] w-full rounded-md border border-[#d3dadd] bg-white px-3 text-sm text-[#14161a] placeholder:text-[#7c858e] focus:border-[#0b5d63] focus:outline-none"
                  />
                </div>

                {mode === 'single' && (
                  <div>
                    <div className="flex items-baseline justify-between gap-2">
                      <label htmlFor="blend-select" className="text-xs font-medium text-[#525a62]">
                        다른 캐릭터 섞기
                      </label>
                      {settings.blendVoiceId && (
                        <span className="font-mono text-xs text-[#0b5d63] tabular-nums">
                          {100 - settings.blendRatio}% / {settings.blendRatio}%
                        </span>
                      )}
                    </div>
                    <select
                      id="blend-select"
                      value={settings.blendVoiceId ?? ''}
                      onChange={(e) =>
                        onSettingsChange({ blendVoiceId: e.target.value || null })
                      }
                      className="mt-1.5 min-h-[40px] w-full rounded-md border border-[#d3dadd] bg-white px-3 text-sm text-[#14161a] focus:border-[#0b5d63] focus:outline-none"
                    >
                      <option value="">섞지 않음 (단독 캐릭터)</option>
                      {blendCandidates.map((c) => (
                        <option key={c.id} value={c.id}>
                          + {c.name}
                        </option>
                      ))}
                    </select>
                    {settings.blendVoiceId && (
                      <div className="mt-2.5">
                        <label htmlFor="blend-ratio" className="sr-only">
                          보조 캐릭터 섞는 비율
                        </label>
                        <input
                          id="blend-ratio"
                          type="range"
                          min={10}
                          max={75}
                          step={5}
                          value={settings.blendRatio}
                          onChange={(e) => onSettingsChange({ blendRatio: Number(e.target.value) })}
                          className="studio-slider"
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="mt-3 border-t border-[#dfe3e6] pt-4">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-[13px] font-medium text-[#14161a]">
                {mode === 'dialogue' ? '공간·마이크 효과 (공통)' : '공간·마이크 효과'}
              </span>
              <span className="text-xs text-[#525a62]">
                {FX_PRESETS.find((f) => f.id === settings.fx)?.hint}
              </span>
            </div>
            <div
              className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-4"
              role="group"
              aria-label="공간 및 마이크 효과"
            >
              {FX_PRESETS.map((fx) => {
                const active = settings.fx === fx.id;
                return (
                  <button
                    key={fx.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onSettingsChange({ fx: fx.id as FxPresetId })}
                    className={`min-h-[38px] rounded border px-2 py-1.5 text-xs font-medium whitespace-nowrap truncate transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#0b5d63] ${
                      active
                        ? 'border-[#0b5d63] bg-[#0b5d63] text-white'
                        : 'border-[#d3dadd] bg-white text-[#2d3338] hover:border-[#0b5d63]'
                    }`}
                  >
                    {fx.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-4 border-t border-[#dfe3e6] pt-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[13px] font-medium text-[#14161a]">생성 엔진</span>
              {mode === 'dialogue' && (
                <span className="text-xs text-[#525a62]">2인 대화는 고표현 엔진 고정</span>
              )}
            </div>
            <div className="mt-2 grid grid-cols-2 gap-1.5" role="group" aria-label="생성 엔진 선택">
              <button
                type="button"
                aria-pressed={effectiveEngine === 'flash'}
                onClick={() => onEngineChange('flash')}
                className={`min-h-[42px] rounded border px-3 py-1.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#0b5d63] ${
                  effectiveEngine === 'flash'
                    ? 'border-[#0b5d63] bg-white text-[#14161a]'
                    : 'border-transparent bg-[#e9eef0] text-[#525a62] hover:text-[#14161a]'
                }`}
              >
                <span className="block text-xs font-bold whitespace-nowrap">고표현 연기</span>
                <span className="block text-[11px] text-[#525a62] whitespace-nowrap">깊은 감정·태그 연기</span>
              </button>
              <button
                type="button"
                disabled={mode === 'dialogue'}
                aria-pressed={effectiveEngine === 'lite'}
                onClick={() => onEngineChange('lite')}
                className={`min-h-[42px] rounded border px-3 py-1.5 text-left transition-colors disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#0b5d63] ${
                  effectiveEngine === 'lite'
                    ? 'border-[#0b5d63] bg-white text-[#14161a]'
                    : 'border-transparent bg-[#e9eef0] text-[#525a62] hover:text-[#14161a]'
                }`}
              >
                <span className="block text-xs font-bold whitespace-nowrap">빠른 생성</span>
                <span className="block text-[11px] text-[#525a62] whitespace-nowrap">가볍고 빠른 단독 생성</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Save preset inline */}
      <div className="mt-4">
        {savingOpen ? (
          <div className="flex items-center gap-2">
            <label htmlFor="preset-save-input" className="sr-only">
              저장할 목소리 이름
            </label>
            <input
              id="preset-save-input"
              type="text"
              maxLength={28}
              value={presetName}
              onChange={(e) => setPresetName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleSaveSubmit();
                if (e.key === 'Escape') setSavingOpen(false);
              }}
              placeholder={`예: ${persona.shortName} (확성기)`}
              className="min-h-[40px] min-w-0 flex-1 rounded-md border border-[#d3dadd] bg-white px-3 text-sm focus:border-[#0b5d63] focus:outline-none"
            />
            <button
              type="button"
              onClick={handleSaveSubmit}
              className="min-h-[40px] shrink-0 rounded-md bg-[#14161a] px-3.5 text-xs font-medium text-white whitespace-nowrap hover:bg-[#2a2f36]"
            >
              확인
            </button>
            <button
              type="button"
              onClick={() => setSavingOpen(false)}
              className="min-h-[40px] shrink-0 rounded-md px-2.5 text-xs font-medium text-[#525a62] whitespace-nowrap hover:text-[#14161a]"
            >
              취소
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => {
              setPresetName('');
              setSavingOpen(true);
            }}
            className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-md border border-[#d3dadd] bg-white px-4 py-2 text-sm font-medium text-[#14161a] whitespace-nowrap transition-colors hover:border-[#0b5d63] hover:text-[#0b5d63]"
          >
            {saveDone ? (
              <>
                <Check className="h-4 w-4 text-[#0b5d63]" aria-hidden="true" />
                <span>내 목소리에 저장했어요</span>
              </>
            ) : (
              <>
                <BookmarkPlus className="h-4 w-4" aria-hidden="true" />
                <span>지금 설정을 내 목소리로 저장</span>
              </>
            )}
          </button>
        )}
      </div>

      {/* Primary CTA */}
      {tier === 'free' ? (
        <button
          type="button"
          id="generate-voice-btn"
          onClick={() => (freeSpeaking ? onStopFreeSpeech() : onGenerate())}
          className={`mt-3 inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-md px-5 py-3 text-[15px] font-bold text-white whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0b5d63] ${
            freeSpeaking ? 'bg-[#14161a] hover:bg-[#2a2f36]' : 'bg-[#0b5d63] hover:bg-[#08494e]'
          }`}
        >
          {freeSpeaking ? (
            <>
              <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
              <span>읽기 멈춤</span>
            </>
          ) : (
            <>
              <Volume2 className="h-4 w-4" aria-hidden="true" />
              <span>{mode === 'dialogue' ? '2인 대화 무료로 읽기' : '무료로 읽기'}</span>
            </>
          )}
        </button>
      ) : (
        <button
          type="button"
          id="generate-voice-btn"
          onClick={() => onGenerate()}
          disabled={generating}
          className="mt-3 inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-md bg-[#0b5d63] px-5 py-3 text-[15px] font-bold text-white whitespace-nowrap transition-colors hover:bg-[#08494e] disabled:opacity-65 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0b5d63]"
        >
          {generating ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>목소리 녹음하는 중…</span>
            </>
          ) : (
            <>
              <Volume2 className="h-4 w-4" aria-hidden="true" />
              <span>{mode === 'dialogue' ? '2인 대화 음성 만들기' : '음성 만들기'}</span>
            </>
          )}
        </button>
      )}

      {tier === 'paid' && needsRegenerate && !generating && !error && (
        <p
          data-testid="regen-hint"
          className="mt-2.5 text-center text-xs text-[#0b5d63] break-keep"
        >
          화자나 연출이 바뀌었어요. 다시 만들면 새 목소리와 저장 파일에 반영돼요.
        </p>
      )}

      {/* Error banner (with explicit quick switch on 429) */}
      {error && (
        <div
          role="alert"
          className="mt-3.5 rounded-md border border-[#e3c3ba] bg-[#fbf3f1] p-3 text-[13px] leading-relaxed text-[#7c2611]"
        >
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#a3361b]" aria-hidden="true" />
            <div>
              <p>{error.message}</p>
              {error.code === 'DAILY_QUOTA' && (
                <p className="mt-1.5 text-xs text-[#6e3a2d] break-keep">
                  이미 만든 음성이나 미리듣기는 아래 기록과 캐시에서 한도 차감 없이 다시 들을 수 있어요.
                </p>
              )}
              {error.code === 'RATE_LIMIT' && (
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  {retryCountdown > 0 && (
                    <span className="font-mono text-xs font-medium tabular-nums">
                      약 {formatRetryWaitKorean(retryCountdown)} 후 재시도 가능
                    </span>
                  )}
                  {mode === 'single' && effectiveEngine === 'flash' && (
                    <button
                      type="button"
                      onClick={() => {
                        onEngineChange('lite');
                        onGenerate('lite');
                      }}
                      className="min-h-[34px] rounded border border-[#a3361b] bg-white px-3 py-1 text-xs font-semibold text-[#7c2611] whitespace-nowrap hover:bg-[#f6e5e0]"
                    >
                      빠른 엔진으로 바로 만들기
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
      {tier === 'free' && (
        <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#dfe3e6] pt-3 text-xs text-[#525a62]">
          <span className="truncate">AI 연기·음향 효과·WAV 저장</span>
          <button
            type="button"
            onClick={() => onTierChange('paid')}
            className="shrink-0 font-semibold text-[#0b5d63] whitespace-nowrap underline-offset-4 hover:underline"
          >
            유료 AI로 전환
          </button>
        </div>
      )}
    </aside>
  );
}
