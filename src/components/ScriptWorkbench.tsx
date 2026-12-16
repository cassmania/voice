import { useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  ChevronDown,
  ChevronUp,
  Loader2,
  Play,
  Plus,
  RotateCcw,
  Square,
  Trash2,
  Volume2,
  Wand2,
} from 'lucide-react';
import type {
  AdaptedBriefingMeta,
  BriefingFormat,
  DialogueLine,
  ScriptMode,
  StudioTier,
  TtsEngine,
  VoicePersona,
} from '../types/voice.ts';
import { BASE_VOICE_LABELS, BRIEFING_FORMATS, SAMPLE_SCRIPTS, VOCAL_TAGS } from '../data/voices.ts';
import { normalizeKoreanSpeech } from '../utils/koreanNorm.ts';
import {
  countSpeakableChars,
  getDialogueSpeakerNotice,
  groupPersonasForSelect,
  isBriefingUpToDate,
  stripVocalTagsForLite,
} from '../utils/voicePrompt.ts';
import { VoiceGlyph } from './VoiceGlyph.tsx';

interface ScriptWorkbenchProps {
  tier: StudioTier;
  mode: ScriptMode;
  onModeChange: (mode: ScriptMode) => void;
  engine: TtsEngine;
  text: string;
  onTextChange: (text: string, opts?: { keepAdapted?: boolean }) => void;
  dialogue: DialogueLine[];
  onDialogueChange: (lines: DialogueLine[], opts?: { keepAdapted?: boolean }) => void;
  useNorm: boolean;
  onUseNormChange: (val: boolean) => void;
  primaryPersona: VoicePersona;
  partnerPersona: VoicePersona;
  activeSpeaker: 'A' | 'B';
  onActiveSpeakerChange: (speaker: 'A' | 'B') => void;
  allPersonas: VoicePersona[];
  onSelectPrimary: (persona: VoicePersona) => void;
  onPartnerChange: (id: string) => void;
  onSwapSpeakers: () => void;
  onPreviewPersona: (persona: VoicePersona) => void;
  previewingId: string | null;
  previewLoadingId: string | null;
  previewError: string | null;
  briefingFormat: BriefingFormat;
  onBriefingFormatChange: (format: BriefingFormat) => void;
  autoBriefOnSwitch: boolean;
  onAutoBriefOnSwitchChange: (val: boolean) => void;
  adaptedMeta: AdaptedBriefingMeta | null;
  onRestoreOriginal: () => void;
  onRewrite: () => Promise<unknown>;
  onBriefAndSpeak: () => Promise<void>;
  rewriting: boolean;
  generating: boolean;
  speakingLineId?: string | null;
  rewriteError: string | null;
  validationError: string | null;
  activeDirectionSummary: string;
}

function formatBaseVoiceTone(baseVoice: VoicePersona['baseVoice']): string {
  return (BASE_VOICE_LABELS[baseVoice] ?? baseVoice).replace(/\s*\([남여]\)$/, '');
}

function SpeakerAvatar({ persona, size = 'md' }: { persona: VoicePersona; size?: 'sm' | 'md' }) {
  const [failed, setFailed] = useState(false);
  const dim = size === 'sm' ? 'h-10 w-10' : 'h-12 w-12';

  if (!persona.portraitUrl || failed) {
    return (
      <div className={`flex ${dim} shrink-0 items-center justify-center rounded-md bg-[#e6eeef]`}>
        <VoiceGlyph kind={persona.glyph ?? 'spark'} active />
      </div>
    );
  }

  const isFramedPrint = persona.id === 'homeshopping-host';
  const isWarmPrint = persona.id === 'noir-detective';

  return (
    <div
      className={`${dim} shrink-0 overflow-hidden rounded-md ${
        isFramedPrint ? 'bg-[#dce6e7]' : 'bg-[#e6eeef]'
      }`}
    >
      <img
        src={persona.portraitUrl}
        alt={persona.portraitNote ?? persona.name}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`h-full w-full object-cover object-top ${
          isFramedPrint
            ? 'scale-[1.22] brightness-[1.1] contrast-[1.06]'
            : persona.portraitScale ?? 'scale-[1.04]'
        } ${isWarmPrint ? 'brightness-[1.04] saturate-[0.9] mix-blend-multiply' : isFramedPrint ? '' : 'mix-blend-multiply'}`}
      />
    </div>
  );
}

