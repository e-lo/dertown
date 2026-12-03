/**
 * Email-safe HTML and plain-text rendering for "This Week in Der Town".
 *
 * Table layout, inline styles only, no <style>/<script>: Gmail and Outlook
 * strip or ignore most else. Every interpolated string goes through
 * escapeHtml, including URLs in attributes.
 */
import { readableTextOn } from '../color-contrast';
import { COLORS, getSeasonForMonth, type PaletteSlot, SEASON_PALETTES } from '../config';
import { imageCdnUrl } from '../image';
import {
  issueEntries,
  type IssueEntry,
  type IssueEvent,
  type IssueSection,
  type NewsletterAnnouncement,
  type NewsletterIssue,
  type SnowReport,
} from './types';

export const NEWSLETTER_NAME = 'This Week in Der Town';
const UNSUBSCRIBE_PLACEHOLDER = '{{{RESEND_UNSUBSCRIBE_URL}}}';
const SNIPPET_LENGTH = 200;

const CARD = '#ffffff';
const FONT = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif";

const WEEKDAY_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];
const MONTH_LONG = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function utcNoon(date: string): Date {
  return new Date(`${date}T12:00:00Z`);
}

/** '2026-10-30' → 'Friday, Oct 30' */
function dayHeading(date: string): string {
  const d = utcNoon(date);
  return `${WEEKDAY_LONG[d.getUTCDay()]}, ${MONTH_SHORT[d.getUTCMonth()]} ${d.getUTCDate()}`;
}

/** '2026-10-29' → 'October 29, 2026' */
function issueDateLabel(date: string): string {
  const d = utcNoon(date);
  return `${MONTH_LONG[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;
}

/** Event descriptions are markdown-ish; reduce to a short plain-text snippet. */
function plainSnippet(description: string | null): string | null {
  if (!description) return null;
  const plain = description
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[*_#>`]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!plain) return null;
  if (plain.length <= SNIPPET_LENGTH) return plain;
  const cut = plain.slice(0, SNIPPET_LENGTH);
  return `${cut.slice(0, cut.lastIndexOf(' ') > 0 ? cut.lastIndexOf(' ') : SNIPPET_LENGTH)}…`;
}

/** The title as shown, with the entry's emoji in front. */
function displayTitle(entry: IssueEntry): string {
  const emoji = entry.emoji?.trim();
  return emoji ? `${emoji} ${entry.event.title}` : entry.event.title;
}

function blurbFor(entry: IssueEntry): string | null {
  return entry.blurb?.trim() || plainSnippet(entry.event.description);
}

/**
 * Link to the first listed occurrence: a collapsed series' `id` is its parent,
 * which is usually excluded from the public calendar and has no public page.
 */
function firstOccurrenceId(event: IssueEvent): string {
  return event.occurrenceIds[0] ?? event.id;
}

function eventUrl(event: IssueEvent, siteUrl: string): string {
  return `${siteUrl}/events/${encodeURIComponent(firstOccurrenceId(event))}`;
}

/** The same .ics download as the event page's "Apple iCal" option. */
function calendarUrl(event: IssueEvent, siteUrl: string): string {
  return `${siteUrl}/api/events/${encodeURIComponent(firstOccurrenceId(event))}/ical/`;
}

function whenWhere(event: IssueEvent): string {
  return [event.whenLabel, event.locationName].filter(Boolean).join(' · ');
}

function groupByDay(entries: IssueEntry[]): [string, IssueEntry[]][] {
  const days = new Map<string, IssueEntry[]>();
  for (const entry of entries) {
    days.set(entry.event.displayDate, [...(days.get(entry.event.displayDate) ?? []), entry]);
  }
  return [...days.entries()];
}

// ---------------------------------------------------------------------------
// HTML
// ---------------------------------------------------------------------------

/** The site's seasonal palette for an issue, chosen by its send month like the site does. */
interface EmailTheme {
  page: string;
  ink: string;
  hero: string;
  heroText: string;
  highlight: string;
  muted: string;
  rule: string;
  palette: Record<PaletteSlot, string>;
}

function themeFor(sendDate: string): EmailTheme {
  const { colors } = SEASON_PALETTES[getSeasonForMonth(utcNoon(sendDate).getUTCMonth() + 1)];
  return {
    page: colors.page,
    ink: colors.ink,
    hero: colors.hero,
    heroText: readableTextOn(colors.hero),
    highlight: colors.highlight,
    muted: COLORS.muted,
    rule: COLORS.border,
    palette: colors,
  };
}

