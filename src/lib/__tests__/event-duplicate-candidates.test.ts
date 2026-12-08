/**
 * Duplicate-candidate loading.
 *
 * Two misses in the admin review queue traced back to the candidate pool, not the scorer:
 * - The approved-events query had no filter, so PostgREST's 1000-row cap silently dropped
 *   ~400 of 1397 approved events (an approved "Ski/Snowboard Waxing Wednesday!" was never
 *   compared against the staged "Waxing Party!" for the same night).
 * - Only approved events were candidates, so two pending copies of the same event
 *   (scraper + public submission) never flagged each other.
 */
import {
  duplicateCandidateWindow,
  fetchDuplicateCandidates,
  type DuplicateCandidateClient,
} from '../event-duplicate-candidates';
import { findEventDuplicateHint } from '../event-duplicate';

let failures = 0;
function check(label: string, cond: boolean) {
  if (cond) {
    console.log(`✅ PASS: ${label}`);
  } else {
    console.log(`❌ FAIL: ${label}`);
    failures++;
  }
}

type Row = {
  id: string;
  title: string;
  start_date: string | null;
  start_time: string | null;
  status: string;
  location_id: string | null;
  organization_id: string | null;
  parent_event_id: string | null;
  source_id: string | null;
};

const ROW_CAP = 1000;

/** Minimal PostgREST stand-in: eq/gte/lte filters, order, range, and the server row cap. */
function fakeClient(tables: Record<string, Row[]>): DuplicateCandidateClient {
  return {
    from(table: string) {
      let rows = [...(tables[table] || [])];
      let range: [number, number] | null = null;
      const builder = {
        select: () => builder,
        eq(col: keyof Row, val: string) {
          rows = rows.filter((r) => r[col] === val);
          return builder;
        },
        gte(col: keyof Row, val: string) {
          rows = rows.filter((r) => r[col] !== null && (r[col] as string) >= val);
          return builder;
        },
        lte(col: keyof Row, val: string) {
          rows = rows.filter((r) => r[col] !== null && (r[col] as string) <= val);
          return builder;
        },
        order(col: keyof Row) {
          rows.sort((a, b) => String(a[col]).localeCompare(String(b[col])));
          return builder;
        },
        range(from: number, to: number) {
          range = [from, to];
          return builder;
        },
        then(resolve: (v: { data: Row[]; error: null }) => void) {
          const [from, to] = range ?? [0, rows.length - 1];
          const page = rows.slice(from, Math.min(to + 1, from + ROW_CAP));
          resolve({ data: page, error: null });
        },
      };
      return builder;
    },
  } as unknown as DuplicateCandidateClient;
}

const LOC = 'loc-icicle';
const ORG = 'org-icicle';
const SRC = 'src-icicle';

function row(overrides: Partial<Row> & { id: string }): Row {
  return {
    title: 'Filler',
    start_date: '2026-12-01',
    start_time: null,
    status: 'approved',
    location_id: null,
    organization_id: null,
    parent_event_id: null,
    source_id: null,
    ...overrides,
  };
}

