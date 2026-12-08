import { supabaseAdmin } from '@/lib/supabase';
import { findEventDuplicateHint } from '../event-duplicate';
import type { EventDuplicateHint } from '../event-duplicate';
import { fetchDuplicateCandidates } from '../event-duplicate-candidates';
import type { ScrapedEvent } from '../scraper/types';

export async function checkDuplicate(event: ScrapedEvent): Promise<EventDuplicateHint | null> {
  const { candidates, error } = await fetchDuplicateCandidates(supabaseAdmin, {
    dates: [event.start_date],
    includeReviewQueue: true,
  });

  if (error) {
    console.error('Error fetching duplicate candidates:', error);
    return null;
  }

  return findEventDuplicateHint(
    {
      id: '',
      title: event.title,
      start_date: event.start_date,
      start_time: event.start_time ?? null,
    },
    candidates
  );
}
