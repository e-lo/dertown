import assert from 'node:assert/strict';
import { mock } from 'node:test';
import { parseHtml } from '../scraper/parse-html';
import type { SourceConfig } from '../scraper/types';

const source: SourceConfig = {
  id: 'icicle-creek',
  name: 'Icicle Creek Center',
  url: 'https://icicle.org/find-events/',
  type: 'html',
};

/** The listing states month and day, never a year. */
function startDateOn(today: string, listed: string): string {
  mock.timers.enable({ apis: ['Date'], now: new Date(`${today}T12:00:00Z`) });
  try {
    const html = `
      <div class="event-container">
        <div class="event-title"><span class="event-title-inner">Show</span></div>
        <div class="event-datetime"><span class="date-container">${listed}</span></div>
      </div>`;
    return parseHtml(html, source)[0].start_date;
  } finally {
    mock.timers.reset();
  }
}

// Listed in December for the following year, up to six months out.
assert.equal(startDateOn('2026-12-31', 'Jan 5 6:00pm'), '2027-01-05');
assert.equal(startDateOn('2026-12-31', 'Jun 5 9:00am'), '2027-06-05');

// Same year, upcoming and recently past (earlier instances of a running series).
assert.equal(startDateOn('2027-01-10', 'Jan 16 9:00am'), '2027-01-16');
assert.equal(startDateOn('2027-01-10', 'Jan 9 9:00am'), '2027-01-09');
assert.equal(startDateOn('2027-02-20', 'Jan 9 9:00am'), '2027-01-09');

// Icicle Brewing's list view states "04 Jan", also without a year.
const brewing: SourceConfig = {
  id: 'icicle-brewing',
  name: 'Icicle Brewing Company',
  url: 'https://iciclebrewing.com/ibc-events/',
  type: 'html',
};

mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-31T12:00:00Z') });
const [brewingEvent] = parseHtml(
  `<article class="mec-event-article">
     <a href="/ibc-events/release-party/">Release Party</a>
     <span>04 Jan 6:00 pm - 8:00 pm</span>
   </article>`,
  brewing
);
mock.timers.reset();
assert.equal(brewingEvent.start_date, '2027-01-04');

console.log('scraper-icicle-creek tests passed');
