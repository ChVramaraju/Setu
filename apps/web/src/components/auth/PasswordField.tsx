"use client";

import { useState, type RefObject } from "react";
import { AlertCircle, Eye, EyeOff, Lock } from "lucide-react";

interface PasswordFieldProps {
  id: string;
  name: string;
  label: string;
  placeholder: string;
  value: string;
  autoComplete: "current-password" | "new-password";
  enterKeyHint?: "next" | "done";
  error?: string;
  describedById?: string;
  inputRef?: RefObject<HTMLInputElement | null>;
  onChange: (value: string) => void;
  onBlur?: () => void;
  disabled?: boolean;
}

/**
 * Accessible, translucent champagne-rimmed password input field.
 * Allows pasting, provides keyboard-accessible show/hide toggle with `aria-pressed`,
 * and links error IDs in `aria-describedby` strictly while invalid.
 */
export function PasswordField({
  id,
  name,
  label,
  placeholder,
  value,
  autoComplete,
  enterKeyHint = "done",
  error,
  describedById,
  inputRef,
  onChange,
  onBlur,
  disabled = false,
}: PasswordFieldProps) {
  const [shown, setShown] = useState(false);
  const errorId = `${id}-error`;
  const toggleHintId = `${id}-toggle-hint`;

  const describedBy = [describedById, error ? errorId : null].filter(Boolean).join(" ") || undefined;

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <div className="relative">
        <Lock
          className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#D6A45F]/82"
          aria-hidden="true"
        />
        <input
          ref={inputRef}
          id={id}
          name={name}
          type={shown ? "text" : "password"}
          autoComplete={autoComplete}
          enterKeyHint={enterKeyHint}
          required
          disabled={disabled}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onBlur={onBlur}
          placeholder={placeholder}
          aria-invalid={error ? "true" : "false"}
          aria-describedby={describedBy}
          className={`min-h-12 w-full rounded-full border bg-[#0A192A]/58 pl-11 pr-12 text-[0.95rem] text-[#F3E7D4] placeholder:text-[#F3E7D4]/52 backdrop-blur-md transition-all duration-200 focus:bg-[#0D2136]/74 focus:outline-none ${
            error
              ? "border-[#E3947E]/80 shadow-[0_0_0_1px_rgba(227,148,126,0.3)]"
              : "border-[#D6A45F]/42 hover:border-[#D6A45F]/68 focus:border-[#F4D69A] focus:shadow-[0_0_24px_rgba(244,214,154,0.22)]"
          }`}
        />
        <button
          type="button"
          onClick={() => setShown((prev) => !prev)}
          aria-pressed={shown}
          aria-label="Show password"
          aria-describedby={toggleHintId}
          disabled={disabled}
          className="absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full text-[#F3E7D4]/68 transition-colors hover:bg-[#D6A45F]/14 hover:text-[#F4D69A] cursor-pointer"
        >
          {shown ? (
            <EyeOff className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Eye className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
        <span id={toggleHintId} className="sr-only">
          Toggles visible password characters on screen.
        </span>
      </div>
      {error ? (
        <p id={errorId} className="flex items-center gap-1.5 pl-4 text-xs text-[#FFC9B8]">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </p>
      ) : null}
    </div>
  );
}
