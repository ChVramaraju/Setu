/**
 * Setu Public Landing Page — Grounded Content & Honest Feature Metadata
 *
 * Strictly aligned to `docs/PRODUCT_VISION.md`, `docs/FEATURE_SPECIFICATION.md`,
 * `docs/SAFETY_AND_SCAM_SHIELD.md`, and `docs/STORYWORLD_SPECIFICATION.md`.
 * Zero fabricated statistics, testimonials, certifications, or fake live-status claims.
 */

export const LANDING_NAV_ITEMS = [
  { label: "Why Setu", href: "#meet-setu" },
  { label: "How It Works", href: "#capabilities" },
  { label: "Features", href: "#capabilities" },
  { label: "Stories", href: "#storyworld" },
  { label: "Safety", href: "#trust" },
] as const;

export const ENTER_SETU_ROUTE = "/enter";
export const REPLAY_INTRO_ROUTE = "/?replay=1";

export interface VoiceExamplePrompt {
  id: string;
  prompt: string;
  languageNote: string;
  capability: string;
  previewResponse: string;
}

export const VOICE_EXAMPLE_PROMPTS: readonly VoiceExamplePrompt[] = [
  {
    id: "reminder",
    prompt: "Hey Setu, remind Dad about his doctor\u2019s appointment.",
    languageNote: "English · Voice or text concept",
    capability: "Family Memory & Commitments",
    previewResponse:
      "I\u2019ll propose a reminder for Dad\u2019s appointment and ask you to confirm the exact date and time before saving it.",
  },
  {
    id: "translate",
    prompt: "Setu, translate this message for Ammamma.",
    languageNote: "Multilingual family flow concept",
    capability: "Family Connect",
    previewResponse:
      "The original message stays preserved right beside the translated version so nothing personal is ever lost.",
  },
  {
    id: "briefing",
    prompt: "Anything important before I call home?",
    languageNote: "Signature family briefing concept",
    capability: "Pre-Call Briefing",
    previewResponse:
      "Here is a concise, permission-checked summary of pending promises, unheard family notes, and upcoming appointments.",
  },
  {
    id: "document",
    prompt: "Can you help me understand this insurance document?",
    languageNote: "Plain-language explanation concept",
    capability: "Smart Document Companion",
    previewResponse:
      "I\u2019ll highlight visible dates, terms, and sections in plain language, noting any uncertain lines and questions to ask a qualified professional.",
  },
];

export const PRE_CALL_BRIEFING_ITEMS = [
  { label: "Pending promise", detail: "Pick up groceries on the way home", source: "Family request · Illustrative" },
  { label: "Unheard voice note", detail: "Ammamma shared an evening update", source: "Family Connect · Illustrative" },
  { label: "Upcoming appointment", detail: "Clinic follow-up tomorrow morning", source: "Shared reminder · Illustrative" },
  { label: "Conversation starter", detail: "Ask about Sunday\u2019s family recipe call", source: "Suggested prompt · Illustrative" },
] as const;

export const SUPPORTING_CAPABILITIES = [
  {
    id: "voice",
    eyebrow: "Universal Voice Companion",
    title: "One voice across every moment",
    description:
      "User-started voice and text conversations with multilingual support, clear listening states, and context-aware help from one central companion.",
    note: "Voice-first, never voice-only",
  },
  {
    id: "scam-shield",
    eyebrow: "Scam Shield",
    title: "Calm guidance on suspicious messages",
    description:
      "Review suspicious SMS, WhatsApp text, links, or screenshots for common warning signs with plain-language explanations and safer next steps.",
    note: "Never promises perfect detection",
  },
  {
    id: "documents",
    eyebrow: "Smart Document Companion",
    title: "Everyday records made readable",
    description:
      "Break down uploaded bills, insurance notices, and important records in simple language while keeping source lines visible.",
    note: "Not medical, legal, or financial advice",
  },
  {
    id: "fun-care",
    eyebrow: "Family Fun & Care",
    title: "Shared moments and everyday care",
    description:
      "Regional-language quizzes, family celebrations, story activities, shared tasks, and helpful reminders that keep generations smiling together.",
    note: "Guardian-aware child controls planned",
  },
] as const;

