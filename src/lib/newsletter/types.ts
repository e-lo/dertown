import type { PaletteSlot } from '../config';

/** A `public_events` row plus the location name the fetch script joins in. */
export interface NewsletterSourceEvent {
  id: string;
  title: string;
  description: string | null;
  start_date: string;
  end_date: string | null;
  start_time: string | null;
  end_time: string | null;
  parent_event_id: string | null;
  featured: boolean | null;
  external_image_url: string | null;
  image_alt_text: string | null;
  primary_tag_name: string | null;
  cost: string | null;
  location_name: string | null;
}

/** One entry as the newsletter lists it; a recurring series collapses to one of these. */
export interface IssueEvent {
  /** Series parent id for a collapsed series, else the event id. */
  id: string;
  title: string;
  /** `YYYY-MM-DD` day the event is listed under. */
  displayDate: string;
  /** e.g. 'Sat, Nov 1 · 7pm', 'Fri–Sun, Oct 30–Nov 1', 'Tuesdays & Thursdays · 6pm'. */
  whenLabel: string;
  locationName: string | null;
  imageUrl: string | null;
  imageAlt: string | null;
  description: string | null;
  featured: boolean;
  tag: string | null;
  /** Every source row id, for the pre-send re-check. */
  occurrenceIds: string[];
}

export interface IssueEntry {
  event: IssueEvent;
  blurb?: string;
  /** Shown before the title, e.g. "🐻‍❄️🏊" for a polar plunge. */
  emoji?: string;
}

export interface NewsletterAnnouncement {
  title: string;
  body: string;
  url?: string;
}

/**
 * A themed group of this week's events, e.g. "For the Kids" or a seasonal
 * "Holiday Highlights" with one event called out at the top.
 */
export interface IssueSection {
  title: string;
  /** Seasonal palette color for the heading band, as the site colors categories. Default `hero`. */
  color?: PaletteSlot;
  /** Opening sentence; links work as in the issue intro. */
  intro?: string;
  featured?: IssueEntry;
  entries: IssueEntry[];
}

/** One line of the snow report, e.g. { icon: '🏔️', label: 'Stevens Pass', summary: '…' }. */
export interface SnowReportLine {
  icon: string;
  label: string;
  summary: string;
}

/** Weather and ski-area notes (Dec–Mar): a quick line each for town and the pass. */
export interface SnowReport {
  title: string;
  lines: SnowReportLine[];
  note?: string;
}

/** The draft the skill writes to `newsletters/<sendDate>.json`. */
export interface NewsletterIssue {
  sendDate: string;
  subject: string;
  previewText: string;
  /** May link to events in the issue with `[text](event:<id>)`, or out with `[text](https://…)`. */
  intro: string;
  snowReport?: SnowReport;
  featured: IssueEntry[];
  sections?: IssueSection[];
  /** Events not placed in a section; shown day by day ("Also this week" when there are sections). */
  thisWeek: IssueEntry[];
  planAhead: IssueEntry[];
  announcements?: NewsletterAnnouncement[];
  /** Volunteer and donation asks ("Opportunities to give back"); bodies may link like the intro. */
  giveBack?: NewsletterAnnouncement[];
}

/** Every event entry in an issue, in reading order. */
export function issueEntries(issue: NewsletterIssue): IssueEntry[] {
  const sectionEntries = (issue.sections ?? []).flatMap((s) => [
    ...(s.featured ? [s.featured] : []),
    ...s.entries,
  ]);
  return [...issue.featured, ...sectionEntries, ...issue.thisWeek, ...issue.planAhead];
}
