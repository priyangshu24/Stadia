/**
 * Original line-art illustrations for the landing page (decorative SVG, no external assets).
 * Palette follows the design tokens: pitch green, volt blue, warn amber on the dark surface.
 */
const G = "#2bf07f", B = "#3da9ff", A = "#ffc53d", L = "rgba(255,255,255,0.14)", M = "rgba(255,255,255,0.45)";

/** Step 1 — isometric stadium bowl. */
export function IlluStadium({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 240 150" className={className} aria-hidden>
      <ellipse cx="120" cy="80" rx="108" ry="58" fill="rgba(61,169,255,0.06)" stroke={L} />
      <ellipse cx="120" cy="80" rx="88" ry="45" fill="none" stroke={L} strokeDasharray="3 4" />
      {Array.from({ length: 24 }, (_, i) => {
        const a = (i / 24) * Math.PI * 2, x1 = 120 + Math.cos(a) * 70, y1 = 80 + Math.sin(a) * 36, x2 = 120 + Math.cos(a) * 104, y2 = 80 + Math.sin(a) * 56;
        return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke={i % 6 === 0 ? B : L} strokeWidth={i % 6 === 0 ? 1.6 : 1} />;
      })}
      <rect x="76" y="60" width="88" height="40" rx="4" fill="rgba(43,240,127,0.18)" stroke={G} transform="skewX(-12) translate(17 0)" />
      <line x1="120" y1="60" x2="116" y2="100" stroke={G} strokeOpacity="0.7" />
      <circle cx="118" cy="80" r="7" fill="none" stroke={G} strokeOpacity="0.7" />
      <path className="anim-dash" d="M190 30 q14 -8 24 4" fill="none" stroke={M} strokeDasharray="2 3" />
      <path d="M210 26 l6 8 -10 1z" fill={M} />
    </svg>
  );
}

/** Step 2 — the pitch from a seat, with sightline. */
export function IlluView({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 240 150" className={className} aria-hidden>
      <path d="M8 140 L232 140 L178 62 L62 62 Z" fill="rgba(43,240,127,0.16)" stroke={G} strokeOpacity="0.7" />
      <path d="M120 62 L120 140" stroke={G} strokeOpacity="0.5" />
      <ellipse cx="120" cy="96" rx="22" ry="9" fill="none" stroke={G} strokeOpacity="0.5" />
      <path d="M80 62 L72 80 L168 80 L160 62" fill="none" stroke={G} strokeOpacity="0.4" />
      {[0, 1, 2, 3].map((r) => <path key={r} d={`M${2 + r * 6} ${40 - r * 9} L${238 - r * 6} ${40 - r * 9}`} stroke={L} strokeWidth="5" strokeLinecap="round" />)}
      <circle cx="120" cy="22" r="5" fill={B} />
      <path className="anim-dash" d="M120 27 L84 120 M120 27 L156 120" stroke={B} strokeDasharray="3 3" />
      <rect x="150" y="8" width="70" height="20" rx="4" fill="rgba(61,169,255,0.15)" stroke={B} />
      <text x="185" y="22" textAnchor="middle" fontSize="9" fill={B} fontFamily="ui-monospace,monospace">19° · 17 m</text>
    </svg>
  );
}

/** Step 3 — seat grid with live states and two selected seats. */
export function IlluSeats({ className }: { className?: string }) {
  const rows = 6, cols = 12;
  const state = (r: number, c: number) => (r === 3 && (c === 5 || c === 6) ? "sel" : (r * 7 + c * 3) % 11 === 0 ? "sold" : (r + c * 5) % 13 === 0 ? "held" : "free");
  const fill = { sel: B, sold: "#4a5260", held: A, free: "rgba(43,240,127,0.75)" } as const;
  return (
    <svg viewBox="0 0 240 150" className={className} aria-hidden>
      {Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => {
        const x = 18 + c * 17 + (r % 2) * 3, y = 18 + r * 19, s = state(r, c);
        return <rect key={`${r}-${c}`} x={x} y={y} width="12" height="12" rx="3" fill={fill[s]} opacity={s === "free" ? 0.55 : 1} />;
      }))}
      <path className="anim-bob" d="M128 82 l10 22 4-9 9-3z" fill="#fff" stroke="#07090c" strokeWidth="1.2" />
      <rect x="60" y="126" width="120" height="18" rx="9" fill="rgba(61,169,255,0.15)" stroke={B} />
      <text x="120" y="138" textAnchor="middle" fontSize="9" fill={B} fontFamily="ui-sans-serif,system-ui">2 seats · held 08:00</text>
    </svg>
  );
}

