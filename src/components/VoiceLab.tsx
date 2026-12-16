import { useRef, useState } from 'react';
import { AudioLines, BookmarkPlus, Check, Loader2, Sparkles, Upload } from 'lucide-react';
import type { AcousticStats, DesignedVoiceDraft } from '../types/voice.ts';
import { BASE_VOICE_LABELS, DESIGN_IDEAS, FX_PRESETS } from '../data/voices.ts';
import { analyzeAudioAcoustics } from '../utils/audioDsp.ts';
import { uint8ArrayToBase64 } from '../utils/wavEncode.ts';

interface VoiceLabProps {
  onApplyDraft: (draft: DesignedVoiceDraft, saveToo: boolean) => void;
}

function DraftResult({
  draft,
  onApply,
  onSave,
}: {
  draft: DesignedVoiceDraft;
  onApply: () => void;
  onSave: () => void;
}) {
  const [saved, setSaved] = useState(false);
  const fxLabel = FX_PRESETS.find((f) => f.id === draft.fx)?.label ?? draft.fx;

  return (
    <div className="mt-5 border-t border-[#dfe3e6] pt-4" data-testid="voice-draft-result">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h4 className="text-base font-bold text-[#14161a]">{draft.name}</h4>
        <span className="text-xs text-[#525a62]">
          {draft.gender === 'f' ? '여성' : '남성'}
          <span aria-hidden="true"> · </span>
          {draft.ageLabel}
          <span aria-hidden="true"> · </span>
          {BASE_VOICE_LABELS[draft.baseVoice] ?? draft.baseVoice}
        </span>
      </div>
      <p className="mt-1 text-sm text-[#2d3338]">{draft.tagline}</p>
      <p className="mt-2 text-[13px] text-[#525a62]">{draft.summary}</p>
      <p className="mt-2.5 rounded bg-[#f4f6f7] px-3 py-2 text-[13px] text-[#14161a]">
        “{draft.sampleLine}”
      </p>
      <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 font-mono text-xs text-[#525a62] tabular-nums">
        <span>에너지 {draft.energy}%</span>
        <span>거칠기 {draft.rasp}%</span>
        <span>속도 {draft.speed.toFixed(2)}배</span>
        <span>효과 {fxLabel}</span>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={onApply}
          className="min-h-[40px] rounded-md bg-[#0b5d63] px-4 py-2 text-sm font-medium text-white whitespace-nowrap transition-colors hover:bg-[#08494e]"
        >
          작업실에 바로 적용
        </button>
        <button
          type="button"
          onClick={() => {
            onSave();
            setSaved(true);
            window.setTimeout(() => setSaved(false), 2000);
          }}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md border border-[#d3dadd] bg-white px-4 py-2 text-sm font-medium text-[#14161a] whitespace-nowrap transition-colors hover:border-[#0b5d63] hover:text-[#0b5d63]"
        >
          {saved ? <Check className="h-4 w-4 text-[#0b5d63]" aria-hidden="true" /> : <BookmarkPlus className="h-4 w-4" aria-hidden="true" />}
          <span>{saved ? '저장했어요' : '내 목소리로 저장'}</span>
        </button>
      </div>
    </div>
  );
}

export function VoiceLab({ onApplyDraft }: VoiceLabProps) {
  const [prompt, setPrompt] = useState('');
  const [designLoading, setDesignLoading] = useState(false);
  const [designError, setDesignError] = useState<string | null>(null);
  const [designDraft, setDesignDraft] = useState<DesignedVoiceDraft | null>(null);

  const [consent, setConsent] = useState(false);
  const [sampleFile, setSampleFile] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [analyzeError, setAnalyzeError] = useState<string | null>(null);
  const [acoustics, setAcoustics] = useState<AcousticStats | null>(null);
  const [analyzeDraft, setAnalyzeDraft] = useState<DesignedVoiceDraft | null>(null);

  const handleDesign = async () => {
    const trimmed = prompt.trim();
    if (!trimmed) {
      setDesignError('원하는 캐릭터나 목소리 느낌을 먼저 적어 주세요.');
      return;
    }
    setDesignError(null);
    setDesignLoading(true);
    try {
      const res = await fetch('/api/design-voice', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: trimmed }),
      });
      const data = await res.json();
      if (!res.ok) {
        setDesignError(data?.error || '캐릭터를 설계하지 못했어요.');
        return;
      }
      setDesignDraft(data.draft as DesignedVoiceDraft);
    } catch {
      setDesignError('서버와 연결하지 못했어요. 잠시 후 다시 시도해 주세요.');
    } finally {
      setDesignLoading(false);
    }
  };

  const handleAnalyze = async () => {
    if (!consent) {
      setAnalyzeError('먼저 본인 목소리이거나 사용 동의를 받았다는 항목에 체크해 주세요.');
      return;
    }
    if (!sampleFile) {
      setAnalyzeError('분석할 오디오 파일을 먼저 선택해 주세요.');
      return;
    }
    if (sampleFile.size > 6 * 1024 * 1024) {
      setAnalyzeError('파일이 6MB를 넘어요. 60초 이내 녹음으로 올려 주세요.');
      return;
    }

    setAnalyzeError(null);
    setAnalyzing(true);
    try {
      const stats = await analyzeAudioAcoustics(sampleFile);
      setAcoustics(stats);
      const bytes = new Uint8Array(await sampleFile.arrayBuffer());
      const audioBase64 = uint8ArrayToBase64(bytes);

      const res = await fetch('/api/analyze-sample', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          audioBase64,
          mimeType: sampleFile.type || 'audio/wav',
          acoustics: stats,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAnalyzeError(data?.error || '녹음 스타일을 분석하지 못했어요.');
        return;
      }
      setAnalyzeDraft(data.draft as DesignedVoiceDraft);
    } catch {
      setAnalyzeError('오디오를 읽거나 분석하지 못했어요. mp3·wav·m4a 파일인지 확인해 주세요.');
    } finally {
      setAnalyzing(false);
    }
  };

  return (
    <section
      id="voice-lab"
      aria-labelledby="h-voice-lab"
      className="scroll-mt-20 border-t border-[#dfe3e6] pt-12"
    >
      <div className="mb-8">
        <p className="text-xs font-semibold text-[#525a62]">유료 AI 스튜디오</p>
        <h2 id="h-voice-lab" className="mt-1 font-serif text-2xl font-bold tracking-tight text-[#14161a]">
          직접 만드는 목소리
        </h2>
        <p className="mt-1 text-sm text-[#525a62]">
          목록에 없는 엉뚱한 캐릭터를 글로 주문하거나, 참고 녹음의 말투와 분위기만 뽑아 새 목소리 설정을 만듭니다.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-10 lg:grid-cols-2 lg:gap-12">
        {/* Left: AI Character Designer */}
        <div>
          <h3 className="text-lg font-bold text-[#14161a]">상상대로 캐릭터 설계</h3>
          <p className="mt-1 text-sm text-[#525a62] break-keep">
            성격, 나이대, 상황, 버릇을 자유롭게 적으면 기본 성대와 연기 지시, 음향 효과까지 한 번에 맞춰 드려요.
          </p>

          <label htmlFor="design-prompt" className="sr-only">
            원하는 캐릭터 목소리 설명
          </label>
          <textarea
            id="design-prompt"
            rows={3}
            maxLength={400}
            value={prompt}
            onChange={(e) => {
              setPrompt(e.target.value);
              if (designError) setDesignError(null);
            }}
            placeholder="예: 비 오는 날 포장마차에서 인생 훈수 두는 50대 철학자, 말끝마다 피식 웃음"
            className="mt-4 w-full resize-none rounded-md border border-[#d3dadd] bg-white p-3.5 text-sm leading-relaxed text-[#14161a] placeholder:text-[#7c858e] focus:border-[#0b5d63] focus:outline-none"
          />

          <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1">
            {DESIGN_IDEAS.map((idea) => (
              <button
                key={idea}
                type="button"
                onClick={() => {
                  setPrompt(idea);
                  setDesignError(null);
                }}
                className="min-h-[30px] text-left text-xs text-[#525a62] underline-offset-4 transition-colors hover:text-[#0b5d63] hover:underline"
              >
                + {idea}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleDesign}
            disabled={designLoading}
            className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-md bg-[#14161a] px-5 py-2.5 text-sm font-semibold text-white whitespace-nowrap transition-colors hover:bg-[#2a2f36] disabled:opacity-60"
          >
            {designLoading ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Sparkles className="h-4 w-4" aria-hidden="true" />
            )}
            <span>{designLoading ? '캐릭터 설계 중…' : '캐릭터 설계하기'}</span>
          </button>

          {designError && (
            <p role="alert" className="mt-2.5 text-sm font-medium text-[#a3361b]">
              {designError}
            </p>
          )}

          {designDraft && (
            <DraftResult
              draft={designDraft}
              onApply={() => onApplyDraft(designDraft, false)}
              onSave={() => onApplyDraft(designDraft, true)}
            />
          )}
        </div>

        {/* Right: Audio sample style analyzer */}
        <div className="border-t border-[#dfe3e6] pt-8 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-12">
          <h3 className="text-lg font-bold text-[#14161a]">녹음 스타일 분석</h3>
          <p className="mt-1 text-sm text-[#525a62] break-keep">
            마음에 드는 말투 녹음(10~60초, mp3·wav·m4a)을 올리면 음높이·억양 폭·밝기·빠르기를 재고 비슷한 분위기의 연기 설정을 추천해요.
          </p>

          <label className="mt-4 flex cursor-pointer items-start gap-2.5 text-sm text-[#14161a]">
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => {
                setConsent(e.target.checked);
                if (analyzeError) setAnalyzeError(null);
              }}
              className="mt-0.5 h-4 w-4 shrink-0 accent-[#0b5d63]"
            />
            <span className="break-keep">
              이 녹음은 제 목소리이거나, 목소리 주인에게 사용 동의를 받았어요.
            </span>
          </label>

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <input
              ref={fileInputRef}
              id="sample-file-input"
              type="file"
              accept="audio/*,.mp3,.wav,.m4a,.ogg,.webm,.flac"
              onChange={(e) => {
                const file = e.target.files?.[0] ?? null;
                setSampleFile(file);
                setAcoustics(null);
                setAnalyzeDraft(null);
                setAnalyzeError(null);
              }}
              className="hidden"
              tabIndex={-1}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-md border border-[#d3dadd] bg-white px-4 py-2 text-sm font-medium text-[#14161a] transition-colors hover:border-[#0b5d63] hover:text-[#0b5d63]"
            >
              <Upload className="h-4 w-4" aria-hidden="true" />
              <span>{sampleFile ? '파일 바꾸기' : '오디오 파일 고르기'}</span>
            </button>
            <span className="truncate text-xs text-[#525a62]">
              {sampleFile
                ? `${sampleFile.name} (${(sampleFile.size / (1024 * 1024)).toFixed(2)} MB)`
                : '선택된 파일 없음 · 최대 6MB'}
            </span>
          </div>

          <button
            type="button"
            onClick={handleAnalyze}
            disabled={analyzing || !consent || !sampleFile}
            className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-md border border-[#0b5d63] bg-white px-5 py-2.5 text-sm font-semibold text-[#0b5d63] whitespace-nowrap transition-colors hover:bg-[#e6f0f0] disabled:border-[#d3dadd] disabled:text-[#869099] disabled:hover:bg-white"
          >
            {analyzing ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <AudioLines className="h-4 w-4" aria-hidden="true" />
            )}
            <span>{analyzing ? '스타일 분석 중…' : '분석해서 맞추기'}</span>
          </button>

          {analyzeError && (
            <p role="alert" className="mt-2.5 text-sm font-medium text-[#a3361b]">
              {analyzeError}
            </p>
          )}

          {acoustics && (
            <dl className="mt-5 grid grid-cols-2 gap-4 border-t border-[#dfe3e6] pt-4 sm:grid-cols-4">
              <div>
                <dt className="text-xs text-[#525a62]">평균 음높이</dt>
                <dd className="mt-0.5 font-mono text-base font-semibold text-[#0b5d63] tabular-nums">
                  {acoustics.pitchHz} Hz
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[#525a62]">억양 폭</dt>
                <dd className="mt-0.5 font-mono text-base font-semibold text-[#0b5d63] tabular-nums">
                  ±{Math.round(acoustics.pitchRangeHz / 2)} Hz
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[#525a62]">음색 밝기</dt>
                <dd className="mt-0.5 text-sm font-semibold text-[#14161a]">
                  {acoustics.brightnessLabel}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[#525a62]">말 빠르기</dt>
                <dd className="mt-0.5 text-sm font-semibold text-[#14161a]">
                  {acoustics.speechRateLabel}
                </dd>
              </div>
            </dl>
          )}

          {analyzeDraft && (
            <DraftResult
              draft={analyzeDraft}
              onApply={() => onApplyDraft(analyzeDraft, false)}
              onSave={() => onApplyDraft(analyzeDraft, true)}
            />
          )}

          <p className="mt-4 text-xs leading-relaxed text-[#525a62] break-keep">
            특정 인물의 생체 음색을 그대로 복제하지 않습니다. 기본 합성 성대에 말 빠르기·높낮이·분위기·거칠기 같은 표현 스타일만 입혀 비슷한 결을 만듭니다.
          </p>
        </div>
      </div>
    </section>
  );
}
