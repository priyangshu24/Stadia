import { randomBytes } from "node:crypto";
const ALPHA = "23456789ABCDEFGHJKMNPQRSTUVWXYZ"; // no 0/O/1/I/L
/** Human-friendly random reference, e.g. STD-7K3Q-9XPA. Not a credential. */
export function makeReference(prefix: string, groups = 2) {
  const b = randomBytes(groups * 4);
  const chars = [...b].map((x) => ALPHA[x % ALPHA.length]).join("");
  return `${prefix}-${chars.match(/.{4}/g)!.join("-")}`;
}
