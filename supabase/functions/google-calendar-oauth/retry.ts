// claim_google_sync_batch coalesces failed rows by event before claiming them.
// Two exhausted attempts for the same event cannot both be marked "queued":
// unique partial indexes protect that state in both calendars.
export function retryDueNow(now: Date) {
  return {
    status: "failed",
    attempts: 0,
    next_attempt_at: now.toISOString(),
    last_error: null,
  } as const;
}

type RetryRow = { event_id: string | null; venue_event_id: string | null };

export function retriedEventCount(rows: RetryRow[]): number {
  return new Set(
    rows.map(({ event_id, venue_event_id }) =>
      venue_event_id ? "venue:" + venue_event_id : "event:" + event_id,
    ),
  ).size;
}

// An update changes updated_at. Leave a pending or in-flight operation in
// charge of its event instead of making an older failed operation look newer.
// .or() is scoped separately for each nullable foreign key.
export function activeEventFilters(rows: RetryRow[]): string[] {
  const filters: string[] = [];
  for (const field of ["event_id", "venue_event_id"] as const) {
    const ids = new Set(rows.map((row) => row[field]).filter(Boolean));
    if (ids.size)
      filters.push(
        field + ".is.null," + field + ".not.in.(" + [...ids].join(",") + ")",
      );
  }
  return filters;
}
