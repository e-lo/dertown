import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../types/database';
import { EVENT_DUPLICATE_WINDOW_DAYS, type EventDuplicateCandidate } from './event-duplicate';

export type DuplicateCandidateClient = SupabaseClient<Database>;

export interface DateWindow {
  from: string;
  to: string;
}

export interface DuplicateCandidateOptions {
  /** Start dates of the events being checked; candidates are loaded around them. */
  dates: (string | null | undefined)[];
  /**
   * Also include other events awaiting review (pending `events` and `events_staged`
   * rows), so two unapproved copies of the same event flag each other. Leave off when
   * the caller must not see other organizations' unpublished events.
   */
  includeReviewQueue: boolean;
}

/** PostgREST's default max-rows; a request for more silently returns this many. */
const PAGE_SIZE = 1000;

const CANDIDATE_COLUMNS =
  'id, title, start_date, start_time, location_id, organization_id, parent_event_id, source_id';

function shiftIsoDate(isoDate: string, days: number): string {
  const date = new Date(`${isoDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/**
 * The span of start dates a candidate can have and still be scored as a duplicate of
 * one of these events. Null when none of them has a date.
 */
export function duplicateCandidateWindow(dates: (string | null | undefined)[]): DateWindow | null {
  const known = dates.filter((d): d is string => !!d).sort();
  if (known.length === 0) return null;
  return {
    from: shiftIsoDate(known[0], -EVENT_DUPLICATE_WINDOW_DAYS),
    to: shiftIsoDate(known[known.length - 1], EVENT_DUPLICATE_WINDOW_DAYS),
  };
}

async function fetchWindowedPages(
  db: DuplicateCandidateClient,
  table: 'events' | 'events_staged',
  status: 'approved' | 'pending',
  window: DateWindow
): Promise<{ rows: EventDuplicateCandidate[]; error: unknown }> {
  const rows: EventDuplicateCandidate[] = [];
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const { data, error } = await db
      .from(table)
      .select(CANDIDATE_COLUMNS)
      .eq('status', status)
      .gte('start_date', window.from)
      .lte('start_date', window.to)
      .order('id')
      .range(offset, offset + PAGE_SIZE - 1);
    if (error) return { rows, error };
    rows.push(...((data || []) as EventDuplicateCandidate[]));
    if (!data || data.length < PAGE_SIZE) return { rows, error: null };
  }
}

/**
 * Loads every event that could be a duplicate of events on the given dates: approved
 * events within the duplicate window, plus (optionally) the rest of the review queue.
 *
 * Filtering by date keeps the pool small, and paging guarantees PostgREST's row cap
 * can never silently drop candidates.
 */
export async function fetchDuplicateCandidates(
  db: DuplicateCandidateClient,
  { dates, includeReviewQueue }: DuplicateCandidateOptions
): Promise<{ candidates: EventDuplicateCandidate[]; error: unknown }> {
  const window = duplicateCandidateWindow(dates);
  if (!window) return { candidates: [], error: null };

  const sources = [fetchWindowedPages(db, 'events', 'approved', window)];
  if (includeReviewQueue) {
    sources.push(
      fetchWindowedPages(db, 'events', 'pending', window),
      fetchWindowedPages(db, 'events_staged', 'pending', window)
    );
  }

  const results = await Promise.all(sources);
  const failed = results.find((r) => r.error);
  if (failed) return { candidates: [], error: failed.error };
  return { candidates: results.flatMap((r) => r.rows), error: null };
}
