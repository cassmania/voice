import { ArrowUpRight } from 'lucide-react';

interface ProFeaturesSectionProps {
  onOpenPaid: () => void;
}

const PRO_ITEMS = [
  {
    title: 'AI 성우 연기 · 2인 티키타카',
    detail: '고표현·빠른 AI 음성 엔진, 웃음·숨소리·추임새 연기 태그 지원',
  },
  {
    title: '세부 음색 · 캐릭터 섞기',
    detail: '음색 밝기, 에너지·과장, 거칠기 조절과 직접 연기 지시·믹싱',
  },
  {
    title: '공간·마이크 효과 · WAV 저장',
    detail: '심야 라디오·확성기·로파이 등 8종 효과와 고음질 WAV 내려받기',
  },
  {
    title: 'AI 보이스 설계 · 녹음 스타일 분석',
    detail: '글 설명이나 참고 녹음의 분위기로 새 캐릭터 설정 자동 생성',
  },
] as const;

export function ProFeaturesSection({ onOpenPaid }: ProFeaturesSectionProps) {
  return (
    <section
      id="pro-features"
      aria-labelledby="h-pro-features"
      data-testid="pro-features-section"
      className="scroll-mt-20 border-t border-[#dfe3e6] pt-12"
    >
      <div className="flex flex-wrap items-end justify-between gap-4 pb-6">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold text-[#525a62]">
            별도 분류 · 유료 AI · 무료 키 하루 10회 체험
          </p>
          <h2
            id="h-pro-features"
            className="mt-1 font-serif text-2xl font-bold tracking-tight text-[#14161a]"
          >
            유료 AI 스튜디오 기능
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-[#525a62] break-keep">
            평소에는 무료 브라우저 음성으로 무제한 작업하고, 파일 저장이나 성우 연기가 필요할 때만 전환해 쓰세요.
            결제가 연결된 API 키는 Settings &gt; Secrets 패널에서 선택할 수 있습니다.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenPaid}
          className="inline-flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-md border border-[#14161a] bg-white px-4 py-2 text-sm font-semibold text-[#14161a] whitespace-nowrap transition-colors hover:bg-[#14161a] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14161a]"
        >
          <span>유료 AI 열기</span>
          <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <dl className="grid grid-cols-1 border-t border-[#dfe3e6] md:grid-cols-2 md:gap-x-12">
        {PRO_ITEMS.map((item, idx) => (
          <div key={item.title} className="border-b border-[#dfe3e6] py-4">
            <dt className="flex items-baseline gap-2.5 text-sm font-bold text-[#14161a]">
              <span className="font-mono text-xs font-medium text-[#525a62] tabular-nums">
                0{idx + 1}.
              </span>
              <span>{item.title}</span>
            </dt>
            <dd className="mt-1 pl-7 text-[13px] leading-relaxed text-[#525a62] break-keep">
              {item.detail}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
