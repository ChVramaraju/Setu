"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, FileText, Search, Trash2, Upload } from "lucide-react";
import type { SupportedLocale } from "@setu/shared-types";
import { SETU_LOCALES } from "@/lib/portal/languages";
import { usePortalContext } from "@/components/portal/PortalContext";
import { usePortalStore } from "@/stores/portal-store";

function answerDocumentQuestion(question: string, doc: { extractedText: string; detectedDates: string[]; detectedAmounts: string[]; fileName: string }): string {
  const q = question.toLowerCase();
  if (/(date|due|renew|when|deadline|expir)/.test(q)) {
    return doc.detectedDates.length > 0
      ? `Illustrative local match: Visible date(s) found — ${doc.detectedDates.join(", ")}. Always confirm directly on the original printed policy.`
      : "No explicit date string was matched in the extracted snippet.";
  }
  if (/(amount|cost|price|premium|pay|rs|inr|₹|money|fee)/.test(q)) {
    return doc.detectedAmounts.length > 0
      ? `Illustrative local match: Visible amount(s) found — ${doc.detectedAmounts.join(", ")}.`
      : "No explicit currency amount was matched in the extracted snippet.";
  }
  if (/(who|member|cover|name|holder)/.test(q)) {
    const snippet = doc.extractedText.match(/Covered Members:[^.]+/i)?.[0];
    if (snippet) return `Illustrative local match: ${snippet}.`;
  }
  return `Illustrative local answer from "${doc.fileName}": ${doc.extractedText.slice(0, 220) || "Paste text above for local keyword lookup."} (Not legal, medical, or financial advice.)`;
}

