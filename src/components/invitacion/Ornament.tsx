import type { ThemeId } from "@/lib/invitations/themes";

/**
 * The divider under the names. Decorative only — hidden from assistive tech.
 *
 * clasico: hairline · diamond · hairline, like an engraved card.
 * rustico: a single hand-drawn olive branch with a few leaves; olive trees and
 * dried branches are what a hacienda wedding in Carazo is decorated with.
 */
export function Ornament({ theme, className = "" }: { theme: ThemeId; className?: string }) {
  if (theme === "rustico") {
    return (
      <div className={`flex justify-center text-[var(--inv-accent)] ${className}`} aria-hidden>
        <svg width="168" height="34" viewBox="0 0 168 34" fill="none" stroke="currentColor" strokeLinecap="round">
          {/* stem: one slightly uneven stroke, as if drawn by hand */}
          <path d="M6 20c22-3 46-6 78-6s56 3 78 7" strokeWidth="1.4" />
          {/* leaves, alternating above and below the stem */}
          {[
            [22, 18, -1],
            [38, 16, 1],
            [54, 15, -1],
            [70, 14, 1],
            [98, 14, -1],
            [114, 15, 1],
            [130, 16, -1],
            [146, 18, 1],
          ].map(([x, y, side], i) => (
            <path
              key={i}
              d={`M${x} ${y}c3 ${-7 * side} 9 ${-9 * side} 12 ${-9 * side}c-1 ${5 * side} -6 ${9 * side} -12 ${9 * side}Z`}
              fill="currentColor"
              fillOpacity={0.22}
              strokeWidth="1.1"
            />
          ))}
          {/* the knot in the middle, where the two branches are tied */}
          <circle cx="84" cy="14" r="2.6" fill="currentColor" stroke="none" />
        </svg>
      </div>
    );
  }

  return (
    <div className={`inv-ornament max-w-[16rem] ${className}`} aria-hidden>
      <svg width="8" height="8" viewBox="0 0 8 8">
        <path d="M4 0 8 4 4 8 0 4Z" fill="currentColor" />
      </svg>
    </div>
  );
}
