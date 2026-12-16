// 한국어 읽기 변환: 숫자·단위·기호·약어를 소리 나는 대로 바꾼다.
// 연기 태그(<laugh>, <gasp>, <breath>, <sigh>, |yeah|, |mhm| 등)는 손대지 않고 그대로 보존한다.

const SINO_D = ['영', '일', '이', '삼', '사', '오', '육', '칠', '팔', '구'];
const DIGIT_READ = ['공', '일', '이', '삼', '사', '오', '육', '칠', '팔', '구'];
const BIG = ['', '만', '억', '조', '경', '해'];

const N_ONES = ['', '하나', '둘', '셋', '넷', '다섯', '여섯', '일곱', '여덟', '아홉'];
const N_ONES_A = ['', '한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉'];
const N_TENS = ['', '열', '스물', '서른', '마흔', '쉰', '예순', '일흔', '여든', '아흔'];

const NATIVE_UNITS = new Set([
  '시간봉', '시간', '시', '개', '명', '마리', '살', '번째', '번', '권', '장', '잔', '병', '대', '채', '벌',
  '켤레', '곳', '군데', '가지', '달', '송이', '그릇', '줄', '사람', '척', '배', '통', '포기', '개비', '알',
  '판', '쌍', '자루', '분들', '분이', '박스', '봉지', '접시', '조각', '방울', '걸음', '바퀴', '차례', '주먹',
  '시쯤', '시경',
]);

const SINO_UNITS = new Set([
  '개월', '분봉', '일봉', '주봉', '월봉', '년봉', '원', '분', '초', '년', '월', '일', '층', '호', '회', '도', '주',
  '세', '인분', '차', '등', '위', '점', '학년', '박', '회차', '퍼센트', '프로', '달러', '위안', '엔', '유로',
  '불', '킬로그램', '킬로미터', '미터', '센티미터', '밀리미터', '그램', '리터', '밀리리터', '바트', '배럴',
  '포인트', '틱', '레버리지', '전', '후', '만', '억', '조', '단계', '쪽', '페이지', '절', '항', '조항',
  '번지', '동', '구', '로', '길', '선', '평', '톤', '와트', '볼트', '바이트', '기가', '메가', '테라',
]);

const ALL_UNITS = [...new Set([...NATIVE_UNITS, ...SINO_UNITS])].sort((a, b) => b.length - a.length);

const UNIT_WORDS: Record<string, string> = {
  '%': '퍼센트',
  '‰': '퍼밀',
  '℃': '도',
  '°C': '도',
  '°': '도',
  'km/h': '킬로미터 매시',
  km: '킬로미터',
  kg: '킬로그램',
  mg: '밀리그램',
  mm: '밀리미터',
  cm: '센티미터',
  ml: '밀리리터',
  mL: '밀리리터',
  'm²': '제곱미터',
  '㎡': '제곱미터',
  m: '미터',
  g: '그램',
  L: '리터',
  l: '리터',
  GB: '기가바이트',
  MB: '메가바이트',
  KB: '킬로바이트',
  TB: '테라바이트',
  GHz: '기가헤르츠',
  MHz: '메가헤르츠',
  Hz: '헤르츠',
  kWh: '킬로와트시',
  kW: '킬로와트',
  W: '와트',
  V: '볼트',
  x: '배',
  X: '배',
  bp: '베이시스포인트',
  pt: '포인트',
  K: '천',
  k: '천',
  M: '백만',
  B: '십억',
};

const CURRENCY_PREFIX: Record<string, string> = {
  $: '달러',
  '₩': '원',
  '€': '유로',
  '£': '파운드',
  '¥': '엔',
  '₿': '비트코인',
};

const LETTERS: Record<string, string> = {
  A: '에이', B: '비', C: '씨', D: '디', E: '이', F: '에프', G: '지', H: '에이치', I: '아이', J: '제이',
  K: '케이', L: '엘', M: '엠', N: '엔', O: '오', P: '피', Q: '큐', R: '알', S: '에스', T: '티',
  U: '유', V: '브이', W: '더블유', X: '엑스', Y: '와이', Z: '지',
};

const WORDS: Record<string, string> = {
  BTC: '비티씨',
  ETH: '이더리움',
  SOL: '솔라나',
  XRP: '리플',
  USDT: '유에스디티',
  USDC: '유에스디씨',
  USD: '달러',
  KRW: '원화',
  ETF: '이티에프',
  FOMC: '에프오엠씨',
  AI: '에이아이',
  CPI: '씨피아이',
  PPI: '피피아이',
  SEC: '에스이씨',
  DXY: '디엑스와이',
  RSI: '알에스아이',
  MACD: '맥디',
  EMA: '이엠에이',
  OK: '오케이',
  TV: '티비',
  PC: '피씨',
  IT: '아이티',
  CEO: '씨이오',
  GDP: '지디피',
  OI: '오아이',
  MVRV: '엠브이알브이',
  SOPR: '에스오피알',
  VWAP: '브이왑',
  CCI: '씨씨아이',
  DeFi: '디파이',
  NFT: '엔에프티',
  API: '에이피아이',
  URL: '유알엘',
  PDF: '피디에프',
  ASMR: '에이에스엠알',
  DJ: '디제이',
  TTS: '티티에스',
};