/** A full-width band in one of the season's colors, so sections stand apart from their events. */
function sectionHeading(title: string, theme: EmailTheme, color: PaletteSlot = 'hero'): string {
  const band = theme.palette[color];
  return `<tr><td style="padding:32px 24px 8px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td style="padding:10px 14px;background:${band};border-radius:8px;font-family:${FONT};font-size:20px;line-height:1.3;font-weight:800;color:${readableTextOn(band)};">${escapeHtml(title)}</td></tr></table>
</td></tr>`;
}

const ADD_TO_CALENDAR = 'Add to your calendar';

/** A calendar-with-plus icon linking to the event's .ics. PNG: email clients drop SVG. */
function calendarLink(event: IssueEvent, siteUrl: string): string {
  return `<a href="${escapeHtml(calendarUrl(event, siteUrl))}" title="${ADD_TO_CALENDAR}" style="text-decoration:none;"><img src="${escapeHtml(siteUrl)}/email/calendar-plus.png" width="18" height="18" alt="${ADD_TO_CALENDAR}" title="${ADD_TO_CALENDAR}" style="display:inline-block;width:18px;height:18px;border:0;vertical-align:-4px;"></a>`;
}

function metaLine(event: IssueEvent, siteUrl: string, theme: EmailTheme): string {
  return `<p style="margin:2px 0 0;font-family:${FONT};font-size:14px;line-height:1.6;color:${theme.muted};">${escapeHtml(whenWhere(event))} &nbsp;${calendarLink(event, siteUrl)}</p>`;
}

function featuredCard(entry: IssueEntry, siteUrl: string, theme: EmailTheme): string {
  const { event } = entry;
  const url = escapeHtml(eventUrl(event, siteUrl));
  const image = event.imageUrl
    ? `<a href="${url}"><img src="${escapeHtml(siteUrl + imageCdnUrl(event.imageUrl, { width: 1200, height: 630, fit: 'cover' }))}" width="552" alt="${escapeHtml(event.imageAlt ?? event.title)}" style="display:block;width:100%;max-width:552px;height:auto;border:0;border-radius:8px;"></a>`
    : '';
  const blurb = blurbFor(entry);
  return `<tr><td style="padding:12px 24px 16px;">
${image}
<p style="margin:${image ? '12px' : '0'} 0 2px;font-family:${FONT};font-size:20px;line-height:1.3;font-weight:700;"><a href="${url}" style="color:${theme.ink};text-decoration:none;">${escapeHtml(displayTitle(entry))}</a></p>
${metaLine(event, siteUrl, theme)}
${blurb ? `<p style="margin:6px 0 0;font-family:${FONT};font-size:15px;line-height:1.5;color:${theme.ink};">${escapeHtml(blurb)}</p>` : ''}
</td></tr>`;
}

function compactRow(
  entry: IssueEntry,
  siteUrl: string,
  theme: EmailTheme,
  withBlurb: boolean
): string {
  const { event } = entry;
  const blurb = withBlurb ? blurbFor(entry) : null;
  return `<tr><td style="padding:6px 24px;">
<p style="margin:0;font-family:${FONT};font-size:16px;line-height:1.4;font-weight:600;"><a href="${escapeHtml(eventUrl(event, siteUrl))}" style="color:${theme.hero};text-decoration:none;">${escapeHtml(displayTitle(entry))}</a></p>
${metaLine(event, siteUrl, theme)}
${blurb ? `<p style="margin:4px 0 0;font-family:${FONT};font-size:14px;line-height:1.5;color:${theme.ink};">${escapeHtml(blurb)}</p>` : ''}
</td></tr>`;
}

function dayHeadingRow(date: string, theme: EmailTheme): string {
  return `<tr><td style="padding:14px 24px 2px;font-family:${FONT};font-size:15px;font-weight:700;color:${theme.ink};border-top:1px solid ${theme.rule};">${escapeHtml(dayHeading(date))}</td></tr>`;
}

const LINK = /\[([^\]]+)\]\(([^)\s]+)\)/g;

type LinkResolver = (target: string) => string;

