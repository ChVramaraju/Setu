"use client";

import { useMemo, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  Mic,
  Pencil,
  Plus,
  Search,
  Square,
  Star,
  Trash2,
} from "lucide-react";
import type { SupportedLocale } from "@setu/shared-types";
import { getLocaleOption, SETU_LOCALES } from "@/lib/portal/languages";
import type { MemoryCategory } from "@/lib/portal/types";
import { usePortalContext } from "@/components/portal/PortalContext";
import { remoteGetMemoryAudioUrl } from "@/services/portal-sync";
import { usePortalStore } from "@/stores/portal-store";

const CATEGORIES: Array<{ value: MemoryCategory | "all"; label: string }> = [
  { value: "all", label: "All" },
  { value: "story", label: "Stories" },
  { value: "voice-note", label: "Voice notes" },
  { value: "photo", label: "Photos" },
  { value: "recipe", label: "Recipes" },
  { value: "tradition", label: "Traditions" },
  { value: "milestone", label: "Milestones" },
];

export function MemoriesWorkspace() {
  const { demoMode, basePath, showToast } = usePortalContext();
  const memories = usePortalStore((s) => s.memories);
  const remoteSyncActive = usePortalStore((s) => s.remoteSyncActive);
  const settings = usePortalStore((s) => s.settings);
  const addMemory = usePortalStore((s) => s.addMemory);
  const updateMemory = usePortalStore((s) => s.updateMemory);
  const toggleMemoryFavorite = usePortalStore((s) => s.toggleMemoryFavorite);
  const deleteMemory = usePortalStore((s) => s.deleteMemory);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editTranslation, setEditTranslation] = useState("");
  const [editVisibility, setEditVisibility] = useState<"family" | "private">("family");

  const [query, setQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<MemoryCategory | "all">("all");
  const [personFilter, setPersonFilter] = useState("all");
  const [langFilter, setLangFilter] = useState("all");
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [showComposer, setShowComposer] = useState(false);

  // Composer state
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<MemoryCategory>("story");
  const [creatorName, setCreatorName] = useState("");
  const [language, setLanguage] = useState<SupportedLocale>(settings.preferredLanguage);
  const [originalText, setOriginalText] = useState("");
  const [translatedText, setTranslatedText] = useState("");
  const [tagsText, setTagsText] = useState("");
  const [visibility, setVisibility] = useState<"family" | "private">("family");
  const [audioDataUrl, setAudioDataUrl] = useState<string | undefined>();
  const [audioBlob, setAudioBlob] = useState<Blob | undefined>();
  const [signedAudioUrls, setSignedAudioUrls] = useState<Record<string, string>>({});
  const [loadingAudioId, setLoadingAudioId] = useState<string | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [recError, setRecError] = useState<string | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const people = useMemo(
    () => Array.from(new Set(memories.map((m) => m.creatorName))),
    [memories],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return memories.filter((m) => {
      if (categoryFilter !== "all" && m.category !== categoryFilter) return false;
      if (personFilter !== "all" && m.creatorName !== personFilter) return false;
      if (langFilter !== "all" && m.originalLanguage !== langFilter) return false;
      if (favoritesOnly && !m.favorite) return false;
      if (!q) return true;
      return (
        m.title.toLowerCase().includes(q) ||
        m.originalText.toLowerCase().includes(q) ||
        m.creatorName.toLowerCase().includes(q) ||
        m.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [memories, categoryFilter, personFilter, langFilter, favoritesOnly, query]);

  const handleToggleRecord = async () => {
    setRecError(null);
    if (isRecording && recorderRef.current) {
      recorderRef.current.stop();
      setIsRecording(false);
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setRecError("Audio recording is unavailable in this browser.");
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
        setAudioBlob(blob);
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
      setRecError("Microphone permission declined.");
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !originalText.trim()) return;
    addMemory({
      title,
      category,
      creatorName: creatorName.trim() || settings.displayName || "You",
      originalLanguage: language,
      originalText,
      translatedText: translatedText || undefined,
      audioDataUrl,
      audioBlob,
      visibility,
      tags: tagsText
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean),
    });
    setTitle("");
    setOriginalText("");
    setTranslatedText("");
    setTagsText("");
    setAudioDataUrl(undefined);
    setAudioBlob(undefined);
    setShowComposer(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[0.68rem] font-medium tracking-[0.16em] text-[#F4D69A] uppercase">
            Family Memory Vault
          </p>
          <h1 className="mt-1 font-[family-name:var(--font-display)] text-[clamp(2rem,3.4vw,2.8rem)] font-medium text-[#F3E7D4]">
            Memories &amp; Traditions
          </h1>
          <p className="mt-1.5 max-w-xl text-sm text-[#F3E7D4]/70">
            Original voices and stories stay preserved exactly as told — kept separate from
            optional translations and summaries.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowComposer((v) => !v)}
          className="landing-cta-gold min-h-10 px-5 text-xs"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Save a memory</span>
        </button>
      </div>

      {/* StoryWorld Entry Banner */}
      <Link
        href={`${basePath}/storyworld`}
        className="portal-on-dark-scrim portal-surface-elevated group relative flex min-h-[168px] items-center justify-between overflow-hidden rounded-3xl border border-[#D6A45F]/28 bg-[#081522] p-6 transition duration-500 hover:-translate-y-0.5 hover:border-[#F4D69A]/60"
      >
        <Image
          src="/images/landing/storyworld-grandmother.jpg"
          alt=""
          fill
          sizes="100vw"
          className="object-cover object-top opacity-42 transition duration-500 group-hover:scale-[1.02]"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#081522]/94 via-[#081522]/78 to-[#081522]/45"
        />
        <div className="relative z-10 max-w-lg">
          <span className="inline-flex items-center gap-1.5 text-[0.68rem] font-medium tracking-[0.15em] text-[#F4D69A] uppercase">
            <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
            StoryWorld
          </span>
          <h2 className="mt-1 font-[family-name:var(--font-display)] text-2xl font-medium text-[#F3E7D4] sm:text-3xl">
            Turn an elder&apos;s story into a preserved storybook
          </h2>
          <p className="mt-1.5 text-xs text-[#F3E7D4]/75">
            Consent-gated recording, original voice retention, bilingual transcript, and storyboard review.
          </p>
        </div>
        <span className="relative z-10 hidden h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#F4D69A] to-[#D6A45F] text-[#081522] sm:inline-flex">
          <ArrowRight className="h-5 w-5" aria-hidden="true" />
        </span>
      </Link>

      {/* Collapsible Composer */}
      {showComposer && (
        <form onSubmit={handleSave} className="portal-surface rounded-3xl p-5 space-y-4">
          <h2 className="text-sm font-semibold text-[#F4D69A]">Add to your Memory Vault</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Memory title"
              className="portal-input"
              required
            />
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as MemoryCategory)}
              className="portal-input"
            >
              {CATEGORIES.filter((c) => c.value !== "all").map((c) => (
                <option key={c.value} value={c.value} className="bg-[#081522]">{c.label}</option>
              ))}
            </select>
            <input
              type="text"
              value={creatorName}
              onChange={(e) => setCreatorName(e.target.value)}
              placeholder="Shared by (e.g., Ammamma)"
              className="portal-input"
            />
            <select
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
          </div>
          <textarea
            value={originalText}
            onChange={(e) => setOriginalText(e.target.value)}
            rows={3}
            placeholder="Original words, recipe, or story (kept untouched)..."
            className="portal-input"
            required
          />
          <textarea
            value={translatedText}
            onChange={(e) => setTranslatedText(e.target.value)}
            rows={2}
            placeholder="Optional English or second-language translation (stored separately)..."
            className="portal-input text-xs"
          />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <input
              type="text"
              value={tagsText}
              onChange={(e) => setTagsText(e.target.value)}
              placeholder="Tags (comma separated: festival, recipe, childhood)"
              className="portal-input text-xs"
            />
            <select
              value={visibility}
              onChange={(e) => setVisibility(e.target.value as "family" | "private")}
              className="portal-input text-xs"
            >
              <option value="family" className="bg-[#081522]">Visible to Family Circle</option>
              <option value="private" className="bg-[#081522]">Private to you only</option>
            </select>
          </div>
          {recError && <p className="text-xs text-[#C87958]">{recError}</p>}
          {audioDataUrl && (
            <div className="space-y-1">
              <audio controls src={audioDataUrl} className="h-9 w-full max-w-sm" />
              {!demoMode && remoteSyncActive && (
                <p className="text-[0.68rem] text-[#F4D69A]/76">
                  Audio uploads privately to Supabase Storage (setu-memories) under your family RLS when you save.
                </p>
              )}
            </div>
          )}
          <div className="flex flex-wrap gap-2.5">
            <button type="submit" className="landing-cta-gold min-h-10 px-5 text-xs">Save memory</button>
            <button
              type="button"
              onClick={() => void handleToggleRecord()}
              className={`inline-flex min-h-10 items-center gap-2 rounded-full border px-4 text-xs font-medium ${
                isRecording
                  ? "border-[#C87958] bg-[#C87958]/24 text-[#FFF6DB]"
                  : "border-[#D6A45F]/36 bg-[#081522]/70 text-[#F4D69A]"
              }`}
            >
              {isRecording ? <Square className="h-3.5 w-3.5 fill-current" /> : <Mic className="h-3.5 w-3.5" />}
              {isRecording ? "Stop recording" : "Attach voice recording"}
            </button>
            <button type="button" onClick={() => setShowComposer(false)} className="landing-cta-outline min-h-10 px-4 text-xs">
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Search & Category / Person / Language / Favorites Filters */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#F4D69A]/70" aria-hidden="true" />
            <input
              id="memories-search"
              name="memoriesSearch"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search memories, names, tags..."
              className="portal-input portal-input-search text-xs"
            />
          </div>
          <select
            id="memories-person-filter"
            name="personFilter"
            aria-label="Filter by family member"
            value={personFilter}
            onChange={(e) => setPersonFilter(e.target.value)}
            className="portal-input shrink-0 py-2 text-xs"
            style={{ width: "148px" }}
          >
            <option value="all" className="bg-[#081522]">All people</option>
            {people.map((p) => (
              <option key={p} value={p} className="bg-[#081522]">{p}</option>
            ))}
          </select>
          <select
            id="memories-lang-filter"
            name="languageFilter"
            aria-label="Filter by language"
            value={langFilter}
            onChange={(e) => setLangFilter(e.target.value)}
            className="portal-input shrink-0 py-2 text-xs"
            style={{ width: "172px" }}
          >
            <option value="all" className="bg-[#081522]">All languages</option>
            {SETU_LOCALES.map((loc) => (
              <option key={loc.code} value={loc.code} className="bg-[#081522]">{loc.nativeLabel}</option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => setFavoritesOnly((v) => !v)}
            className={`inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition ${
              favoritesOnly
                ? "border-[#F4D69A] bg-[#D6A45F]/20 text-[#FFF6DB]"
                : "border-[#D6A45F]/22 text-[#F3E7D4]/72 hover:border-[#D6A45F]/50"
            }`}
          >
            <Star className={`h-3.5 w-3.5 ${favoritesOnly ? "fill-[#F4D69A] text-[#F4D69A]" : ""}`} aria-hidden="true" />
            Favorites
          </button>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {CATEGORIES.map((c) => (
            <button
              key={c.value}
              type="button"
              onClick={() => setCategoryFilter(c.value)}
              className={`rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                categoryFilter === c.value
                  ? "border-[#F4D69A] bg-[#D6A45F]/20 text-[#FFF6DB]"
                  : "border-[#D6A45F]/20 bg-[#081522]/55 text-[#F3E7D4]/72 hover:border-[#D6A45F]/45"
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>
      </div>

      {/* Vault Grid */}
      {filtered.length === 0 ? (
        <div className="portal-surface rounded-3xl px-6 py-12 text-center text-sm text-[#F3E7D4]/64">
          No memories match yet. Click &ldquo;Save a memory&rdquo; above or record a family tale in{" "}
          <Link href={`${basePath}/storyworld`} className="text-[#F4D69A] underline">
            StoryWorld
          </Link>
          .
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {filtered.map((mem) => (
            <article
              key={mem.id}
              className="portal-surface group overflow-hidden rounded-3xl flex flex-col transition duration-300 hover:-translate-y-0.5 hover:border-[#F4D69A]/42"
            >
              {mem.imageUrl && (
                <div className="relative h-48 w-full overflow-hidden">
                  <Image
                    src={mem.imageUrl}
                    alt={mem.title}
                    fill
                    sizes="(max-width: 768px) 100vw, 520px"
                    className="object-cover object-top transition duration-700 ease-out group-hover:scale-[1.05]"
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#081522]/70 via-transparent to-transparent"
                  />
                </div>
              )}
              <div className="flex flex-1 flex-col p-5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[0.68rem] font-medium tracking-[0.12em] text-[#F4D69A] uppercase">
                      {mem.category} · {getLocaleOption(mem.originalLanguage).shortTag} · {mem.visibility}
                    </p>
                    <h3 className="mt-1 font-[family-name:var(--font-display)] text-2xl font-medium text-[#F3E7D4]">
                      {mem.title}
                    </h3>
                    <p className="text-[0.72rem] text-[#F3E7D4]/56">By {mem.creatorName}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(mem.id);
                        setEditTitle(mem.title);
                        setEditTranslation(mem.translatedText ?? "");
                        setEditVisibility(mem.visibility);
                      }}
                      aria-label={`Edit memory "${mem.title}"`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#D6A45F]/28 text-[#F4D69A] hover:border-[#F4D69A]"
                    >
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleMemoryFavorite(mem.id)}
                      aria-label={mem.favorite ? `Remove "${mem.title}" from favorites` : `Favorite "${mem.title}"`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#D6A45F]/28 text-[#F4D69A] hover:border-[#F4D69A]"
                    >
                      <Star className={`h-3.5 w-3.5 ${mem.favorite ? "fill-[#F4D69A]" : ""}`} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteMemory(mem.id)}
                      aria-label={`Delete memory "${mem.title}"`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#C87958]/32 text-[#C87958] hover:bg-[#C87958]/16"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {editingId === mem.id && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!editTitle.trim()) return;
                      updateMemory(mem.id, {
                        title: editTitle.trim(),
                        translatedText: editTranslation.trim() || undefined,
                        visibility: editVisibility,
                      });
                      setEditingId(null);
                      showToast("Memory updated.", "success");
                    }}
                    className="mt-3 space-y-2 rounded-2xl border border-[#D6A45F]/26 bg-[#081522]/70 p-3 text-xs"
                  >
                    <input
                      type="text"
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      placeholder="Memory title"
                      className="portal-input py-1.5 text-xs"
                      required
                    />
                    <textarea
                      rows={2}
                      value={editTranslation}
                      onChange={(e) => setEditTranslation(e.target.value)}
                      placeholder="Optional translation (original elder text stays untouched)"
                      className="portal-input py-1.5 text-xs"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <select
                        value={editVisibility}
                        onChange={(e) => setEditVisibility(e.target.value as "family" | "private")}
                        className="portal-input max-w-[160px] py-1 text-xs"
                      >
                        <option value="family" className="bg-[#081522]">Family Circle</option>
                        <option value="private" className="bg-[#081522]">Private</option>
                      </select>
                      <div className="flex gap-2">
                        <button type="submit" className="landing-cta-gold min-h-8 px-3 text-[0.7rem]">
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="landing-cta-outline min-h-8 px-3 text-[0.7rem]"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  </form>
                )}

                <p className="mt-3 text-sm leading-relaxed text-[#F3E7D4]/88">
                  {mem.originalText}
                </p>
                {mem.translatedText && (
                  <p className="mt-2.5 border-l-2 border-[#D6A45F]/45 pl-3 text-xs italic leading-relaxed text-[#F3E7D4]/72">
                    {mem.translatedText}
                  </p>
                )}
                {(mem.audioDataUrl || signedAudioUrls[mem.id]) ? (
                  <audio
                    controls
                    src={mem.audioDataUrl || signedAudioUrls[mem.id]}
                    className="mt-3 h-9 w-full"
                  />
                ) : mem.hasAudio && !demoMode && remoteSyncActive ? (
                  <button
                    type="button"
                    disabled={loadingAudioId === mem.id}
                    onClick={() => {
                      setLoadingAudioId(mem.id);
                      void remoteGetMemoryAudioUrl(mem.familyId, mem.id).then((res) => {
                        setLoadingAudioId(null);
                        if (!res.ok || !res.data?.signedUrl) {
                          showToast(
                            res.error?.message || "Could not load private voice memory audio.",
                            "caution",
                          );
                          return;
                        }
                        const url = res.data.signedUrl;
                        setSignedAudioUrls((prev) => ({ ...prev, [mem.id]: url }));
                      });
                    }}
                    className="mt-3 inline-flex min-h-9 items-center gap-2 rounded-full border border-[#D6A45F]/36 bg-[#081522]/65 px-4 text-xs font-medium text-[#F4D69A] hover:border-[#F4D69A] disabled:opacity-50"
                  >
                    <Mic className="h-3.5 w-3.5" aria-hidden="true" />
                    {loadingAudioId === mem.id ? "Loading voice clip..." : "Load private voice clip"}
                  </button>
                ) : null}
                {mem.tags.length > 0 && (
                  <div className="mt-4 flex flex-wrap gap-1.5 pt-2">
                    {mem.tags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded-full border border-[#D6A45F]/20 bg-[#081522]/55 px-2.5 py-0.5 text-[0.68rem] text-[#F4D69A]/82"
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
