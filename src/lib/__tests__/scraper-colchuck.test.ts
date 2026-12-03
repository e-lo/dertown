import assert from 'node:assert/strict';
import { getSourceConfig, loadConfig } from '../scraper/config';
import { shouldExclude } from '../scraper/filter';
import { matchEvents, type ReferenceData } from '../scraper/match';
import { parseHtml } from '../scraper/parse-html';
import type { ScrapedEvent } from '../scraper/types';

const config = loadConfig();
const source = getSourceConfig(config.sources, 'colchuck-consignment');

const SHOP = 'Colchuck Consignment';
// Squarespace puts a narrow no-break space before AM/PM.
const NNBSP = ' ';

const SINGLE_DAY = `
  <li class="eventlist-meta-item eventlist-meta-date event-meta-item">
    <time class="event-date" datetime="2026-12-10">Thursday, December 10, 2026</time>
  </li>
  <li class="eventlist-meta-item eventlist-meta-time event-meta-item">
    <span class="event-time-localized">
      <time class="event-time-localized-start" datetime="2026-12-10">7:00${NNBSP}PM</time>
      <span class="event-datetime-divider"></span>
      <time class="event-time-localized-end" datetime="2026-12-10">8:30${NNBSP}PM</time>
    </span>
  </li>`;

const MULTI_DAY = `
  <li class="eventlist-meta-item eventlist-meta-date event-meta-item">
    <time class="event-date" datetime="2026-08-28">Fri, Aug 28, 2026</time>
    <span class="eventlist-meta-time">
      <time class="event-time-localized" datetime="2026-08-28">10:00${NNBSP}AM</time>
    </span>
    <span class="event-datetime-divider"></span>
    <time class="event-date" datetime="2026-08-30">Sun, Aug 30, 2026</time>
    <span class="eventlist-meta-time">
      <time class="event-time-localized" datetime="2026-08-30">6:00${NNBSP}PM</time>
    </span>
  </li>`;

const ALL_DAY = `
  <li class="eventlist-meta-item eventlist-meta-date event-meta-item">
    <time class="event-date" datetime="2026-12-20">Sunday, December 20, 2026</time>
  </li>`;

interface ArticleOptions {
  title?: string;
  dates?: string;
  address?: string | null;
  image?: string;
  body?: string;
}

function article({
  title = 'NWAC Avalanche Awareness Class',
  dates = SINGLE_DAY,
  address = SHOP,
  image = '',
  body = '',
}: ArticleOptions = {}): string {
  const addressItem =
    address === null
      ? ''
      : `<li class="eventlist-meta-item eventlist-meta-address event-meta-item">
           ${address}
           <a href="http://maps.google.com?q=somewhere" class="eventlist-meta-address-maplink">(map)</a>
         </li>`;
  return `
    <article class="eventlist-event eventlist-event--upcoming">
      <a href="/events/an-event" class="eventlist-column-thumbnail">${image}</a>
      <div class="eventlist-column-info">
        <h1 class="eventlist-title">
          <a href="/events/an-event" class="eventlist-title-link">${title}</a>
        </h1>
        <ul class="eventlist-meta event-meta">
          ${dates}
          ${addressItem}
          <li class="eventlist-meta-item eventlist-meta-export event-meta-item">
            <a href="/events/an-event?format=ical" class="eventlist-meta-export-ical">ICS</a>
          </li>
        </ul>
        <div class="eventlist-description">
          <div class="sqs-html-content">${body}</div>
          <style>.block { color: red; }</style>
          <div class="image-caption">Flyer caption</div>
        </div>
        <a href="/events/an-event" class="eventlist-button">View Event</a>
      </div>
    </article>`;
}

function parsePage(...articles: string[]): ScrapedEvent[] {
  // The page wraps its sections in an <article> that is not an event.
  return parseHtml(`<article class="sections">${articles.join('')}</article>`, source);
}

function parseOne(options: ArticleOptions = {}): ScrapedEvent {
  const events = parsePage(article(options));
  assert.equal(events.length, 1);
  return events[0];
}

// A typical event yields every field.
assert.deepEqual(
  parseOne({
    image:
      '<img class="eventlist-thumbnail" data-src="https://images.example/a.png" src="https://images.example/a.png?format=100w">',
    body:
      '<p><a href="https://forms.example/1?a=1&amp;b=2"><strong>Register here</strong></a>! (Free!)</p>' +
      '<p>Learn to manage&nbsp;risk.</p>',
  }),
  {
    title: 'NWAC Avalanche Awareness Class',
    description: 'Register here! (Free!) Learn to manage risk.',
    start_date: '2026-12-10',
    end_date: null,
    start_time: '19:00',
    end_time: '20:30',
    location_name: SHOP,
    cost: null,
    registration_required: null,
    registration_url: 'https://forms.example/1?a=1&b=2',
    website: 'https://www.colchuckconsignment.com/events/an-event',
    image_url: 'https://images.example/a.png',
  }
);

