import { useEffect, useRef } from 'react';
import { Download, Loader2, Pause, Play, Square, Volume2 } from 'lucide-react';
import type { StudioTier } from '../types/voice.ts';
import { formatTimecode } from '../utils/voicePrompt.ts';
import { playTestBeep } from '../utils/audioDsp.ts';

interface WaveformPlayerProps {
  tier: StudioTier;
  hasAudio: boolean;
  title: string;
  meta: string;
  peaks: number[];
  isPlaying: boolean;
  isRenderingFx: boolean;
  currentTime: number;
  duration: number;
  playbackError: string | null;
  freeStatus?: { speaking: boolean; label: string; detail: string } | null;
  onStopFree?: () => void;
  onTogglePlay: () => void;
  onSeek: (ratio: number) => void;
  onDownload: () => void;
}

export function WaveformPlayer({
  tier,
  hasAudio,
  title,
  meta,
  peaks,
  isPlaying,
  isRenderingFx,
  currentTime,
  duration,
  playbackError,
  freeStatus = null,
  onStopFree,
  onTogglePlay,
  onSeek,
  onDownload,
}: WaveformPlayerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const freeSpeaking = Boolean(freeStatus?.speaking);
  const progress = duration > 0 ? Math.max(0, Math.min(1, currentTime / duration)) : 0;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(160, Math.floor(rect.width));
    const height = Math.max(40, Math.floor(rect.height));

    if (canvas.width !== width * dpr || canvas.height !== height * dpr) {
      canvas.width = width * dpr;
      canvas.height = height * dpr;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const bars =
      peaks.length > 0 && !freeSpeaking
        ? peaks
        : Array.from({ length: 72 }, (_, i) =>
            freeSpeaking
              ? 0.28 + Math.abs(Math.sin(i * 0.42)) * 0.42
              : 0.14 + Math.sin(i * 0.45) * 0.06,
          );
    const gap = 2.5;
    const barW = Math.max(2, (width - gap * (bars.length - 1)) / bars.length);
    const mid = height / 2;

    for (let i = 0; i < bars.length; i++) {
      const x = i * (barW + gap);
      const amp = hasAudio || freeSpeaking ? bars[i] : 0.12;
      const barH = Math.max(4, amp * (height - 8));
      const ratio = i / Math.max(1, bars.length - 1);
      ctx.fillStyle = freeSpeaking
        ? '#4fb3b9'
        : !hasAudio
          ? '#313840'
          : ratio <= progress
            ? '#4fb3b9'
            : '#4a555e';
      ctx.fillRect(x, mid - barH / 2, barW, barH);
    }

    if (hasAudio && !freeSpeaking && duration > 0) {
      const headX = progress * width;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(Math.max(0, Math.min(width - 2, headX - 1)), 2, 2, height - 4);
    }
  }, [peaks, progress, hasAudio, duration, freeSpeaking]);

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!hasAudio || freeSpeaking || duration <= 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = (e.clientX - rect.left) / Math.max(1, rect.width);
    onSeek(Math.max(0, Math.min(1, ratio)));
  };

  const displayTitle = freeSpeaking
    ? freeStatus?.label || '무료 음성 읽는 중'
    : hasAudio
      ? title
      : tier === 'free'
        ? '무료 브라우저 음성으로 바로 읽어요'
        : '아직 만든 음성이 없어요';

  const displayMeta = freeSpeaking
    ? freeStatus?.detail || '무료 · 실시간 재생'
    : hasAudio
      ? isRenderingFx
        ? '효과 적용 중…'
        : meta
      : tier === 'free'
        ? '실시간 재생 전용 · WAV 저장은 유료 AI에서 지원'
        : '';

  return (
    <section
      aria-label="음성 재생기"
      data-testid="waveform-player"
      data-has-audio={hasAudio ? 'true' : 'false'}
      data-duration={duration.toFixed(2)}
      className="mt-8 rounded-lg bg-[#14161a] px-5 py-4 text-white sm:px-6 sm:py-5"
    >
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:gap-5">
        {/* Play / Pause / Stop */}
        <button
          type="button"
          onClick={freeSpeaking && onStopFree ? onStopFree : onTogglePlay}
          disabled={!freeSpeaking && (!hasAudio || isRenderingFx)}
          aria-label={freeSpeaking ? '읽기 멈춤' : isPlaying ? '일시정지' : '재생'}
          className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#4fb3b9] text-[#072427] transition-colors hover:bg-[#6bc4c9] disabled:bg-[#2a3138] disabled:text-[#66717a] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4fb3b9]"
        >
          {isRenderingFx ? (
            <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
          ) : freeSpeaking ? (
            <Square className="h-4 w-4 fill-current" aria-hidden="true" />
          ) : isPlaying ? (
            <Pause className="h-5 w-5 fill-current" aria-hidden="true" />
          ) : (
            <Play className="ml-0.5 h-5 w-5 fill-current" aria-hidden="true" />
          )}
        </button>

        {/* Waveform & metadata */}
        <div className="min-w-0 flex-1">
          <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-2">
            <div className="flex min-w-0 items-baseline gap-2.5">
              <span className="truncate text-sm font-semibold text-white">{displayTitle}</span>
              {displayMeta && (
                <span className="hidden truncate text-xs text-[#b7c3c8] sm:inline">
                  {displayMeta}
                </span>
              )}
            </div>
            <span className="font-mono text-xs text-[#c9d4d8] tabular-nums whitespace-nowrap">
              {freeSpeaking
                ? '무료 재생'
                : `${formatTimecode(Math.min(currentTime, Math.round(duration)))} / ${formatTimecode(Math.round(duration))}`}
            </span>
          </div>
          <canvas
            ref={canvasRef}
            onClick={handleCanvasClick}
            role="img"
            aria-label={
              freeSpeaking
                ? '무료 음성 재생 중'
                : hasAudio
                  ? '음성 파형 (클릭해 위치 이동)'
                  : '빈 음성 파형'
            }
            className={`block h-11 w-full ${hasAudio && !freeSpeaking ? 'cursor-pointer' : 'cursor-default'}`}
          />
        </div>

        {/* Actions */}
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={playTestBeep}
            aria-label="스피커 테스트 소리 재생"
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-md border border-[#323a42] px-3 py-2 text-xs font-medium text-[#d4dde0] whitespace-nowrap transition-colors hover:border-[#4fb3b9] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4fb3b9]"
          >
            <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>소리 확인</span>
          </button>
          <button
            type="button"
            onClick={onDownload}
            disabled={!hasAudio || freeSpeaking || isRenderingFx}
            title={!hasAudio && tier === 'free' ? 'WAV 저장은 유료 AI 모드에서 지원해요' : undefined}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-md bg-white px-4 py-2 text-sm font-semibold text-[#14161a] whitespace-nowrap transition-colors hover:bg-[#e6f0f0] disabled:bg-[#2a3138] disabled:text-[#66717a] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>WAV 내려받기</span>
          </button>
        </div>
      </div>

      {playbackError && (
        <p role="alert" className="mt-2.5 text-xs text-[#f4a58f]">
          {playbackError}
        </p>
      )}
    </section>
  );
}
