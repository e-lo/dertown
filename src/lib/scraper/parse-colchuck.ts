import * as cheerio from 'cheerio';
import { normalizeTime } from './normalize';
import type { ScrapedEvent, SourceConfig } from './types';

const REGISTRATION_LINK = /\b(register|registration|rsvp|sign ?up|tickets?)\b/i;

function collapseWhitespace(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

/**
 * Colchuck Consignment — a Squarespace events list.
 * Only the HTML page is read: the site's robots.txt disallows Squarespace's
 * ?format=json and ?format=ical views.
 *
 * Structure:
 *   article.eventlist-event
 *     img.eventlist-thumbnail[data-src]
 *     a.eventlist-title-link
 *     time.event-date[datetime] (a second one is the end of a multi-day event)
 *     time.event-time-localized-start / -end, or two time.event-time-localized if multi-day
 *     li.eventlist-meta-address (venue name, or the street address if unnamed)
 *     div.eventlist-description > ... > div.sqs-html-content
 */
export function extractColchuck(html: string, source: SourceConfig): ScrapedEvent[] {
  const $ = cheerio.load(html);
  const events: ScrapedEvent[] = [];

  $('article.eventlist-event').each((_i, article) => {
    const el = $(article);
    const titleLink = el.find('.eventlist-title-link');
    const title = collapseWhitespace(titleLink.text());
    const dates = el
      .find('time.event-date')
      .map((_j, node) => $(node).attr('datetime'))
      .get();
    if (!title || dates.length === 0) return;

    const [startDate, endDate] = dates;
    const [startTime, endTime] = el
      .find('time[class^="event-time-localized"]')
      .map((_j, node) => $(node).text())
      .get();

    const address = el.find('.eventlist-meta-address').clone();
    address.find('.eventlist-meta-address-maplink').remove();

    const body = el.find('.eventlist-description .sqs-html-content');
    const registrationLink = body
      .find('a[href]')
      .filter((_j, node) => REGISTRATION_LINK.test($(node).text()))
      .first();
    const registrationUrl = registrationLink.attr('href') || null;

    // Keep words in neighboring blocks from running together.
    body.find('p, li, h1, h2, h3, h4, br').after(' ');
    const description = body
      .map((_j, node) => $(node).text())
      .get()
      .join(' ');

    const href = titleLink.attr('href');
    events.push({
      title,
      description: collapseWhitespace(description) || null,
      start_date: startDate,
      end_date: endDate && endDate !== startDate ? endDate : null,
      start_time: normalizeTime(startTime),
      end_time: normalizeTime(endTime),
      location_name: collapseWhitespace(address.text()) || null,
      cost: null,
      registration_required: null,
      registration_url: registrationUrl,
      website: href ? new URL(href, source.url).toString() : null,
      image_url: el.find('img.eventlist-thumbnail').attr('data-src') || null,
    });
  });

  // Past events stay listed year-round, so an empty result is never a quiet season.
  if (events.length === 0) throw new Error('No events found; has the page layout changed?');

  return events;
}
