"use client";

import Image from "next/image";
import { useId, useMemo, useRef, useState } from "react";
import { Activity, BookHeart, Link2, Maximize2, Minus, Plus, RotateCcw, Users, X } from "lucide-react";
import { SetuEmblemMark } from "@/components/intro/SetuEmblemMark";
import { getLocaleOption } from "@/lib/portal/languages";
import type { FamilyMember } from "@/lib/portal/types";

export type FamilyStatSection = "connected" | "memories" | "invitations" | "updates";

interface FamilyConstellationProps {
  members: FamilyMember[];
  selectedMemberId: string | null;
  sharedMemoriesCount: number;
  pendingInvitesCount: number;
  recentActivityCount: number;
  activeStat?: FamilyStatSection | null;
  onSelectMember: (id: string) => void;
  onSelectStat?: (stat: FamilyStatSection) => void;
}

interface PlacedNode {
  member: FamilyMember;
  x: number;
  y: number;
  tier: "elder" | "adult" | "child";
  cleanName: string;
  shortName: string;
  initials: string;
}

const ELDER_RELS = new Set(["Grandfather", "Grandmother"]);
const CHILD_RELS = new Set(["Child", "Grandchild"]);

function tierFor(member: FamilyMember): "elder" | "adult" | "child" {
  if (ELDER_RELS.has(member.relationship)) return "elder";
  if (member.role === "child" || CHILD_RELS.has(member.relationship)) return "child";
  return "adult";
}

function layoutMembers(members: FamilyMember[], cx: number, cy: number): PlacedNode[] {
  const elders = members.filter((m) => tierFor(m) === "elder");
  const adults = members.filter((m) => tierFor(m) === "adult");
  const children = members.filter((m) => tierFor(m) === "child");

  const hasGenerations = elders.length > 0 && (adults.length > 0 || children.length > 0);
  const placed: PlacedNode[] = [];

  const toNode = (m: FamilyMember, x: number, y: number, tier: PlacedNode["tier"]): PlacedNode => {
    const cleanName = m.name.replace(/\s*\([^)]*\)/g, "").trim();
    const shortName = cleanName.split(" ")[0] ?? cleanName;
    const initials =
      cleanName
        .split(/\s+/)
        .slice(0, 2)
        .map((p) => p[0] ?? "")
        .join("")
        .toUpperCase() || "M";
    return { member: m, x, y, tier, cleanName, shortName, initials };
  };

  if (!hasGenerations) {
    if (members.length === 2) {
      placed.push(toNode(members[0], cx - 168, cy + 4, tierFor(members[0])));
      placed.push(toNode(members[1], cx + 168, cy + 4, tierFor(members[1])));
      return placed;
    }
    members.forEach((m, idx) => {
      const angle = (idx / Math.max(1, members.length)) * Math.PI * 2 - Math.PI / 2;
      const rx = members.length > 5 ? 174 : 158;
      const ry = members.length > 5 ? 124 : 118;
      placed.push(toNode(m, cx + Math.cos(angle) * rx, cy + Math.sin(angle) * ry, tierFor(m)));
    });
    return placed;
  }

  // Upper generational arc: Grandparents
  elders.forEach((m, i) => {
    const span = elders.length === 1 ? 0 : 198;
    const x = cx - span / 2 + (elders.length === 1 ? 0 : (span * i) / (elders.length - 1));
    placed.push(toNode(m, x, cy - 134, "elder"));
  });

  // Middle generation wings around Setu hub: generously spaced so subtitles never touch lower nodes
  adults.forEach((m, i) => {
    const isLeft = i % 2 === 0;
    const pairIdx = Math.floor(i / 2);
    const totalPairs = Math.ceil(adults.length / 2);
    const offsetY = totalPairs === 1 ? 6 : pairIdx === 0 ? -52 : 70;
    const offsetX = isLeft ? -(pairIdx === 0 ? 204 : 182) : pairIdx === 0 ? 204 : 182;
    placed.push(toNode(m, cx + offsetX, cy + offsetY, "adult"));
  });

  // Lower generational arc: Children & Grandchildren
  children.forEach((m, i) => {
    const span = children.length === 1 ? 0 : Math.min(248, (children.length - 1) * 130);
    const x = cx - span / 2 + (children.length === 1 ? 0 : (span * i) / (children.length - 1));
    placed.push(toNode(m, x, cy + 132, "child"));
  });

  return placed;
}

