import type { Route } from "./graph";

export interface CandidateGate { id: string; code: string; status: "OPEN" | "CLOSED" | "DISABLED"; servesSeat: boolean; route: Route | null; stepFreeRoute: Route | null }

/**
 * Nearest *suitable* gate for a seat: the gate must serve the seat's stand/block, be OPEN and (for an
 * accessible seat) have a step-free route. Among those, the shortest walking route wins; ties break on
 * gate code so the choice is stable. Returns null if no gate qualifies.
 */
export function chooseGate(cands: CandidateGate[], needsStepFree: boolean) {
  const ok = cands
    .filter((c) => c.servesSeat && c.status === "OPEN")
    .map((c) => ({ c, r: needsStepFree ? c.stepFreeRoute : c.route }))
    .filter((x): x is { c: CandidateGate; r: Route } => !!x.r)
    .sort((a, b) => a.r.distanceM - b.r.distanceM || a.c.code.localeCompare(b.c.code));
  return ok[0] ? { gate: ok[0].c, route: ok[0].r } : null;
}
