/** Static perspective illustration of a view from the stands (original artwork, decorative). */
export function SeatViewIllustration({ className }: { className?: string }) {
  // Pitch corners in screen space (perspective trapezoid).
  const near = { l: -40, r: 680, y: 330 }, far = { l: 150, r: 490, y: 150 };
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
  const xAt = (u: number, v: number) => lerp(lerp(near.l, near.r, u), lerp(far.l, far.r, u), v);
  const yAt = (v: number) => lerp(near.y, far.y, Math.pow(v, 0.85));
  const P = (u: number, v: number) => `${xAt(u, v).toFixed(1)},${yAt(v).toFixed(1)}`;
  const stripes = Array.from({ length: 10 }, (_, i) => i);
  return (
    <svg viewBox="0 0 640 400" className={className} role="img" aria-label="Illustration: the pitch seen from a seat in the lower tier">
      <defs>
        <linearGradient id="sv-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#05070a" /><stop offset="1" stopColor="#0d1620" /></linearGradient>
        <radialGradient id="sv-glow" cx="0.5" cy="0.2" r="0.7"><stop offset="0" stopColor="#bfe6ff" stopOpacity="0.25" /><stop offset="1" stopColor="#bfe6ff" stopOpacity="0" /></radialGradient>
      </defs>
      <rect width="640" height="400" fill="url(#sv-sky)" />
      {/* far stand */}
      <path d="M60 150 L580 150 L620 60 L20 60 Z" fill="#141a22" />
      {Array.from({ length: 9 }, (_, r) => <path key={r} d={`M${60 - r * 4.4} ${150 - r * 10} L${580 + r * 4.4} ${150 - r * 10}`} stroke="#243042" strokeWidth="4" />)}
      <path d="M0 52 L640 52 L640 40 L0 40 Z" fill="#dff3ff" opacity="0.85" />
      <rect width="640" height="200" fill="url(#sv-glow)" />
      {/* pitch with mowing stripes */}
      {stripes.map((i) => (
        <polygon key={i} points={`${P(i / 10, 0)} ${P((i + 1) / 10, 0)} ${P((i + 1) / 10, 1)} ${P(i / 10, 1)}`} fill={i % 2 ? "#1d7a36" : "#228a3e"} />
      ))}
      <g fill="none" stroke="#fff" strokeOpacity="0.85" strokeWidth="1.6">
        <polygon points={`${P(0.02, 0.04)} ${P(0.98, 0.04)} ${P(0.98, 0.98)} ${P(0.02, 0.98)}`} />
        <path d={`M${P(0.5, 0.04)} L${P(0.5, 0.98)}`} />
        <ellipse cx={xAt(0.5, 0.5)} cy={yAt(0.5)} rx="62" ry="20" />
        <polygon points={`${P(0.02, 0.3)} ${P(0.18, 0.3)} ${P(0.18, 0.72)} ${P(0.02, 0.72)}`} />
        <polygon points={`${P(0.82, 0.3)} ${P(0.98, 0.3)} ${P(0.98, 0.72)} ${P(0.82, 0.72)}`} />
      </g>
      {/* rows of seats in front of the viewer */}
      {[0, 1, 2].map((r) => (
        <g key={r}>
          <rect x="0" y={340 + r * 22} width="640" height="22" fill={r % 2 ? "#161c25" : "#1a212c"} />
          {Array.from({ length: 22 }, (_, k) => <rect key={k} x={k * 30 + (r % 2) * 15 - 6} y={330 + r * 22} width="22" height="16" rx="4" fill="#2b3546" />)}
        </g>
      ))}
    </svg>
  );
}
