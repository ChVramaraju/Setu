import type { ReactNode } from "react";

export function SkeletonCard({ lines = 3 }: { lines?: number }) {
  return (
    <div className="portal-surface rounded-3xl p-5 space-y-3" aria-busy="true" aria-label="Loading">
      <div className="portal-skeleton h-4 w-28" />
      <div className="portal-skeleton h-6 w-2/3" />
      {Array.from({ length: lines }).map((_, i) => (
        <div key={i} className="portal-skeleton h-3.5 w-full" />
      ))}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="portal-surface flex flex-col items-center justify-center rounded-3xl px-6 py-10 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[#D6A45F]/30 bg-[#10243A]/70 text-[#F4D69A]">
        {icon}
      </span>
      <h3 className="mt-4 font-[family-name:var(--font-display)] text-2xl font-medium text-[#F3E7D4]">
        {title}
      </h3>
      <p className="mt-1.5 max-w-md text-xs leading-relaxed text-[#F3E7D4]/68">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function IntegrationBadge({
  label,
  tone = "local",
}: {
  label: string;
  tone?: "local" | "backend" | "locked" | "demo";
}) {
  const styles =
    tone === "locked"
      ? "border-[#C87958]/50 bg-[#C87958]/16 text-[#F5B09A]"
      : tone === "backend"
        ? "border-[#D6A45F]/32 bg-[#10243A]/72 text-[#F3E7D4]/78"
        : "border-[#F4D69A]/38 bg-[#D6A45F]/14 text-[#F4D69A]";

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[0.65rem] font-medium tracking-[0.06em] ${styles}`}
    >
      {label}
    </span>
  );
}
