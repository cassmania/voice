import type {
  BriefingFormat,
  DialogueLine,
  EmotionId,
  FxPresetId,
  TonePresetId,
  VoiceCategory,
  VoicePersona,
  VoiceSettings,
} from '../types/voice.ts';

export const BRIEFING_FORMATS: ReadonlyArray<{
  id: BriefingFormat;
  label: string;
  hint: string;
}> = [
  { id: 'standard', label: '표준 브리핑', hint: '오프닝·핵심·마무리 균형' },
  { id: 'short', label: '30초 핵심', hint: '핵심 수치만 짧게 요약' },
  { id: 'hook', label: '쇼츠 오프닝', hint: '첫 문장부터 시선 끄는 전개' },
];

export const DEFAULT_EMOTION: EmotionId = 'neutral';
export const DEFAULT_EMOTION_INTENSITY = 70;

export const EMOTION_OPTIONS: ReadonlyArray<{
  id: EmotionId;
  label: string;
  hint: string;
}> = [
  { id: 'neutral', label: '기본', hint: '캐릭터 본연의 감정' },
  { id: 'joy', label: '기쁨', hint: '밝고 웃음기 어린 어조' },
  { id: 'sad', label: '슬픔', hint: '촉촉하고 가라앉은 울림' },
  { id: 'anger', label: '분노', hint: '날카롭고 힘 있는 어조' },
  { id: 'calm', label: '차분함', hint: '안정적이고 고른 호흡' },
  { id: 'excited', label: '신남', hint: '들뜨고 탄력 있는 억양' },
  { id: 'surprise', label: '놀람', hint: '화들짝 치솟는 억양' },
  { id: 'fear', label: '두려움', hint: '떨리고 조심스러운 호흡' },
];

export const TONE_PRESETS: ReadonlyArray<{
  id: TonePresetId;
  label: string;
  pitch?: number;
  speed?: number;
  tone?: number;
}> = [
  { id: 'default', label: '캐릭터 기본' },
  { id: 'deep', label: '낮고 차분', pitch: -2.5, speed: 0.88, tone: -2 },
  { id: 'bright', label: '높고 경쾌', pitch: 2, speed: 1.12, tone: 2 },
  { id: 'crisp', label: '빠르고 또렷', pitch: 0.5, speed: 1.25, tone: 3 },
];

export const CATEGORY_OPTIONS: ReadonlyArray<{ id: 'all' | VoiceCategory; label: string }> = [
  { id: 'all', label: '전체' },
  { id: 'story', label: '썰·예능' },
  { id: 'drama', label: '캐릭터·극' },
  { id: 'dark', label: '시니컬·다크' },
  { id: 'street', label: '생활·현장' },
];

export const FX_PRESETS: ReadonlyArray<{
  id: FxPresetId;
  label: string;
  hint: string;
}> = [
  { id: 'clean', label: '스튜디오', hint: '깔끔한 원본' },
  { id: 'radio', label: '심야 라디오', hint: '따뜻한 방송 압박감' },
  { id: 'lofi', label: '로파이 테이프', hint: '부드러운 질감과 배음' },
  { id: 'megaphone', label: '동네 확성기', hint: '톡 쏘는 트럭 스피커' },
  { id: 'phone', label: '옛날 전화기', hint: '좁은 통화 대역' },
  { id: 'whisper', label: '밀착 부스', hint: '가까운 숨결 강조' },
  { id: 'cave', label: '동굴·무림', hint: '깊고 넓은 울림' },
  { id: 'robot', label: '구형 로봇', hint: '금속성 기계 변조' },
];

export const VOCAL_TAGS: ReadonlyArray<{
  tag: string;
  label: string;
  dialogueOnly?: boolean;
}> = [
  { tag: '<laugh>', label: '웃음' },
  { tag: '<gasp>', label: '헉·놀람' },
  { tag: '<breath>', label: '숨소리' },
  { tag: '<sigh>', label: '한숨' },
  { tag: '...', label: '뜸 들이기' },
  { tag: '|yeah|', label: '응(겹침)', dialogueOnly: true },
  { tag: '|mhm|', label: '음흠(겹침)', dialogueOnly: true },
];