export function DocumentsWorkspace() {
  const { demoMode, basePath } = usePortalContext();
  const documents = usePortalStore((s) => s.documents);
  const addDocument = usePortalStore((s) => s.addDocument);
  const deleteDocument = usePortalStore((s) => s.deleteDocument);

  const [fileName, setFileName] = useState("");
  const [fileType, setFileType] = useState("text/plain");
  const [fileSize, setFileSize] = useState(0);
  const [rawText, setRawText] = useState("");
  const [visibility, setVisibility] = useState<"private" | "family">("private");
  const [summaryLang, setSummaryLang] = useState<SupportedLocale>("en-IN");
  const [docSearch, setDocSearch] = useState("");
  const [catFilter, setCatFilter] = useState("all");
  const [qaDrafts, setQaDrafts] = useState<Record<string, string>>({});
  const [qaAnswers, setQaAnswers] = useState<Record<string, string>>({});

  const filteredDocs = useMemo(() => {
    const q = docSearch.trim().toLowerCase();
    return documents.filter((doc) => {
      if (catFilter !== "all" && doc.category !== catFilter) return false;
      if (!q) return true;
      return (
        doc.fileName.toLowerCase().includes(q) ||
        doc.plainSummary.toLowerCase().includes(q) ||
        doc.extractedText.toLowerCase().includes(q)
      );
    });
  }, [catFilter, docSearch, documents]);

  const handleFileChange = async (file: File | undefined) => {
    if (!file) return;
    setFileName(file.name);
    setFileType(file.type || "application/octet-stream");
    setFileSize(file.size);
    if (file.type.startsWith("text/") || /\.(txt|md|csv)$/i.test(file.name)) {
      const content = await file.text();
      setRawText(content.slice(0, 12000));
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fileName.trim() && !rawText.trim()) return;
    addDocument({
      fileName: fileName.trim() || "Pasted document note",
      fileType,
      fileSizeBytes: fileSize || rawText.length,
      rawText,
      visibility,
      summaryLanguage: summaryLang,
    });
    setFileName("");
    setFileSize(0);
    setRawText("");
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Link href={basePath} className="inline-flex items-center gap-1.5 text-xs text-[#F4D69A] hover:underline">
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
        Back to Home
      </Link>

      <div className="portal-on-dark-scrim relative overflow-hidden rounded-3xl border border-[#D6A45F]/22 bg-[#081522] p-6 sm:p-7">
        <Image
          src="/images/features/documents.jpg"
          alt=""
          fill
          sizes="(max-width: 1024px) 100vw, 900px"
          className="object-cover object-[75%_38%] opacity-30"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#081522]/98 via-[#081522]/88 to-[#081522]/45"
        />
        <div className="relative z-10 max-w-2xl">
          <p className="inline-flex items-center gap-1.5 text-[0.68rem] font-medium tracking-[0.16em] text-[#F4D69A] uppercase">
            <FileText className="h-3.5 w-3.5" aria-hidden="true" />
            Smart Document Companion
          </p>
          <h1 className="mt-1 font-[family-name:var(--font-display)] text-[clamp(2rem,3.4vw,2.8rem)] font-medium text-[#F3E7D4]">
            Private family documents
          </h1>
          <p className="mt-1.5 text-sm text-[#F3E7D4]/80">
            Documents default to private. Extract visible dates and amounts locally, and prepare
            questions for your doctor, bank, or advisor. This is informational only — not medical,
            legal, or financial advice.
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="portal-surface-elevated rounded-3xl p-6 space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full border border-[#D6A45F]/36 bg-[#081522]/75 px-4 text-xs text-[#F4D69A] hover:border-[#F4D69A]">
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{fileName ? fileName : "Choose PDF, image, or text file"}</span>
            <input
              type="file"
              accept=".txt,.md,.csv,.pdf,image/*"
              className="sr-only"
              onChange={(e) => void handleFileChange(e.target.files?.[0])}
            />
          </label>
          <select
            id="doc-visibility"
            name="docVisibility"
            aria-label="Document visibility"
            value={visibility}
            onChange={(e) => setVisibility(e.target.value as "private" | "family")}
            className="portal-input max-w-[180px] py-2 text-xs"
          >
            <option value="private" className="bg-[#081522]">Private to you</option>
            <option value="family" className="bg-[#081522]">Share with Family</option>
          </select>
          <select
            id="doc-summary-lang"
            name="docSummaryLanguage"
            aria-label="Summary language"
            value={summaryLang}
            onChange={(e) => setSummaryLang(e.target.value as SupportedLocale)}
            className="portal-input max-w-[180px] py-2 text-xs"
          >
            {SETU_LOCALES.map((loc) => (
              <option key={loc.code} value={loc.code} className="bg-[#081522]">
                {loc.nativeLabel}
              </option>
            ))}
          </select>
        </div>

        <input
          id="doc-title-input"
          name="docTitle"
          type="text"
          value={fileName}
          onChange={(e) => setFileName(e.target.value)}
          placeholder="Document title (e.g., LIC policy renewal notice)"
          aria-label="Document title"
          className="portal-input"
        />
        <textarea
          id="doc-text-input"
          name="docText"
          rows={4}
          value={rawText}
          onChange={(e) => setRawText(e.target.value)}
          placeholder="Paste text from the bill, report, or notice for local date & amount extraction..."
          aria-label="Document text"
          className="portal-input text-xs"
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-[0.68rem] text-[#F3E7D4]/52">
            Source: local-extraction · binary PDF/image OCR activates once server-side Sarvam Vision / PyMuPDF APIs are connected.
          </p>
          <button type="submit" disabled={!fileName.trim() && !rawText.trim()} className="landing-cta-gold min-h-10 px-5 text-xs disabled:opacity-40">
            Scan &amp; save locally
          </button>
        </div>
      </form>

      {/* Library Search & Category Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#F4D69A]/70" aria-hidden="true" />
          <input
            id="doc-search-input"
            name="docSearch"
            type="search"
            value={docSearch}
            onChange={(e) => setDocSearch(e.target.value)}
            placeholder="Search documents..."
            aria-label="Search documents"
            className="portal-input portal-input-search text-xs"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {["all", "insurance", "medical", "prescription", "bank", "pension", "utility", "identity"].map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCatFilter(c)}
              className={`rounded-full border px-3 py-1 text-xs capitalize transition ${
                catFilter === c
                  ? "border-[#F4D69A] bg-[#D6A45F]/20 text-[#FFF6DB]"
                  : "border-[#D6A45F]/20 text-[#F3E7D4]/72 hover:border-[#D6A45F]/45"
              }`}
            >
              {c}
            </button>
          ))}
        </div>
      </div>

      {/* Optional Side-by-Side Comparison when ≥ 2 documents exist */}
      {documents.length >= 2 && (
        <section className="portal-surface rounded-3xl p-5">
          <h2 className="font-[family-name:var(--font-display)] text-xl font-medium text-[#F3E7D4]">
            Quick Comparison (Latest 2 documents)
          </h2>
          <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2 text-xs">
            {documents.slice(0, 2).map((d) => (
              <div key={`cmp-${d.id}`} className="rounded-xl border border-[#D6A45F]/16 bg-[#081522]/45 p-3.5">
                <p className="font-semibold text-[#F4D69A]">{d.fileName}</p>
                <p className="mt-1 text-[#F3E7D4]/70">Category: {d.category}</p>
                <p className="mt-0.5 text-[#F3E7D4]/70">Dates: {d.detectedDates.join(", ") || "None detected"}</p>
                <p className="mt-0.5 text-[#F3E7D4]/70">Amounts: {d.detectedAmounts.join(", ") || "None detected"}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="space-y-4">
        {filteredDocs.length === 0 ? (
          <div className="portal-surface rounded-2xl px-6 py-8 text-center text-xs text-[#F3E7D4]/60">
            No documents match yet. Full contents stay inside your browser workspace.
          </div>
        ) : (
          filteredDocs.map((doc) => (
            <article key={doc.id} className="portal-surface rounded-3xl p-5 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="rounded-full border border-[#D6A45F]/28 bg-[#081522]/65 px-2.5 py-0.5 text-[0.65rem] uppercase text-[#F4D69A]">
                    {doc.category} · {doc.visibility} · {demoMode ? "Illustrative demo extraction" : doc.sourceLabel}
                  </span>
                  <h2 className="mt-2 font-[family-name:var(--font-display)] text-2xl font-medium text-[#F3E7D4]">
                    {doc.fileName}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => deleteDocument(doc.id)}
                  aria-label={`Delete document "${doc.fileName}"`}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#C87958]/32 text-[#C87958]"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
              <p className="text-xs leading-relaxed text-[#F3E7D4]/80">{doc.plainSummary}</p>

              {(doc.detectedDates.length > 0 || doc.detectedAmounts.length > 0) && (
                <div className="flex flex-wrap gap-2 text-xs">
                  {doc.detectedDates.map((d) => (
                    <span key={d} className="rounded-full border border-[#D6A45F]/28 bg-[#10243A]/70 px-2.5 py-1 text-[#F4D69A]">
                      Date: {d}
                    </span>
                  ))}
                  {doc.detectedAmounts.map((a) => (
                    <span key={a} className="rounded-full border border-[#C87958]/35 bg-[#10243A]/70 px-2.5 py-1 text-[#FFF6DB]">
                      Amount: {a}
                    </span>
                  ))}
                </div>
              )}

              <div className="rounded-xl border border-[#D6A45F]/14 bg-[#081522]/45 p-3.5 text-xs">
                <p className="font-medium text-[#F4D69A]">Questions to ask a qualified professional</p>
                <ul className="mt-1.5 list-disc space-y-1 pl-5 text-[#F3E7D4]/74">
                  {doc.questionsForPro.map((q) => (
                    <li key={q}>{q}</li>
                  ))}
                </ul>
              </div>

              {/* Local Document Q&A */}
              <div className="space-y-2 border-t border-[#D6A45F]/14 pt-3">
                <p className="text-[0.7rem] font-medium text-[#F4D69A]">
                  Ask a question about this document (local keyword preview)
                </p>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const q = (qaDrafts[doc.id] ?? "").trim();
                    if (!q) return;
                    setQaAnswers((prev) => ({ ...prev, [doc.id]: answerDocumentQuestion(q, doc) }));
                  }}
                  className="flex gap-2"
                >
                  <input
                    id={`doc-qa-${doc.id}`}
                    name={`docQa_${doc.id}`}
                    type="text"
                    value={qaDrafts[doc.id] ?? ""}
                    onChange={(e) => setQaDrafts((prev) => ({ ...prev, [doc.id]: e.target.value }))}
                    placeholder="e.g., When is the renewal due? What is the premium?"
                    className="portal-input flex-1 py-2 text-xs"
                  />
                  <button type="submit" className="landing-cta-outline min-h-9 px-4 text-xs">
                    Ask
                  </button>
                </form>
                {qaAnswers[doc.id] && (
                  <p className="rounded-xl border border-[#D6A45F]/20 bg-[#10243A]/60 px-3.5 py-2.5 text-xs leading-relaxed text-[#F3E7D4]">
                    {qaAnswers[doc.id]}
                  </p>
                )}
              </div>
            </article>
          ))
        )}
      </section>
    </div>
  );
}
