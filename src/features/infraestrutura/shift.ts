import type { Shift } from "./domain";

// The heartbeat advances even when no mutation invalidates the teams query.
// Evaluate the same half-open window as the database instead of a stale flag.
type Window = Pick<Shift, "starts_at" | "ends_at">;
export function isCurrent({ starts_at, ends_at }: Window, at: string) {
  const now = Date.parse(at);
  return Date.parse(starts_at) <= now && now < Date.parse(ends_at);
}
export function shiftProgress({ starts_at, ends_at }: Window, at: string) {
  const start = Date.parse(starts_at);
  const ratio = (Date.parse(at) - start) / (Date.parse(ends_at) - start);
  return Number.isFinite(ratio) ? Math.max(0, Math.min(100, ratio * 100)) : 0;
}