function ConstellationSvg({
  nodes,
  cx,
  cy,
  selectedId,
  hoveredId,
  onHover,
  onSelect,
  large = false,
}: {
  nodes: PlacedNode[];
  cx: number;
  cy: number;
  selectedId: string | null;
  hoveredId: string | null;
  onHover: (id: string | null) => void;
  onSelect: (id: string) => void;
  large?: boolean;
}) {
  const uid = useId();
  // Only dim non-focused nodes during active hover so idle state stays vivid and legible
  const hoverDimActive = hoveredId !== null;
  const activeFocusId = hoveredId ?? selectedId;

  const elders = nodes.filter((n) => n.tier === "elder");
  const adults = nodes.filter((n) => n.tier === "adult");
  const children = nodes.filter((n) => n.tier === "child");

  const nodeR = large ? 31 : 26;

  return (
    <svg
      viewBox="0 0 640 426"
      className={large ? "h-auto w-full" : "h-[372px] w-full"}
      role="group"
      aria-label="Interactive family relationship constellation"
    >
      <defs>
        <radialGradient id={`${uid}-hub-glow`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#F4D69A" stopOpacity="0.34" />
          <stop offset="52%" stopColor="#D6A45F" stopOpacity="0.1" />
          <stop offset="100%" stopColor="#D6A45F" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${uid}-arc-active`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FFF6DB" stopOpacity="0.95" />
          <stop offset="50%" stopColor="#F4D69A" stopOpacity="0.92" />
          <stop offset="100%" stopColor="#C87958" stopOpacity="0.72" />
        </linearGradient>
        {nodes.map((n) => {
          const r = n.member.id === selectedId || n.member.id === hoveredId ? nodeR + 4 : nodeR;
          return (
            <clipPath key={`clip-${n.member.id}`} id={`${uid}-clip-${n.member.id}`}>
              <circle cx={n.x} cy={n.y} r={r - 2} />
            </clipPath>
          );
        })}
      </defs>

      {/* Soft celestial orbital rings */}
      <ellipse cx={cx} cy={cy} rx="228" ry="152" fill="none" stroke="rgba(214,164,95,0.12)" strokeDasharray="3 8" />
      <ellipse cx={cx} cy={cy} rx="146" ry="98" fill="none" stroke="rgba(244,214,154,0.14)" strokeDasharray="2 6" />
      <circle cx={cx} cy={cy} r="78" fill={`url(#${uid}-hub-glow)`} />

      {/* Subtle generational link arcs (Grandparents -> Grandparent pair, Child -> Adults) */}
      {elders.length >= 2 && (
        <path
          d={`M ${elders[0].x} ${elders[0].y} Q ${cx} ${elders[0].y - 26} ${elders[1].x} ${elders[1].y}`}
          fill="none"
          stroke="rgba(244,214,154,0.22)"
          strokeWidth="1.2"
          strokeDasharray="4 6"
        />
      )}
      {children.map((ch) =>
        adults.slice(0, 2).map((ad) => (
          <path
            key={`gen-${ch.member.id}-${ad.member.id}`}
            d={`M ${ad.x} ${ad.y} Q ${(ad.x + ch.x) / 2} ${ch.y - 18} ${ch.x} ${ch.y}`}
            fill="none"
            stroke={
              activeFocusId === ch.member.id || activeFocusId === ad.member.id
                ? "rgba(244,214,154,0.42)"
                : "rgba(214,164,95,0.12)"
            }
            strokeWidth="1"
          />
        )),
      )}

      {/* Primary curved relationship arcs to central Setu hub */}
      {nodes.map((n, idx) => {
        const isHighlighted = n.member.id === selectedId || n.member.id === hoveredId;
        const dimmed = hoverDimActive && n.member.id !== hoveredId;
        const ctrlX = (cx + n.x) / 2 + (n.x < cx ? -24 : n.x > cx ? 24 : 0);
        const ctrlY = (cy + n.y) / 2 + (n.y < cy ? -18 : 18);
        const pathD = `M ${cx} ${cy} Q ${ctrlX} ${ctrlY} ${n.x} ${n.y}`;

        return (
          <g key={`arc-${n.member.id}`}>
            <path
              d={pathD}
              fill="none"
              stroke={isHighlighted ? `url(#${uid}-arc-active)` : "rgba(214,164,95,0.38)"}
              strokeWidth={isHighlighted ? 2.6 : 1.25}
              opacity={dimmed ? 0.25 : 1}
              className="transition-all duration-300"
            />
            {(isHighlighted || idx % 2 === 0) && !dimmed && (
              <circle r={isHighlighted ? 3.2 : 2.1} fill="#FFF6DB" opacity={isHighlighted ? 0.95 : 0.72}>
                <animateMotion dur={isHighlighted ? "3.2s" : "5.8s"} repeatCount="indefinite" path={pathD} />
              </circle>
            )}
          </g>
        );
      })}

      {/* Central Setu Connection Hub */}
      <g>
        <circle
          cx={cx}
          cy={cy}
          r="46"
          fill="none"
          stroke="rgba(244,214,154,0.28)"
          strokeWidth="1"
          strokeDasharray="3 6"
          className="constellation-hub-ring"
        />
        <circle
          cx={cx}
          cy={cy}
          r="38"
          fill="#0d2034"
          stroke="#F4D69A"
          strokeWidth="1.6"
        />
        <foreignObject x={cx - 22} y={cy - 22} width="44" height="28">
          <div className="flex h-full w-full items-center justify-center">
            <SetuEmblemMark className="h-5 w-8 text-[#F4D69A]" />
          </div>
        </foreignObject>
        <text
          x={cx}
          y={cy + 14}
          textAnchor="middle"
          fill="#F4D69A"
          fontSize="9"
          fontWeight="600"
          letterSpacing="1.6"
        >
          SETU
        </text>
        <text x={cx} y={cy + 24} textAnchor="middle" fill="#F3E7D4" opacity="0.68" fontSize="6.8">
          {nodes.length} connected
        </text>
      </g>

      {/* Member Portrait Nodes */}
      {nodes.map((n) => {
        const isSelected = n.member.id === selectedId;
        const isHovered = n.member.id === hoveredId;
        const active = isSelected || isHovered;
        const dimmed = hoverDimActive && !isHovered;
        const r = active ? nodeR + 4 : nodeR;

        return (
          <g
            key={n.member.id}
            role="button"
            tabIndex={0}
            aria-label={`Select ${n.cleanName}, ${n.member.relationship}`}
            onMouseEnter={() => onHover(n.member.id)}
            onMouseLeave={() => onHover(null)}
            onFocus={() => onHover(n.member.id)}
            onBlur={() => onHover(null)}
            onClick={() => onSelect(n.member.id)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onSelect(n.member.id);
              }
            }}
            opacity={dimmed ? 0.42 : 1}
            style={{ cursor: "pointer", transition: "opacity 220ms ease" }}
            className="focus:outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#F4D69A]"
          >
            {active && (
              <circle
                cx={n.x}
                cy={n.y}
                r={r + 8}
                fill="none"
                stroke="rgba(244,214,154,0.4)"
                strokeWidth="1.2"
              />
            )}
            <circle
              cx={n.x}
              cy={n.y}
              r={r}
              fill={active ? "#1C344B" : "#0B1D30"}
              stroke={active ? "#FFF6DB" : "#D6A45F"}
              strokeWidth={active ? 2.6 : 1.5}
            />
            {n.member.photoUrl ? (
              <image
                href={n.member.photoUrl}
                x={n.x - (r - 2)}
                y={n.y - (r - 2)}
                width={(r - 2) * 2}
                height={(r - 2) * 2}
                preserveAspectRatio="xMidYMin slice"
                clipPath={`url(#${uid}-clip-${n.member.id})`}
              />
            ) : (
              <text
                x={n.x}
                y={n.y + 4}
                textAnchor="middle"
                fill="#F4D69A"
                fontSize="12"
                fontWeight="600"
              >
                {n.initials}
              </text>
            )}

            {/* Tier-aware readable name + relationship pill */}
            <text
              x={n.x}
              y={n.y + r + 15}
              textAnchor="middle"
              fill={active ? "#FFF6DB" : "#F3E7D4"}
              fontSize={active ? "11.5" : "10.5"}
              fontWeight={active ? "600" : "500"}
            >
              {n.shortName}
            </text>
            <text
              x={n.x}
              y={n.y + r + 26}
              textAnchor="middle"
              fill="#F4D69A"
              opacity={active ? 0.96 : 0.68}
              fontSize="7.8"
            >
              {n.member.customRelationship || n.member.relationship}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export function FamilyConstellation({
  members,
  selectedMemberId,
  sharedMemoriesCount,
  pendingInvitesCount,
  recentActivityCount,
  activeStat = null,
  onSelectMember,
  onSelectStat,
}: FamilyConstellationProps) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [zoom, setZoom] = useState(1);
  const dialogRef = useRef<HTMLDialogElement | null>(null);

  const nodes = useMemo(() => layoutMembers(members, 320, 206), [members]);
  const hoveredNode = nodes.find((n) => n.member.id === hoveredId) ?? null;

  const elders = nodes.filter((n) => n.tier === "elder");
  const adults = nodes.filter((n) => n.tier === "adult");
  const children = nodes.filter((n) => n.tier === "child");

  const openExpanded = () => {
    setZoom(1);
    setExpanded(true);
    dialogRef.current?.showModal?.();
  };

  const closeExpanded = () => {
    setExpanded(false);
    dialogRef.current?.close?.();
  };

  return (
    <div
      className="portal-on-dark-scrim relative flex flex-col overflow-hidden rounded-3xl border border-[#D6A45F]/28 p-5 shadow-[0_18px_46px_rgb(4_10_18_/_40%)] sm:p-6"
      style={{
        background:
          "radial-gradient(ellipse 84% 78% at 50% 44%, #11263d 0%, #081522 68%, #050d17 100%)",
      }}
    >
      {/* Interactive Network Statistics + Expand Control */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2.5">
        <div
          className="flex flex-wrap items-center gap-2 text-[0.68rem]"
          role="group"
          aria-label="Family Circle statistics"
        >
          {[
            {
              key: "connected" as const,
              label: `${members.length} connected`,
              aria: `Show ${members.length} connected family member${members.length === 1 ? "" : "s"}`,
              Icon: Users,
              accent: false,
            },
            {
              key: "memories" as const,
              label: `${sharedMemoriesCount} memories`,
              aria: `Show ${sharedMemoriesCount} shared famil${sharedMemoriesCount === 1 ? "y memory" : "y memories"}`,
              Icon: BookHeart,
              accent: false,
            },
            {
              key: "invitations" as const,
              label: `${pendingInvitesCount} pending invite${pendingInvitesCount === 1 ? "" : "s"}`,
              aria: `Show ${pendingInvitesCount} pending invitation${pendingInvitesCount === 1 ? "" : "s"}`,
              Icon: Link2,
              accent: pendingInvitesCount > 0,
            },
            {
              key: "updates" as const,
              label: `${recentActivityCount} updates`,
              aria: `Show ${recentActivityCount} recent family update${recentActivityCount === 1 ? "" : "s"}`,
              Icon: Activity,
              accent: false,
            },
          ].map(({ key, label, aria, Icon, accent }) => {
            const isActive = activeStat === key;
            return (
              <button
                key={key}
                type="button"
                aria-label={aria}
                aria-pressed={isActive}
                onClick={() => onSelectStat?.(key)}
                className={`inline-flex min-h-8 items-center gap-1.5 rounded-full border px-3 py-1 font-medium transition duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F4D69A] active:scale-[0.97] ${
                  isActive
                    ? "border-[#F4D69A] bg-[#D6A45F]/24 text-[#FFF6DB] shadow-[0_0_16px_rgb(244_214_154_/_20%)]"
                    : accent
                      ? "border-[#C87958]/50 bg-[#C87958]/16 text-[#F4D69A] hover:border-[#F4D69A] hover:bg-[#C87958]/24"
                      : "border-[#D6A45F]/28 bg-[#081522]/78 text-[#F3E7D4]/88 hover:border-[#F4D69A]/70 hover:bg-[#10243A]/85 hover:text-[#FFF6DB]"
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        {members.length > 0 && (
          <button
            type="button"
            onClick={openExpanded}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#D6A45F]/34 bg-[#081522]/78 px-3 py-1.5 text-[0.7rem] font-medium text-[#F4D69A] transition hover:border-[#F4D69A]"
          >
            <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Expand canvas</span>
          </button>
        )}
      </div>

      {/* Desktop/Tablet Interactive Constellation Canvas */}
      <div className="relative hidden flex-1 items-center justify-center sm:flex">
        <ConstellationSvg
          nodes={nodes}
          cx={320}
          cy={206}
          selectedId={selectedMemberId}
          hoveredId={hoveredId}
          onHover={setHoveredId}
          onSelect={onSelectMember}
        />

        {/* Crisp hover preview pill */}
        {hoveredNode && (
          <div className="pointer-events-none absolute top-2 left-1/2 -translate-x-1/2 rounded-full border border-[#F4D69A]/45 bg-[#081522]/92 px-3.5 py-1 text-[0.7rem] text-[#FFF6DB] shadow-xl">
            <span className="font-semibold text-[#F4D69A]">{hoveredNode.cleanName}</span>
            <span className="text-[#F3E7D4]/75">
              {" "}
              · {hoveredNode.member.relationship} ·{" "}
              {getLocaleOption(hoveredNode.member.preferredLanguage).nativeLabel}
            </span>
          </div>
        )}
      </div>

      {/* Mobile Touch-Friendly Generational Constellation */}
      <div className="space-y-4 sm:hidden">
        {[
          { label: "Grandparents", list: elders },
          { label: "Parents & Adults", list: adults },
          { label: "Children & Youngest", list: children },
        ]
          .filter((tier) => tier.list.length > 0)
          .map((tier) => (
            <div key={tier.label} className="space-y-2">
              <p className="text-[0.66rem] font-medium tracking-[0.14em] text-[#F4D69A]/82 uppercase">
                {tier.label}
              </p>
              <div className="grid grid-cols-2 gap-2.5">
                {tier.list.map((n) => {
                  const selected = n.member.id === selectedMemberId;
                  return (
                    <button
                      key={n.member.id}
                      type="button"
                      onClick={() => onSelectMember(n.member.id)}
                      className={`flex items-center gap-2.5 rounded-2xl border p-2.5 text-left transition ${
                        selected
                          ? "border-[#F4D69A] bg-[#D6A45F]/18"
                          : "border-[#D6A45F]/22 bg-[#081522]/55"
                      }`}
                    >
                      <span className="relative h-10 w-10 shrink-0 overflow-hidden rounded-full border border-[#D6A45F]/55">
                        {n.member.photoUrl ? (
                          <Image
                            src={n.member.photoUrl}
                            alt={n.cleanName}
                            fill
                            sizes="44px"
                            className="object-cover object-top"
                          />
                        ) : (
                          <span className="flex h-full w-full items-center justify-center bg-[#10243A] text-xs font-semibold text-[#F4D69A]">
                            {n.initials}
                          </span>
                        )}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-medium text-[#F3E7D4]">{n.shortName}</p>
                        <p className="truncate text-[0.64rem] text-[#F4D69A]/76">
                          {n.member.relationship}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
      </div>

      {members.length === 0 && (
        <p className="mt-2 text-center text-xs text-[#F3E7D4]/60">
          Add members or load the sample family to illuminate your constellation.
        </p>
      )}

      {/* Expanded Full-Screen Constellation Canvas Modal */}
      <dialog
        ref={dialogRef}
        aria-label="Expanded family constellation canvas"
        className="setu-dialog"
        style={{ maxInlineSize: "min(68rem, calc(100dvw - 2rem))" }}
        onCancel={(e) => {
          e.preventDefault();
          closeExpanded();
        }}
      >
        {expanded && (
          <div
            className="portal-on-dark-scrim flex max-h-[88dvh] flex-col overflow-hidden rounded-3xl border border-[#F4D69A]/36 shadow-[0_32px_96px_rgb(2_6_12_/_90%)]"
            style={{ background: "radial-gradient(ellipse 80% 70% at 50% 45%, #11263d 0%, #06101c 100%)" }}
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#D6A45F]/20 px-6 py-4">
              <div>
                <h2 className="font-[family-name:var(--font-display)] text-2xl font-medium text-[#F3E7D4]">
                  Family Constellation
                </h2>
                <p className="text-xs text-[#F4D69A]/78">
                  {members.length} connected · {sharedMemoriesCount} shared memories · {pendingInvitesCount} pending invite{pendingInvitesCount === 1 ? "" : "s"}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(0.75, +(z - 0.15).toFixed(2)))}
                  aria-label="Zoom out"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#D6A45F]/30 text-[#F4D69A] hover:border-[#F4D69A]"
                >
                  <Minus className="h-4 w-4" aria-hidden="true" />
                </button>
                <span className="min-w-[44px] text-center text-xs text-[#F3E7D4]/80">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(1.45, +(z + 0.15).toFixed(2)))}
                  aria-label="Zoom in"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#D6A45F]/30 text-[#F4D69A] hover:border-[#F4D69A]"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setZoom(1)}
                  aria-label="Reset view"
                  className="inline-flex h-9 items-center gap-1 rounded-full border border-[#D6A45F]/30 px-3 text-xs text-[#F3E7D4] hover:border-[#F4D69A]"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  Fit
                </button>
                <button
                  type="button"
                  onClick={closeExpanded}
                  aria-label="Close expanded canvas"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#D6A45F]/30 text-[#F3E7D4] hover:border-[#F4D69A]"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto p-6">
              <div
                className="mx-auto transition-all duration-300"
                style={{ width: `${Math.round(zoom * 760)}px`, maxWidth: zoom <= 1 ? "100%" : "none" }}
              >
                <ConstellationSvg
                  nodes={nodes}
                  cx={320}
                  cy={206}
                  selectedId={selectedMemberId}
                  hoveredId={hoveredId}
                  onHover={setHoveredId}
                  onSelect={(id) => {
                    onSelectMember(id);
                    closeExpanded();
                  }}
                  large
                />
              </div>
            </div>
          </div>
        )}
      </dialog>
    </div>
  );
}