/** Step 4 — ticket with QR and gate. */
export function IlluTicket({ className }: { className?: string }) {
  const qr = [0b1110111, 0b1010101, 0b1110111, 0b0001000, 0b1101011, 0b1010110, 0b1110101];
  return (
    <svg viewBox="0 0 240 150" className={className} aria-hidden>
      <path d="M30 20 h180 a6 6 0 0 1 6 6 v34 a10 10 0 0 0 0 20 v44 a6 6 0 0 1 -6 6 h-180 a6 6 0 0 1 -6 -6 v-44 a10 10 0 0 0 0 -20 v-34 a6 6 0 0 1 6 -6z" fill="rgba(255,255,255,0.04)" stroke={L} />
      <line x1="150" y1="28" x2="150" y2="122" stroke={L} strokeDasharray="3 4" />
      <rect x="40" y="36" width="70" height="8" rx="2" fill={M} />
      <rect x="40" y="52" width="96" height="6" rx="2" fill={L} />
      <rect x="40" y="64" width="80" height="6" rx="2" fill={L} />
      <rect className="anim-blink" x="40" y="88" width="54" height="22" rx="5" fill="rgba(43,240,127,0.15)" stroke={G} />
      <text x="67" y="103" textAnchor="middle" fontSize="10" fontWeight="700" fill={G} fontFamily="ui-sans-serif,system-ui">GATE S1</text>
      <rect x="160" y="40" width="46" height="46" rx="4" fill="#fff" />
      {qr.map((row, y) => Array.from({ length: 7 }, (_, x) => ((row >> (6 - x)) & 1 ? <rect key={`${x}-${y}`} x={163 + x * 5.7} y={43 + y * 5.7} width="5.2" height="5.2" fill="#07090c" /> : null)))}
      <text x="183" y="102" textAnchor="middle" fontSize="8" fill={M} fontFamily="ui-sans-serif,system-ui">Gate-entry QR</text>
    </svg>
  );
}

/** Gate section — stadium outline, eight gates, assigned gate and walking route to a block. */
export function IlluGateRoute({ className }: { className?: string }) {
  const gates = [[120, 14, "N1"], [200, 14, "N2"], [306, 92, "E1"], [306, 148, "E2"], [200, 226, "S1"], [120, 226, "S2"], [14, 148, "W1"], [14, 92, "W2"]] as const;
  return (
    <svg viewBox="0 0 320 240" className={className} role="img" aria-label="Illustration: the assigned gate and the walking route to your block">
      <rect x="36" y="34" width="248" height="172" rx="70" fill="rgba(61,169,255,0.05)" stroke={L} />
      <rect x="58" y="54" width="204" height="132" rx="52" fill="none" stroke={L} strokeDasharray="4 5" />
      <rect x="96" y="82" width="128" height="76" rx="6" fill="rgba(43,240,127,0.14)" stroke={G} strokeOpacity="0.6" />
      <line x1="160" y1="82" x2="160" y2="158" stroke={G} strokeOpacity="0.4" />
      <circle cx="160" cy="120" r="12" fill="none" stroke={G} strokeOpacity="0.4" />
      <path d="M70 40 l40 -8 M250 200 l-40 8" stroke="#ff5d5d" strokeWidth="3" strokeLinecap="round" />
      <path className="anim-dash" d="M200 226 C 205 205, 240 200, 250 186 S 262 170, 246 160" fill="none" stroke={B} strokeWidth="2.5" strokeDasharray="6 5" />
      <rect x="232" y="150" width="30" height="16" rx="4" fill={B} />
      <text x="247" y="161" textAnchor="middle" fontSize="8" fontWeight="700" fill="#07090c" fontFamily="ui-sans-serif,system-ui">S02</text>
      {gates.map(([x, y, code]) => (
        <g key={code}>
          <circle cx={x} cy={y} r={code === "S1" ? 11 : 8} fill={code === "S1" ? G : "rgba(255,255,255,0.08)"} stroke={code === "S1" ? G : M} />
          <text x={x} y={y + 3} textAnchor="middle" fontSize="7" fontWeight="700" fill={code === "S1" ? "#07090c" : M} fontFamily="ui-sans-serif,system-ui">{code}</text>
        </g>
      ))}
    </svg>
  );
}
