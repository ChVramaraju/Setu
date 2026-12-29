import { ShieldCheck } from "lucide-react";

export function AuthFooter() {
  return (
    <div className="mt-6 flex items-center justify-center gap-3 text-[0.74rem] tracking-[0.02em] text-[#F3E7D4]/68">
      <span className="h-px flex-1 bg-gradient-to-r from-transparent to-[#D6A45F]/30" aria-hidden="true" />
      <span className="inline-flex shrink-0 items-center gap-1.5">
        <ShieldCheck className="h-3.5 w-3.5 text-[#D6A45F]" aria-hidden="true" />
        <span>Your family&rsquo;s moments stay yours.</span>
      </span>
      <span className="h-px flex-1 bg-gradient-to-l from-transparent to-[#D6A45F]/30" aria-hidden="true" />
    </div>
  );
}
