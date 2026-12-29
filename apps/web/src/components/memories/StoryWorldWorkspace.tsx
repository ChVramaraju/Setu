"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Mic,
  Pause,
  Play,
  RefreshCw,
  Sparkles,
  Square,
  Subtitles,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
} from "lucide-react";
import type { SupportedLocale } from "@setu/shared-types";
import { getLocaleOption, SETU_LOCALES } from "@/lib/portal/languages";
import { pickBestFemaleSpeechVoice } from "@/lib/assistant/voice-session";
import type { StoryProject } from "@/lib/portal/types";
import {
  mapStory,
  mapStoryScenes,
  mapStoryStep,
  mapStorySteps,
  remoteGetStoryNarrationAudio,
  remoteListStories,
  remoteProcessStory,
  remoteRetryStoryStep,
} from "@/services/portal-sync";
import { usePortalContext } from "@/components/portal/PortalContext";
import { usePortalStore } from "@/stores/portal-store";

export function StoryWorldWorkspace() {
  const { basePath, demoMode, showToast } = usePortalContext();
  const family = usePortalStore((s) => s.family);
  const remoteSyncActive = usePortalStore((s) => s.remoteSyncActive);
  const stories = usePortalStore((s) => s.stories);
  const settings = usePortalStore((s) => s.settings);
  const addStoryProject = usePortalStore((s) => s.addStoryProject);
  const createStoryProjectRemote = usePortalStore((s) => s.createStoryProjectRemote);
  const reconcileStory = usePortalStore((s) => s.reconcileStory);
  const updateStoryProcessingStep = usePortalStore((s) => s.updateStoryProcessingStep);
  const approveStoryboard = usePortalStore((s) => s.approveStoryboard);
  const deleteStoryProject = usePortalStore((s) => s.deleteStoryProject);

  const [title, setTitle] = useState("");
  const [narratorName, setNarratorName] = useState("");
  const [language, setLanguage] = useState<SupportedLocale>("te-IN");
  const [originalTranscript, setOriginalTranscript] = useState("");
  const [englishTranslation, setEnglishTranslation] = useState("");
  const [consentRecorded, setConsentRecorded] = useState(false);
  const [visibility, setVisibility] = useState<"family" | "private">("family");
  const [audioDataUrl, setAudioDataUrl] = useState<string | undefined>();
  const [isRecording, setIsRecording] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [activeStory, setActiveStory] = useState<StoryProject | null>(null);
  const [sceneIndex, setSceneIndex] = useState(0);
  const [showSubtitles, setShowSubtitles] = useState(true);
  const [captionLang, setCaptionLang] = useState<"translated" | "original">("translated");
  const [autoPlay, setAutoPlay] = useState(false);
  const [narrateSpeech, setNarrateSpeech] = useState(false);
  const [narrationUrl, setNarrationUrl] = useState<string | null>(null);
  const [narrationState, setNarrationState] = useState<
    "idle" | "loading" | "playing" | "paused" | "error" | "missing"
  >("idle");
  const [narrationError, setNarrationError] = useState<string | null>(null);
  const [narrationProvider, setNarrationProvider] = useState<string | null>(null);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [retryingKey, setRetryingKey] = useState<string | null>(null);
  const [creatingStory, setCreatingStory] = useState(false);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const narrationAudioRef = useRef<HTMLAudioElement | null>(null);
  const narrationRetriedOnceRef = useRef(false);
  const pendingAutoPlayAudioRef = useRef(false);

  const storyHasPersistedNarration = (st: StoryProject | null) =>
    Boolean(st?.scenes.some((sc) => Boolean(sc.narrationAudioKey)));

  const stopAllAudio = () => {
    pendingAutoPlayAudioRef.current = false;
    if (narrationAudioRef.current) {
      narrationAudioRef.current.pause();
      narrationAudioRef.current.currentTime = 0;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setNarrateSpeech(false);
    setNarrationState((prev) => (prev === "playing" || prev === "paused" ? "idle" : prev));
  };

  const fetchNarrationAudio = async (storyId: string, autoStart = false): Promise<boolean> => {
    setNarrationState("loading");
    setNarrationError(null);
    pendingAutoPlayAudioRef.current = autoStart;
    const res = await remoteGetStoryNarrationAudio(storyId);
    if (!res.ok || !res.data?.signedUrl) {
      pendingAutoPlayAudioRef.current = false;
      if (res.error?.status === 404 || res.error?.code === "NARRATION_NOT_FOUND") {
        setNarrationUrl(null);
        setNarrationState("missing");
        setNarrationError(null);
        return false;
      }
      setNarrationUrl(null);
      setNarrationState("error");
      setNarrationError(res.error?.message || "Could not load generated narration audio.");
      return false;
    }
    setNarrationProvider(res.data.provider || "bulbul:v4-flash");
    setNarrationUrl(res.data.signedUrl);
    if (autoStart && narrationAudioRef.current) {
      narrationAudioRef.current.src = res.data.signedUrl;
      narrationAudioRef.current.load();
      try {
        await narrationAudioRef.current.play();
        setNarrationState("playing");
        pendingAutoPlayAudioRef.current = false;
      } catch {
        setNarrationState("paused");
      }
    } else if (!autoStart) {
      setNarrationState("paused");
    }
    return true;
  };

  const handlePlayNarration = async () => {
    if (!activeStory) return;
    if (demoMode || !remoteSyncActive || !storyHasPersistedNarration(activeStory)) {
      setNarrationState("missing");
      return;
    }
    if (narrationUrl && narrationAudioRef.current) {
      try {
        await narrationAudioRef.current.play();
        setNarrationState("playing");
      } catch {
        narrationRetriedOnceRef.current = false;
        await fetchNarrationAudio(activeStory.id, true);
      }
      return;
    }
    narrationRetriedOnceRef.current = false;
    await fetchNarrationAudio(activeStory.id, true);
  };

  const handlePauseNarration = () => {
    pendingAutoPlayAudioRef.current = false;
    narrationAudioRef.current?.pause();
    setNarrationState("paused");
  };

  const handleStopNarration = () => {
    pendingAutoPlayAudioRef.current = false;
    if (narrationAudioRef.current) {
      narrationAudioRef.current.pause();
      narrationAudioRef.current.currentTime = 0;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setNarrateSpeech(false);
    setNarrationState(narrationUrl ? "paused" : storyHasPersistedNarration(activeStory) ? "idle" : "missing");
  };

  const closeViewer = () => {
    setAutoPlay(false);
    stopAllAudio();
    setNarrationUrl(null);
    setNarrationError(null);
    setNarrationProvider(null);
    narrationRetriedOnceRef.current = false;
    setActiveStory(null);
  };

  useEffect(() => {
    if (!activeStory) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setAutoPlay(false);
        pendingAutoPlayAudioRef.current = false;
        if (narrationAudioRef.current) {
          narrationAudioRef.current.pause();
          narrationAudioRef.current.currentTime = 0;
        }
        if (typeof window !== "undefined" && "speechSynthesis" in window) {
          window.speechSynthesis.cancel();
        }
        setNarrateSpeech(false);
        setNarrationUrl(null);
        setNarrationError(null);
        setNarrationProvider(null);
        narrationRetriedOnceRef.current = false;
        setActiveStory(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeStory]);

  useEffect(() => {
    if (!activeStory || !autoPlay) return;
    const total = activeStory.scenes.length;
    if (total <= 1) return;
    const timer = window.setInterval(() => {
      setSceneIndex((idx) => (idx + 1) % total);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [activeStory, autoPlay]);

  useEffect(() => {
    // Only use browser SpeechSynthesis when no real persisted Bulbul narration exists.
    if (!activeStory || !narrateSpeech || typeof window === "undefined") return;
    if (!demoMode && remoteSyncActive && storyHasPersistedNarration(activeStory)) return;
    const sc = activeStory.scenes[sceneIndex];
    if (!sc || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const targetLang = captionLang === "original" ? activeStory.originalLanguage : "en-IN";
    const utter = new SpeechSynthesisUtterance(
      captionLang === "original" && sceneIndex === 0 ? activeStory.originalTranscript : sc.caption,
    );
    utter.lang = targetLang;
    const femaleVoice = pickBestFemaleSpeechVoice(targetLang);
    if (femaleVoice) utter.voice = femaleVoice;
    utter.rate = 0.94;
    utter.pitch = femaleVoice ? 1.0 : 1.08;
    window.speechSynthesis.speak(utter);
    return () => window.speechSynthesis.cancel();
  }, [activeStory, sceneIndex, narrateSpeech, captionLang, demoMode, remoteSyncActive]);

  const handleProcessStory = async (st: StoryProject) => {
    if (demoMode || !remoteSyncActive || !family?.id) {
      showToast("Draft motion-illustrated scenes are ready in Demo/local mode.", "info");
      return;
    }
    setProcessingId(st.id);
    const res = await remoteProcessStory(family.id, st.id);
    if (!res.ok || !res.data) {
      setProcessingId(null);
      showToast(res.error?.message || "Could not process story pipeline.", "caution");
      return;
    }

    const mappedScenes = mapStoryScenes(res.data.scenes);
    const mappedSteps = mapStorySteps(res.data.steps);
    const inlineTranslation =
      typeof res.data.english_translation === "string"
        ? res.data.english_translation.trim()
        : typeof res.data.englishTranslation === "string"
          ? res.data.englishTranslation.trim()
          : "";

    // Immediately hydrate scenes, pipeline steps, and inline translation (if returned).
    reconcileStory(st.id, {
      scenes: mappedScenes.length > 0 ? mappedScenes : st.scenes,
      processingStages: mappedSteps.length > 0 ? mappedSteps : st.processingStages,
      ...(inlineTranslation
        ? {
            englishTranslation: inlineTranslation,
            summary: inlineTranslation.slice(0, 140),
          }
        : {}),
    });

    let translationSyncFailed = false;
    // FastAPI `/process` currently returns `translationUpdated: true` while storing
    // `english_translation` on the parent story row. Re-fetch the authoritative row so
    // the real Mayura translation appears immediately without reload or guessing.
    if (!inlineTranslation && res.data.translationUpdated === true) {
      const storiesRes = await remoteListStories(family.id);
      const rows = storiesRes.ok && Array.isArray(storiesRes.data?.items)
        ? storiesRes.data.items
        : null;
      const serverRow = rows?.find((r) => String(r.id ?? "") === st.id);
      if (serverRow) {
        const refreshed = mapStory(serverRow);
        reconcileStory(st.id, {
          originalTranscript: refreshed.originalTranscript,
          englishTranslation: refreshed.englishTranslation,
          summary: refreshed.summary,
          scenes: refreshed.scenes.length > 0 ? refreshed.scenes : mappedScenes,
          processingStages:
            refreshed.processingStages && refreshed.processingStages.length > 0
              ? refreshed.processingStages
              : mappedSteps,
        });
      } else {
        translationSyncFailed = true;
      }
    }

    setProcessingId(null);
    if (translationSyncFailed) {
      showToast(
        "Storyboard generated, but could not refresh the saved translation yet. Reload or retry sync.",
        "caution",
      );
      return;
    }
    showToast("Motion-illustrated storyboard generated (not generated video).", "success");
  };

  const handleRetryStep = async (storyId: string, stepKey: string) => {
    if (demoMode || !remoteSyncActive) {
      showToast("Retry runs against the live backend once authenticated.", "info");
      return;
    }
    const flightKey = `${storyId}:${stepKey}`;
    setRetryingKey(flightKey);
    const res = await remoteRetryStoryStep(storyId, stepKey);
    setRetryingKey(null);
    if (!res.ok || !res.data) {
      showToast(res.error?.message || "Could not retry step.", "caution");
      return;
    }
    const mappedStep = mapStoryStep(res.data.step);
    if (mappedStep) {
      updateStoryProcessingStep(storyId, mappedStep);
      const storageKey =
        typeof res.data.storageKey === "string" && res.data.storageKey ? res.data.storageKey : null;
      const sceneId = typeof res.data.sceneId === "string" ? res.data.sceneId : null;
      if (stepKey === "narration_generation" && res.data.persisted === true && storageKey) {
        const target = stories.find((item) => item.id === storyId);
        if (target && target.scenes.length > 0) {
          const nextScenes = target.scenes.map((sc, idx) =>
            (sceneId ? sc.id === sceneId : idx === 0)
              ? { ...sc, narrationAudioKey: storageKey }
              : sc,
          );
          reconcileStory(storyId, { scenes: nextScenes });
        }
      }
      showToast(
        `Step "${mappedStep.label}" updated to ${mappedStep.status.replace(/_/g, " ")}.`,
        "success",
      );
      return;
    }
    showToast(
      `Retry accepted for "${stepKey.replace(/_/g, " ")}", but step details were missing. Reload to verify.`,
      "caution",
    );
  };

  const toggleRecording = async () => {
    setError(null);
    if (!consentRecorded) {
      setError("Please confirm narrator recording consent before turning on the microphone.");
      return;
    }
    if (isRecording && recorderRef.current) {
      recorderRef.current.stop();
      setIsRecording(false);
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("Browser audio recording is unavailable here. You can still type the story transcript.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      chunksRef.current = [];
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: "audio/webm" });
        const reader = new FileReader();
        reader.onloadend = () => {
          if (typeof reader.result === "string") setAudioDataUrl(reader.result);
        };
        reader.readAsDataURL(blob);
      };
      recorderRef.current = rec;
      rec.start();
      setIsRecording(true);
    } catch {
      setError("Microphone permission declined.");
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!consentRecorded) {
      setError("Explicit narrator consent is required before saving a StoryWorld project.");
      return;
    }
    if (!title.trim()) {
      setError("Please enter a story title.");
      return;
    }
    if (!originalTranscript.trim()) {
      setError("Please enter the original spoken words or transcript.");
      return;
    }
    const payload = {
      title,
      narratorName: narratorName.trim() || settings.displayName || "Family Elder",
      originalLanguage: language,
      originalAudioUrl: audioDataUrl,
      originalTranscript,
      englishTranslation: englishTranslation.trim(),
      consentRecorded: true,
      visibility,
    };

    if (!demoMode && remoteSyncActive && family?.id) {
      setCreatingStory(true);
      setError(null);
      const res = await createStoryProjectRemote(payload);
      setCreatingStory(false);
      if (!res.ok) {
        setError(res.error || "Could not save draft storybook. Please try again.");
        showToast(res.error || "Could not save draft storybook.", "caution");
        return;
      }
    } else {
      addStoryProject(payload);
    }

    setTitle("");
    setNarratorName("");
    setOriginalTranscript("");
    setEnglishTranslation("");
    setAudioDataUrl(undefined);
    setError(null);
    showToast("Draft storybook created.", "success");
  };

  const currentScene = activeStory?.scenes[sceneIndex] ?? null;

  return (
    <div className="space-y-6">
      <Link href={`${basePath}/memories`} className="inline-flex items-center gap-1.5 text-xs text-[#F4D69A] hover:underline">
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
        Back to Memories
      </Link>

      <div className="portal-on-dark-scrim relative overflow-hidden rounded-3xl border border-[#D6A45F]/24 bg-[#081522] p-6 sm:p-7">
        <Image
          src="/images/features/storyworld.jpg"
          alt=""
          fill
          sizes="(max-width: 1024px) 100vw, 960px"
          className="object-cover object-[50%_26%] opacity-38"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#081522]/96 via-[#081522]/82 to-[#081522]/38"
        />
        <div className="relative z-10 max-w-2xl">
          <p className="inline-flex items-center gap-1.5 text-[0.68rem] font-medium tracking-[0.16em] text-[#F4D69A] uppercase">
            <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
            StoryWorld
          </p>
          <h1 className="mt-1 text-balance font-[family-name:var(--font-display)] text-[clamp(2rem,3.4vw,2.8rem)] font-medium text-[#F3E7D4]">
            From their stories to your family&apos;s legacy
          </h1>
          <p className="mt-1.5 text-sm text-[#F3E7D4]/80">
            Original voice recordings are never silently altered. Review every draft storyboard scene
            before sharing with your family. Live AI illustration generation activates once backend
            media APIs are configured.
          </p>
        </div>
      </div>

      {/* Consent-Gated Recorder & Story Creator */}
      <form noValidate onSubmit={handleSubmit} className="portal-surface-elevated rounded-3xl p-6 space-y-4">
        <h2 className="font-[family-name:var(--font-display)] text-2xl font-medium text-[#F3E7D4]">
          Capture a new story
        </h2>

        <label htmlFor="story-consent" className="flex items-start gap-3 rounded-2xl border border-[#D6A45F]/28 bg-[#081522]/65 p-3.5 text-xs cursor-pointer">
          <input
            id="story-consent"
            name="storyConsent"
            type="checkbox"
            checked={consentRecorded}
            onChange={(e) => setConsentRecorded(e.target.checked)}
            className="mt-0.5 h-4 w-4 accent-[#D6A45F]"
          />
          <span className="leading-relaxed text-[#F3E7D4]/85">
            I confirm the narrator gave explicit permission to record and preserve this story for
            our family space. Original voice stays preserved separately from translations or AI
            visual drafts.
          </span>
        </label>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <input
            id="story-title"
            name="storyTitle"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Story title"
            aria-label="Story title"
            className="portal-input"
            required
          />
          <input
            id="story-narrator"
            name="storyNarrator"
            type="text"
            value={narratorName}
            onChange={(e) => setNarratorName(e.target.value)}
            placeholder="Narrator (e.g., Ammamma)"
            aria-label="Narrator name"
            className="portal-input"
          />
          <select
            id="story-language"
            name="storyLanguage"
            aria-label="Story language"
            value={language}
            onChange={(e) => setLanguage(e.target.value as SupportedLocale)}
            className="portal-input"
          >
            {SETU_LOCALES.map((loc) => (
              <option key={loc.code} value={loc.code} className="bg-[#081522]">
                {loc.nativeLabel}
              </option>
            ))}
          </select>
          <select
            id="story-visibility"
            name="storyVisibility"
            aria-label="Story visibility"
            value={visibility}
            onChange={(e) => setVisibility(e.target.value as "family" | "private")}
            className="portal-input"
          >
            <option value="family" className="bg-[#081522]">Visible to Family</option>
            <option value="private" className="bg-[#081522]">Private draft</option>
          </select>
        </div>

        <textarea
          id="story-transcript"
          name="storyTranscript"
          aria-label="Original spoken words or transcript"
          value={originalTranscript}
          onChange={(e) => setOriginalTranscript(e.target.value)}
          rows={3}
          placeholder="Original spoken words / transcript (kept untouched)..."
          className="portal-input"
          required
        />
        <textarea
          id="story-translation"
          name="storyTranslation"
          aria-label="Optional English translation"
          value={englishTranslation}
          onChange={(e) => setEnglishTranslation(e.target.value)}
          rows={2}
          placeholder="Optional English translation (stored separately)..."
          className="portal-input text-xs"
        />

        {audioDataUrl && <audio controls src={audioDataUrl} className="h-9 w-full max-w-md" />}
        {error && (
          <p role="alert" className="text-xs font-medium text-[#F5B09A]">
            {error}
          </p>
        )}

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => void toggleRecording()}
            className={`inline-flex min-h-10 items-center gap-2 rounded-full border px-4 text-xs font-medium ${
              isRecording
                ? "border-[#C87958] bg-[#C87958]/24 text-[#FFF6DB]"
                : "border-[#D6A45F]/38 bg-[#081522]/75 text-[#F4D69A]"
            }`}
          >
            {isRecording ? <Square className="h-3.5 w-3.5 fill-current" /> : <Mic className="h-3.5 w-3.5" />}
            <span>{isRecording ? "Stop & keep original audio" : "Record narrator voice"}</span>
          </button>
          <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full border border-[#D6A45F]/34 bg-[#081522]/70 px-4 text-xs font-medium text-[#F3E7D4]/85 hover:border-[#F4D69A]">
            <Upload className="h-3.5 w-3.5 text-[#F4D69A]" aria-hidden="true" />
            <span>Upload audio</span>
            <input
              type="file"
              accept="audio/*"
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const reader = new FileReader();
                reader.onloadend = () => {
                  if (typeof reader.result === "string") setAudioDataUrl(reader.result);
                };
                reader.readAsDataURL(file);
              }}
            />
          </label>
          <button
            type="submit"
            disabled={creatingStory}
            className="landing-cta-gold min-h-10 px-5 text-xs disabled:opacity-60"
          >
            {creatingStory ? "Saving draft..." : "Create draft storybook"}
          </button>
        </div>
      </form>

      {/* Saved Story Projects */}
      <section className="space-y-4">
        <h2 className="font-[family-name:var(--font-display)] text-2xl font-medium text-[#F3E7D4]">
          Your Storybooks
        </h2>
        {stories.length === 0 ? (
          <p className="portal-surface rounded-2xl px-6 py-8 text-center text-xs text-[#F3E7D4]/60">
            No StoryWorld projects saved yet. Capture a short memory above to test storyboard review
            and playback.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {stories.map((st) => (
              <article key={st.id} className="portal-surface group overflow-hidden rounded-3xl transition duration-300 hover:-translate-y-0.5 hover:border-[#F4D69A]/45">
                <div className="portal-on-dark-scrim relative h-52 w-full overflow-hidden">
                  <Image
                    src={st.scenes[0]?.imageUrl || "/images/landing/storyworld-grandmother.jpg"}
                    alt={st.title}
                    fill
                    sizes="(max-width: 768px) 100vw, 520px"
                    className="object-cover object-top transition duration-700 ease-out group-hover:scale-[1.05]"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#081522]/92 via-[#081522]/30 to-transparent" />
                  <span className="absolute top-3 left-3 rounded-full border border-[#F4D69A]/40 bg-[#081522]/80 px-2.5 py-0.5 text-[0.65rem] text-[#F4D69A]">
                    {st.storyboardApproved ? "Storyboard approved" : "Needs review"}
                  </span>
                </div>
                <div className="space-y-3 p-5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-[family-name:var(--font-display)] text-2xl font-medium text-[#F3E7D4]">
                        {st.title}
                      </h3>
                      <p className="text-xs text-[#F4D69A]/82">
                        Narrated by {st.narratorName} · {getLocaleOption(st.originalLanguage).nativeLabel}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteStoryProject(st.id)}
                      aria-label={`Delete story "${st.title}"`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#C87958]/32 text-[#C87958] hover:bg-[#C87958]/16"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                  <p className="text-xs leading-relaxed text-[#F3E7D4]/78">{st.originalTranscript}</p>
                  {st.englishTranslation && st.englishTranslation !== st.originalTranscript && (
                    <p className="border-l-2 border-[#D6A45F]/45 pl-3 text-xs italic text-[#F3E7D4]/68">
                      {st.englishTranslation}
                    </p>
                  )}
                  {st.originalAudioUrl && (
                    <audio controls src={st.originalAudioUrl} className="h-9 w-full" />
                  )}

                  {/* 7-Step StoryWorld Processing Status Pipeline */}
                  <details className="rounded-xl border border-[#D6A45F]/16 bg-[#081522]/45 px-3.5 py-2.5 text-xs">
                    <summary className="cursor-pointer font-medium text-[#F4D69A]">
                      View 7-step processing pipeline
                    </summary>
                    <ol className="mt-2.5 space-y-1.5 text-[0.7rem]">
                      {(
                        st.processingStages ?? [
                          { key: "audio_received", label: "Audio received", status: st.originalAudioUrl ? "completed" : "pending" },
                          { key: "speech_transcription", label: "Speech transcription (Saaras)", status: st.originalTranscript ? "completed" : "pending" },
                          { key: "language_translation", label: "Language translation (Mayura)", status: st.englishTranslation ? "completed" : "awaiting_backend" },
                          { key: "story_understanding", label: "Story understanding (Sarvam 105B)", status: "awaiting_backend" },
                          { key: "scene_generation", label: "Scene generation (motion-illustrated)", status: st.scenes.length > 0 ? "completed" : "pending" },
                          { key: "narration_generation", label: "Narration generation (Bulbul)", status: "awaiting_backend" },
                          { key: "final_published", label: "Final story published", status: "awaiting_backend" },
                        ]
                      ).map((step, idx) => {
                        const isRetrying = retryingKey === `${st.id}:${step.key}`;
                        return (
                          <li key={step.key} className="flex items-center justify-between gap-2 text-[#F3E7D4]/78">
                            <span className="flex items-center gap-1.5">
                              {step.status === "completed" ? (
                                <CheckCircle2 className="h-3.5 w-3.5 text-[#F4D69A]" aria-hidden="true" />
                              ) : (
                                <Clock className="h-3.5 w-3.5 text-[#C87958]" aria-hidden="true" />
                              )}
                              {idx + 1}. {step.label}
                            </span>
                            <span className="flex items-center gap-1.5">
                              <span className="text-[0.64rem] uppercase text-[#F3E7D4]/52">
                                {step.status.replace(/_/g, " ")}
                                {step.provider ? ` · ${step.provider}` : ""}
                              </span>
                              {step.status !== "completed" && !demoMode && remoteSyncActive && (
                                <button
                                  type="button"
                                  disabled={isRetrying}
                                  onClick={() => void handleRetryStep(st.id, step.key)}
                                  aria-label={`Retry ${step.label}`}
                                  className="inline-flex h-5 w-5 items-center justify-center rounded-full border border-[#D6A45F]/30 text-[#F4D69A] hover:border-[#F4D69A] disabled:opacity-50"
                                >
                                  <RefreshCw
                                    className={`h-2.5 w-2.5 ${isRetrying ? "animate-spin" : ""}`}
                                    aria-hidden="true"
                                  />
                                </button>
                              )}
                            </span>
                          </li>
                        );
                      })}
                    </ol>
                  </details>

                  <div className="flex flex-wrap gap-2 pt-1">
                    {st.scenes.length > 0 ? (
                      <button
                        type="button"
                        onClick={() => {
                          setActiveStory(st);
                          setSceneIndex(0);
                          setAutoPlay(true);
                          setNarrateSpeech(false);
                          setNarrationError(null);
                          setNarrationProvider(null);
                          narrationRetriedOnceRef.current = false;
                          if (!demoMode && remoteSyncActive && storyHasPersistedNarration(st)) {
                            setNarrationUrl(null);
                            void fetchNarrationAudio(st.id, false);
                          } else {
                            setNarrationUrl(null);
                            setNarrationState("missing");
                          }
                        }}
                        className="landing-cta-gold min-h-9 px-4 text-xs"
                      >
                        <Play className="h-3.5 w-3.5" aria-hidden="true" />
                        Play storybook
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={processingId === st.id}
                        onClick={() => void handleProcessStory(st)}
                        className="landing-cta-gold min-h-9 px-4 text-xs disabled:opacity-50"
                      >
                        <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                        {processingId === st.id ? "Drafting scenes..." : "Generate storyboard"}
                      </button>
                    )}
                    {!st.storyboardApproved && (
                      <button
                        type="button"
                        onClick={() => approveStoryboard(st.id)}
                        className="landing-cta-outline min-h-9 px-4 text-xs"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5 text-[#F4D69A]" aria-hidden="true" />
                        Approve storyboard
                      </button>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Storybook Ken Burns Viewer Modal */}
      {activeStory && currentScene && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Storybook viewer: ${activeStory.title}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#040a12]/88 p-4 backdrop-blur-md"
        >
          <div className="portal-surface-elevated relative w-full max-w-3xl overflow-hidden rounded-3xl">
            <div className="portal-on-dark-scrim relative h-[340px] w-full overflow-hidden sm:h-[400px]">
              <Image
                key={currentScene.id}
                src={currentScene.imageUrl}
                alt={currentScene.title}
                fill
                sizes="800px"
                className="setu-story-ken-burns object-cover object-top"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#081522] via-[#081522]/25 to-transparent" />
              {currentScene.aiLabelled && (
                <span className="absolute top-4 left-4 rounded-full border border-[#F4D69A]/40 bg-[#081522]/82 px-3 py-1 text-[0.65rem] text-[#F4D69A]">
                  Motion-illustrated fallback · Not generated video
                </span>
              )}
              <button
                type="button"
                onClick={closeViewer}
                className="absolute top-4 right-4 rounded-full border border-[#D6A45F]/40 bg-[#081522]/82 px-3 py-1 text-xs text-[#F3E7D4]"
              >
                Close
              </button>
              {showSubtitles && (
                <div className="absolute inset-x-6 bottom-5">
                  <p className="text-[0.68rem] uppercase tracking-[0.14em] text-[#F4D69A]">
                    Scene {sceneIndex + 1} of {activeStory.scenes.length} · {currentScene.title}
                  </p>
                  <p className="mt-1.5 font-[family-name:var(--font-display)] text-xl italic text-[#F3E7D4] sm:text-2xl">
                    {captionLang === "original" && sceneIndex === 0
                      ? activeStory.originalTranscript
                      : currentScene.caption}
                  </p>
                </div>
              )}
            </div>
            {/* Real Persisted Bulbul WAV Narration Controls */}
            <div className="border-t border-[#D6A45F]/16 bg-[#081522]/55 px-6 py-3">
              {!demoMode && remoteSyncActive && storyHasPersistedNarration(activeStory) ? (
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <audio
                    ref={narrationAudioRef}
                    src={narrationUrl ?? undefined}
                    preload="metadata"
                    aria-label="Generated story narration"
                    className="hidden"
                    onPlay={() => setNarrationState("playing")}
                    onPause={() => {
                      setNarrationState((prev) => (prev === "playing" ? "paused" : prev));
                    }}
                    onEnded={() => setNarrationState("paused")}
                    onCanPlay={() => {
                      if (pendingAutoPlayAudioRef.current && narrationAudioRef.current) {
                        pendingAutoPlayAudioRef.current = false;
                        void narrationAudioRef.current.play().catch(() => setNarrationState("paused"));
                      }
                    }}
                    onError={() => {
                      if (!narrationRetriedOnceRef.current && activeStory) {
                        narrationRetriedOnceRef.current = true;
                        void fetchNarrationAudio(activeStory.id, true);
                        return;
                      }
                      pendingAutoPlayAudioRef.current = false;
                      setNarrationState("error");
                      setNarrationError("Narration audio link expired or could not play.");
                    }}
                  />
                  <div className="flex items-center gap-2 text-[#F3E7D4]/85">
                    <Volume2 className="h-3.5 w-3.5 text-[#F4D69A]" aria-hidden="true" />
                    <span data-testid="narration-status">
                      {narrationState === "loading" && "Loading Bulbul narration..."}
                      {narrationState === "playing" &&
                        `Playing narration (${narrationProvider || "bulbul:v4-flash"})`}
                      {narrationState === "paused" &&
                        `Narration ready (${narrationProvider || "bulbul:v4-flash"})`}
                      {narrationState === "idle" &&
                        `Generated narration available (${narrationProvider || "bulbul:v4-flash"})`}
                      {narrationState === "error" && (narrationError || "Narration playback failed.")}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {narrationState === "playing" ? (
                      <button
                        type="button"
                        onClick={handlePauseNarration}
                        className="inline-flex min-h-8 items-center gap-1 rounded-full border border-[#F4D69A]/50 bg-[#D6A45F]/18 px-3 text-[0.7rem] text-[#F4D69A]"
                      >
                        <Pause className="h-3 w-3" aria-hidden="true" />
                        Pause narration
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={narrationState === "loading"}
                        onClick={() => void handlePlayNarration()}
                        className="inline-flex min-h-8 items-center gap-1 rounded-full border border-[#F4D69A]/50 bg-[#D6A45F]/18 px-3 text-[0.7rem] text-[#F4D69A] disabled:opacity-50"
                      >
                        <Play className="h-3 w-3" aria-hidden="true" />
                        {narrationState === "loading"
                          ? "Loading..."
                          : narrationUrl && narrationState === "paused"
                            ? "Resume narration"
                            : "Play narration"}
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={narrationState === "loading" || (!narrationUrl && narrationState !== "playing")}
                      onClick={handleStopNarration}
                      className="inline-flex min-h-8 items-center gap-1 rounded-full border border-[#D6A45F]/28 px-3 text-[0.7rem] text-[#F3E7D4]/80 hover:border-[#F4D69A] disabled:opacity-40"
                    >
                      <Square className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
                      Stop
                    </button>
                    {narrationState === "error" && activeStory && (
                      <button
                        type="button"
                        onClick={() => {
                          narrationRetriedOnceRef.current = false;
                          void fetchNarrationAudio(activeStory.id, true);
                        }}
                        className="inline-flex min-h-8 items-center gap-1 rounded-full border border-[#C87958]/45 px-3 text-[0.7rem] text-[#F5B09A]"
                      >
                        <RefreshCw className="h-3 w-3" aria-hidden="true" />
                        Retry audio
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <p data-testid="narration-status" className="flex items-center gap-1.5 text-[0.7rem] text-[#F3E7D4]/62">
                  <VolumeX className="h-3.5 w-3.5 text-[#C87958]" aria-hidden="true" />
                  No generated Bulbul narration saved yet — motion-illustrated fallback active.
                  {!demoMode && remoteSyncActive && " Use Retry Narration generation (Bulbul) to generate audio."}
                </p>
              )}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 px-6 py-4">
              <button
                type="button"
                disabled={sceneIndex === 0}
                onClick={() => setSceneIndex((i) => Math.max(0, i - 1))}
                className="landing-cta-outline min-h-9 px-3 text-xs disabled:opacity-35"
              >
                <ChevronLeft className="h-4 w-4" />
                Prev
              </button>
              <div className="flex flex-wrap items-center justify-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setAutoPlay((v) => !v)}
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[0.7rem] ${
                    autoPlay
                      ? "border-[#F4D69A]/50 bg-[#D6A45F]/18 text-[#F4D69A]"
                      : "border-[#D6A45F]/24 text-[#F3E7D4]/65"
                  }`}
                >
                  {autoPlay ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                  {autoPlay ? "Pause" : "Auto-play"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!demoMode && remoteSyncActive && storyHasPersistedNarration(activeStory)) {
                      if (narrationState === "playing") {
                        handlePauseNarration();
                      } else {
                        void handlePlayNarration();
                      }
                      return;
                    }
                    setNarrateSpeech((v) => !v);
                  }}
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[0.7rem] ${
                    narrateSpeech || narrationState === "playing"
                      ? "border-[#F4D69A]/50 bg-[#D6A45F]/18 text-[#F4D69A]"
                      : "border-[#D6A45F]/24 text-[#F3E7D4]/65"
                  }`}
                >
                  {narrateSpeech || narrationState === "playing" ? (
                    <Volume2 className="h-3 w-3" />
                  ) : (
                    <VolumeX className="h-3 w-3" />
                  )}
                  {!demoMode && remoteSyncActive && storyHasPersistedNarration(activeStory)
                    ? "Read aloud (Bulbul)"
                    : "Read aloud (browser)"}
                </button>
                <button
                  type="button"
                  onClick={() => setShowSubtitles((v) => !v)}
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[0.7rem] ${
                    showSubtitles
                      ? "border-[#F4D69A]/50 bg-[#D6A45F]/18 text-[#F4D69A]"
                      : "border-[#D6A45F]/24 text-[#F3E7D4]/65"
                  }`}
                >
                  <Subtitles className="h-3.5 w-3.5" aria-hidden="true" />
                  Subtitles {showSubtitles ? "On" : "Off"}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setCaptionLang((l) => (l === "translated" ? "original" : "translated"))
                  }
                  className="rounded-full border border-[#D6A45F]/28 px-2.5 py-1 text-[0.7rem] text-[#F3E7D4]/80 hover:border-[#F4D69A]"
                >
                  {captionLang === "translated" ? "Translated" : "Original"}
                </button>
              </div>
              <button
                type="button"
                disabled={sceneIndex >= activeStory.scenes.length - 1}
                onClick={() =>
                  setSceneIndex((i) => Math.min(activeStory.scenes.length - 1, i + 1))
                }
                className="landing-cta-gold min-h-9 px-3 text-xs disabled:opacity-35"
              >
                Next
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
