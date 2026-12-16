import { useMemo, useState } from 'react';
import { Loader2, Play, Shuffle, Square } from 'lucide-react';
import type { ScriptMode, StudioTier, VoiceCategory, VoicePersona } from '../types/voice.ts';
import { CATEGORY_OPTIONS } from '../data/voices.ts';
import { VoiceGlyph } from './VoiceGlyph.tsx';

type GenderFilter = 'all' | 'f' | 'm' | 'custom';

interface CharacterRosterProps {
  tier: StudioTier;
  personas: VoicePersona[];
  customCount: number;
  mode: ScriptMode;
  selectedId: string;
  partnerId: string;
  activeSpeaker: 'A' | 'B';
  onActiveSpeakerChange: (speaker: 'A' | 'B') => void;
  previewingId: string | null;
  previewLoadingId: string | null;
  previewError: string | null;
  onSelect: (persona: VoicePersona) => void;
  onPreview: (persona: VoicePersona) => void;
  onRandomMix: () => void;
  onJumpToLab: () => void;
}

function PortraitBox({ persona, active }: { persona: VoicePersona; active: boolean }) {
  const [failed, setFailed] = useState(false);

  if (!persona.portraitUrl || failed) {
    return (
      <div className="flex h-24 w-24 shrink-0 flex-col items-center justify-center rounded-md bg-[#eef3f3] text-[#14161a] sm:h-28 sm:w-28">
        <VoiceGlyph kind={persona.glyph ?? 'spark'} active={active} />
        <span className="mt-1.5 text-[11px] font-medium text-[#525a62]">{persona.shortName}</span>
      </div>
    );
  }

  const isFramedPrint = persona.id === 'homeshopping-host';
  const isWarmPrint = persona.id === 'noir-detective';

  return (
    <div
      className={`h-[104px] w-[104px] shrink-0 overflow-hidden rounded-md sm:h-[112px] sm:w-[112px] ${
        isFramedPrint ? 'bg-[#dce6e7]' : 'bg-[#eef3f3]'
      }`}
    >
      <img
        src={persona.portraitUrl}
        alt={persona.portraitNote ?? persona.name}
        referrerPolicy="no-referrer"
        loading="eager"
        onError={() => setFailed(true)}
        className={`h-full w-full object-cover object-top transition-transform duration-200 ${
          isFramedPrint ? 'scale-[1.22] brightness-[1.1] contrast-[1.06]' : persona.portraitScale ?? 'scale-[1.04]'
        } ${isWarmPrint ? 'brightness-[1.04] saturate-[0.9] mix-blend-multiply' : isFramedPrint ? '' : 'mix-blend-multiply'}`}
      />
    </div>
  );
}

