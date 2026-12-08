import { supabaseAdmin } from '@/lib/supabase';
import { withAdminAuth, jsonResponse, jsonError } from '@/lib/api-utils';
import { findEventDuplicateHint } from '@/lib/event-duplicate';
import { fetchDuplicateCandidates } from '@/lib/event-duplicate-candidates';
import { fetchEventTitles } from '@/lib/event-titles';
import { extractApprovedParentId } from '@/lib/series-parent-marker';

export const prerender = false;

export const GET = withAdminAuth(async ({ auth }) => {
  // Review queue: only pending. Rejected rows use duplicate/archived/cancelled (DB-enforced, not shown here).
  // Org editors only see staged events for their assigned organizations.
  if (!auth.isSuperAdmin && auth.organizationIds.length === 0) {
    return jsonResponse({ events: [] });
  }

  let stagedQuery = supabaseAdmin
    .from('events_staged')
    .select(
      `
      *,
      primary_tag:tags!events_staged_primary_tag_id_fkey(name),
      secondary_tag:tags!events_staged_secondary_tag_id_fkey(name),
      location:locations!events_staged_location_id_fkey(name, address),
      organization:organizations!events_staged_organization_id_fkey(name)
    `
    )
    .eq('status', 'pending');

  if (!auth.isSuperAdmin) {
    stagedQuery = stagedQuery.in('organization_id', auth.organizationIds);
  }

  const { data, error } = await stagedQuery;

  if (error) {
    console.error('Database error:', error);
    return jsonError('Failed to fetch staged events');
  }

  const queue = data || [];

  // Other orgs' unpublished events stay hidden from org editors' duplicate hints.
  const { candidates, error: candidatesError } = await fetchDuplicateCandidates(supabaseAdmin, {
    dates: queue.map((e) => e.start_date),
    includeReviewQueue: auth.isSuperAdmin,
  });

  if (candidatesError) {
    console.error('Error fetching duplicate candidates:', candidatesError);
    return jsonResponse({ events: queue });
  }

  const effectiveParentIds = new Map(
    queue.map((e) => [e.id, e.parent_event_id || extractApprovedParentId(e.comments) || null])
  );
  const parentTitles = new Map<string, string>(queue.map((e) => [e.id, e.title]));
  const parentIdsOutsideQueue = [...effectiveParentIds.values()].filter(
    (id): id is string => !!id && !parentTitles.has(id)
  );
  for (const [id, title] of await fetchEventTitles(supabaseAdmin, parentIdsOutsideQueue)) {
    parentTitles.set(id, title);
  }

  // Identify series parents: staged events that other staged events reference as parent_event_id
  const stagedIds = new Set(queue.map((e) => e.id));
  const referencedParentIds = new Set(
    queue
      .filter((e) => e.parent_event_id && stagedIds.has(e.parent_event_id))
      .map((e) => e.parent_event_id)
  );

  const eventsWithDuplicateHints = queue.map((event) => {
    // Effective parent: direct parent_event_id, or an approved parent from the comments marker
    const effectiveParentId = effectiveParentIds.get(event.id) ?? null;
    const parentTitle = effectiveParentId ? parentTitles.get(effectiveParentId) || null : null;

    return {
      ...event,
      likely_duplicate: findEventDuplicateHint(event, candidates),
      is_series_parent: referencedParentIds.has(event.id),
      child_count: referencedParentIds.has(event.id)
        ? queue.filter((e) => e.parent_event_id === event.id).length
        : 0,
      parent_title: parentTitle,
      effective_parent_id: effectiveParentId,
    };
  });

  return jsonResponse({ events: eventsWithDuplicateHints });
});
