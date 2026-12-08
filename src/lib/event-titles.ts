import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../types/database';

/** Keeps each `id=in.(...)` filter well under URL length limits. */
const IDS_PER_REQUEST = 100;

/**
 * Titles of the given `events` rows, keyed by id (any status). Ids with no row are
 * absent from the result; a failed lookup is logged and treated the same way, since
 * titles are display-only.
 */
export async function fetchEventTitles(
  db: SupabaseClient<Database>,
  ids: string[]
): Promise<Map<string, string>> {
  const unique = [...new Set(ids)];
  const titles = new Map<string, string>();
  for (let i = 0; i < unique.length; i += IDS_PER_REQUEST) {
    const { data, error } = await db
      .from('events')
      .select('id, title')
      .in('id', unique.slice(i, i + IDS_PER_REQUEST));
    if (error) {
      console.error('Error fetching event titles:', error);
      continue;
    }
    for (const row of data || []) titles.set(row.id, row.title || '');
  }
  return titles;
}
