import type { GlyphKind } from '../types/voice.ts';

interface VoiceGlyphProps {
  kind?: GlyphKind;
  active?: boolean;
}

export function VoiceGlyph({ kind = 'spark', active = false }: VoiceGlyphProps) {
  const stroke = active ? '#0b5d63' : '#14161a';
  const accent = '#0b5d63';
  const rust = '#a3361b';

  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      {kind === 'whistle' && (
        <>
          <path d="M4 11h10l5-2v4l-3 1.5a5.5 5.5 0 1 1-7-5.1" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="9.5" cy="14" r="2" fill={accent} />
          <circle cx="19" cy="6.5" r="1.2" fill={rust} />
        </>
      )}
      {kind === 'teacup' && (
        <>
          <path d="M5 10h11v4a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5v-4Z" stroke={stroke} strokeWidth="1.6" strokeLinejoin="round" />
          <path d="M16 11h1.8a2.2 2.2 0 1 1 0 4.4H16" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" />
          <path d="M8.5 7c0-1 .8-1.5.8-2.5M12.5 7c0-1 .8-1.5.8-2.5" stroke={accent} strokeWidth="1.5" strokeLinecap="round" />
          <circle cx="10.5" cy="14" r="1.2" fill={rust} />
        </>
      )}
      {kind === 'circuit' && (
        <>
          <rect x="6" y="7" width="12" height="10" rx="2" stroke={stroke} strokeWidth="1.6" />
          <circle cx="9.8" cy="11.5" r="1.3" fill={accent} />
          <circle cx="14.2" cy="11.5" r="1.3" fill={accent} />
          <path d="M9.5 14.5h5M12 4v3M4 12h2M18 12h2" stroke={stroke} strokeWidth="1.5" strokeLinecap="round" />
          <circle cx="12" cy="3.5" r="1.2" fill={rust} />
        </>
      )}
      {kind === 'flask' && (
        <>
          <path d="M9.5 4h5M10.5 4v5.2L6.2 17a2 2 0 0 0 1.7 3h8.2a2 2 0 0 0 1.7-3l-4.3-7.8V4" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M8.2 15h7.6" stroke={accent} strokeWidth="1.6" strokeLinecap="round" />
          <circle cx="13" cy="17.5" r="1.2" fill={rust} />
        </>
      )}
      {kind === 'mountain' && (
        <>
          <path d="M3 18.5 9.5 8l4 6.5 2.5-3.5 5 7.5H3Z" stroke={stroke} strokeWidth="1.6" strokeLinejoin="round" />
          <path d="M7.5 11.5 9.5 13l2-1.5" stroke={accent} strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="17.5" cy="6.5" r="1.8" fill={rust} />
        </>
      )}
      {kind === 'clock' && (
        <>
          <circle cx="12" cy="12" r="7.5" stroke={stroke} strokeWidth="1.6" />
          <path d="M12 8v4l2.8 1.8" stroke={accent} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="12" cy="12" r="1.2" fill={rust} />
        </>
      )}
      {kind === 'cassette' && (
        <>
          <rect x="3.5" y="6.5" width="17" height="11" rx="2" stroke={stroke} strokeWidth="1.6" />
          <circle cx="8.8" cy="11.8" r="2" stroke={accent} strokeWidth="1.5" />
          <circle cx="15.2" cy="11.8" r="2" stroke={accent} strokeWidth="1.5" />
          <path d="M7 17.5 8.5 15h7l1.5 2.5" stroke={stroke} strokeWidth="1.4" strokeLinejoin="round" />
          <circle cx="12" cy="9.5" r="0.9" fill={rust} />
        </>
      )}
      {kind === 'horn' && (
        <>
          <path d="M4.5 10.5v3h3.2L17 17.5v-11l-9.3 4H4.5Z" stroke={stroke} strokeWidth="1.6" strokeLinejoin="round" />
          <path d="M7.5 13.5 8.5 18" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" />
          <path d="M19.5 9.5c1 1.4 1 3.6 0 5" stroke={accent} strokeWidth="1.6" strokeLinecap="round" />
          <circle cx="19.5" cy="7" r="1" fill={rust} />
        </>
      )}
      {kind === 'vinyl' && (
        <>
          <circle cx="12" cy="12" r="7.8" stroke={stroke} strokeWidth="1.6" />
          <circle cx="12" cy="12" r="4.5" stroke={accent} strokeWidth="1.2" strokeDasharray="3 3" />
          <circle cx="12" cy="12" r="2" fill={rust} />
        </>
      )}
      {kind === 'headset' && (
        <>
          <path d="M5.5 13.5V12a6.5 6.5 0 0 1 13 0v1.5" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" />
          <rect x="4" y="12.5" width="3" height="5" rx="1.2" stroke={stroke} strokeWidth="1.5" />
          <rect x="17" y="12.5" width="3" height="5" rx="1.2" stroke={stroke} strokeWidth="1.5" />
          <path d="M17 16.5c0 2-1.8 2.8-4 2.8" stroke={accent} strokeWidth="1.5" strokeLinecap="round" />
          <circle cx="12" cy="19.3" r="1" fill={rust} />
        </>
      )}
      {kind === 'spark' && (
        <>
          <path d="M4 12h3l2-5 3 10 2.5-6 1.5 1h4" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="12" cy="5.5" r="1.4" fill={rust} />
        </>
      )}
    </svg>
  );
}
