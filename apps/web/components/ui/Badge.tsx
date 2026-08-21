import { cn } from "@/lib/utils";
import type { StatusTone } from "@/lib/utils";

const TONE_STYLES: Record<StatusTone, string> = {
  neutral: "bg-surface-muted text-muted border-border",
  info: "bg-info-soft text-info border-transparent",
  warning: "bg-warning-soft text-warning border-transparent",
  success: "bg-success-soft text-success border-transparent",
  danger: "bg-danger-soft text-danger border-transparent",
};

export function Badge({
  tone = "neutral",
  className,
  children,
  pulse,
}: {
  tone?: StatusTone;
  className?: string;
  children: React.ReactNode;
  pulse?: boolean;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium",
        TONE_STYLES[tone],
        className,
      )}
    >
      {pulse ? (
        <span
          className={cn(
            "h-1.5 w-1.5 rounded-full animate-pulse-dot",
            tone === "neutral" ? "bg-muted" : "bg-current",
          )}
        />
      ) : null}
      {children}
    </span>
  );
}
