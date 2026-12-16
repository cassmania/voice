export type BaseVoice =
  | 'Puck'
  | 'Charon'
  | 'Kore'
  | 'Fenrir'
  | 'Zephyr'
  | 'Algenib'
  | 'Gacrux'
  | 'Sadachbia'
  | 'Despina';

export const ALLOWED_BASE_VOICES: readonly BaseVoice[] = [
  'Puck',
  'Charon',
  'Kore',
  'Fenrir',
  'Zephyr',
  'Algenib',
  'Gacrux',
  'Sadachbia',
  'Despina',
] as const;

export type VoiceCategory = 'story' | 'drama' | 'dark' | 'street';

export type VoiceGender = 'f' | 'm';

export type FxPresetId =
  | 'clean'
  | 'radio'
  | 'megaphone'
  | 'phone'
  | 'robot'
  | 'cave'
  | 'lofi'
  | 'whisper';

export type StudioTier = 'free' | 'paid';

export type TtsEngine = 'flash' | 'lite';

export type ScriptMode = 'single' | 'dialogue';

export type EmotionId =
  | 'neutral'
  | 'joy'
  | 'sad'
  | 'anger'
  | 'calm'
  | 'excited'
  | 'surprise'
  | 'fear';

export const ALLOWED_EMOTIONS: readonly EmotionId[] = [
  'neutral',
  'joy',
  'sad',
  'anger',
  'calm',
  'excited',
  'surprise',
  'fear',
] as const;

export type TonePresetId = 'default' | 'deep' | 'bright' | 'crisp';

export type BriefingFormat = 'standard' | 'short' | 'hook';

export const ALLOWED_BRIEFING_FORMATS: readonly BriefingFormat[] = [
  'standard',
  'short',
  'hook',
] as const;

export interface AdaptedBriefingMeta {
  mode: ScriptMode;
  personaId: string;
  personaName: string;
  partnerId?: string;
  partnerName?: string;
  format: BriefingFormat;
  sourceText: string;
  sourceDialogue?: DialogueLine[];
}

export interface VoiceSettings {
  emotion: EmotionId;
  emotionIntensity: number; // 10 ~ 100 (% when emotion !== 'neutral')
  speed: number; // 0.50 ~ 1.50 (acting cadence & playback)
  pitch: number; // -6 ~ +6 semitones
  tone: number; // -6 ~ +6 dB warmth <-> brightness
  energy: number; // 5 ~ 100 acting intensity
  rasp: number; // 0 ~ 100 clean <-> husky/gritty
  pause: number; // 0.5 ~ 1.8 pause cadence
  fx: FxPresetId;
  customDirection: string;
  blendVoiceId: string | null;
  blendRatio: number; // 0 ~ 80 (% of secondary character)
}

export type GlyphKind =
  | 'whistle'
  | 'teacup'
  | 'circuit'
  | 'flask'
  | 'mountain'
  | 'clock'
  | 'cassette'
  | 'horn'
  | 'vinyl'
  | 'headset'
  | 'spark';

export interface VoicePersona {
  id: string;
  name: string;
  shortName: string;
  gender: VoiceGender;
  ageLabel: string;
  category: VoiceCategory;
  categoryLabel: string;
  tagline: string;
  sampleLine: string;
  baseVoice: BaseVoice;
  stylePrompt: string;
  defaults: Omit<
    VoiceSettings,
    'emotion' | 'emotionIntensity' | 'customDirection' | 'blendVoiceId' | 'blendRatio'
  >;
  featured?: boolean;
  portraitUrl?: string;
  portraitScale?: string;
  portraitNote?: string;
  glyph?: GlyphKind;
  isCustom?: boolean;
}

export interface DialogueLine {
  id: string;
  speaker: 'A' | 'B';
  text: string;
}

export interface SavedVoicePreset {
  id: string;
  name: string;
  tagline: string;
  gender: VoiceGender;
  ageLabel: string;
  baseVoice: BaseVoice;
  stylePrompt: string;
  sampleLine: string;
  settings: VoiceSettings;
  createdAt: number;
}

export interface HistoryTake {
  id: string;
  title: string;
  mode: ScriptMode;
  voiceLabel: string;
  voiceId: string;
  partnerVoiceId?: string;
  fx: FxPresetId;
  engine: TtsEngine;
  text: string;
  dialogue?: DialogueLine[];
  durationSec: number;
  createdAt: number;
  audioBlob: Blob;
  settings: VoiceSettings;
  partnerSettings?: VoiceSettings;
}

export interface AcousticStats {
  pitchHz: number;
  pitchRangeHz: number;
  brightnessLabel: string;
  brightnessHz: number;
  speechRateLabel: string;
  durationSec: number;
}

export interface DesignedVoiceDraft {
  name: string;
  tagline: string;
  gender: VoiceGender;
  ageLabel: string;
  baseVoice: BaseVoice;
  stylePrompt: string;
  sampleLine: string;
  summary: string;
  speed: number;
  pitch: number;
  tone: number;
  energy: number;
  rasp: number;
  pause: number;
  fx: FxPresetId;
}
