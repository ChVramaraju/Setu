"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, Gamepad2, RotateCcw, Sparkles, Trophy } from "lucide-react";
import { usePortalContext } from "@/components/portal/PortalContext";
import { remoteListFunActivities } from "@/services/portal-sync";

type QuizLang = "en" | "hi" | "te";
type FunTab = "quiz" | "guess" | "prompts";

const QUIZ_ITEMS = [
  {
    q: {
      en: "What should you do if a caller claims 'digital arrest' and asks for money?",
      hi: "यदि कोई कॉलर 'डिजिटल अरेस्ट' कहकर पैसे माँगे तो क्या करना चाहिए?",
      te: "ఎవరైనా 'డిజిటల్ అరెస్ట్' అని చెప్పి డబ్బులు అడిగితే ఏమి చేయాలి?",
    },
    options: {
      en: ["Hang up and verify via official helpline", "Transfer a small deposit first", "Share your OTP to prove innocence"],
      hi: ["कॉल काटें और आधिकारिक हेल्पलाइन से जाँच करें", "पहले थोड़ी राशि भेजें", "अपना OTP साझा करें"],
      te: ["కాల్ కట్ చేసి అధికారిక హెల్ప్‌లైన్ ద్వారా నిర్ధారించండి", "ముందు చిన్న మొత్తం పంపండి", "OTP పంచుకోండి"],
    },
    correct: 0,
  },
  {
    q: {
      en: "Which family ritual often starts Sankranti mornings across South India?",
      hi: "दक्षिण भारत में संक्रांति की सुबह अक्सर किस परंपरा से शुरू होती है?",
      te: "దక్షిణ భారతదేశంలో సంక్రాంతి ఉదయం సాధారణంగా ఏ సంప్రదాయంతో ప్రారంభమవుతుంది?",
    },
    options: {
      en: ["Drawing colourful muggu / kolam patterns", "Sending bank PINs", "Skipping family lunch"],
      hi: ["रंगीन मुग्गु / कोलम बनाना", "बैंक पिन भेजना", "पारिवारिक भोजन छोड़ना"],
      te: ["రంగురంగుల ముగ్గులు వేయడం", "బ్యాంక్ పిన్ పంపడం", "కుటుంబ భోజనం మానేయడం"],
    },
    correct: 0,
  },
  {
    q: {
      en: "Which habit helps keep elders connected during busy weekdays?",
      hi: "व्यस्त सप्ताह के दौरान बुजुर्गों से जुड़े रहने में कौन सी आदत मदद करती है?",
      te: "బిజీగా ఉండే వారాల్లో పెద్దలతో కనెక్ట్ అవ్వడానికి ఏ అలవాటు సహాయపడుతుంది?",
    },
    options: {
      en: ["Sending a short voice note in their preferred language", "Only texting long English essays", "Turning off reminders completely"],
      hi: ["उनकी पसंदीदा भाषा में छोटा वॉइस नोट भेजना", "केवल लंबे अंग्रेजी संदेश भेजना", "रिमाइंडर पूरी तरह बंद करना"],
      te: ["వారికి ఇష్టమైన భాషలో చిన్న వాయిస్ నోట్ పంపడం", "పొడవైన ఇంగ్లీష్ మెసేజ్‌లు మాత్రమే పంపడం", "రిమైండర్లు పూర్తిగా ఆపేయడం"],
    },
    correct: 0,
  },
];

const GUESS_WHO_CLUES = [
  { clue: "Wakes up earliest for filter coffee and loves humming old radio songs on the veranda.", answer: "Ask who in your family matches this — grandparents often smile first!" },
  { clue: "Remembers everyone's birthday without checking a phone calendar.", answer: "Give a warm shout-out to your family's memory keeper on the next call!" },
  { clue: "Makes a special dish that nobody else can recreate with the exact same taste.", answer: "Tip: Record the recipe inside Memories so the next generation learns the secret!" },
];

const STORY_PROMPTS = [
  "What was the first home your family lived in, and what did the kitchen smell like?",
  "Which festival memory from childhood still makes you laugh out loud?",
  "Who taught you your favourite recipe, and what small trick made it special?",
  "What song or lullaby used to play during evening power cuts?",
];

