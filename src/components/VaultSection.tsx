import { useState } from 'react';
import { Download, Play, Trash2 } from 'lucide-react';
import type { HistoryTake, SavedVoicePreset, StudioTier } from '../types/voice.ts';
import { EMOTION_OPTIONS, FX_PRESETS } from '../data/voices.ts';
import { formatRelativeTime, formatTimecode } from '../utils/voicePrompt.ts';

interface VaultSectionProps {
  tier?: StudioTier;
  presets: SavedVoicePreset[];
  history: HistoryTake[];
  onLoadPreset: (preset: SavedVoicePreset) => void;
  onDeletePreset: (id: string) => void;
  onPlayTake: (take: HistoryTake) => void;
  onDownloadTake: (take: HistoryTake) => void;
  onDeleteTake: (id: string) => void;
  onClearHistory: () => void;
}

export function VaultSection({
  tier = 'free',
  presets,
  history,
  onLoadPreset,
  onDeletePreset,
  onPlayTake,
  onDownloadTake,
  onDeleteTake,
  onClearHistory,
}: VaultSectionProps) {
  const [confirmClear, setConfirmClear] = useState(false);

  return (
    <section
      id="vault"
      aria-labelledby="h-vault"
      className="scroll-mt-20 border-t border-[#dfe3e6] pt-12"
    >
      <h2 id="h-vault" className="sr-only">
        보관함
      </h2>

      <div className="grid grid-cols-1 gap-10 lg:grid-cols-2 lg:gap-12">
        {/* Saved custom voices */}
        <div>
          <div className="flex items-baseline justify-between gap-2 pb-3">
            <h3 className="font-serif text-xl font-bold text-[#14161a]">저장한 내 목소리</h3>
            <span className="font-mono text-xs text-[#525a62] tabular-nums">{presets.length}개</span>
          </div>

          {presets.length === 0 ? (
            <p className="border-t border-[#dfe3e6] py-6 text-sm text-[#525a62]">
              {tier === 'free'
                ? '아직 저장한 목소리가 없어요. 작업실에서 마음에 드는 톤·속도 설정을 저장하면 여기에 쌓입니다.'
                : '아직 저장한 목소리가 없어요. 작업실에서 설정을 저장하거나, 위 보이스 설계에서 캐릭터를 만들어 보세요.'}
            </p>
          ) : (
            <ul
              className="divide-y divide-[#dfe3e6] border-y border-[#dfe3e6]"
              data-testid="saved-presets-list"
            >
              {presets.map((preset) => {
                const fxLabel = FX_PRESETS.find((f) => f.id === preset.settings.fx)?.label ?? '스튜디오';
                const emotionLabel =
                  preset.settings.emotion && preset.settings.emotion !== 'neutral'
                    ? EMOTION_OPTIONS.find((e) => e.id === preset.settings.emotion)?.label
                    : null;
                return (
                  <li key={preset.id} className="flex items-center justify-between gap-3 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-[#14161a]">{preset.name}</p>
                      <p className="truncate text-xs text-[#525a62] tabular-nums">
                        {preset.gender === 'f' ? '여성' : '남성'}
                        {emotionLabel && (
                          <>
                            <span aria-hidden="true"> · </span>
                            {emotionLabel} {preset.settings.emotionIntensity}%
                          </>
                        )}
                        <span aria-hidden="true"> · </span>
                        {preset.settings.speed.toFixed(2)}배
                        <span aria-hidden="true"> · </span>
                        {fxLabel}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onLoadPreset(preset)}
                        className="min-h-[38px] rounded border border-[#d3dadd] bg-white px-3 py-1.5 text-xs font-medium text-[#14161a] whitespace-nowrap hover:border-[#0b5d63] hover:text-[#0b5d63]"
                      >
                        불러오기
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeletePreset(preset.id)}
                        aria-label={`${preset.name} 삭제`}
                        className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded text-[#525a62] hover:bg-[#fbf3f1] hover:text-[#a3361b]"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Recent generated takes */}
        <div>
          <div className="flex items-center justify-between gap-2 pb-3">
            <div className="flex items-baseline gap-2.5">
              <h3 className="font-serif text-xl font-bold text-[#14161a]">최근 생성 기록</h3>
              <span className="font-mono text-xs text-[#525a62] tabular-nums">{history.length}개</span>
            </div>
            {history.length > 0 && (
              confirmClear ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onClearHistory();
                      setConfirmClear(false);
                    }}
                    className="min-h-[34px] rounded bg-[#a3361b] px-3 text-xs font-medium text-white whitespace-nowrap hover:bg-[#842912]"
                  >
                    전체 삭제 확인
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="min-h-[34px] px-2 text-xs text-[#525a62] whitespace-nowrap hover:text-[#14161a]"
                  >
                    취소
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClear(true)}
                  className="min-h-[34px] text-xs font-medium text-[#525a62] whitespace-nowrap hover:text-[#a3361b]"
                >
                  모두 지우기
                </button>
              )
            )}
          </div>

          {history.length === 0 ? (
            <p className="border-t border-[#dfe3e6] py-6 text-sm text-[#525a62]">
              {tier === 'free'
                ? '아직 저장된 AI 음성이 없어요. 유료 AI에서 만든 음성이 여기에 보관되며, 무료 모드에서도 한도 없이 다시 들을 수 있어요.'
                : '아직 만든 음성이 없어요. 위에서 음성을 만들면 이 브라우저에 최근 30개까지 자동 보관됩니다.'}
            </p>
          ) : (
            <ul
              className="divide-y divide-[#dfe3e6] border-y border-[#dfe3e6]"
              data-testid="history-list"
            >
              {history.map((take) => {
                const fxLabel = FX_PRESETS.find((f) => f.id === take.fx)?.label ?? '스튜디오';
                const emotionLabel =
                  take.settings?.emotion && take.settings.emotion !== 'neutral'
                    ? EMOTION_OPTIONS.find((e) => e.id === take.settings.emotion)?.label
                    : null;
                return (
                  <li key={take.id} className="flex items-center justify-between gap-3 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-[#14161a]">{take.title}</p>
                      <p className="truncate text-xs text-[#525a62]">
                        {take.voiceLabel}
                        {emotionLabel && (
                          <>
                            <span aria-hidden="true"> · </span>
                            {emotionLabel}
                          </>
                        )}
                        <span aria-hidden="true"> · </span>
                        {fxLabel}
                        <span aria-hidden="true"> · </span>
                        <span className="font-mono tabular-nums">{formatTimecode(take.durationSec)}</span>
                        <span aria-hidden="true"> · </span>
                        {formatRelativeTime(take.createdAt)}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onPlayTake(take)}
                        aria-label={`${take.title} 재생`}
                        className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded border border-[#d3dadd] bg-white text-[#14161a] hover:border-[#0b5d63] hover:text-[#0b5d63]"
                      >
                        <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDownloadTake(take)}
                        aria-label={`${take.title} WAV 내려받기`}
                        className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded text-[#525a62] hover:bg-[#f4f6f7] hover:text-[#14161a]"
                      >
                        <Download className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteTake(take.id)}
                        aria-label={`${take.title} 기록 삭제`}
                        className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded text-[#525a62] hover:bg-[#fbf3f1] hover:text-[#a3361b]"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          <p className="mt-2.5 text-xs text-[#525a62]">
            기록은 이 브라우저에만 최근 30개까지 저장돼요.
          </p>
        </div>
      </div>
    </section>
  );
}
