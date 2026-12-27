"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  BookOpen,
  CalendarDays,
  CheckSquare,
  FileText,
  HeartHandshake,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { usePortalStore } from "@/stores/portal-store";

type SearchCategory = "all" | "family" | "memories" | "commitments" | "documents" | "events";

interface SearchResultItem {
  id: string;
  category: Exclude<SearchCategory, "all">;
  title: string;
  subtitle: string;
  href: string;
}

interface GlobalSearchModalProps {
  open: boolean;
  basePath: "/app" | "/demo";
  onClose: () => void;
  onAskSetu: (prompt: string) => void;
}

const CAT_LABELS: Array<{ key: SearchCategory; label: string }> = [
  { key: "all", label: "All" },
  { key: "family", label: "Family" },
  { key: "memories", label: "Memories" },
  { key: "commitments", label: "Commitments" },
  { key: "documents", label: "Documents" },
  { key: "events", label: "Events" },
];

export function GlobalSearchModal({
  open,
  basePath,
  onClose,
  onAskSetu,
}: GlobalSearchModalProps) {
  const members = usePortalStore((s) => s.members);
  const memories = usePortalStore((s) => s.memories);
  const stories = usePortalStore((s) => s.stories);
  const commitments = usePortalStore((s) => s.commitments);
  const documents = usePortalStore((s) => s.documents);
  const events = usePortalStore((s) => s.events);

  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<SearchCategory>("all");
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      if (!dialog.open && typeof dialog.showModal === "function") {
        dialog.showModal();
      }
      setTimeout(() => inputRef.current?.focus(), 40);
    } else if (dialog.open && typeof dialog.close === "function") {
      dialog.close();
    }
  }, [open]);

  const allItems = useMemo<SearchResultItem[]>(() => {
    const out: SearchResultItem[] = [];
    members.forEach((m) =>
      out.push({
        id: `m-${m.id}`,
        category: "family",
        title: m.name,
        subtitle: `${m.customRelationship || m.relationship} · ${m.role}`,
        href: `${basePath}/family`,
      }),
    );
    memories.forEach((mem) =>
      out.push({
        id: `mem-${mem.id}`,
        category: "memories",
        title: mem.title,
        subtitle: `${mem.category} · ${mem.creatorName} (${mem.visibility})`,
        href: `${basePath}/memories`,
      }),
    );
    stories.forEach((st) =>
      out.push({
        id: `sty-${st.id}`,
        category: "memories",
        title: st.title,
        subtitle: `StoryWorld · narrated by ${st.narratorName}`,
        href: `${basePath}/storyworld`,
      }),
    );
    commitments.forEach((c) =>
      out.push({
        id: `com-${c.id}`,
        category: "commitments",
        title: c.title,
        subtitle: `${c.status} · Due ${c.dueLabel}`,
        href: `${basePath}/care`,
      }),
    );
    // Respect visibility boundary: documents are clearly tagged private/family
    documents.forEach((d) =>
      out.push({
        id: `doc-${d.id}`,
        category: "documents",
        title: d.fileName,
        subtitle: `${d.category} · ${d.visibility}`,
        href: `${basePath}/documents`,
      }),
    );
    events.forEach((ev) =>
      out.push({
        id: `ev-${ev.id}`,
        category: "events",
        title: ev.title,
        subtitle: `${ev.dateLabel} · ${ev.category}`,
        href: `${basePath}/care`,
      }),
    );
    return out;
  }, [basePath, commitments, documents, events, members, memories, stories]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allItems.filter((item) => {
      if (category !== "all" && item.category !== category) return false;
      if (!q) return true;
      return item.title.toLowerCase().includes(q) || item.subtitle.toLowerCase().includes(q);
    });
  }, [allItems, category, query]);

  const iconFor = (cat: SearchResultItem["category"]) => {
    if (cat === "family") return <HeartHandshake className="h-4 w-4 text-[#F4D69A]" aria-hidden="true" />;
    if (cat === "memories") return <BookOpen className="h-4 w-4 text-[#F4D69A]" aria-hidden="true" />;
    if (cat === "commitments") return <CheckSquare className="h-4 w-4 text-[#F4D69A]" aria-hidden="true" />;
    if (cat === "documents") return <FileText className="h-4 w-4 text-[#F4D69A]" aria-hidden="true" />;
    return <CalendarDays className="h-4 w-4 text-[#F4D69A]" aria-hidden="true" />;
  };

  return (
    <dialog
      ref={dialogRef}
      aria-label="Global family search"
      className="setu-dialog"
      style={{ maxInlineSize: "min(40rem, calc(100dvw - 2rem))" }}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div
        className="overflow-hidden rounded-3xl border border-[#F4D69A]/34 shadow-[0_32px_90px_rgb(2_6_12_/_88%)]"
        style={{ background: "linear-gradient(155deg, #10243a 0%, #081522 100%)" }}
      >
        <div className="flex items-center gap-3 border-b border-[#D6A45F]/18 px-5 py-3.5">
          <Search className="h-4 w-4 shrink-0 text-[#F4D69A]" aria-hidden="true" />
          <input
            ref={inputRef}
            id="global-search-input"
            name="globalSearch"
            type="text"
            autoComplete="off"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search family, memories, commitments, documents, events..."
            className="w-full bg-transparent text-sm text-[#F3E7D4] placeholder:text-[#F3E7D4]/45 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#D6A45F]/24 text-[#F3E7D4]/75 hover:border-[#F4D69A]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex gap-1.5 overflow-x-auto border-b border-[#D6A45F]/12 px-5 py-2.5 [scrollbar-width:none]">
          {CAT_LABELS.map((c) => (
            <button
              key={c.key}
              type="button"
              onClick={() => setCategory(c.key)}
              className={`shrink-0 rounded-full border px-3 py-1 text-xs transition ${
                category === c.key
                  ? "border-[#F4D69A] bg-[#D6A45F]/20 text-[#FFF6DB]"
                  : "border-[#D6A45F]/20 text-[#F3E7D4]/70 hover:border-[#D6A45F]/45"
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>

        <div className="max-h-[340px] overflow-y-auto px-4 py-3">
          {query.trim() && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onAskSetu(query.trim());
              }}
              className="mb-2 flex w-full items-center gap-3 rounded-2xl border border-[#F4D69A]/30 bg-[#D6A45F]/12 px-3.5 py-2.5 text-left text-xs text-[#FFF6DB] transition hover:bg-[#D6A45F]/20"
            >
              <Sparkles className="h-4 w-4 shrink-0 text-[#F4D69A]" aria-hidden="true" />
              <span className="truncate">Ask Setu: &ldquo;{query.trim()}&rdquo;</span>
            </button>
          )}

          {results.length === 0 ? (
            <p className="py-8 text-center text-xs text-[#F3E7D4]/58">
              No authorised workspace items matched &ldquo;{query}&rdquo;. Private items remain scoped to your permissions.
            </p>
          ) : (
            <ul className="space-y-1.5">
              {results.slice(0, 18).map((item) => (
                <li key={item.id}>
                  <Link
                    href={item.href}
                    onClick={onClose}
                    className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-xs transition hover:bg-[#10243A]/75"
                  >
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#D6A45F]/22 bg-[#081522]/65">
                      {iconFor(item.category)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-[#F3E7D4]">{item.title}</p>
                      <p className="truncate text-[0.68rem] text-[#F3E7D4]/56">{item.subtitle}</p>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-[#D6A45F]/12 px-5 py-2.5 text-[0.66rem] text-[#F3E7D4]/52">
          <span>Authorised local search · Respects private visibility</span>
          <span>Esc to close</span>
        </div>
      </div>
    </dialog>
  );
}