export function FunWorkspace() {
  const { demoMode, basePath } = usePortalContext();
  const [tab, setTab] = useState<FunTab>("quiz");
  const [lang, setLang] = useState<QuizLang>("en");
  const [qIdx, setQIdx] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [completed, setCompleted] = useState(false);

  const [guessIdx, setGuessIdx] = useState(0);
  const [revealClue, setRevealClue] = useState(false);
  const [promptIdx, setPromptIdx] = useState(0);
  const [extraPrompts, setExtraPrompts] = useState<string[]>([]);
  const [apiLoaded, setApiLoaded] = useState(false);

  useEffect(() => {
    if (demoMode) return;
    let cancelled = false;
    void remoteListFunActivities().then((res) => {
      if (cancelled || !res.ok || !res.data) return;
      const promptsRaw = res.data.storyPrompts;
      if (Array.isArray(promptsRaw)) {
        setExtraPrompts(
          promptsRaw
            .map((p) => (typeof p === "string" ? p : ""))
            .filter((p) => p.length > 0 && !STORY_PROMPTS.includes(p)),
        );
      }
      setApiLoaded(true);
    });
    return () => {
      cancelled = true;
    };
  }, [demoMode]);

  const allPrompts = extraPrompts.length > 0 ? [...STORY_PROMPTS, ...extraPrompts] : STORY_PROMPTS;
  const current = QUIZ_ITEMS[qIdx];

  const handlePick = (idx: number) => {
    if (picked !== null) return;
    setPicked(idx);
    if (idx === current.correct) setScore((s) => s + 1);
  };

  const handleNext = () => {
    if (qIdx + 1 >= QUIZ_ITEMS.length) {
      setCompleted(true);
    } else {
      setQIdx((i) => i + 1);
      setPicked(null);
    }
  };

  const handleReplay = () => {
    setQIdx(0);
    setPicked(null);
    setScore(0);
    setCompleted(false);
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Link href={basePath} className="inline-flex items-center gap-1.5 text-xs text-[#F4D69A] hover:underline">
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
        Back to Home
      </Link>

      <div className="portal-on-dark-scrim relative overflow-hidden rounded-3xl border border-[#D6A45F]/24 bg-[#081522] p-6 sm:p-7">
        <Image
          src="/images/features/family-fun.jpg"
          alt=""
          fill
          sizes="(max-width: 1024px) 100vw, 900px"
          className="object-cover object-[50%_26%] opacity-38"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#081522]/96 via-[#081522]/82 to-[#081522]/40"
        />
        <div className="relative z-10 max-w-xl">
          <p className="inline-flex items-center gap-1.5 text-[0.68rem] font-medium tracking-[0.16em] text-[#F4D69A] uppercase">
            <Gamepad2 className="h-3.5 w-3.5" aria-hidden="true" />
            Family Fun
          </p>
          <h1 className="mt-1 font-[family-name:var(--font-display)] text-[clamp(2rem,3.4vw,2.8rem)] font-medium text-[#F3E7D4]">
            Play &amp; reminisce together
          </h1>
          <p className="mt-1.5 text-sm text-[#F3E7D4]/80">
            Warm multilingual quizzes, Guess Who cards, and storytelling prompts for grandparents,
            parents, and children.
          </p>
        </div>
      </div>

      {/* Accessible Single-Row Tablist */}
      <div role="tablist" aria-label="Family Fun activities" className="flex gap-2 border-b border-[#D6A45F]/20 pb-px">
        {[
          { key: "quiz", label: "Multilingual Quiz" },
          { key: "guess", label: "Guess Who" },
          { key: "prompts", label: "Story Prompts" },
        ].map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={tab === t.key}
            onClick={() => setTab(t.key as FunTab)}
            className="px-4 py-2.5 text-sm font-medium text-[#F3E7D4]/80 transition hover:text-[#FFF6DB]"
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "quiz" && (
        <section className="portal-surface-elevated rounded-3xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs font-medium text-[#F4D69A]">
              {completed
                ? "Round complete!"
                : `Question ${qIdx + 1} of ${QUIZ_ITEMS.length} · Score ${score}`}
            </p>
            <div className="flex gap-1.5">
              {(["en", "hi", "te"] as const).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setLang(code)}
                  className={`rounded-full border px-3 py-1 text-xs uppercase ${
                    lang === code
                      ? "border-[#F4D69A] bg-[#D6A45F]/22 text-[#FFF6DB]"
                      : "border-[#D6A45F]/24 text-[#F3E7D4]/70"
                  }`}
                >
                  {code === "en" ? "EN" : code === "hi" ? "हिन्दी" : "తెలుగు"}
                </button>
              ))}
            </div>
          </div>

          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#081522]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#D6A45F] to-[#F4D69A] transition-all duration-300"
              style={{
                width: `${completed ? 100 : Math.round(((qIdx + (picked !== null ? 1 : 0)) / QUIZ_ITEMS.length) * 100)}%`,
              }}
            />
          </div>

          {completed ? (
            <div className="py-6 text-center space-y-4">
              <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-[#F4D69A]/50 bg-[#D6A45F]/18 text-[#F4D69A]">
                <Trophy className="h-7 w-7" aria-hidden="true" />
              </span>
              <h2 className="font-[family-name:var(--font-display)] text-3xl text-[#F3E7D4]">
                You scored {score} / {QUIZ_ITEMS.length}
              </h2>
              <p className="text-sm text-[#F3E7D4]/70">
                Try switching language to हिन्दी or తెలుగు and playing a round with family tonight!
              </p>
              <button type="button" onClick={handleReplay} className="landing-cta-gold min-h-11 px-6 text-xs">
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                Play again
              </button>
            </div>
          ) : (
            <>
              <p className="text-lg font-medium text-[#F3E7D4]">{current.q[lang]}</p>
              <div className="space-y-3">
                {current.options[lang].map((opt, idx) => {
                  const isPicked = picked === idx;
                  const isCorrect = idx === current.correct;
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => handlePick(idx)}
                      className={`flex min-h-12 w-full items-center justify-between rounded-2xl border px-4 py-3 text-left text-sm transition ${
                        picked === null
                          ? "border-[#D6A45F]/24 bg-[#081522]/60 text-[#F3E7D4] hover:border-[#F4D69A]"
                          : isCorrect
                            ? "border-[#F4D69A] bg-[#D6A45F]/20 text-[#FFF6DB]"
                            : isPicked
                              ? "border-[#C87958] bg-[#C87958]/18 text-[#F3E7D4]"
                              : "border-[#D6A45F]/14 bg-[#081522]/40 text-[#F3E7D4]/55"
                      }`}
                    >
                      <span>{opt}</span>
                      {picked !== null && isCorrect && (
                        <span className="text-xs font-medium text-[#F4D69A]">Best choice</span>
                      )}
                    </button>
                  );
                })}
              </div>
              {picked !== null && (
                <button type="button" onClick={handleNext} className="landing-cta-gold min-h-10 px-5 text-xs">
                  {qIdx + 1 >= QUIZ_ITEMS.length ? "See results" : "Next question"}
                </button>
              )}
            </>
          )}
        </section>
      )}

      {tab === "guess" && (
        <section className="portal-surface-elevated rounded-3xl p-6 space-y-5">
          <p className="text-xs font-medium text-[#F4D69A]">
            Family Clue {guessIdx + 1} of {GUESS_WHO_CLUES.length}
          </p>
          <p className="font-[family-name:var(--font-display)] text-2xl italic leading-snug text-[#F3E7D4]">
            &ldquo;{GUESS_WHO_CLUES[guessIdx].clue}&rdquo;
          </p>
          {revealClue && (
            <p className="rounded-xl border border-[#D6A45F]/28 bg-[#081522]/60 px-4 py-3 text-sm text-[#F4D69A]">
              {GUESS_WHO_CLUES[guessIdx].answer}
            </p>
          )}
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => setRevealClue((v) => !v)}
              className="landing-cta-gold min-h-10 px-5 text-xs"
            >
              {revealClue ? "Hide prompt tip" : "Reveal tip"}
            </button>
            <button
              type="button"
              onClick={() => {
                setRevealClue(false);
                setGuessIdx((i) => (i + 1) % GUESS_WHO_CLUES.length);
              }}
              className="landing-cta-outline min-h-10 px-5 text-xs"
            >
              Next card
            </button>
          </div>
        </section>
      )}

      {tab === "prompts" && (
        <section className="portal-surface-elevated rounded-3xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-2 text-xs font-medium text-[#F4D69A]">
            <span className="inline-flex items-center gap-2">
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              Storytelling prompt for tonight&apos;s call
            </span>
            {apiLoaded && (
              <span className="rounded-full border border-[#D6A45F]/24 bg-[#081522]/60 px-2 py-0.5 text-[0.65rem] text-[#F4D69A]/82">
                Synced library
              </span>
            )}
          </div>
          <p className="font-[family-name:var(--font-display)] text-2xl italic leading-snug text-[#F3E7D4]">
            &ldquo;{allPrompts[promptIdx % allPrompts.length]}&rdquo;
          </p>
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => setPromptIdx((i) => (i + 1) % allPrompts.length)}
              className="landing-cta-gold min-h-10 px-5 text-xs"
            >
              Shuffle prompt
            </button>
            <Link href={`${basePath}/storyworld`} className="landing-cta-outline min-h-10 px-5 text-xs">
              Record answer in StoryWorld
            </Link>
          </div>
        </section>
      )}
    </div>
  );
}
