import type { TeamDto } from "@/lib/events";
import { cn } from "@stadia/ui/lib/cn";

/**
 * Original, generated team badge — NOT an official crest. A shield in the team's two colours with a
 * pattern picked from the team code and a monogram. Real clubs' crests are their trademarks and are only
 * shown under licence; these badges just make each team recognisable at a glance.
 */
const SECOND: Record<string, string> = {
  MUN: "#111111", FCB: "#0066b2", // real clubs: kit colours only
  ODW: "#0b2545", BGT: "#1a1a1a", MUS: "#f5c518", DLR: "#1d3557", CHF: "#14213d", KOK: "#f2c94c",
  HYC: "#f97316", PUL: "#f5f5f5", INB: "#93c5fd", ING: "#1f2937", NCF: "#f8fafc", SCF: "#facc15",
};
type Pattern = "halves" | "stripes" | "sash" | "chevron" | "hoops" | "quarters";
const PATTERNS: Pattern[] = ["halves", "stripes", "sash", "chevron", "hoops", "quarters"];
const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
const SHIELD = "M32 2 L60 10 V30 C60 48 47 59 32 66 C17 59 4 48 4 30 V10 Z";

function patternEls(p: Pattern, c2: string) {
  switch (p) {
    case "halves": return <rect x="32" y="0" width="32" height="70" fill={c2} />;
    case "stripes": return <>{[10, 26, 42].map((x) => <rect key={x} x={x} y="0" width="8" height="70" fill={c2} />)}</>;
    case "sash": return <path d="M-4 18 L20 -4 L72 52 L48 74 Z" fill={c2} />;
    case "chevron": return <path d="M0 22 L32 42 L64 22 V36 L32 56 L0 36 Z" fill={c2} />;
    case "hoops": return <>{[16, 36, 56].map((y) => <rect key={y} x="0" y={y} width="64" height="8" fill={c2} />)}</>;
    case "quarters": return <><rect x="32" y="0" width="32" height="35" fill={c2} /><rect x="0" y="35" width="32" height="35" fill={c2} /></>;
  }
}

export function TeamCrest({ team, size = "md" }: { team: TeamDto; size?: "sm" | "md" | "lg" }) {
  // Official crest, when one has been supplied with permission (see apps/web/public/crests/README.md).
  if (team.logoUrl) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={team.logoUrl} alt={`${team.name} crest`} className={cn("shrink-0 object-contain drop-shadow-[0_6px_14px_rgba(0,0,0,0.45)]", size === "lg" ? "h-20 w-20" : size === "sm" ? "h-8 w-8" : "h-12 w-12")} />;
  }
  const c1 = team.primaryColor, c2 = SECOND[team.code] ?? "#0b0f14";
  const pattern = PATTERNS[hash(team.code) % PATTERNS.length]!;
  const id = `crest-${team.code}`;
  const mono = team.code.slice(0, 3);
  return (
    <svg viewBox="0 0 64 70" className={cn("shrink-0 drop-shadow-[0_6px_14px_rgba(0,0,0,0.45)]", size === "lg" ? "h-20 w-[73px]" : size === "sm" ? "h-8 w-[29px]" : "h-12 w-11")} role="img" aria-label={`${team.name} badge (unofficial)`}>
      <defs><clipPath id={id}><path d={SHIELD} /></clipPath></defs>
      <g clipPath={`url(#${id})`}>
        <rect width="64" height="70" fill={c1} />
        {patternEls(pattern, c2)}
        <path d="M0 0 H64 V26 C40 18 24 18 0 26 Z" fill="#fff" opacity="0.08" />
      </g>
      <path d={SHIELD} fill="none" stroke="#fff" strokeOpacity="0.85" strokeWidth="2.5" />
      <rect x="11" y="26" width="42" height="18" rx="3" fill="#07090c" opacity="0.78" />
      <text x="32" y="39.5" textAnchor="middle" fontSize="12" fontWeight="800" letterSpacing="0.5" fill="#fff" fontFamily="var(--font-sora), ui-sans-serif, system-ui">{mono}</text>
    </svg>
  );
}