function PersonaSelectOptions({
  grouped,
}: {
  grouped: { featured: VoicePersona[]; directory: VoicePersona[]; custom: VoicePersona[] };
}) {
  return (
    <>
      <optgroup label="시그니처 캐릭터">
        {grouped.featured.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name} ({p.gender === 'f' ? '여' : '남'})
          </option>
        ))}
      </optgroup>
      <optgroup label="더 많은 캐릭터">
        {grouped.directory.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name} ({p.gender === 'f' ? '여' : '남'})
          </option>
        ))}
      </optgroup>
      {grouped.custom.length > 0 && (
        <optgroup label="저장한 내 목소리">
          {grouped.custom.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} ({p.gender === 'f' ? '여' : '남'})
            </option>
          ))}
        </optgroup>
      )}
    </>
  );
}

export function ScriptWorkbench({
  tier,
  mode,
  onModeChange,
  engine,
  text,
  onTextChange,
  dialogue,
  onDialogueChange,
  useNorm,
  onUseNormChange,
  primaryPersona,
  partnerPersona,
  activeSpeaker,
  onActiveSpeakerChange,
  allPersonas,
  onSelectPrimary,
  onPartnerChange,
  onSwapSpeakers,
  onPreviewPersona,
  previewingId,
  previewLoadingId,
  previewError,
  briefingFormat,
  onBriefingFormatChange,
  autoBriefOnSwitch,
  onAutoBriefOnSwitchChange,
  adaptedMeta,
  onRestoreOriginal,
  onRewrite,
  onBriefAndSpeak,
  rewriting,
  generating,
  speakingLineId = null,
  rewriteError,
  validationError,
  activeDirectionSummary,
}: ScriptWorkbenchProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [focusedLineId, setFocusedLineId] = useState<string | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const [showSource, setShowSource] = useState(false);

  const selectablePersonas = useMemo(() => {
    const list = [...allPersonas];
    if (!list.some((p) => p.id === primaryPersona.id)) list.unshift(primaryPersona);
    if (!list.some((p) => p.id === partnerPersona.id)) list.unshift(partnerPersona);
    return list;
  }, [allPersonas, primaryPersona, partnerPersona]);

  const groupedPersonas = useMemo(
    () => groupPersonasForSelect(selectablePersonas),
    [selectablePersonas],
  );

  const upToDate = isBriefingUpToDate(adaptedMeta, {
    mode,
    personaId: primaryPersona.id,
    partnerId: partnerPersona.id,
    format: briefingFormat,
  });
  const adaptedFormatLabel =
    BRIEFING_FORMATS.find((f) => f.id === adaptedMeta?.format)?.label ?? '브리핑';
  const busy = rewriting || generating;
  const isPrimaryPreviewing = previewingId === primaryPersona.id;
  const isPrimaryLoading = previewLoadingId === primaryPersona.id;
  const isPartnerPreviewing = previewingId === partnerPersona.id;
  const isPartnerLoading = previewLoadingId === partnerPersona.id;
  const speakerNotice =
    mode === 'dialogue'
      ? tier === 'paid'
        ? getDialogueSpeakerNotice(primaryPersona, partnerPersona)
        : primaryPersona.id === partnerPersona.id
          ? getDialogueSpeakerNotice(primaryPersona, partnerPersona)
          : null
      : null;

  const charCount = countSpeakableChars(text, mode, dialogue);

  const insertTag = (tag: string) => {
    if (mode === 'single') {
      const el = textareaRef.current;
      const snippet = tag === '...' ? '... ' : ` ${tag} `;
      if (!el) {
        onTextChange((text + snippet).replace(/\s{2,}/g, ' '));
        return;
      }
      const start = el.selectionStart ?? text.length;
      const end = el.selectionEnd ?? text.length;
      const next = text.slice(0, start) + snippet + text.slice(end);
      onTextChange(next);
      requestAnimationFrame(() => {
        el.focus();
        const pos = start + snippet.length;
        el.setSelectionRange(pos, pos);
      });
      return;
    }

    const targetId = focusedLineId ?? dialogue[dialogue.length - 1]?.id;
    if (!targetId) return;
    const snippet = tag === '...' ? '... ' : ` ${tag} `;
    onDialogueChange(
      dialogue.map((line) => (line.id === targetId ? { ...line, text: `${line.text}${snippet}` } : line)),
    );
  };

  const addDialogueLine = () => {
    const lastSpeaker = dialogue[dialogue.length - 1]?.speaker;
    const nextSpeaker: 'A' | 'B' = lastSpeaker === 'A' ? 'B' : 'A';
    const nextId = `d-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    onDialogueChange([...dialogue, { id: nextId, speaker: nextSpeaker, text: '' }]);
    setFocusedLineId(nextId);
  };

  const updateLine = (id: string, patch: Partial<DialogueLine>) => {
    onDialogueChange(dialogue.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  };

  const removeLine = (id: string) => {
    if (dialogue.length <= 1) return;
    onDialogueChange(dialogue.filter((l) => l.id !== id));
  };

  const normalizedPreview =
    mode === 'single'
      ? normalizeKoreanSpeech(text)
      : dialogue
          .filter((l) => l.text.trim())
          .map(
            (l) =>
              `${l.speaker === 'A' ? primaryPersona.shortName : partnerPersona.shortName}: ${normalizeKoreanSpeech(l.text)}`,
          )
          .join('\n');

  const visibleTags = VOCAL_TAGS.filter((t) => mode === 'dialogue' || !t.dialogueOnly);

  return (
    <div className="flex flex-col">
      {/* Header + Mode Switch */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-baseline gap-3">
          <h2 id="h-script" className="font-serif text-2xl font-bold tracking-tight text-[#14161a]">
            대본 작업실
          </h2>
          <span className="font-mono text-xs text-[#525a62] tabular-nums">{charCount}자</span>
        </div>

        <div
          className="inline-flex items-center gap-1 rounded-md bg-[#f4f6f7] p-1"
          role="tablist"
          aria-label="대본 형식"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'single'}
            onClick={() => onModeChange('single')}
            className={`min-h-[36px] rounded px-3.5 py-1.5 text-[13px] font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#0b5d63] ${
              mode === 'single'
                ? 'bg-white text-[#14161a] shadow-[0_1px_2px_rgba(20,22,26,0.08)]'
                : 'text-[#525a62] hover:text-[#14161a]'
            }`}
          >
            단독 낭독
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'dialogue'}
            onClick={() => onModeChange('dialogue')}
            className={`min-h-[36px] rounded px-3.5 py-1.5 text-[13px] font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#0b5d63] ${
              mode === 'dialogue'
                ? 'bg-white text-[#14161a] shadow-[0_1px_2px_rgba(20,22,26,0.08)]'
                : 'text-[#525a62] hover:text-[#14161a]'
            }`}
          >
            2인 대화
          </button>
        </div>
      </div>

      {/* In-workbench character selector & tailored briefing bar */}
      <div
        className="mt-4 rounded-lg bg-[#f4f6f7] p-4"
        data-testid="workbench-briefing-bar"
      >
        {mode === 'single' ? (
          <div className="flex flex-wrap items-center gap-3 sm:flex-nowrap">
            <SpeakerAvatar key={primaryPersona.id} persona={primaryPersona} size="md" />
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-2">
                <label
                  htmlFor="workbench-speaker-select"
                  className="text-xs font-semibold text-[#14161a]"
                >
                  브리핑 캐릭터
                </label>
                <span className="truncate text-xs text-[#525a62]">
                  {primaryPersona.gender === 'f' ? '여성' : '남성'}
                  <span aria-hidden="true"> · </span>
                  {primaryPersona.ageLabel}
                  <span aria-hidden="true"> · </span>
                  {primaryPersona.categoryLabel}
                </span>
              </div>
              <select
                id="workbench-speaker-select"
                value={primaryPersona.id}
                onChange={(e) => {
                  const found = selectablePersonas.find((p) => p.id === e.target.value);
                  if (found) onSelectPrimary(found);
                }}
                className="mt-1 min-h-[40px] w-full rounded-md border border-[#d3dadd] bg-white px-3 text-sm font-semibold text-[#14161a] focus:border-[#0b5d63] focus:outline-none"
              >
                <PersonaSelectOptions grouped={groupedPersonas} />
              </select>
              <p className="mt-1 truncate text-xs text-[#525a62]">{primaryPersona.tagline}</p>
            </div>
            <button
              type="button"
              onClick={() => onPreviewPersona(primaryPersona)}
              disabled={isPrimaryLoading}
              aria-label={
                isPrimaryPreviewing
                  ? `${primaryPersona.name} 미리듣기 멈춤`
                  : `${primaryPersona.name} 미리듣기`
              }
              className={`inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-md border px-3 py-2 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0b5d63] ${
                isPrimaryPreviewing
                  ? 'border-[#0b5d63] bg-[#0b5d63] text-white'
                  : 'border-[#d3dadd] bg-white text-[#14161a] hover:border-[#0b5d63] hover:text-[#0b5d63]'
              }`}
            >
              {isPrimaryLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : isPrimaryPreviewing ? (
                <Square className="h-3 w-3 fill-current" aria-hidden="true" />
              ) : (
                <Play className="h-3 w-3 fill-current" aria-hidden="true" />
              )}
              <span>{isPrimaryLoading ? '생성 중' : isPrimaryPreviewing ? '멈춤' : '미리듣기'}</span>
            </button>
          </div>
        ) : (
          <div>
            <div className="grid grid-cols-1 items-start gap-2.5 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
              <div className="flex min-w-0 items-center gap-2.5">
                <SpeakerAvatar key={primaryPersona.id} persona={primaryPersona} size="sm" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="workbench-speaker-select"
                      className="text-xs font-semibold text-[#0b5d63] whitespace-nowrap"
                    >
                      화자 A · 진행
                    </label>
                    <button
                      type="button"
                      onClick={() => onPreviewPersona(primaryPersona)}
                      disabled={isPrimaryLoading}
                      aria-label={
                        isPrimaryPreviewing
                          ? `화자 A ${primaryPersona.name} 미리듣기 멈춤`
                          : `화자 A ${primaryPersona.name} 미리듣기`
                      }
                      className="inline-flex min-h-[28px] shrink-0 items-center gap-1 rounded px-1.5 text-xs font-medium text-[#2d3338] whitespace-nowrap transition-colors hover:bg-white hover:text-[#0b5d63] disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#0b5d63]"
                    >
                      {isPrimaryLoading ? (
                        <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                      ) : isPrimaryPreviewing ? (
                        <Square className="h-2.5 w-2.5 fill-current text-[#0b5d63]" aria-hidden="true" />
                      ) : (
                        <Play className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
                      )}
                      <span>{isPrimaryLoading ? '생성 중' : isPrimaryPreviewing ? '멈춤' : '미리듣기'}</span>
                    </button>
                  </div>
                  <select
                    id="workbench-speaker-select"
                    value={primaryPersona.id}
                    onFocus={() => onActiveSpeakerChange('A')}
                    onChange={(e) => {
                      const found = selectablePersonas.find((p) => p.id === e.target.value);
                      if (found) {
                        onActiveSpeakerChange('A');
                        onSelectPrimary(found);
                      }
                    }}
                    className={`mt-1 min-h-[40px] w-full rounded-md border bg-white px-2.5 text-sm font-semibold text-[#14161a] focus:border-[#0b5d63] focus:outline-none ${
                      activeSpeaker === 'A' ? 'border-[#0b5d63]' : 'border-[#d3dadd]'
                    }`}
                  >
                    <PersonaSelectOptions grouped={groupedPersonas} />
                  </select>
                  <p className="mt-1 truncate text-[11px] text-[#525a62]">
                    {primaryPersona.gender === 'f' ? '여성' : '남성'}
                    <span aria-hidden="true"> · </span>
                    {tier === 'free' ? '브라우저 음성' : formatBaseVoiceTone(primaryPersona.baseVoice)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onSwapSpeakers}
                aria-label="화자 A와 B 맞바꾸기"
                title="화자 A와 B 맞바꾸기"
                className="inline-flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center justify-self-center gap-1.5 rounded-md border border-[#d3dadd] bg-white px-3 text-[#525a62] transition-colors hover:border-[#0b5d63] hover:text-[#0b5d63] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0b5d63] sm:mt-8 sm:self-start sm:justify-self-auto sm:px-0"
              >
                <ArrowLeftRight className="h-4 w-4 rotate-90 sm:rotate-0" aria-hidden="true" />
                <span className="text-xs font-medium whitespace-nowrap sm:hidden">
                  화자 A와 B 맞바꾸기
                </span>
              </button>
              <div className="flex min-w-0 items-center gap-2.5">
                <SpeakerAvatar key={partnerPersona.id} persona={partnerPersona} size="sm" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="partner-select"
                      className="text-xs font-semibold text-[#14161a] whitespace-nowrap"
                    >
                      화자 B · 상대역
                    </label>
                    <button
                      type="button"
                      onClick={() => onPreviewPersona(partnerPersona)}
                      disabled={isPartnerLoading}
                      aria-label={
                        isPartnerPreviewing
                          ? `화자 B ${partnerPersona.name} 미리듣기 멈춤`
                          : `화자 B ${partnerPersona.name} 미리듣기`
                      }
                      className="inline-flex min-h-[28px] shrink-0 items-center gap-1 rounded px-1.5 text-xs font-medium text-[#2d3338] whitespace-nowrap transition-colors hover:bg-white hover:text-[#0b5d63] disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#0b5d63]"
                    >
                      {isPartnerLoading ? (
                        <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                      ) : isPartnerPreviewing ? (
                        <Square className="h-2.5 w-2.5 fill-current text-[#0b5d63]" aria-hidden="true" />
                      ) : (
                        <Play className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
                      )}
                      <span>{isPartnerLoading ? '생성 중' : isPartnerPreviewing ? '멈춤' : '미리듣기'}</span>
                    </button>
                  </div>
                  <select
                    id="partner-select"
                    value={partnerPersona.id}
                    onFocus={() => onActiveSpeakerChange('B')}
                    onChange={(e) => {
                      onActiveSpeakerChange('B');
                      onPartnerChange(e.target.value);
                    }}
                    className={`mt-1 min-h-[40px] w-full rounded-md border bg-white px-2.5 text-sm font-semibold text-[#14161a] focus:border-[#14161a] focus:outline-none ${
                      activeSpeaker === 'B' ? 'border-[#14161a]' : 'border-[#d3dadd]'
                    }`}
                  >
                    <PersonaSelectOptions grouped={groupedPersonas} />
                  </select>
                  <p className="mt-1 truncate text-[11px] text-[#525a62]">
                    {partnerPersona.gender === 'f' ? '여성' : '남성'}
                    <span aria-hidden="true"> · </span>
                    {tier === 'free' ? '브라우저 음성' : formatBaseVoiceTone(partnerPersona.baseVoice)}
                  </p>
                </div>
              </div>
            </div>
            {speakerNotice && (
              <p
                data-testid="speaker-similarity-notice"
                className="mt-2.5 text-xs font-medium text-[#7c4200] break-keep"
              >
                {speakerNotice}
              </p>
            )}
          </div>
        )}

        {previewError && (
          <p role="alert" className="mt-2.5 text-xs font-medium text-[#a3361b] break-keep">
            {previewError}
          </p>
        )}

        {/* Briefing format segmented toggle + tailored briefing actions */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2.5 border-t border-[#dfe3e6] pt-3">
          <div
            className="inline-flex items-center gap-0.5 rounded-md bg-[#e6ecef] p-0.5"
            role="group"
            aria-label="브리핑 형식"
            data-testid="briefing-format-group"
          >
            {BRIEFING_FORMATS.map((fmt) => {
              const active = briefingFormat === fmt.id;
              return (
                <button
                  key={fmt.id}
                  type="button"
                  aria-pressed={active}
                  title={fmt.hint}
                  onClick={() => onBriefingFormatChange(fmt.id)}
                  className={`min-h-[36px] rounded px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#0b5d63] ${
                    active
                      ? 'bg-white text-[#14161a] shadow-[0_1px_2px_rgba(20,22,26,0.08)]'
                      : 'text-[#525a62] hover:text-[#14161a]'
                  }`}
                >
                  {fmt.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onRewrite()}
              disabled={busy}
              className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-md border border-[#0b5d63] bg-white px-3.5 py-1.5 text-[13px] font-medium text-[#0b5d63] whitespace-nowrap transition-colors hover:bg-[#e6f0f0] disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0b5d63]"
            >
              {rewriting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Wand2 className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>
                {rewriting
                  ? '브리핑 각색 중…'
                  : mode === 'single'
                    ? `${primaryPersona.shortName} 브리핑 각색`
                    : '대화 브리핑 각색'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => onBriefAndSpeak()}
              disabled={busy}
              className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-md bg-[#e1eff0] px-3.5 py-1.5 text-[13px] font-semibold text-[#08494e] whitespace-nowrap transition-colors hover:bg-[#cfe4e5] disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0b5d63]"
            >
              {generating ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>
                {generating
                  ? tier === 'free'
                    ? '읽는 중…'
                    : '녹음 중…'
                  : upToDate
                    ? '바로 브리핑 읽기'
                    : '각색 후 바로 읽기'}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Helper toolbar: sample loaders + auto-brief toggle */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2.5 border-b border-[#dfe3e6] pb-2.5">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px]">
          <span className="text-xs font-medium text-[#525a62]">예시</span>
          {SAMPLE_SCRIPTS.map((sample) => (
            <button
              key={sample.id}
              type="button"
              onClick={() => {
                if (mode === 'dialogue') onModeChange('single');
                onTextChange(sample.text);
                setShowSource(false);
              }}
              className="min-h-[32px] text-[13px] text-[#2d3338] underline-offset-4 whitespace-nowrap transition-colors hover:text-[#0b5d63] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0b5d63]"
            >
              {sample.label}
            </button>
          ))}
        </div>

        <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-[#525a62] whitespace-nowrap">
          <input
            type="checkbox"
            checked={autoBriefOnSwitch}
            onChange={(e) => onAutoBriefOnSwitchChange(e.target.checked)}
            className="h-3.5 w-3.5 accent-[#0b5d63]"
          />
          <span>캐릭터 바꿀 때 자동 각색</span>
        </label>
      </div>

      {/* Adapted briefing status & source restore bar */}
      {adaptedMeta && (
        <div
          data-testid="adapted-banner"
          className="mt-3 rounded-md bg-[#edf4f4] px-3.5 py-2.5 text-xs text-[#2d3338]"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="break-keep">
              {upToDate ? (
                <>
                  <strong className="font-semibold text-[#0b5d63]">
                    {adaptedMeta.mode === 'dialogue' && adaptedMeta.partnerName
                      ? `${adaptedMeta.personaName} × ${adaptedMeta.partnerName}`
                      : adaptedMeta.personaName}
                  </strong>{' '}
                  맞춤 {adaptedFormatLabel} 적용됨 (원본 수치 보관 중)
                </>
              ) : (
                <>
                  현재{' '}
                  <strong className="font-semibold text-[#14161a]">
                    {adaptedMeta.mode === 'dialogue' && adaptedMeta.partnerName
                      ? `${adaptedMeta.personaName} × ${adaptedMeta.partnerName}`
                      : adaptedMeta.personaName}
                  </strong>{' '}
                  ({adaptedFormatLabel}) 버전입니다. 원본 기준으로 다시 바꿀 수 있어요.
                </>
              )}
            </span>
            <div className="flex shrink-0 flex-wrap items-center gap-3">
              {!upToDate && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onRewrite()}
                  className="font-semibold text-[#0b5d63] whitespace-nowrap underline-offset-4 hover:underline disabled:opacity-50"
                >
                  {mode === 'single' ? `${primaryPersona.shortName} 버전으로 바꾸기` : '새 조합으로 바꾸기'}
                </button>
              )}
              <button
                type="button"
                aria-expanded={showSource}
                onClick={() => setShowSource((v) => !v)}
                className="font-medium text-[#525a62] whitespace-nowrap underline-offset-4 hover:text-[#14161a] hover:underline"
              >
                {showSource ? '원본 숨기기' : '원본 보기'}
              </button>
              <button
                type="button"
                onClick={() => {
                  onRestoreOriginal();
                  setShowSource(false);
                }}
                className="inline-flex items-center gap-1 font-medium text-[#14161a] whitespace-nowrap underline-offset-4 hover:text-[#0b5d63] hover:underline"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                <span>원본 복원</span>
              </button>
            </div>
          </div>
          {showSource && (
            <p className="mt-2 whitespace-pre-wrap border-t border-[#d6e2e3] pt-2 text-[12px] leading-relaxed text-[#525a62]">
              {adaptedMeta.sourceText}
            </p>
          )}
        </div>
      )}

      {rewriteError && (
        <p role="alert" className="mt-2.5 text-sm font-medium text-[#a3361b]">
          {rewriteError}
        </p>
      )}

      {/* Single speaker textarea or 2-speaker dialogue editor */}
      {mode === 'single' ? (
        <div className="mt-3.5">
          <label htmlFor="script-textarea" className="sr-only">
            읽을 대본
          </label>
          <textarea
            id="script-textarea"
            ref={textareaRef}
            rows={12}
            value={text}
            onChange={(e) => onTextChange(e.target.value)}
            placeholder="브리핑할 내용이나 메모를 적어 주세요. 위에서 캐릭터를 고르고 '브리핑 각색'을 누르면 수치는 그대로 두고 말투에 맞춰 정리해 드려요."
            className={`min-h-[240px] w-full resize-y rounded-lg border bg-white p-4 text-[15px] leading-[1.75] text-[#14161a] placeholder:text-[#7c858e] focus:border-[#0b5d63] focus:outline-none lg:min-h-[340px] ${
              validationError ? 'border-[#a3361b]' : 'border-[#d3dadd]'
            }`}
          />
        </div>
      ) : (
        <div className="mt-3.5 space-y-4">

          <div className="space-y-3 sm:space-y-2.5" data-testid="dialogue-lines">
            {dialogue.map((line, index) => {
              const isA = line.speaker === 'A';
              return (
                <div
                  key={line.id}
                  className="flex flex-wrap items-center gap-x-2 gap-y-1.5 sm:flex-nowrap sm:items-start sm:gap-2.5"
                >
                  <button
                    type="button"
                    onClick={() => updateLine(line.id, { speaker: isA ? 'B' : 'A' })}
                    title="눌러서 화자 A/B 전환"
                    aria-label={`${index + 1}번째 대사 화자 전환 (현재 ${isA ? `A ${primaryPersona.shortName}` : `B ${partnerPersona.shortName}`})`}
                    className={`order-1 min-h-[40px] max-w-[calc(100%-48px)] shrink-0 truncate rounded-md border px-2.5 text-left text-xs font-semibold whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#0b5d63] sm:mt-0.5 sm:w-[132px] sm:max-w-none ${
                      isA
                        ? 'border-[#0b5d63] bg-[#0b5d63] text-white hover:bg-[#08494e]'
                        : 'border-[#14161a] bg-[#14161a] text-white hover:bg-[#2a2f36]'
                    }`}
                  >
                    {line.speaker} · {isA ? primaryPersona.shortName : partnerPersona.shortName}
                  </button>
                  <div className="order-3 w-full sm:order-2 sm:min-w-0 sm:flex-1">
                    <label htmlFor={`line-${line.id}`} className="sr-only">
                      {index + 1}번째 대사 ({isA ? primaryPersona.shortName : partnerPersona.shortName})
                    </label>
                    <textarea
                      id={`line-${line.id}`}
                      rows={2}
                      value={line.text}
                      onFocus={() => setFocusedLineId(line.id)}
                      onChange={(e) => updateLine(line.id, { text: e.target.value })}
                      placeholder={`${isA ? primaryPersona.shortName : partnerPersona.shortName}의 대사를 입력하세요`}
                      className={`w-full resize-y rounded-md border px-3 py-2 text-sm leading-relaxed text-[#14161a] focus:border-[#0b5d63] focus:outline-none ${
                        speakingLineId === line.id
                          ? 'border-[#0b5d63] bg-[#edf5f5]'
                          : 'border-[#d3dadd] bg-white'
                      }`}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => removeLine(line.id)}
                    disabled={dialogue.length <= 1}
                    aria-label={`${index + 1}번째 대사 삭제`}
                    className="order-2 ml-auto inline-flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-md border border-transparent text-[#525a62] transition-colors hover:border-[#dfe3e6] hover:text-[#a3361b] disabled:opacity-30 sm:order-3 sm:mt-0.5 sm:ml-0"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              );
            })}
          </div>

          <button
            type="button"
            onClick={addDialogueLine}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md border border-dashed border-[#b6c2c6] px-3.5 py-2 text-sm font-medium text-[#2d3338] transition-colors hover:border-[#0b5d63] hover:text-[#0b5d63]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>대사 추가</span>
          </button>
        </div>
      )}

      {validationError && (
        <p role="alert" className="mt-2 text-sm font-medium text-[#a3361b]">
          {validationError}
        </p>
      )}

      {/* Vocal cue insert bar (paid Gemini AI mode only) */}
      {tier === 'paid' && (
        <div className="mt-4 flex flex-wrap items-center gap-1.5" data-testid="vocal-tags-bar">
          <span className="mr-1.5 text-xs font-medium text-[#525a62]">연기 태그 넣기</span>
          {visibleTags.map((item) => (
            <button
              key={item.tag}
              type="button"
              onClick={() => insertTag(item.tag)}
              className="min-h-[34px] rounded border border-[#dfe3e6] bg-[#f4f6f7] px-2.5 py-1 text-xs font-medium text-[#14161a] whitespace-nowrap transition-colors hover:border-[#0b5d63] hover:bg-[#e6f0f0] hover:text-[#0b5d63] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#0b5d63]"
            >
              {item.label}
            </button>
          ))}
          {mode === 'single' && engine === 'lite' && (
            <span className="ml-1 text-xs text-[#525a62]">
              연기 태그는 고표현 엔진에서 반영돼요
            </span>
          )}
        </div>
      )}

      {/* Korean reading normalization toggle & preview */}
      <div className="mt-5 border-t border-[#dfe3e6] pt-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex cursor-pointer items-center gap-2.5 text-sm text-[#14161a]">
            <input
              type="checkbox"
              checked={useNorm}
              onChange={(e) => onUseNormChange(e.target.checked)}
              className="h-4 w-4 accent-[#0b5d63]"
            />
            <span>숫자·단위·약어를 한국어 발음으로 변환해 읽기</span>
          </label>
          <button
            type="button"
            aria-expanded={showPreview}
            onClick={() => setShowPreview((v) => !v)}
            className="inline-flex min-h-[36px] items-center gap-1 text-xs font-medium text-[#0b5d63] whitespace-nowrap hover:underline"
          >
            <span>읽는 대로 바꾼 글 보기</span>
            {showPreview ? (
              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>
        </div>

        {showPreview && (
          <div
            className="mt-3 whitespace-pre-wrap rounded-md bg-[#f4f6f7] p-3.5 text-[13px] leading-relaxed text-[#2d3338]"
            data-testid="norm-preview"
          >
            {normalizedPreview || '입력한 대본이 없습니다.'}
          </div>
        )}
      </div>

      {/* Current direction readout (unboxed metadata) */}
      <div
        className="mt-5 flex flex-wrap items-baseline justify-between gap-2 border-t border-[#dfe3e6] pt-4 text-[13px] text-[#525a62]"
        data-testid="direction-summary"
      >
        <span className="font-medium text-[#14161a]">현재 연출</span>
        <span className="tabular-nums">{activeDirectionSummary}</span>
      </div>

      {/* Selected character signature quote */}
      {mode === 'single' && (
        <div className="mt-4 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1.5 border-t border-[#dfe3e6] pt-4 text-[13px]">
          <p className="min-w-0 flex-1 text-[#525a62] break-keep">
            <span className="font-medium text-[#14161a]">{primaryPersona.shortName} 대표 대사</span>
            <span aria-hidden="true"> · </span>
            “{tier === 'free' ? stripVocalTagsForLite(primaryPersona.sampleLine) : primaryPersona.sampleLine}”
          </p>
          <button
            type="button"
            onClick={() =>
              onTextChange(
                tier === 'free'
                  ? stripVocalTagsForLite(primaryPersona.sampleLine)
                  : primaryPersona.sampleLine,
              )
            }
            className="min-h-[32px] shrink-0 text-xs font-medium text-[#0b5d63] whitespace-nowrap hover:underline"
          >
            이 대사로 채우기
          </button>
        </div>
      )}
    </div>
  );
}