export const BASE_VOICE_LABELS: Record<string, string> = {
  Puck: '장난기·경쾌 (남)',
  Charon: '깊은 저음 (남)',
  Fenrir: '강렬·폭발 (남)',
  Algenib: '거친 허스키 (남)',
  Sadachbia: '구수·활달 (남)',
  Kore: '단단·또렷 (여)',
  Zephyr: '기민·발랄 (여)',
  Gacrux: '성숙·묵직 (여)',
  Despina: '나른·부드러움 (여)',
};

export const SAMPLE_SCRIPTS: ReadonlyArray<{
  id: string;
  label: string;
  text: string;
}> = [
  {
    id: 'coin',
    label: '코인 시황 브리핑',
    text: `안녕하세요, 오늘의 시장 브리핑입니다.
비트코인은 현재 48,300달러 부근에서 거래되고 있고, 4시간봉 기준으로 RSI는 62를 가리키고 있습니다.
지난 24시간 동안 거래량은 12.5% 늘었습니다.
다음 FOMC 회의는 12월 17일 오후 2시에 열릴 예정입니다. 변동성이 커질 수 있으니 3~5개 구간으로 나눠 대응하는 전략을 추천드립니다.`,
  },
  {
    id: 'story',
    label: '웃긴 썰 오프닝',
    text: `아니 잠깐만요, 이거 저만 황당한가요? <laugh>
어제 새벽 2시에 편의점 라면 하나 사러 나갔다가, 동네 고양이랑 눈이 마주쳤거든요.
근데 걔가 절 딱 보더니 <sigh> 한숨을 쉬고 그냥 골목으로 돌아서는 거예요. 진짜 자존심 상해서 아직도 잠이 안 옵니다.`,
  },
  {
    id: 'shorts',
    label: '쇼츠 훅 멘트',
    text: `딱 3초만 멈춰 보세요! <gasp>
아직도 매일 아침 알람 7개씩 맞춰 놓고 일어나시나요?
사실 딱 한 가지만 바꾸면 5분 만에 눈이 번쩍 떠집니다. 지금 바로 알려드릴게요.`,
  },
  {
    id: 'mystery',
    label: '심야 도시괴담',
    text: `밤 11시 58분이 되면... 우리 아파트 엘리베이터는 이유 없이 13층에 멈춥니다.
아무도 누르지 않았는데 말이죠. <breath>
어제는 문이 열렸을 때, 거울 속에 비친 제 그림자가 저보다 반 박자 늦게 고개를 돌렸습니다.`,
  },
];

export const DEFAULT_DIALOGUE: DialogueLine[] = [
  {
    id: 'd1',
    speaker: 'A',
    text: '야, 너 어제 48,300달러에서 롱 잡았다며? <laugh> 심장 괜찮냐?',
  },
  {
    id: 'd2',
    speaker: 'B',
    text: '음... |mhm| 괜찮아. 어차피 FOMC 전까진 앱 지워 놓으려고.',
  },
  {
    id: 'd3',
    speaker: 'A',
    text: '에이, 거짓말! <gasp> 방금 4시간봉 RSI 62 찍혔는데 벌써 손 떨리잖아!',
  },
  {
    id: 'd4',
    speaker: 'B',
    text: '<sigh> ...조용히 해. 3~5개 구간 분할 매수라고 부르는 거야, 이건 전략이야.',
  },
];

export const DESIGN_IDEAS: ReadonlyArray<string> = [
  '월요일 아침 커피 떨어진 사투리 쓰는 40대 팀장',
  '2099년에서 왔는데 잔소리 많은 삐진 AI 집사',
  '할머니한테 용돈 타내려는 능글맞은 20대 손자',
  '1980년대 비디오방에서 무협영화 해설하는 아저씨',
];

