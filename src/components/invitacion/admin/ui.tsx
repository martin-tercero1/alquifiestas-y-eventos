"use client";

/**
 * Small form primitives for the couple's page, in the invitation's palette.
 * Tap targets are ≥ 44px; type is ≥ 16px so iOS never zooms into a field.
 */

export const btn = {
  primary:
    "inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-[var(--inv-olive)] px-5 text-base font-semibold text-[var(--inv-paper)] transition-colors hover:bg-[var(--inv-olive-dark)] disabled:cursor-not-allowed disabled:opacity-40",
  secondary:
    "inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-[var(--inv-rule)] bg-[var(--inv-card)] px-4 text-sm font-semibold text-[var(--inv-olive)] transition-colors hover:border-[var(--inv-olive)] disabled:opacity-40",
  quiet:
    "inline-flex min-h-11 items-center px-2 text-sm text-[var(--inv-ink-soft)] underline underline-offset-4 hover:text-[var(--inv-ink)]",
  danger:
    "inline-flex min-h-11 items-center px-2 text-sm font-semibold text-[#9b3a24] underline underline-offset-4",
};

const inputCls =
  "w-full rounded-[3px] border border-[var(--inv-rule)] bg-[var(--inv-paper)] px-3.5 py-2.5 text-base text-[var(--inv-ink)] outline-none focus:border-[var(--inv-olive)] focus:ring-2 focus:ring-[var(--inv-tint)]";

export function Field({
  label,
  hint,
  value,
  onChange,
  type = "text",
  placeholder,
  maxLength,
  inputMode,
}: {
  label: string;
  hint?: string;
  value: string;
  onChange: (v: string) => void;
  type?: "text" | "time" | "date" | "url" | "tel" | "number";
  placeholder?: string;
  maxLength?: number;
  inputMode?: React.HTMLAttributes<HTMLInputElement>["inputMode"];
}) {
  return (
    <label className="grid gap-1.5">
      <span className="text-sm font-semibold text-[var(--inv-ink)]">{label}</span>
      <input
        type={type}
        value={value}
        placeholder={placeholder}
        maxLength={maxLength}
        inputMode={inputMode}
        onChange={(e) => onChange(e.target.value)}
        className={inputCls}
      />
      {hint ? <span className="text-xs text-[var(--inv-ink-soft)]">{hint}</span> : null}
    </label>
  );
}

export function Area({
  label,
  hint,
  value,
  onChange,
  rows = 3,
  maxLength,
  placeholder,
}: {
  label: string;
  hint?: string;
  value: string;
  onChange: (v: string) => void;
  rows?: number;
  maxLength?: number;
  placeholder?: string;
}) {
  return (
    <label className="grid gap-1.5">
      <span className="text-sm font-semibold text-[var(--inv-ink)]">{label}</span>
      <textarea
        value={value}
        rows={rows}
        maxLength={maxLength}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className={`${inputCls} resize-y`}
      />
      {hint ? <span className="text-xs text-[var(--inv-ink-soft)]">{hint}</span> : null}
    </label>
  );
}

export function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <div
      className={`rounded-[3px] border border-[var(--inv-rule)] bg-[var(--inv-card)] px-4 py-5 sm:px-6 ${className}`}
    >
      {children}
    </div>
  );
}

export function Notice({ tone, children }: { tone: "ok" | "error"; children: React.ReactNode }) {
  return (
    <p
      role={tone === "error" ? "alert" : "status"}
      className={`rounded-[3px] px-3.5 py-2.5 text-sm font-semibold ${
        tone === "error" ? "bg-[#f6e2db] text-[#8a3320]" : "bg-[var(--inv-tint)] text-[var(--inv-olive-dark)]"
      }`}
    >
      {children}
    </p>
  );
}

export function WhatsAppGlyph() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.2-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6a2.7 2.7 0 0 0 1.8-1.3 2.2 2.2 0 0 0 .2-1.3c-.1-.1-.3-.2-.6-.3Z" />
    </svg>
  );
}