/** Resolves `event:<id>` to that event's page and passes http(s) URLs through. */
function linkResolver(issue: NewsletterIssue, siteUrl: string): LinkResolver {
  const events = new Map(issueEntries(issue).map((e) => [e.event.id, e.event]));
  return (target) => {
    if (target.startsWith('event:')) {
      const event = events.get(target.slice('event:'.length));
      if (!event) throw new Error(`Link to an event that isn't in this issue: ${target}`);
      return eventUrl(event, siteUrl);
    }
    if (/^https?:\/\//.test(target)) return target;
    throw new Error(`Links must be event:<id> or http(s): ${target}`);
  };
}

/** Escaped HTML for text with `[label](target)` links. */
function richHtml(text: string, resolve: LinkResolver, linkColor: string): string {
  let html = '';
  let last = 0;
  for (const match of text.matchAll(LINK)) {
    const [whole, label, target] = match;
    html += escapeHtml(text.slice(last, match.index));
    html += `<a href="${escapeHtml(resolve(target))}" style="color:${linkColor};">${escapeHtml(label)}</a>`;
    last = match.index + whole.length;
  }
  return html + escapeHtml(text.slice(last));
}

/** Plain text for text with links: "label (url)". */
function richText(text: string, resolve: LinkResolver): string {
  return text.replace(LINK, (_, label: string, target: string) => `${label} (${resolve(target)})`);
}

function snowReportRows(report: SnowReport, theme: EmailTheme): string {
  const lines = report.lines
    .map(
      (
        line
      ) => `<tr><td style="padding:4px 24px;font-family:${FONT};font-size:15px;line-height:1.5;color:${theme.ink};">
<span style="font-size:18px;">${escapeHtml(line.icon)}</span>&nbsp; <strong>${escapeHtml(line.label)}:</strong> ${escapeHtml(line.summary)}
</td></tr>`
    )
    .join('\n');
  const note = report.note
    ? `<tr><td style="padding:6px 24px 0;font-family:${FONT};font-size:14px;line-height:1.5;color:${theme.muted};">${escapeHtml(report.note)}</td></tr>`
    : '';
  return [sectionHeading(report.title, theme, 'accent'), lines, note].filter(Boolean).join('\n');
}

function sectionRows(
  section: IssueSection,
  siteUrl: string,
  theme: EmailTheme,
  resolve: LinkResolver
): string {
  const intro = section.intro
    ? `<tr><td style="padding:0 24px 4px;font-family:${FONT};font-size:15px;line-height:1.55;color:${theme.ink};">${richHtml(section.intro, resolve, theme.hero)}</td></tr>`
    : '';
  return [
    sectionHeading(section.title, theme, section.color),
    intro,
    section.featured ? featuredCard(section.featured, siteUrl, theme) : '',
    // Only a written blurb: a description snippet would just repeat a game's title.
    ...section.entries.map((e) => compactRow(e, siteUrl, theme, Boolean(e.blurb?.trim()))),
  ]
    .filter(Boolean)
    .join('\n');
}

function noticeRows(
  heading: { title: string; color: PaletteSlot },
  notices: NewsletterAnnouncement[] | undefined,
  theme: EmailTheme,
  resolve: LinkResolver
): string {
  if (!notices?.length) return '';
  return (
    sectionHeading(heading.title, theme, heading.color) +
    notices
      .map(
        (a) => `<tr><td style="padding:6px 24px;">
<p style="margin:0;font-family:${FONT};font-size:16px;font-weight:600;color:${theme.ink};">${a.url ? `<a href="${escapeHtml(a.url)}" style="color:${theme.hero};text-decoration:none;">${escapeHtml(a.title)}</a>` : escapeHtml(a.title)}</p>
<p style="margin:2px 0 0;font-family:${FONT};font-size:14px;line-height:1.5;color:${theme.ink};">${richHtml(a.body, resolve, theme.hero)}</p>
</td></tr>`
      )
      .join('\n')
  );
}

function noticeText(
  title: string,
  notices: NewsletterAnnouncement[],
  resolve: LinkResolver
): string {
  const items = notices.map((a) =>
    [
      `* ${a.title}`,
      `  ${richText(a.body, resolve)}`,
      a.url && !a.body.includes(a.url) ? `  ${a.url}` : null,
    ]
      .filter(Boolean)
      .join('\n')
  );
  return `${title.toUpperCase()}\n\n${items.join('\n\n')}`;
}

export function renderNewsletter(issue: NewsletterIssue, opts: { siteUrl: string }): string {
  const { siteUrl } = opts;
  const theme = themeFor(issue.sendDate);
  const resolve = linkResolver(issue, siteUrl);
  const featured = issue.featured.map((e) => featuredCard(e, siteUrl, theme)).join('\n');
  const thisWeek = groupByDay(issue.thisWeek)
    .map(
      ([date, entries]) =>
        dayHeadingRow(date, theme) +
        entries.map((e) => compactRow(e, siteUrl, theme, false)).join('\n')
    )
    .join('\n');
  const planAhead = issue.planAhead.map((e) => compactRow(e, siteUrl, theme, true)).join('\n');
  const sections = (issue.sections ?? [])
    .filter((s) => s.featured || s.entries.length)
    .map((s) => sectionRows(s, siteUrl, theme, resolve))
    .join('\n');
  const thisWeekTitle = issue.sections?.length ? 'Also this week' : 'This week';

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(issue.subject)}</title>
</head>
<body style="margin:0;padding:0;background:${theme.page};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(issue.previewText)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${theme.page};">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background:${CARD};border-radius:12px;">
<tr><td style="padding:24px 24px 18px;background:${theme.hero};border-radius:12px 12px 0 0;border-bottom:6px solid ${theme.highlight};">
<p style="margin:0;font-family:${FONT};font-size:24px;font-weight:800;color:${theme.heroText};"><a href="${escapeHtml(siteUrl)}" style="color:${theme.heroText};text-decoration:none;"><img src="${escapeHtml(siteUrl)}/email/logo-white.png" width="49" height="26" alt="Der Town" style="display:inline-block;width:49px;height:26px;border:0;vertical-align:-3px;margin-right:10px;">${escapeHtml(NEWSLETTER_NAME)}</a></p>
<p style="margin:4px 0 0;font-family:${FONT};font-size:14px;color:${theme.heroText};opacity:0.85;">${escapeHtml(issueDateLabel(issue.sendDate))}</p>
</td></tr>
<tr><td style="padding:20px 24px 0;font-family:${FONT};font-size:16px;line-height:1.6;color:${theme.ink};">${richHtml(issue.intro, resolve, theme.hero)}</td></tr>
${issue.snowReport ? snowReportRows(issue.snowReport, theme) : ''}
${issue.featured.length ? sectionHeading('Featured', theme, 'sports') + featured : ''}
${sections}
${noticeRows({ title: 'Opportunities to give back', color: 'accent' }, issue.giveBack, theme, resolve)}
${issue.thisWeek.length ? sectionHeading(thisWeekTitle, theme) + thisWeek : ''}
${issue.planAhead.length ? sectionHeading('Plan ahead', theme, 'outdoors') + planAhead : ''}
${noticeRows({ title: 'Announcements', color: 'ink' }, issue.announcements, theme, resolve)}
<tr><td style="padding:28px 24px;font-family:${FONT};font-size:13px;line-height:1.6;color:${theme.muted};border-top:1px solid ${theme.rule};">
<p style="margin:0 0 8px;">See every event at <a href="${escapeHtml(siteUrl)}" style="color:${theme.hero};">Der Town</a>. Details change — please confirm with the organizer.</p>
<p style="margin:0;">You're getting this because you subscribed at dertown.org. <a href="${UNSUBSCRIBE_PLACEHOLDER}" style="color:${theme.muted};">Unsubscribe</a></p>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>
`;
}

// ---------------------------------------------------------------------------
// Plain text
// ---------------------------------------------------------------------------

function textEntry(entry: IssueEntry, siteUrl: string, withBlurb: boolean): string {
  const blurb = withBlurb ? blurbFor(entry) : null;
  return [
    `* ${displayTitle(entry)}`,
    `  ${whenWhere(entry.event)}`,
    blurb ? `  ${blurb}` : null,
    `  ${eventUrl(entry.event, siteUrl)}`,
  ]
    .filter(Boolean)
    .join('\n');
}

export function renderNewsletterText(issue: NewsletterIssue, opts: { siteUrl: string }): string {
  const { siteUrl } = opts;
  const resolve = linkResolver(issue, siteUrl);
  const sections: string[] = [
    `${NEWSLETTER_NAME} — ${issueDateLabel(issue.sendDate)}`,
    richText(issue.intro, resolve),
  ];
  if (issue.snowReport) {
    const { title, lines, note } = issue.snowReport;
    sections.push(
      [
        title.toUpperCase(),
        lines.map((l) => `${l.icon} ${l.label}: ${l.summary}`).join('\n'),
        note ?? null,
      ]
        .filter(Boolean)
        .join('\n\n')
    );
  }
  if (issue.featured.length) {
    sections.push(
      `FEATURED\n\n${issue.featured.map((e) => textEntry(e, siteUrl, true)).join('\n\n')}`
    );
  }
  for (const section of issue.sections ?? []) {
    const entries = [
      ...(section.featured ? [textEntry(section.featured, siteUrl, true)] : []),
      ...section.entries.map((e) => textEntry(e, siteUrl, Boolean(e.blurb?.trim()))),
    ];
    if (!entries.length) continue;
    sections.push(
      [section.title.toUpperCase(), section.intro ?? null, entries.join('\n\n')]
        .filter(Boolean)
        .join('\n\n')
    );
  }
  if (issue.giveBack?.length) {
    sections.push(noticeText('Opportunities to give back', issue.giveBack, resolve));
  }
  if (issue.thisWeek.length) {
    const days = groupByDay(issue.thisWeek).map(
      ([date, entries]) =>
        `${dayHeading(date)}\n${entries.map((e) => textEntry(e, siteUrl, false)).join('\n')}`
    );
    const title = issue.sections?.length ? 'ALSO THIS WEEK' : 'THIS WEEK';
    sections.push(`${title}\n\n${days.join('\n\n')}`);
  }
  if (issue.planAhead.length) {
    sections.push(
      `PLAN AHEAD\n\n${issue.planAhead.map((e) => textEntry(e, siteUrl, true)).join('\n\n')}`
    );
  }
  if (issue.announcements?.length) {
    sections.push(noticeText('Announcements', issue.announcements, resolve));
  }
  sections.push(`See every event at Der Town: ${siteUrl}\nUnsubscribe: ${UNSUBSCRIBE_PLACEHOLDER}`);
  return `${sections.join('\n\n')}\n`;
}

// ---------------------------------------------------------------------------
// Confirmation email
// ---------------------------------------------------------------------------

/**
 * The double opt-in email. Styled with the seasonal palette for `sentOn`
 * (YYYY-MM-DD, default today), like an issue sent that day.
 */
export function renderConfirmEmail(
  confirmUrl: string,
  sentOn: string = new Date().toISOString().slice(0, 10)
): {
  subject: string;
  html: string;
  text: string;
} {
  const theme = themeFor(sentOn);
  const subject = `Confirm your subscription to ${NEWSLETTER_NAME}`;
  const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHtml(subject)}</title></head>
<body style="margin:0;padding:24px 12px;background:${theme.page};">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" align="center" style="width:100%;max-width:600px;background:${CARD};border-radius:12px;">
<tr><td style="padding:20px 24px 14px;background:${theme.hero};border-radius:12px 12px 0 0;border-bottom:6px solid ${theme.highlight};">
<p style="margin:0;font-family:${FONT};font-size:22px;font-weight:800;color:${theme.heroText};">${escapeHtml(NEWSLETTER_NAME)}</p>
</td></tr>
<tr><td style="padding:24px 24px 28px;font-family:${FONT};font-size:16px;line-height:1.6;color:${theme.ink};">
<p style="margin:0 0 12px;font-size:20px;font-weight:700;">One click to confirm</p>
<p style="margin:0 0 20px;">Confirm your email to get ${escapeHtml(NEWSLETTER_NAME)} — next week's events in your inbox every Thursday.</p>
<p style="margin:0 0 20px;"><a href="${escapeHtml(confirmUrl)}" style="display:inline-block;padding:12px 20px;background:${theme.hero};color:${theme.heroText};text-decoration:none;border-radius:8px;font-weight:600;">Confirm subscription</a></p>
<p style="margin:0;font-size:13px;color:${theme.muted};">If you didn't sign up, ignore this email and you won't hear from us. The link expires in 7 days.</p>
</td></tr>
</table>
</body></html>
`;
  const text = `Confirm your email to get ${NEWSLETTER_NAME} — next week's events in your inbox every Thursday.\n\n${confirmUrl}\n\nIf you didn't sign up, ignore this email. The link expires in 7 days.\n`;
  return { subject, html, text };
}
