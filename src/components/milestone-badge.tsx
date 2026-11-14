import { Award } from "lucide-react";
import { badgeSrc } from "@/lib/art";
import type { Milestone, MilestoneProgress } from "@/lib/milestones";
import { cn } from "@/lib/utils";

type MilestoneBadgeProps = {
  milestone: Milestone;
  progress: MilestoneProgress;
  /** Diameter in px. The Art kit board's reference size is 112. */
  size?: number;
  className?: string;
};

/**
 * Round milestone badge: art cropped to a circle, a progress ring, and a
 * number chip for count milestones. Not interactive; wrap it in a button or
 * link where it needs to be.
 */
export function MilestoneBadge({ milestone, progress, size = 112, className }: MilestoneBadgeProps) {
  const s = size / 112;
  const { got, of, unlocked } = progress;
  const frac = of > 0 ? Math.min(1, got / of) : 0;

  const stroke = Math.max(2, 3 * s);
  const r = (size - stroke) / 2;
  const circumference = 2 * Math.PI * r;
  const inset = stroke + 5 * s;

  const src = badgeSrc(milestone.id);
  const chip = milestone.rule.kind === "count" ? milestone.rule.n : null;
  const chipFont = Math.max(10, 14 * s);

  return (
    <div
      role="img"
      aria-label={`${milestone.name} milestone, ${unlocked ? "unlocked" : `${got} of ${of}`}`}
      className={cn("relative shrink-0 select-none", className)}
      style={{ width: size, height: size }}
    >
      <svg aria-hidden className="absolute inset-0 -rotate-90" width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--border)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="var(--accent)"
          strokeWidth={stroke}
          strokeLinecap={frac > 0 && frac < 1 ? "round" : "butt"}
          strokeDasharray={`${(frac * circumference).toFixed(2)} ${circumference.toFixed(2)}`}
        />
      </svg>

      <div
        aria-hidden
        className="absolute overflow-hidden rounded-full"
        style={{ inset, ...(unlocked ? {} : { filter: "grayscale(1)", opacity: 0.5 }) }}
      >
        {src ? (
          // eslint-disable-next-line @next/next/no-img-element -- art is pre-sized by scripts/import-art.ts
          <img
            src={src}
            alt=""
            loading="lazy"
            decoding="async"
            draggable={false}
            className="block size-full scale-[1.14] object-cover"
          />
        ) : (
          <div className="flex size-full items-center justify-center bg-primary text-primary-foreground">
            <Award style={{ width: "46%", height: "46%" }} strokeWidth={1.75} />
          </div>
        )}
      </div>

      {chip !== null && (
        <span
          aria-hidden
          className="absolute left-1/2 -translate-x-1/2 rounded-full bg-foreground text-center font-display font-bold leading-none text-background tabular-nums"
          style={{
            bottom: -8 * s,
            minWidth: Math.max(22, 30 * s),
            fontSize: chipFont,
            padding: `${Math.max(2, 3 * s)}px ${Math.max(5, 8 * s)}px`,
            boxShadow: `0 0 0 ${Math.max(1.5, 2 * s)}px var(--background)`,
          }}
        >
          {chip}
        </span>
      )}
    </div>
  );
}
