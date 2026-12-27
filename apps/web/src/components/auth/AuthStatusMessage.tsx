import { AlertCircle, CheckCircle2, Info } from "lucide-react";

export type AuthStatusTone = "error" | "success" | "info";

interface AuthStatusMessageProps {
  tone: AuthStatusTone;
  message: string;
}

export function AuthStatusMessage({ tone, message }: AuthStatusMessageProps) {
  const styles =
    tone === "error"
      ? "border-[#E3947E]/50 bg-[#2E1A1F]/70 text-[#FFE8DF]"
      : tone === "success"
        ? "border-[#F4D69A]/50 bg-[#1B2B2E]/70 text-[#FFF3D1]"
        : "border-[#D6A45F]/36 bg-[#0C1D30]/74 text-[#F3E7D4]/90";

  const Icon = tone === "error" ? AlertCircle : tone === "success" ? CheckCircle2 : Info;

  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      aria-live={tone === "error" ? "assertive" : "polite"}
      className={`flex items-start gap-2.5 rounded-2xl border px-3.5 py-2.5 text-[0.8rem] leading-relaxed backdrop-blur-sm ${styles}`}
    >
      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-[#F4D69A]" aria-hidden="true" />
      <span>{message}</span>
    </div>
  );
}
