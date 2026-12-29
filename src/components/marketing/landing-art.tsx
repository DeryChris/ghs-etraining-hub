/**
 * Vector art for the public pages.
 *
 * One drawing is left: the contour backdrop behind the map of the Upper West.
 * The hero wash, the kente bands and the closing star were decoration standing
 * behind text — they cost a composited SVG layer each and said nothing the copy
 * did not already say. What remains is `aria-hidden`, `pointer-events-none`,
 * painted with SVG gradients over theme tokens, and carries no filter, because a
 * blurred layer is expensive to composite and bleeds over content edges.
 */

/** The backdrop for the map card: contours and a soft corner light. */
export function MapArt() {
  const id = "map";
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      <div
        className="absolute inset-0"
        style={{
          backgroundImage:
            "radial-gradient(70% 60% at 20% 0%, color-mix(in oklab, var(--primary) 16%, transparent), transparent 60%), radial-gradient(60% 50% at 100% 100%, color-mix(in oklab, var(--accent) 18%, transparent), transparent 60%)",
        }}
      />
      <svg className="absolute inset-0 h-full w-full" viewBox="0 0 600 600" preserveAspectRatio="xMidYMid slice" fill="none">
        <defs>
          <linearGradient id={`${id}-ring`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="var(--primary)" stopOpacity="0.26" />
            <stop offset="100%" stopColor="var(--primary)" stopOpacity="0.02" />
          </linearGradient>
        </defs>
        <g stroke={`url(#${id}-ring)`} strokeWidth="1">
          {[70, 120, 170, 220, 270, 320].map((r) => (
            <ellipse key={r} cx="300" cy="300" rx={r * 1.15} ry={r} strokeDasharray={r % 100 === 0 ? "3 7" : undefined} />
          ))}
        </g>
      </svg>
    </div>
  );
}