const PARTICLE =
  /^(?:은|는|이|가|을|를|에|의|로|으로|와|과|도|만|부터|까지|에서|께|쯤|씩|째|짜리|당|반|정도|이상|이하|미만|초과|동안|내|간|전|후|경|마다|밖에|이나|나|라도|에게|한테|처럼|보다|뿐|인|이다|입니다|이에요|예요|였|이었|대|차|이고|이며|이면|면|으로는|에는|에도|까지는|부터는|만에|만큼|가량|여|남짓|께서|가까이|이내|뒤|앞|후에|전에|봉|선)/;

function sino4(n: number): string {
  const units = ['', '십', '백', '천'];
  let s = '';
  const ds = String(n).padStart(4, '0').split('').map(Number);
  for (let i = 0; i < 4; i++) {
    const d = ds[i];
    const u = units[3 - i];
    if (!d) continue;
    s += (d === 1 && u ? '' : SINO_D[d]) + u;
  }
  return s;
}

export function readSino(numStr: string): string {
  const cleaned = String(numStr).replace(/^0+(?=\d)/, '');
  if (!cleaned || /^0+$/.test(cleaned)) return '영';
  if (cleaned.length > 24) return readDigits(cleaned);
  const groups: string[] = [];
  for (let i = cleaned.length; i > 0; i -= 4) {
    groups.unshift(cleaned.slice(Math.max(0, i - 4), i));
  }
  let out = '';
  groups.forEach((g, idx) => {
    const n = parseInt(g, 10);
    if (!n) return;
    const big = BIG[groups.length - 1 - idx] ?? '';
    out += (n === 1 && big === '만' ? '' : sino4(n)) + big;
  });
  return out || '영';
}

export function readDigits(s: string): string {
  return String(s)
    .split('')
    .map((c) => (/\d/.test(c) ? DIGIT_READ[Number(c)] : c))
    .join('');
}

export function readNative(n: number, attr = true): string {
  if (!(n >= 1 && n <= 99) || !Number.isInteger(n)) return readSino(String(n));
  const t = Math.floor(n / 10);
  const o = n % 10;
  if (attr && o === 0 && t === 2) return '스무';
  return N_TENS[t] + (attr ? N_ONES_A : N_ONES)[o];
}

function readDecimal(intPart: string, frac?: string): string {
  let s = readSino(intPart || '0');
  if (frac) {
    s += ' 점 ' + frac.split('').map((c) => SINO_D[Number(c)] ?? c).join('');
  }
  return s;
}

function readNumUnit(raw: string, unit: string): string {
  const clean = raw.replace(/,/g, '');
  const m = clean.match(/^(\d*)(?:\.(\d+))?$/);
  if (!m) return raw + unit;
  const [, ip, fp] = m;
  const isInt = !fp;
  const n = isInt ? parseInt(ip || '0', 10) : NaN;
  if (unit === '월' && isInt) {
    if (n === 6) return '유월';
    if (n === 10) return '시월';
  }
  if (isInt && NATIVE_UNITS.has(unit) && n >= 1 && n <= 99) {
    return `${readNative(n, true)} ${unit}`;
  }
  const numText = isInt ? readSino(ip || '0') : readDecimal(ip, fp);
  return unit ? `${numText} ${unit}` : numText;
}

function matchUnit(word: string): { unit: string; rest: string } | null {
  for (const u of ALL_UNITS) {
    if (!word.startsWith(u)) continue;
    const rest = word.slice(u.length);
    if (!rest || u.length >= 2 || PARTICLE.test(rest)) return { unit: u, rest };
  }
  return null;
}