// Multi-day events use different markup for their dates and times.
{
  const { start_date, end_date, start_time, end_time } = parseOne({ dates: MULTI_DAY });
  assert.deepEqual(
    { start_date, end_date, start_time, end_time },
    { start_date: '2026-08-28', end_date: '2026-08-30', start_time: '10:00', end_time: '18:00' }
  );
}

// All-day events have no times.
{
  const { start_date, start_time, end_time } = parseOne({ dates: ALL_DAY });
  assert.deepEqual(
    { start_date, start_time, end_time },
    { start_date: '2026-12-20', start_time: null, end_time: null }
  );
}

// Missing optional content is null rather than an empty string.
{
  const { description, image_url, location_name, registration_url } = parseOne({ address: null });
  assert.deepEqual(
    { description, image_url, location_name, registration_url },
    { description: null, image_url: null, location_name: null, registration_url: null }
  );
}

// Only sign-up links count as registration links.
assert.equal(
  parseOne({ body: '<a href="http://films.example">films.example</a>' }).registration_url,
  null
);
for (const label of ['Sign up here!', 'Buy Tickets Here!', 'Please register here!', 'RSVP']) {
  assert.equal(
    parseOne({ body: `<a href="https://forms.example/1">${label}</a>` }).registration_url,
    'https://forms.example/1',
    label
  );
}

// Every event article is read, past ones included; the pipeline drops those by date.
assert.equal(parsePage(article(), article({ title: 'First Aid for Dogs' })).length, 2);

// The page always lists past events, so finding none means the layout changed.
assert.throws(() => parsePage(), /layout/);
assert.throws(() => parsePage(article({ dates: '' })), /layout/);

// ── Source config ──

const reference: ReferenceData = {
  locations: [
    { id: 'loc-shop', name: SHOP, address: null },
    { id: 'loc-owl', name: 'Snowy Owl Theater', address: null },
  ],
  organizations: [{ id: 'org-shop', name: SHOP }],
  tags: [
    { id: 'tag-family', name: 'Family' },
    { id: 'tag-recreation', name: 'Recreation' },
  ],
  sourceSites: [],
  existingEvents: [],
  existingStaged: [],
};

function match(options: ArticleOptions) {
  return matchEvents(
    [parseOne(options)],
    source,
    reference,
    config.tagKeywords,
    config.venueTags,
    false
  )[0];
}

// "Bring a camp chair" must not tag an event as Family, but a real camp still does.
assert.equal(match({ body: '<p>PLEASE BRING A CAMP CHAIR!</p>' }).primary_tag_id, 'tag-recreation');
assert.equal(match({ body: '<p>Bring camp chairs.</p>' }).primary_tag_id, 'tag-recreation');
assert.equal(match({ body: '<p>A summer camp.</p>' }).primary_tag_id, 'tag-family');

// The shop is the default venue, and its bare street address resolves to it.
const ADDRESS_LINES =
  '<span class="eventlist-meta-address-line">5653 Sunset Highway</span>\n' +
  '<span class="eventlist-meta-address-line">Cashmere, WA, 98815</span>';
assert.equal(
  parseOne({ address: ADDRESS_LINES }).location_name,
  '5653 Sunset Highway Cashmere, WA, 98815'
);
assert.equal(match({ address: ADDRESS_LINES }).location_id, 'loc-shop');
assert.equal(match({ address: null }).location_id, 'loc-shop');

// Off-site events keep their venue and are still credited to Colchuck.
{
  const { location_id, organization_id } = match({ address: 'Snowy Owl Theater' });
  assert.deepEqual(
    { location_id, organization_id },
    { location_id: 'loc-owl', organization_id: 'org-shop' }
  );
}

// Shop notices and Wenatchee venues are excluded; real events are not.
function isExcluded(options: ArticleOptions): boolean {
  return shouldExclude(parseOne(options), source.exclude, false);
}
for (const title of ['Repair Intake Closed', 'Winter Consignment Begins', 'Spring Break']) {
  assert.equal(isExcluded({ title }), true, title);
}
for (const address of ['Mission Ridge', 'Wenatchee Valley Museum']) {
  assert.equal(isExcluded({ address }), true, address);
}
for (const title of [
  'Consignor Appreciation Night',
  'Spring Break Film Night',
  'Studio H Open Studio Hours',
]) {
  assert.equal(isExcluded({ title }), false, title);
}
assert.equal(isExcluded({ address: 'Wenatchee River Institute' }), false);

console.log('Colchuck scraper tests passed');