export const DEFAULT_VOICE_PERSONAS: VoicePersona[] = [
  {
    id: 'gukbap-auntie',
    name: '시장 국밥집 욕쟁이 이모',
    shortName: '국밥집 이모',
    gender: 'f',
    ageLabel: '60대 느낌',
    category: 'street',
    categoryLabel: '생활·현장',
    tagline: '툴툴대는데 정이 철철 넘치는 허스키한 노포 사장님',
    sampleLine: '아이고, 차트만 쳐다보지 말고 밥부터 먹어! <sigh> 팔만 불 가면 뭐 해, 속 다 버리는데.',
    baseVoice: 'Gacrux',
    stylePrompt:
      'Charismatic 60-year-old Korean traditional market soup-shop owner, gravelly weathered husky mature female voice, blunt affectionate scolding tone with subtle Gyeonggi-Busan rustic folk cadence, warm gruff humor, brisk bossy rhythm, zero polite customer-service gloss.',
    defaults: { speed: 1.05, pitch: -1, tone: -1, energy: 78, rasp: 72, pause: 0.9, fx: 'clean' },
    featured: true,
    portraitUrl: '/src/assets/images/voice_gukbap_auntie_1797460686314.jpg',
    portraitNote: '국자를 든 시장 국밥집 이모 일러스트',
  },
  {
    id: 'midnight-storyteller',
    name: '새벽 3시 능청 썰쟁이',
    shortName: '능청 썰쟁이',
    gender: 'm',
    ageLabel: '30대 느낌',
    category: 'story',
    categoryLabel: '썰·예능',
    tagline: '킥킥대며 "근데 반전이 뭐냐면요" 하는 얄밉고 찰진 친구',
    sampleLine: '자, 다들 집중해 봐. <laugh> 어제 새벽에 4시간봉 보고 나 혼자 소리 질렀잖아, 진짜.',
    baseVoice: 'Puck',
    stylePrompt:
      'Cheeky, sly, charismatic 30-something Korean male late-night storyteller chatting with close friends, audible mischievous smirk in the voice, playful exaggerated timing before punchlines, nimble pitch rises and quick comedic drops, occasional amused chuckle.',
    defaults: { speed: 1.08, pitch: 0.5, tone: 1, energy: 74, rasp: 22, pause: 0.85, fx: 'clean' },
    featured: true,
    portraitUrl: '/src/assets/images/voice_midnight_storyteller_1797460687683.jpg',
    portraitNote: '안경을 쓰고 장난스럽게 웃는 새벽 썰쟁이 일러스트',
  },
  {
    id: 'deadpan-catowner',
    name: '만사 귀찮은 천재 집사',
    shortName: '만사 귀찮은 집사',
    gender: 'f',
    ageLabel: '20대 느낌',
    category: 'dark',
    categoryLabel: '시니컬·다크',
    tagline: '영혼 3% 남은 나른한 데드팬 톤, 팩폭만 툭툭 던짐',
    sampleLine: '음... <sigh> 그걸 또 고점에 샀구나. 대단하다, 진짜. 용기 하나는 인정해.',
    baseVoice: 'Kore',
    stylePrompt:
      'Chronically unimpressed, brilliant 20-something Korean woman with ultra-dry deadpan sarcasm, sleepy low-energy drawl with almost flat intonation, slightly trailing word endings as if running on zero battery, sharp understated comedic cynicism, slow relaxed pacing.',
    defaults: { speed: 0.9, pitch: -0.5, tone: -1.5, energy: 18, rasp: 20, pause: 1.25, fx: 'clean' },
    featured: true,
    portraitUrl: '/src/assets/images/voice_deadpan_catowner_1797460688832.jpg',
    portraitNote: '검은 고양이와 머그컵을 든 무표정한 집사 일러스트',
  },
  {
    id: 'homeshopping-host',
    name: '90년대 과몰입 쇼호스트',
    shortName: '과몰입 쇼호스트',
    gender: 'm',
    ageLabel: '40대 느낌',
    category: 'story',
    categoryLabel: '썰·예능',
    tagline: '사소한 것도 세기의 대발견처럼 외치는 긴박한 카운트다운',
    sampleLine: '여러분! 지금 안 보시면 후회합니다! <gasp> 거래량 12.5% 폭증, 단 30초 남았습니다!',
    baseVoice: 'Fenrir',
    stylePrompt:
      'Wildly theatrical 1990s Korean retro TV home-shopping host, booming excited broadcast projection, breathless urgency like a closing-seconds countdown, dramatic comedic inflection on every single number, energetic bouncy phrasing.',
    defaults: { speed: 1.18, pitch: 1, tone: 2.5, energy: 96, rasp: 30, pause: 0.7, fx: 'radio' },
    featured: true,
    portraitUrl: '/src/assets/images/voice_homeshopping_host_1797460689458.jpg',
    portraitScale: 'scale-[1.18]',
    portraitNote: '마이크를 들고 열정적으로 외치는 90년대 쇼호스트 일러스트',
  },
  {
    id: 'noir-detective',
    name: '빗소리 속 느와르 탐정',
    shortName: '느와르 탐정',
    gender: 'm',
    ageLabel: '40대 느낌',
    category: 'dark',
    categoryLabel: '시니컬·다크',
    tagline: '거칠고 낮게 쉰 저음, 짧은 문장마다 무게감 있는 냉소',
    sampleLine: '비 오는 밤이면... 시장은 늘 거짓말을 하지. <breath> RSI 62. 폭풍 전야의 숫자야.',
    baseVoice: 'Algenib',
    stylePrompt:
      'Hard-boiled 1940s-style Korean noir private detective narrating an internal monologue, deep gravelly raspy baritone, smoky world-weary cynicism, deliberate heavy pauses after short sentences, low hushed intensity with gritty texture.',
    defaults: { speed: 0.88, pitch: -2, tone: -2, energy: 38, rasp: 86, pause: 1.35, fx: 'lofi' },
    featured: true,
    portraitUrl: '/src/assets/images/voice_noir_detective_1797460690808.jpg',
    portraitNote: '페도라와 트렌치코트를 입은 느와르 탐정 일러스트',
  },
  {
    id: 'night-bookshop',
    name: '비밀 소근대는 책방 주인',
    shortName: '심야 책방 주인',
    gender: 'f',
    ageLabel: '30대 느낌',
    category: 'drama',
    categoryLabel: '캐릭터·극',
    tagline: '마이크에 바짝 대고 속삭이듯 나직하고 묘한 밀착 음성',
    sampleLine: '쉿... 여기선 크게 말하면 안 돼요. <breath> 오늘 밤 들려줄 이야기는 아주 묘하거든요.',
    baseVoice: 'Despina',
    stylePrompt:
      'Mysterious, intimate 30-something Korean female midnight bookshop keeper speaking very close to the microphone, soft breathy half-whisper with velvety warmth, enchanting secretive calm, unhurried hypnotic cadence.',
    defaults: { speed: 0.86, pitch: 0, tone: -1, energy: 22, rasp: 18, pause: 1.4, fx: 'whisper' },
    featured: true,
    portraitUrl: '/src/assets/images/voice_night_bookshop_1797460691697.jpg',
    portraitNote: '입가에 손가락을 대고 조용히 미소 짓는 심야 책방 주인 일러스트',
  },
  {
    id: 'soccer-caster',
    name: '열혈 동네 축구 해설',
    shortName: '동네 축구 해설',
    gender: 'm',
    ageLabel: '40대 느낌',
    category: 'story',
    categoryLabel: '썰·예능',
    tagline: '사소한 일상에도 "들어갔어요!" 목청 터지는 과열 중계',
    sampleLine: '아! 저기서 지금 커피를 집어 들었습니다! <gasp> 이건 교과서에도 없는 완벽한 스윙이에요!',
    baseVoice: 'Fenrir',
    stylePrompt:
      'Over-the-top passionate Korean neighborhood football commentator treating mundane everyday events like a World Cup final, rising crescendo voice, punchy rapid-fire syllables, triumphant breathless bursts.',
    defaults: { speed: 1.2, pitch: 1, tone: 2, energy: 95, rasp: 45, pause: 0.65, fx: 'clean' },
    glyph: 'whistle',
  },
  {
    id: 'chaebol-madam',
    name: '우아하게 돌려 까는 사모님',
    shortName: '재벌가 사모님',
    gender: 'f',
    ageLabel: '50대 느낌',
    category: 'drama',
    categoryLabel: '캐릭터·극',
    tagline: '고상하고 느긋한 미소 속에 서늘하게 꽂히는 한 방',
    sampleLine: '어머, 참 소박하고 귀여운 전략이네요. <laugh> 어디서 그런 용기가 났을까요?',
    baseVoice: 'Gacrux',
    stylePrompt:
      'Aristocratic, icy-polite 50-something Korean drama chaebol matriarch delivering devastating passive-aggressive barbs behind a silky refined smile, poised unhurried elegance, crisp elongated vowels, razor-sharp condescension.',
    defaults: { speed: 0.92, pitch: 0, tone: 0.5, energy: 50, rasp: 10, pause: 1.25, fx: 'clean' },
    glyph: 'teacup',
  },
  {
    id: 'glitch-robot',
    name: '고장 직전 구형 로봇',
    shortName: '구형 로봇',
    gender: 'm',
    ageLabel: '연령 미상',
    category: 'drama',
    categoryLabel: '캐릭터·극',
    tagline: '삐걱대는 기계식 끊어 읽기, 가끔 어색한 인간 감정 흉내',
    sampleLine: '경고. 인간의 판단력이... 12.5% 남았습니다. 그래도... 파이팅. 삐빅.',
    baseVoice: 'Charon',
    stylePrompt:
      'Slightly malfunctioning vintage Korean helper robot with stiff syllable-by-syllable staccato articulation, flat synthetic monotony interrupted by awkwardly enthusiastic attempts to mimic human warmth, crisp mechanical pauses.',
    defaults: { speed: 0.94, pitch: -1, tone: 1.5, energy: 25, rasp: 35, pause: 1.15, fx: 'robot' },
    glyph: 'circuit',
  },
  {
    id: 'mad-scientist',
    name: '수상할 정도로 신난 과학자',
    shortName: '미친 과학자',
    gender: 'f',
    ageLabel: '30대 느낌',
    category: 'drama',
    categoryLabel: '캐릭터·극',
    tagline: '말이 점점 빨라지다 중간에 혼자 쿡쿡 웃음이 터짐',
    sampleLine: '오호라! 이 수치가 맞다면 <laugh> 오늘 밤 드디어 완벽한 라면 물 조절에 성공하는 거야!',
    baseVoice: 'Zephyr',
    stylePrompt:
      'Eccentric, wildly caffeinated 30-something Korean female mad scientist bursting with manic glee over a bizarre discovery, accelerating tempo, theatrical upward swoops in pitch, mischievous suppressed giggles.',
    defaults: { speed: 1.16, pitch: 1.5, tone: 2, energy: 90, rasp: 12, pause: 0.72, fx: 'clean' },
    glyph: 'flask',
  },
  {
    id: 'martial-master',
    name: '산속 40년 무림 고수',
    shortName: '무림 고수',
    gender: 'm',
    ageLabel: '60대 이상',
    category: 'drama',
    categoryLabel: '캐릭터·극',
    tagline: '느릿하고 천둥처럼 울리는 고풍스러운 기개와 여운',
    sampleLine: '허허... 겨우 5% 흔들렸다고 도망칠 테냐. <breath> 아직 내공이 한참 부족하구나.',
    baseVoice: 'Charon',
    stylePrompt:
      'Ancient dignified Korean martial-arts grandmaster speaking from a misty mountain peak, thunderous resonant deep bass, solemn theatrical wuxia drama cadence, commanding slow pauses, booming wise chuckle.',
    defaults: { speed: 0.84, pitch: -2.5, tone: -1.5, energy: 65, rasp: 58, pause: 1.45, fx: 'cave' },
    glyph: 'mountain',
  },
  {
    id: 'rookie-worker',
    name: '퇴근 5분 전 텐션 신입',
    shortName: '퇴근 직전 신입',
    gender: 'f',
    ageLabel: '20대 느낌',
    category: 'street',
    categoryLabel: '생활·현장',
    tagline: '톡톡 튀며 들뜨다가 한순간에 현실 자각으로 급다운',
    sampleLine: '드디어 금요일 5시 55분이에요! <gasp> 어... 잠깐만요, 팀장님 지금 제 쪽으로 오시는데요?',
    baseVoice: 'Zephyr',
    stylePrompt:
      'Bubbly, hyper-expressive 20-something Korean office rookie five minutes before leaving work, sparkling bouncy upbeat pitch that can plummet hilariously into panicked flat exhaustion in a split second, crisp natural conversational tone.',
    defaults: { speed: 1.12, pitch: 1, tone: 1.5, energy: 84, rasp: 5, pause: 0.8, fx: 'clean' },
    glyph: 'clock',
  },
  {
    id: 'horror-dj',
    name: '도시괴담 공포 라디오 DJ',
    shortName: '괴담 라디오 DJ',
    gender: 'm',
    ageLabel: '30대 느낌',
    category: 'dark',
    categoryLabel: '시니컬·다크',
    tagline: '서늘하게 가라앉은 음성, 예상치 못한 순간의 정적과 속삭임',
    sampleLine: '지금 방 불을 끄고 계신다면... <breath> 절대 뒤쪽 창문은 돌아보지 마세요.',
    baseVoice: 'Algenib',
    stylePrompt:
      'Spine-chilling Korean late-night horror podcast host, low eerie calm voice hovering between hushed dread and icy clarity, uncanny slow pauses right before unsettling words, subtle breathy tension.',
    defaults: { speed: 0.85, pitch: -1.5, tone: -2, energy: 30, rasp: 60, pause: 1.5, fx: 'radio' },
    glyph: 'cassette',
  },
  {
    id: 'truck-vendor',
    name: '골목길 만물트럭 아저씨',
    shortName: '만물트럭 아저씨',
    gender: 'm',
    ageLabel: '50대 느낌',
    category: 'street',
    categoryLabel: '생활·현장',
    tagline: '구수하고 정겨운 리듬감과 확성기 너머로 퍼지는 친근함',
    sampleLine: '계십니까~ 신선한 시장 브리핑이 왔어요! 오늘 비트코인, 에프오엠씨, 알에스아이 다 챙겨가세요!',
    baseVoice: 'Sadachbia',
    stylePrompt:
      'Warm, folksy, cheerful 50-something Korean neighborhood street-truck loudspeaker vendor, singsong friendly rising-and-falling rhythm, hearty unpretentious voice with lively smiling projection.',
    defaults: { speed: 1.0, pitch: 0, tone: 1, energy: 82, rasp: 48, pause: 0.95, fx: 'megaphone' },
    glyph: 'horn',
  },
  {
    id: 'jazz-bartender',
    name: '새벽 2시 재즈바 바텐더',
    shortName: '재즈바 바텐더',
    gender: 'f',
    ageLabel: '30대 느낌',
    category: 'dark',
    categoryLabel: '시니컬·다크',
    tagline: '나른하고 살짝 허스키한 여유, 시크하지만 은근한 위로',
    sampleLine: '오늘도 꽤 길었나 보네. <breath> 얼음 하나 더 넣어줄게. 차트는 내일 열어.',
    baseVoice: 'Despina',
    stylePrompt:
      'Cool, velvety, slightly smoky 30-something Korean female bartender at a dimly lit 2 AM jazz bar, effortlessly relaxed low-register purr, empathetic yet unbothered worldly charm, smooth unhurried pacing.',
    defaults: { speed: 0.9, pitch: -1, tone: -1.5, energy: 34, rasp: 42, pause: 1.2, fx: 'lofi' },
    glyph: 'vinyl',
  },
  {
    id: 'game-streamer',
    name: '하이텐션 게임 스트리머',
    shortName: '게임 스트리머',
    gender: 'm',
    ageLabel: '20대 느낌',
    category: 'story',
    categoryLabel: '썰·예능',
    tagline: '찰진 리액션과 헛웃음, 말꼬리가 늘어지는 장난기',
    sampleLine: '에이 설마 여기서 떨어지겠어? <gasp> 아 진짜 떨어졌네! <laugh> 와 오늘 방송 각 나왔다!',
    baseVoice: 'Puck',
    stylePrompt:
      'Hyper-energetic, witty 20-something Korean gaming streamer talking to live chat, fast elastic intonation, playful disbelief, sudden laughing outbursts, expressive stretched vowels on reactions.',
    defaults: { speed: 1.15, pitch: 0.5, tone: 1.5, energy: 88, rasp: 16, pause: 0.72, fx: 'clean' },
    glyph: 'headset',
  },
];

export function createSettingsFromPersona(persona: VoicePersona): VoiceSettings {
  return {
    emotion: DEFAULT_EMOTION,
    emotionIntensity: DEFAULT_EMOTION_INTENSITY,
    ...persona.defaults,
    customDirection: '',
    blendVoiceId: null,
    blendRatio: 35,
  };
}
