"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowLeft,
  Bell,
  CalendarDays,
  CheckCircle2,
  Circle,
  List,
  Phone,
  Plus,
  Send,
  ShieldAlert,
  Trash2,
  XCircle,
} from "lucide-react";
import { usePortalContext } from "@/components/portal/PortalContext";
import { IntegrationBadge } from "@/components/portal/ui/States";
import type { CommitmentItem, FamilyEvent } from "@/lib/portal/types";
import {
  remoteCreateReminder,
  remoteDeleteReminder,
  remoteDeliverReminder,
  remoteListReminders,
} from "@/services/portal-sync";
import { usePortalStore } from "@/stores/portal-store";

interface ReminderRow {
  id: string;
  title: string;
  schedule_label: string;
  category: string;
  enabled: boolean;
}

export function CareWorkspace() {
  const { demoMode, basePath, showToast } = usePortalContext();
  const family = usePortalStore((s) => s.family);
  const remoteSyncActive = usePortalStore((s) => s.remoteSyncActive);
  const commitments = usePortalStore((s) => s.commitments);
  const events = usePortalStore((s) => s.events);
  const careNotes = usePortalStore((s) => s.careNotes ?? []);
  const settings = usePortalStore((s) => s.settings);
  const addCommitment = usePortalStore((s) => s.addCommitment);
  const toggleCommitmentStatus = usePortalStore((s) => s.toggleCommitmentStatus);
  const cancelCommitment = usePortalStore((s) => s.cancelCommitment);
  const updateCommitment = usePortalStore((s) => s.updateCommitment);
  const deleteCommitment = usePortalStore((s) => s.deleteCommitment);
  const addEvent = usePortalStore((s) => s.addEvent);
  const deleteEvent = usePortalStore((s) => s.deleteEvent);
  const addCareNote = usePortalStore((s) => s.addCareNote);
  const deleteCareNote = usePortalStore((s) => s.deleteCareNote);
  const addEmergencyContact = usePortalStore((s) => s.addEmergencyContact);
  const removeEmergencyContact = usePortalStore((s) => s.removeEmergencyContact);

  const [viewMode, setViewMode] = useState<"list" | "calendar">("list");
  const [statusTab, setStatusTab] = useState<"active" | "history">("active");

  const [comTitle, setComTitle] = useState("");
  const [comBy, setComBy] = useState("");
  const [comDue, setComDue] = useState("");
  const [comCat, setComCat] = useState<CommitmentItem["category"]>("promise");

  const [evTitle, setEvTitle] = useState("");
  const [evDate, setEvDate] = useState("");
  const [evLabel, setEvLabel] = useState("");
  const [evCat, setEvCat] = useState<FamilyEvent["category"]>("appointment");

  const [noteText, setNoteText] = useState("");
  const [ecName, setEcName] = useState("");
  const [ecRelation, setEcRelation] = useState("");
  const [ecPhone, setEcPhone] = useState("");

  const [reminders, setReminders] = useState<ReminderRow[]>([]);
  const [remTitle, setRemTitle] = useState("");
  const [remSchedule, setRemSchedule] = useState("Daily · 8:00 AM");
  const [remCategory, setRemCategory] = useState<"medication" | "appointment" | "birthday" | "bill" | "general">("medication");

  useEffect(() => {
    if (demoMode || !remoteSyncActive || !family?.id) return;
    let cancelled = false;
    void remoteListReminders(family.id).then((res) => {
      if (cancelled || !res.ok || !Array.isArray(res.data?.items)) return;
      setReminders(
        res.data.items.map((r) => ({
          id: String(r.id ?? ""),
          title: String(r.title ?? "Reminder"),
          schedule_label: String(r.schedule_label ?? "Once"),
          category: String(r.category ?? "general"),
          enabled: r.enabled !== false,
        })),
      );
    });
    return () => {
      cancelled = true;
    };
  }, [demoMode, family?.id, remoteSyncActive]);

  const handleAddReminder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!remTitle.trim() || !family?.id || demoMode || !remoteSyncActive) return;
    const res = await remoteCreateReminder(family.id, {
      title: remTitle.trim(),
      scheduleLabel: remSchedule.trim() || "Once",
      category: remCategory,
    });
    if (!res.ok || !res.data) {
      showToast(res.error?.message || "Could not create reminder.", "caution");
      return;
    }
    setReminders((prev) => [
      {
        id: String(res.data?.id ?? ""),
        title: String(res.data?.title ?? remTitle.trim()),
        schedule_label: String(res.data?.schedule_label ?? remSchedule.trim()),
        category: String(res.data?.category ?? remCategory),
        enabled: true,
      },
      ...prev,
    ]);
    setRemTitle("");
    showToast("In-app reminder saved to Supabase.", "success");
  };

  const handleDeliverReminder = async (id: string) => {
    if (!family?.id) return;
    const res = await remoteDeliverReminder(family.id, id);
    if (!res.ok) {
      showToast(res.error?.message || "Could not send reminder notification.", "caution");
      return;
    }
    const notifRaw =
      res.data && typeof res.data.notification === "object" && res.data.notification !== null
        ? (res.data.notification as Record<string, unknown>)
        : null;
    if (notifRaw && typeof notifRaw.id === "string") {
      usePortalStore.setState((prev) => ({
        notifications: [
          {
            id: String(notifRaw.id),
            category: "reminders",
            title: String(notifRaw.title ?? "Family reminder"),
            detail: String(notifRaw.detail ?? ""),
            href: typeof notifRaw.href === "string" ? notifRaw.href : "/app/care",
            read: false,
            createdAt: String(notifRaw.created_at ?? new Date().toISOString()),
          },
          ...prev.notifications.filter((n) => n.id !== String(notifRaw.id)),
        ],
      }));
    }
    showToast("In-app reminder notification sent to Activity bell.", "success");
  };

  const handleDeleteReminder = async (id: string) => {
    if (!family?.id) return;
    const res = await remoteDeleteReminder(family.id, id);
    if (!res.ok) {
      showToast(res.error?.message || "Could not delete reminder.", "caution");
      return;
    }
    setReminders((prev) => prev.filter((r) => r.id !== id));
  };

  const visibleCommitments = useMemo(
    () =>
      commitments.filter((c) =>
        statusTab === "active"
          ? c.status === "pending" || c.status === "rescheduled"
          : c.status === "completed" || c.status === "cancelled",
      ),
    [commitments, statusTab],
  );

  const handleAddCommitment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!comTitle.trim()) return;
    addCommitment({
      title: comTitle,
      requestedBy: comBy || undefined,
      ownerName: settings.displayName || "You",
      dueLabel: comDue || "Upcoming",
      category: comCat,
      sourceLabel: "Added in Family Care",
    });
    setComTitle("");
    setComBy("");
    setComDue("");
    showToast("Commitment added locally.");
  };

  const handleAddEvent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!evTitle.trim() || !evDate) return;
    addEvent({
      title: evTitle,
      isoDate: evDate,
      dateLabel: evLabel.trim() || evDate,
      category: evCat,
    });
    setEvTitle("");
    setEvDate("");
    setEvLabel("");
    showToast("Family calendar event added.");
  };

  const handleAddContact = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ecName.trim() || !ecPhone.trim()) return;
    addEmergencyContact({
      name: ecName.trim(),
      relation: ecRelation.trim() || "Trusted contact",
      phone: ecPhone.trim(),
    });
    setEcName("");
    setEcRelation("");
    setEcPhone("");
    showToast("Emergency contact saved locally (no dispatch active).");
  };

  return (
    <div className="space-y-6">
      <Link href={basePath} className="inline-flex items-center gap-1.5 text-xs text-[#F4D69A] hover:underline">
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
        Back to Home
      </Link>

      <div className="portal-on-dark-scrim relative flex flex-wrap items-end justify-between gap-4 overflow-hidden rounded-3xl border border-[#D6A45F]/22 bg-[#081522] p-6 sm:p-7">
        <Image
          src="/images/features/care.jpg"
          alt=""
          fill
          sizes="(max-width: 1024px) 100vw, 1080px"
          className="object-cover object-[72%_24%] opacity-34"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#081522]/96 via-[#081522]/84 to-[#081522]/45"
        />
        <div className="relative z-10 max-w-2xl">
          <p className="inline-flex items-center gap-1.5 text-[0.68rem] font-medium tracking-[0.16em] text-[#F4D69A] uppercase">
            <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
            Family Care &amp; Commitments
          </p>
          <h1 className="mt-1 font-[family-name:var(--font-display)] text-[clamp(2rem,3.4vw,2.8rem)] font-medium text-[#F3E7D4]">
            Commitments, Care &amp; Calendar
          </h1>
          <p className="mt-1.5 text-sm text-[#F3E7D4]/80">
            Track promises, medication reminders, appointments, birthdays, caregiver notes, and
            trusted contacts — surfaced cleanly in Pre-Call Briefing.
          </p>
        </div>

        <div className="relative z-10 flex rounded-full border border-[#D6A45F]/32 bg-[#081522]/80 p-1 text-xs backdrop-blur-md">
          <button
            type="button"
            onClick={() => setViewMode("list")}
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 ${
              viewMode === "list" ? "bg-[#D6A45F]/22 text-[#FFF6DB]" : "text-[#F3E7D4]/70"
            }`}
          >
            <List className="h-3.5 w-3.5" aria-hidden="true" />
            List
          </button>
          <button
            type="button"
            onClick={() => setViewMode("calendar")}
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 ${
              viewMode === "calendar" ? "bg-[#D6A45F]/22 text-[#FFF6DB]" : "text-[#F3E7D4]/70"
            }`}
          >
            <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
            Calendar
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Commitments & Medication Reminders */}
        <section className="portal-surface rounded-3xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-[family-name:var(--font-display)] text-2xl font-medium text-[#F3E7D4]">
              Commitments &amp; Reminders
            </h2>
            <div role="tablist" aria-label="Commitment status" className="flex gap-1 border-b border-[#D6A45F]/18">
              {(["active", "history"] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  aria-selected={statusTab === tab}
                  onClick={() => setStatusTab(tab)}
                  className="px-3 py-1.5 text-xs capitalize text-[#F3E7D4]/80"
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>

          <form onSubmit={handleAddCommitment} className="space-y-2.5">
            <input
              id="care-com-title"
              name="commitmentTitle"
              type="text"
              value={comTitle}
              onChange={(e) => setComTitle(e.target.value)}
              placeholder="e.g., Bring monthly medicines or remind Dad at 8 PM"
              className="portal-input text-xs"
              required
            />
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <input
                id="care-com-by"
                name="requestedBy"
                type="text"
                value={comBy}
                onChange={(e) => setComBy(e.target.value)}
                placeholder="Requested by"
                className="portal-input text-xs"
              />
              <input
                id="care-com-due"
                name="dueLabel"
                type="text"
                value={comDue}
                onChange={(e) => setComDue(e.target.value)}
                placeholder="When (e.g., Sunday)"
                className="portal-input text-xs"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <select
                id="care-com-cat"
                name="commitmentCategory"
                aria-label="Commitment category"
                value={comCat}
                onChange={(e) => setComCat(e.target.value as CommitmentItem["category"])}
                className="portal-input min-w-[170px] flex-1 text-xs"
              >
                <option value="promise" className="bg-[#081522]">Promise</option>
                <option value="medication" className="bg-[#081522]">Medication reminder</option>
                <option value="task" className="bg-[#081522]">Task</option>
                <option value="reminder" className="bg-[#081522]">Reminder</option>
                <option value="bill" className="bg-[#081522]">Bill</option>
                <option value="follow-up" className="bg-[#081522]">Follow-up</option>
              </select>
              <button type="submit" className="landing-cta-gold min-h-9 shrink-0 px-4 text-xs">
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Add commitment
              </button>
            </div>
          </form>

          {visibleCommitments.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[#D6A45F]/22 bg-[#081522]/45 px-4 py-5 text-center text-xs text-[#F3E7D4]/58">
              No {statusTab} commitments right now.
            </p>
          ) : (
            <ul className="space-y-2.5">
              {visibleCommitments.map((c) => (
                <li
                  key={c.id}
                  className="flex items-start gap-3 rounded-2xl border border-[#D6A45F]/16 bg-[#081522]/55 px-3.5 py-3 text-xs"
                >
                  <button
                    type="button"
                    onClick={() => toggleCommitmentStatus(c.id)}
                    aria-label={c.status === "completed" ? "Reopen commitment" : "Complete commitment"}
                    className="mt-0.5 text-[#F4D69A]"
                  >
                    {c.status === "completed" ? <CheckCircle2 className="h-4 w-4" /> : <Circle className="h-4 w-4" />}
                  </button>
                  <div className="min-w-0 flex-1">
                    <p
                      className={`font-medium ${
                        c.status === "completed" || c.status === "cancelled"
                          ? "line-through text-[#F3E7D4]/45"
                          : "text-[#F3E7D4]"
                      }`}
                    >
                      {c.title}
                    </p>
                    <p className="mt-0.5 text-[0.68rem] text-[#F4D69A]/76">
                      {c.dueLabel} · {c.category} · {c.status}
                      {c.requestedBy ? ` · from ${c.requestedBy}` : ""}
                    </p>
                    {statusTab === "active" && (
                      <div className="mt-2 flex gap-2 text-[0.66rem]">
                        <button
                          type="button"
                          onClick={() => {
                            updateCommitment(c.id, { dueLabel: "Next week", status: "rescheduled" });
                            showToast("Rescheduled to Next week.", "info");
                          }}
                          className="text-[#F4D69A] hover:underline"
                        >
                          Reschedule
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            cancelCommitment(c.id);
                            showToast("Commitment moved to history.", "info");
                          }}
                          className="inline-flex items-center gap-0.5 text-[#C87958] hover:underline"
                        >
                          <XCircle className="h-3 w-3" aria-hidden="true" />
                          Cancel
                        </button>
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => deleteCommitment(c.id)}
                    aria-label={`Delete "${c.title}"`}
                    className="text-[#C87958]/80 hover:text-[#C87958]"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Events Panel (List or Calendar Grid) */}
        <section className="portal-surface rounded-3xl p-5 sm:p-6 space-y-4">
          <h2 className="font-[family-name:var(--font-display)] text-2xl font-medium text-[#F3E7D4]">
            Upcoming Events
          </h2>
          <form onSubmit={handleAddEvent} className="space-y-2.5">
            <input
              id="care-ev-title"
              name="eventTitle"
              type="text"
              value={evTitle}
              onChange={(e) => setEvTitle(e.target.value)}
              placeholder="e.g., Doctor checkup or Grandma's birthday"
              className="portal-input text-xs"
              required
            />
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <input
                id="care-ev-date"
                name="eventDate"
                type="date"
                value={evDate}
                onChange={(e) => setEvDate(e.target.value)}
                className="portal-input text-xs"
                required
              />
              <input
                id="care-ev-label"
                name="eventTimeLabel"
                type="text"
                value={evLabel}
                onChange={(e) => setEvLabel(e.target.value)}
                placeholder="Time label (e.g., 11 AM)"
                className="portal-input text-xs"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <select
                id="care-ev-cat"
                name="eventCategory"
                aria-label="Event category"
                value={evCat}
                onChange={(e) => setEvCat(e.target.value as FamilyEvent["category"])}
                className="portal-input min-w-[170px] flex-1 text-xs"
              >
                <option value="appointment" className="bg-[#081522]">Appointment</option>
                <option value="birthday" className="bg-[#081522]">Birthday</option>
                <option value="anniversary" className="bg-[#081522]">Anniversary</option>
                <option value="gathering" className="bg-[#081522]">Gathering</option>
                <option value="reminder" className="bg-[#081522]">Reminder</option>
              </select>
              <button type="submit" className="landing-cta-gold min-h-9 shrink-0 px-4 text-xs">
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Add event
              </button>
            </div>
          </form>

          {events.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[#D6A45F]/22 bg-[#081522]/45 px-4 py-5 text-center text-xs text-[#F3E7D4]/58">
              No upcoming events yet.
            </p>
          ) : viewMode === "calendar" ? (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {events.map((ev) => (
                <div
                  key={ev.id}
                  className="rounded-2xl border border-[#D6A45F]/28 bg-[#10243A]/55 p-3.5 text-xs"
                >
                  <p className="text-[0.68rem] font-semibold uppercase text-[#F4D69A]">{ev.isoDate}</p>
                  <p className="mt-1 font-medium text-[#F3E7D4]">{ev.title}</p>
                  <p className="mt-0.5 text-[0.68rem] text-[#F3E7D4]/64">{ev.dateLabel} · {ev.category}</p>
                </div>
              ))}
            </div>
          ) : (
            <ul className="space-y-2.5">
              {events.map((ev) => (
                <li
                  key={ev.id}
                  className="flex items-start justify-between gap-3 rounded-2xl border border-[#D6A45F]/16 bg-[#081522]/55 px-3.5 py-3 text-xs"
                >
                  <div>
                    <p className="font-medium text-[#F3E7D4]">{ev.title}</p>
                    <p className="mt-0.5 text-[0.68rem] text-[#F4D69A]/78">
                      {ev.dateLabel} · {ev.category}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => deleteEvent(ev.id)}
                    aria-label={`Delete event "${ev.title}"`}
                    className="text-[#C87958]/80 hover:text-[#C87958]"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Scheduled In-App Reminders (Backend-backed in production) */}
      {!demoMode && remoteSyncActive && family?.id && (
        <section className="portal-surface rounded-3xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Bell className="h-4 w-4 text-[#F4D69A]" aria-hidden="true" />
              <h2 className="font-[family-name:var(--font-display)] text-xl font-medium text-[#F3E7D4]">
                In-App Reminders
              </h2>
            </div>
            <IntegrationBadge label="Synced with Supabase" tone="local" />
          </div>
          <form onSubmit={(e) => void handleAddReminder(e)} className="grid grid-cols-1 gap-2.5 sm:grid-cols-[1fr_180px_150px_auto]">
            <input
              id="care-rem-title"
              name="reminderTitle"
              type="text"
              value={remTitle}
              onChange={(e) => setRemTitle(e.target.value)}
              placeholder="e.g., Morning BP tablet"
              className="portal-input text-xs"
              required
            />
            <input
              id="care-rem-schedule"
              name="reminderSchedule"
              type="text"
              value={remSchedule}
              onChange={(e) => setRemSchedule(e.target.value)}
              placeholder="Daily · 8:00 AM"
              className="portal-input text-xs"
            />
            <select
              id="care-rem-cat"
              name="reminderCategory"
              aria-label="Reminder category"
              value={remCategory}
              onChange={(e) =>
                setRemCategory(e.target.value as "medication" | "appointment" | "birthday" | "bill" | "general")
              }
              className="portal-input text-xs"
            >
              <option value="medication" className="bg-[#081522]">Medication</option>
              <option value="appointment" className="bg-[#081522]">Appointment</option>
              <option value="birthday" className="bg-[#081522]">Birthday</option>
              <option value="bill" className="bg-[#081522]">Bill</option>
              <option value="general" className="bg-[#081522]">General</option>
            </select>
            <button type="submit" className="landing-cta-gold min-h-9 px-4 text-xs">
              Add
            </button>
          </form>
          {reminders.length === 0 ? (
            <p className="text-xs text-[#F3E7D4]/58">No saved in-app reminders yet.</p>
          ) : (
            <ul className="space-y-2 text-xs">
              {reminders.map((r) => (
                <li
                  key={r.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#D6A45F]/16 bg-[#081522]/52 px-3.5 py-2.5"
                >
                  <div>
                    <p className="font-medium text-[#F3E7D4]">{r.title}</p>
                    <p className="text-[0.68rem] text-[#F4D69A]/78">
                      {r.schedule_label} · {r.category} · in-app only
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleDeliverReminder(r.id)}
                      className="inline-flex items-center gap-1 rounded-full border border-[#D6A45F]/32 px-2.5 py-1 text-[0.68rem] text-[#F4D69A] hover:border-[#F4D69A]"
                    >
                      <Send className="h-3 w-3" aria-hidden="true" />
                      Send now
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteReminder(r.id)}
                      aria-label={`Delete reminder "${r.title}"`}
                      className="text-[#C87958]/80 hover:text-[#C87958]"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {/* Caregiver Notes & Trusted/Emergency Contacts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="portal-surface rounded-3xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-[family-name:var(--font-display)] text-xl font-medium text-[#F3E7D4]">
              Caregiver &amp; Family Notes
            </h2>
            <IntegrationBadge label="Local browser note" tone="demo" />
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!noteText.trim()) return;
              addCareNote(settings.displayName || "You", noteText);
              setNoteText("");
              showToast("Family care note saved locally.");
            }}
            className="flex gap-2"
          >
            <input
              id="care-note-input"
              name="careNote"
              type="text"
              value={noteText}
              onChange={(e) => setNoteText(e.target.value)}
              placeholder="Share a quick care note (e.g., Dad finished evening walk)"
              className="portal-input flex-1 text-xs"
            />
            <button type="submit" className="landing-cta-outline min-h-9 px-4 text-xs">
              Post
            </button>
          </form>
          {careNotes.length === 0 ? (
            <p className="text-xs text-[#F3E7D4]/56">No caregiver updates logged yet.</p>
          ) : (
            <ul className="space-y-2 text-xs">
              {careNotes.map((n) => (
                <li
                  key={n.id}
                  className="flex items-start justify-between gap-2 rounded-xl border border-[#D6A45F]/14 bg-[#081522]/45 px-3 py-2"
                >
                  <div>
                    <span className="font-medium text-[#F4D69A]">{n.author}: </span>
                    <span className="text-[#F3E7D4]/85">{n.text}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => deleteCareNote(n.id)}
                    aria-label="Delete care note"
                    className="text-[#C87958]/75 hover:text-[#C87958]"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="portal-surface rounded-3xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-[#F4D69A]" aria-hidden="true" />
              <h2 className="font-[family-name:var(--font-display)] text-xl font-medium text-[#F3E7D4]">
                Emergency &amp; Trusted Contacts
              </h2>
            </div>
            <IntegrationBadge label="No auto-dispatch" tone="locked" />
          </div>
          <p className="text-[0.72rem] leading-relaxed text-[#F3E7D4]/62">
            Store reference phone numbers for quick viewing. Setu never claims emergency services
            have been contacted automatically.
          </p>
          <form onSubmit={handleAddContact} className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <input
              id="ec-name"
              name="ecName"
              type="text"
              value={ecName}
              onChange={(e) => setEcName(e.target.value)}
              placeholder="Name"
              className="portal-input text-xs"
            />
            <input
              id="ec-rel"
              name="ecRelation"
              type="text"
              value={ecRelation}
              onChange={(e) => setEcRelation(e.target.value)}
              placeholder="Relation / clinic"
              className="portal-input text-xs"
            />
            <div className="flex gap-2">
              <input
                id="ec-phone"
                name="ecPhone"
                type="tel"
                value={ecPhone}
                onChange={(e) => setEcPhone(e.target.value)}
                placeholder="Phone"
                className="portal-input flex-1 text-xs"
              />
              <button type="submit" aria-label="Save contact" className="landing-cta-gold min-h-9 px-3 text-xs">
                Save
              </button>
            </div>
          </form>
          {(settings.emergencyContacts ?? []).length > 0 && (
            <ul className="space-y-2 text-xs">
              {(settings.emergencyContacts ?? []).map((c) => (
                <li
                  key={c.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[#D6A45F]/16 bg-[#081522]/48 px-3 py-2"
                >
                  <div className="flex items-center gap-2">
                    <Phone className="h-3.5 w-3.5 text-[#F4D69A]" aria-hidden="true" />
                    <span className="font-medium text-[#F3E7D4]">{c.name}</span>
                    <span className="text-[#F3E7D4]/56">({c.relation}) · {c.phone}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeEmergencyContact(c.id)}
                    aria-label={`Remove ${c.name}`}
                    className="text-[#C87958]/75 hover:text-[#C87958]"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