async function main() {
  console.log('🧪 Event duplicate candidates\n');

  // --- window ---
  const window = duplicateCandidateWindow(['2026-12-16', null, '2026-12-08']);
  check(
    'window spans 30 days before earliest to 30 days after latest',
    !!window && window.from === '2026-11-08' && window.to === '2027-01-15'
  );
  check(
    'window is null when no queued event has a date',
    duplicateCandidateWindow([null]) === null
  );

  // --- row cap: target approved event buried past the first 1000 approved rows ---
  const filler = Array.from({ length: 1500 }, (_, i) =>
    row({ id: `a-${String(i).padStart(4, '0')}`, start_date: '2026-12-05' })
  );
  const waxingApproved = row({
    id: 'z-waxing-wednesday',
    title: 'Ski/Snowboard Waxing Wednesday!',
    start_date: '2026-12-08',
    start_time: '18:00:00',
    location_id: LOC,
    organization_id: ORG,
    source_id: SRC,
  });
  const farAway = row({ id: 'far', title: 'Old event', start_date: '2025-01-01' });
  const waxingStaged = row({
    id: 'staged-waxing-party',
    title: 'Ski/Snowboard Waxing Party!',
    start_date: '2026-12-08',
    start_time: '18:00:00',
    status: 'pending',
    location_id: LOC,
    organization_id: ORG,
    source_id: SRC,
  });

  const capped = await fetchDuplicateCandidates(
    fakeClient({ events: [...filler, waxingApproved, farAway], events_staged: [waxingStaged] }),
    { dates: [waxingStaged.start_date], includeReviewQueue: false }
  );
  check('no error loading capped pool', capped.error === null);
  check(
    'approved event past the 1000-row cap is still a candidate',
    capped.candidates.some((c) => c.id === waxingApproved.id)
  );
  check(
    'approved events outside the date window are not loaded',
    !capped.candidates.some((c) => c.id === farAway.id)
  );
  check(
    'waxing party flags the approved waxing wednesday',
    findEventDuplicateHint(waxingStaged, capped.candidates)?.id === waxingApproved.id
  );

  // --- review queue: two pending copies should see each other ---
  const wreathScraped = row({
    id: 'staged-wreath-scraped',
    title: 'Holiday Wreath Making Party!',
    start_date: '2026-12-16',
    start_time: '18:00:00',
    status: 'pending',
    location_id: LOC,
    organization_id: ORG,
    source_id: SRC,
  });
  const wreathSubmitted = row({ ...wreathScraped, id: 'staged-wreath-submitted', source_id: null });
  const wreathRejected = row({
    ...wreathScraped,
    id: 'staged-wreath-rejected',
    status: 'archived',
  });
  const pendingEventsRow = row({ ...wreathScraped, id: 'events-pending-wreath', source_id: null });
  const tables = {
    events: [pendingEventsRow],
    events_staged: [wreathScraped, wreathSubmitted, wreathRejected],
  };

  const withQueue = await fetchDuplicateCandidates(fakeClient(tables), {
    dates: [wreathScraped.start_date],
    includeReviewQueue: true,
  });
  const ids = withQueue.candidates.map((c) => c.id);
  check(
    'pending staged events are candidates when queue included',
    ids.includes(wreathScraped.id) && ids.includes(wreathSubmitted.id)
  );
  check(
    'pending events-table rows are candidates when queue included',
    ids.includes(pendingEventsRow.id)
  );
  check('rejected staged rows are not candidates', !ids.includes(wreathRejected.id));
  check(
    'submitted wreath flags the scraped wreath',
    findEventDuplicateHint(wreathSubmitted, withQueue.candidates)?.match_level === 'likely'
  );

  const withoutQueue = await fetchDuplicateCandidates(fakeClient(tables), {
    dates: [wreathScraped.start_date],
    includeReviewQueue: false,
  });
  check('pending rows excluded when queue not included', withoutQueue.candidates.length === 0);

  const none = await fetchDuplicateCandidates(fakeClient(tables), {
    dates: [null],
    includeReviewQueue: true,
  });
  check(
    'no dates → no candidates, no queries needed',
    none.candidates.length === 0 && none.error === null
  );

  // --- same-source time slots: one scraper listing separate sessions on one day ---
  const slot = (id: string, start_time: string | null) =>
    row({
      id,
      title: 'Ukulele Lesson / Lección de Ukelele',
      start_date: '2027-01-15',
      start_time,
      status: 'pending',
      source_id: 'src-library',
    });
  check(
    'same-source sessions at different times are not duplicates',
    findEventDuplicateHint(slot('s-1300', '13:00:00'), [slot('s-1400', '14:00:00')]) === null
  );
  check(
    'same-source sessions at the same time still flag',
    findEventDuplicateHint(slot('s-1630a', '16:30:00'), [slot('s-1630b', '16:30:00')])
      ?.match_level === 'likely'
  );
  check(
    'a missing start time does not rule out a same-source duplicate',
    findEventDuplicateHint(slot('s-none', null), [slot('s-1400', '14:00:00')]) !== null
  );

  console.log(`\n${failures === 0 ? '✅ All checks passed' : `❌ ${failures} check(s) failed`}`);
  if (failures > 0) process.exit(1);
}

main();