export function CharacterRoster({
  tier,
  personas,
  customCount,
  mode,
  selectedId,
  partnerId,
  activeSpeaker,
  onActiveSpeakerChange,
  previewingId,
  previewLoadingId,
  previewError,
  onSelect,
  onPreview,
  onRandomMix,
  onJumpToLab,
}: CharacterRosterProps) {
  const [category, setCategory] = useState<'all' | VoiceCategory>('all');
  const [genderFilter, setGenderFilter] = useState<GenderFilter>('all');

  const isUnfiltered = category === 'all' && genderFilter === 'all';

  const filtered = useMemo(() => {
    return personas.filter((p) => {
      if (genderFilter === 'custom') return Boolean(p.isCustom);
      if (p.isCustom && genderFilter !== 'all') return p.gender === genderFilter;
      if (genderFilter !== 'all' && p.gender !== genderFilter) return false;
      if (category !== 'all' && !p.isCustom && p.category !== category) return false;
      if (category !== 'all' && p.isCustom) return false;
      return true;
    });
  }, [personas, category, genderFilter]);

  const featuredList = useMemo(
    () => personas.filter((p) => p.featured && !p.isCustom),
    [personas],
  );
  const directoryList = useMemo(
    () => (isUnfiltered ? personas.filter((p) => !p.featured || p.isCustom) : filtered),
    [isUnfiltered, personas, filtered],
  );

  const renderPreviewButton = (persona: VoicePersona, compact = false) => {
    const isLoading = previewLoadingId === persona.id;
    const isPlaying = previewingId === persona.id;
    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onPreview(persona);
        }}
        disabled={isLoading}
        aria-label={isPlaying ? `${persona.name} 미리듣기 멈춤` : `${persona.name} 미리듣기`}
        className={`inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-md border text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0b5d63] ${
          compact ? 'px-3 py-1.5' : 'px-3.5 py-1.5'
        } ${
          isPlaying
            ? 'border-[#0b5d63] bg-[#0b5d63] text-white hover:bg-[#08494e]'
            : 'border-[#d3dadd] bg-white text-[#14161a] hover:border-[#0b5d63] hover:text-[#0b5d63]'
        }`}
      >
        {isLoading ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
        ) : isPlaying ? (
          <Square className="h-3 w-3 fill-current" aria-hidden="true" />
        ) : (
          <Play className="h-3 w-3 fill-current" aria-hidden="true" />
        )}
        <span>{isLoading ? '생성 중' : isPlaying ? '멈춤' : '미리듣기'}</span>
      </button>
    );
  };

  return (
    <section id="characters" aria-labelledby="h-characters" className="scroll-mt-20">
      <div className="flex flex-wrap items-end justify-between gap-4 pb-5">
        <div>
          <h2 id="h-characters" className="font-serif text-2xl font-bold tracking-tight text-[#14161a]">
            시그니처 캐릭터
          </h2>
          <p className="mt-1 text-sm text-[#525a62] break-keep">
            {tier === 'free'
              ? '캐릭터를 누르면 말투 각색과 무료 음성의 톤·속도가 맞춰집니다. 미리듣기는 브라우저 무료 음성으로 무제한 재생돼요.'
              : '누르면 작업실에 AI 성우 목소리와 음향 효과가 바로 들어갑니다. 미리듣기는 한 번 들으면 기기에 저장돼요.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {mode === 'dialogue' && (
            <div
              className="inline-flex items-center gap-0.5 rounded-md bg-[#f4f6f7] p-1"
              role="group"
              aria-label="카드로 지정할 화자"
              data-testid="roster-speaker-target"
            >
              <button
                type="button"
                aria-pressed={activeSpeaker === 'A'}
                onClick={() => onActiveSpeakerChange('A')}
                className={`min-h-[34px] rounded px-3 py-1 text-xs font-semibold whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#0b5d63] ${
                  activeSpeaker === 'A'
                    ? 'bg-[#0b5d63] text-white'
                    : 'text-[#525a62] hover:text-[#14161a]'
                }`}
              >
                화자 A 지정
              </button>
              <button
                type="button"
                aria-pressed={activeSpeaker === 'B'}
                onClick={() => onActiveSpeakerChange('B')}
                className={`min-h-[34px] rounded px-3 py-1 text-xs font-semibold whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#0b5d63] ${
                  activeSpeaker === 'B'
                    ? 'bg-[#14161a] text-white'
                    : 'text-[#525a62] hover:text-[#14161a]'
                }`}
              >
                화자 B 지정
              </button>
            </div>
          )}
          <button
            type="button"
            onClick={onRandomMix}
            className="inline-flex min-h-[40px] shrink-0 items-center gap-2 rounded-md border border-[#d3dadd] bg-white px-4 py-2 text-sm font-medium text-[#14161a] whitespace-nowrap transition-colors hover:border-[#0b5d63] hover:bg-[#f2f7f7] hover:text-[#0b5d63] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0b5d63]"
          >
            <Shuffle className="h-4 w-4" aria-hidden="true" />
            <span>랜덤 조합</span>
          </button>
        </div>
      </div>

      {/* Signature 6 illustrated cards (shown when unfiltered) */}
      {isUnfiltered && (
        <div
          className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3"
          data-testid="featured-voices"
        >
          {featuredList.map((persona) => {
            const isA = persona.id === selectedId;
            const isB = mode === 'dialogue' && persona.id === partnerId;
            const active = isA || isB;
            return (
              <div
                key={persona.id}
                className={`group flex items-stretch gap-3.5 rounded-lg border p-3.5 transition-colors ${
                  isA
                    ? 'border-[#0b5d63] bg-[#f2f7f7]'
                    : isB
                      ? 'border-[#14161a] bg-[#f4f6f7]'
                      : 'border-[#dfe3e6] bg-white hover:border-[#9eb1b4]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelect(persona)}
                  aria-label={`${persona.name} 선택`}
                  tabIndex={-1}
                  className="shrink-0 self-start rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0b5d63]"
                >
                  <PortraitBox persona={persona} active={active} />
                </button>
                <div className="flex min-w-0 flex-1 flex-col justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onSelect(persona)}
                    aria-pressed={active}
                    className="min-w-0 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0b5d63]"
                  >
                    <span className="block text-[15px] font-bold leading-snug text-[#14161a] break-keep">
                      {persona.name}
                    </span>
                    <span className="mt-0.5 block text-xs text-[#525a62] break-keep">
                      {persona.gender === 'f' ? '여성' : '남성'}
                      <span aria-hidden="true"> · </span>
                      {persona.ageLabel.replace(' 느낌', '')}
                      <span aria-hidden="true"> · </span>
                      {persona.categoryLabel}
                    </span>
                    <p className="mt-1.5 line-clamp-2 text-[13px] leading-[1.45] text-[#2d3338] break-keep">
                      {persona.tagline}
                    </p>
                  </button>
                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    {renderPreviewButton(persona, true)}
                    {active && (
                      <span
                        className={`text-xs font-semibold whitespace-nowrap ${
                          isA ? 'text-[#0b5d63]' : 'text-[#14161a]'
                        }`}
                      >
                        {mode === 'dialogue'
                          ? isA && isB
                            ? '화자 A·B'
                            : isA
                              ? '화자 A'
                              : '화자 B'
                          : '선택됨'}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Filter bar */}
      <div
        className={`flex flex-wrap items-center justify-between gap-3 border-b border-[#dfe3e6] pb-3.5 ${
          isUnfiltered ? 'mt-7 pt-1' : 'mt-1'
        }`}
      >
        <div
          className="flex flex-wrap items-center gap-1 rounded-md bg-[#f4f6f7] p-1"
          role="group"
          aria-label="분위기별 보기"
        >
          {CATEGORY_OPTIONS.map((opt) => {
            const pressed = category === opt.id && genderFilter !== 'custom';
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={pressed}
                onClick={() => {
                  setCategory(opt.id);
                  if (genderFilter === 'custom') setGenderFilter('all');
                }}
                className={`min-h-[36px] rounded px-3 py-1.5 text-[13px] font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#0b5d63] ${
                  pressed
                    ? 'bg-white text-[#14161a] shadow-[0_1px_2px_rgba(20,22,26,0.08)]'
                    : 'text-[#525a62] hover:text-[#14161a]'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        <div
          className="flex flex-wrap items-center gap-1 rounded-md bg-[#f4f6f7] p-1"
          role="group"
          aria-label="성별 및 내 목소리"
        >
          {(
            [
              { id: 'all', label: '전체' },
              { id: 'f', label: '여성' },
              { id: 'm', label: '남성' },
              { id: 'custom', label: `내 목소리 ${customCount}` },
            ] as const
          ).map((opt) => {
            const pressed = genderFilter === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={pressed}
                onClick={() => {
                  setGenderFilter(opt.id);
                  if (opt.id === 'custom') setCategory('all');
                }}
                className={`min-h-[36px] rounded px-3 py-1.5 text-[13px] font-medium whitespace-nowrap shrink-0 tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#0b5d63] ${
                  pressed
                    ? 'bg-[#0b5d63] text-white'
                    : 'text-[#525a62] hover:text-[#14161a]'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {previewError && (
        <p role="alert" className="mt-3 text-sm font-medium text-[#a3361b]">
          {previewError}
        </p>
      )}

      {/* Editorial directory index */}
      {directoryList.length === 0 ? (
        <div className="flex flex-col items-start justify-between gap-4 border-b border-[#dfe3e6] py-8 sm:flex-row sm:items-center">
          <div>
            <p className="text-sm font-semibold text-[#14161a]">
              {genderFilter === 'custom'
                ? '아직 저장한 내 목소리가 없어요.'
                : '선택한 조건에 맞는 캐릭터가 없어요.'}
            </p>
            <p className="mt-1 text-sm text-[#525a62]">
              {genderFilter === 'custom'
                ? '작업실에서 설정을 저장하거나, 아래 보이스 설계에서 상상 속 캐릭터를 만들어 보세요.'
                : '다른 분위기나 성별 필터를 선택해 보세요.'}
            </p>
          </div>
          {genderFilter === 'custom' && (
            <button
              type="button"
              onClick={onJumpToLab}
              className="min-h-[40px] shrink-0 rounded-md border border-[#0b5d63] px-4 py-2 text-sm font-medium text-[#0b5d63] whitespace-nowrap transition-colors hover:bg-[#e6f0f0]"
            >
              보이스 설계로 이동
            </button>
          )}
        </div>
      ) : (
        <ul
          className="grid grid-cols-1 lg:grid-cols-2 lg:gap-x-10"
          data-testid="voice-directory"
        >
          {directoryList.map((persona) => {
            const isA = persona.id === selectedId;
            const isB = mode === 'dialogue' && persona.id === partnerId;
            const active = isA || isB;
            return (
              <li
                key={persona.id}
                className={`flex items-center justify-between gap-3 border-b border-[#dfe3e6] py-3 transition-colors ${
                  isA
                    ? 'bg-[#f2f7f7] px-3 -mx-3'
                    : isB
                      ? 'bg-[#f4f6f7] px-3 -mx-3'
                      : 'hover:bg-[#f8fafa] px-2 -mx-2'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelect(persona)}
                  aria-pressed={active}
                  className="flex min-w-0 flex-1 items-center gap-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0b5d63]"
                >
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-[#eef3f3]">
                    <VoiceGlyph kind={persona.glyph ?? 'spark'} active={active} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-2">
                      <span className="truncate text-sm font-bold text-[#14161a]">
                        {persona.name}
                      </span>
                      <span className="hidden shrink-0 text-xs text-[#525a62] sm:inline">
                        {persona.gender === 'f' ? '여성' : '남성'}
                        <span aria-hidden="true"> · </span>
                        {persona.ageLabel}
                        {persona.isCustom ? ' · 내 목소리' : ''}
                      </span>
                    </div>
                    <p className="truncate text-[13px] text-[#525a62]">{persona.tagline}</p>
                  </div>
                </button>
                <div className="flex shrink-0 items-center gap-2.5">
                  {active && (
                    <span
                      className={`hidden text-xs font-semibold sm:inline whitespace-nowrap ${
                        isA ? 'text-[#0b5d63]' : 'text-[#14161a]'
                      }`}
                    >
                      {mode === 'dialogue'
                        ? isA && isB
                          ? '화자 A·B'
                          : isA
                            ? '화자 A'
                            : '화자 B'
                        : '선택됨'}
                    </span>
                  )}
                  {renderPreviewButton(persona, true)}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
