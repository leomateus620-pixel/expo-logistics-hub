import { expect, it } from "vitest";
import {
  activeEventFilters,
  retriedEventCount,
  retryDueNow,
} from "../../supabase/functions/google-calendar-oauth/retry";

it("makes a dead letter immediately eligible without competing for the queued slot", () => {
  const now = new Date("2026-12-15T03:00:00Z");
  expect(retryDueNow(now)).toEqual({
    status: "failed",
    attempts: 0,
    next_attempt_at: now.toISOString(),
    last_error: null,
  });
});
it("counts one retry for the same meeting and keeps the venue calendar separate", () => {
  const meeting = { event_id: "a", venue_event_id: null };
  const venue = { event_id: null, venue_event_id: "a" };
  expect(retriedEventCount([meeting, meeting, venue, venue])).toBe(2);
  expect(retriedEventCount([])).toBe(0);
});

it("keeps active jobs for both calendars ahead of exhausted attempts", () => {
  expect(activeEventFilters([])).toEqual([]);
  const a = { event_id: "a", venue_event_id: null };
  const b = { event_id: null, venue_event_id: "b" };
  expect(activeEventFilters([a, a, b])).toEqual([
    "event_id.is.null,event_id.not.in.(a)",
    "venue_event_id.is.null,venue_event_id.not.in.(b)",
  ]);
});