export const STORYWORLD_STEPS = [
  { step: "01", title: "Record a grandparent\u2019s story", detail: "Capture spoken memories warmly with explicit contributor consent." },
  { step: "02", title: "Preserve the original audio", detail: "The storyteller\u2019s authentic voice is kept intact and never overwritten." },
  { step: "03", title: "Transcribe and translate", detail: "Editable original-language transcripts with separate optional translations." },
  { step: "04", title: "Illustrate key scenes", detail: "Review and approve a faithful storyboard before illustrations are prepared." },
  { step: "05", title: "Storybook or motion-illustrated view", detail: "Gentle pan-and-subtitle story experiences labelled honestly when AI-assisted." },
  { step: "06", title: "Keep in the family library", detail: "Permission-controlled memories saved for children and future generations." },
] as const;

export interface GenerationItem {
  id: string;
  label: string;
  headline: string;
  description: string;
  highlights: readonly string[];
  accentNote: string;
}

export const GENERATION_EXPERIENCES: readonly GenerationItem[] = [
  {
    id: "grandparents",
    label: "Grandparents",
    headline: "Speak naturally, share stories, feel included.",
    description:
      "Designed for comfort and dignity: familiar Indian languages, gentle voice controls, readable layouts, and simple paths without cluttered menus.",
    highlights: ["Voice or readable text mode", "Original-language story preservation", "Clear help with suspicious messages"],
    accentNote: "Accessibility & reduced-motion friendly",
  },
  {
    id: "parents",
    label: "Parents",
    headline: "Coordinate family care without carrying it all alone.",
    description:
      "Keep appointments, shared household requests, documents, and everyday responsibilities organized inside one calm, privacy-respecting companion.",
    highlights: ["Shared reminders & commitments", "Plain-language document summaries", "Consented trusted-contact safety shares"],
    accentNote: "Private by default, shared by choice",
  },
  {
    id: "young-adults",
    label: "Young Adults",
    headline: "Stay present even across busy days and long distances.",
    description:
      "Catch up thoughtfully before every call, honour family promises, translate messages seamlessly, and lend a calm hand when loved ones need safety advice.",
    highlights: ["Source-grounded Pre-Call Briefings", "Commitment capture with confirmation", "Fast family update summaries"],
    accentNote: "Designed around real family rhythms",
  },
  {
    id: "children",
    label: "Children",
    headline: "Discover family heritage through age-appropriate wonder.",
    description:
      "Explore grandparents\u2019 illustrated stories, play gentle learning games, and connect across generations inside guardian-controlled family boundaries.",
    highlights: ["Illustrated StoryWorld storybooks", "Family trivia & storytelling games", "Guardian-managed permissions"],
    accentNote: "Age-appropriate scope under guardian control",
  },
];

export const TRUST_PRINCIPLES = [
  {
    title: "Scam awareness, honestly explained",
    description:
      "Highlights common risk signals and suggests independent verification steps without claiming definitive fraud verdicts or asking for OTPs or passwords.",
  },
  {
    title: "Transparent microphone status",
    description:
      "Voice sessions begin only when you ask. A visible indicator stays active while capturing, and Setu never listens secretly or after a browser tab closes.",
  },
  {
    title: "User-controlled permissions",
    description:
      "Family records are designed as private by default with explicit recipient selection, consent records, and straightforward revocation paths.",
  },
  {
    title: "Appropriate child permissions",
    description:
      "Child-facing activities and story libraries are designed to stay age-appropriate and managed by guardians within approved family scope.",
  },
  {
    title: "Privacy-conscious family sharing",
    description:
      "Original recordings, sensitive documents, and translated memories remain scoped to authorized members rather than broadcast across the whole family.",
  },
  {
    title: "Careful document handling",
    description:
      "Documents are intended for private, permission-checked storage and plain-language summaries — never framed as medical, legal, or financial advice.",
  },
] as const;