function escapeRe(x: string): string {
  return x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function multWord(m: string): string {
  return ({ K: '천', k: '천', M: '백만', B: '십억' } as Record<string, string>)[m] ?? '';
}

function normalizeSegment(input: string): string {
  let s = input;

  // 1) 통화 기호 앞붙음: $48,300 / $48.3K / ₩10,000
  s = s.replace(/([$₩€£¥₿])\s?(\d[\d,]*(?:\.\d+)?)([KkMB])?/g, (_, cur, num, mult) => {
    const label = CURRENCY_PREFIX[cur] ?? cur;
    if (mult) {
      const factor = ({ K: 1e3, k: 1e3, M: 1e6, B: 1e9 } as Record<string, number>)[mult] ?? 1;
      const v = parseFloat(num.replace(/,/g, '')) * factor;
      const numText = Number.isInteger(v) ? readSino(String(v)) : readNumUnit(num, '') + multWord(mult);
      return `${numText} ${label}`;
    }
    return `${readNumUnit(num, '')} ${label}`;
  });

  // 2) 시간 표기: 11:58, 5:30
  s = s.replace(/\b(\d{1,2}):(\d{2})\b/g, (_, hStr, mStr) => {
    const h = parseInt(hStr, 10);
    const m = parseInt(mStr, 10);
    if (h > 24 || m > 59) return `${hStr}:${mStr}`;
    const hRead = h === 0 ? '영 시' : `${readNative(h, true)} 시`;
    return m === 0 ? hRead : `${hRead} ${readSino(String(m))} 분`;
  });

  // 3) 범위: 3~5개, 10~20%
  s = s.replace(
    /(\d[\d,]*(?:\.\d+)?)\s?[~～-]\s?(\d[\d,]*(?:\.\d+)?)(\s?[가-힣%]+)?/g,
    (all, a, b, rawUnit = '') => {
      if (a.length === 4 && b.length === 4 && !rawUnit) return all;
      const unit = rawUnit.trim();
      if (unit === '%') {
        return `${readNumUnit(a, '')}에서 ${readNumUnit(b, '')} 퍼센트`;
      }
      if (unit && /^[가-힣]+$/.test(unit)) {
        const u = matchUnit(unit);
        if (u) {
          const left =
            !a.includes('.') && NATIVE_UNITS.has(u.unit) && Number(a) >= 1 && Number(a) <= 99
              ? readNative(Number(a), true)
              : readNumUnit(a, '');
          const right = readNumUnit(b, u.unit) + u.rest;
          return `${left}에서 ${right}`;
        }
      }
      return `${readNumUnit(a, '')}에서 ${readNumUnit(b, '')}${rawUnit}`;
    },
  );

  // 4) 부호: +3.5%, -2%
  s = s.replace(/(^|[\s(])([+\-−])(?=\d)/g, (_, pre, sign) => pre + (sign === '+' ? '플러스 ' : '마이너스 '));

  // 5) 숫자 + 기호 단위
  const symUnits = Object.keys(UNIT_WORDS)
    .sort((a, b) => b.length - a.length)
    .map(escapeRe)
    .join('|');
  s = s.replace(new RegExp(`(\\d[\\d,]*(?:\\.\\d+)?)\\s?(${symUnits})(?![A-Za-z])`, 'g'), (_, num, u) => {
    if (/^[KkMB]$/.test(u)) {
      const factor = ({ K: 1e3, k: 1e3, M: 1e6, B: 1e9 } as Record<string, number>)[u] ?? 1;
      const v = parseFloat(num.replace(/,/g, '')) * factor;
      return Number.isInteger(v) ? readSino(String(v)) : `${readNumUnit(num, '')}${multWord(u)}`;
    }
    return `${readNumUnit(num, '')} ${UNIT_WORDS[u]}`;
  });

  // 6) 숫자 + 한글 단위/조사
  s = s.replace(/(\d[\d,]*(?:\.\d+)?)(\s?)([가-힣]+)/g, (all, num, sp, word) => {
    if (num.includes(',') && !/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(num)) return all;
    const u = matchUnit(word);
    if (u) return readNumUnit(num, u.unit) + u.rest;
    return readNumUnit(num, '') + sp + word;
  });

  // 7) 남은 숫자
  s = s.replace(/\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?/g, (num) => {
    if (/^0\d{8,}$/.test(num)) return readDigits(num);
    return readNumUnit(num, '');
  });

  // 8) 특수 기호
  s = s
    .replace(/&/g, ' 앤 ')
    .replace(/\s=\s/g, ' 는 ')
    .replace(/×/g, ' 곱하기 ')
    .replace(/÷/g, ' 나누기 ')
    .replace(/(\S)\s?\+\s?(\S)/g, '$1 플러스 $2')
    .replace(/…/g, '...');

  // 9) 약어
  s = s.replace(/\b(DeFi)\b/g, (w) => WORDS[w] ?? w);
  s = s.replace(/\b[A-Z]{2,6}\b/g, (w) => WORDS[w] ?? w.split('').map((c) => LETTERS[c] ?? c).join(''));

  return s.replace(/[ \t]+/g, ' ').replace(/ ([,.!?])/g, '$1');
}

const VOCAL_TAG_RE = /(<[a-zA-Z_-]+>|\|[a-zA-Z_-]+\|)/g;

export function normalizeKoreanSpeech(text: string): string {
  if (!text) return '';
  return text
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => {
      if (!line.trim()) return '';
      const parts = line.split(VOCAL_TAG_RE);
      return parts
        .map((part, idx) => (idx % 2 === 1 ? part : normalizeSegment(part)))
        .join('')
        .replace(/[ \t]+/g, ' ')
        .trim();
    })
    .join('\n')
    .trim();
}
