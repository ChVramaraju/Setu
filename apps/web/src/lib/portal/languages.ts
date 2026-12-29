import type { SupportedLocale } from "@setu/shared-types";

export interface LocaleOption {
  code: SupportedLocale;
  label: string;
  nativeLabel: string;
  greetingHello: string;
  shortTag: string;
}

/**
 * All 9 Indian languages + English from `@setu/shared-types`.
 */
export const SETU_LOCALES: readonly LocaleOption[] = [
  { code: "en-IN", label: "English (India)", nativeLabel: "English", greetingHello: "Hello", shortTag: "EN" },
  { code: "hi-IN", label: "Hindi", nativeLabel: "हिन्दी", greetingHello: "नमस्ते", shortTag: "HI" },
  { code: "te-IN", label: "Telugu", nativeLabel: "తెలుగు", greetingHello: "నమస్కారం", shortTag: "TE" },
  { code: "ta-IN", label: "Tamil", nativeLabel: "தமிழ்", greetingHello: "வணக்கம்", shortTag: "TA" },
  { code: "kn-IN", label: "Kannada", nativeLabel: "ಕನ್ನಡ", greetingHello: "ನಮಸ್ಕಾರ", shortTag: "KN" },
  { code: "ml-IN", label: "Malayalam", nativeLabel: "മലയാളം", greetingHello: "നമസ്കാരം", shortTag: "ML" },
  { code: "bn-IN", label: "Bengali", nativeLabel: "বাংলা", greetingHello: "নমস্কার", shortTag: "BN" },
  { code: "mr-IN", label: "Marathi", nativeLabel: "मराठी", greetingHello: "नमस्कार", shortTag: "MR" },
  { code: "gu-IN", label: "Gujarati", nativeLabel: "ગુજરાતી", greetingHello: "નમસ્તે", shortTag: "GU" },
  { code: "pa-IN", label: "Punjabi", nativeLabel: "ਪੰਜਾਬੀ", greetingHello: "ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ", shortTag: "PA" },
] as const;

export function getLocaleOption(code: SupportedLocale): LocaleOption {
  return SETU_LOCALES.find((l) => l.code === code) ?? SETU_LOCALES[0];
}

export function getTimeGreeting(date = new Date()): string {
  const hour = date.getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}
