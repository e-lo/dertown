import { renderConfirmEmail, renderNewsletter, renderNewsletterText } from '../newsletter/render';
import { issueEntries, type IssueEvent, type NewsletterIssue } from '../newsletter/types';

function check(name: string, actual: unknown, expected: unknown): boolean {
  const pass = JSON.stringify(actual) === JSON.stringify(expected);
  console.log(
    pass
      ? `✅ PASS: ${name}\n`
      : `❌ FAIL: ${name}\n   expected ${JSON.stringify(expected)}\n   got      ${JSON.stringify(actual)}\n`
  );
  return pass;
}

function event(partial: Partial<IssueEvent> & { id: string }): IssueEvent {
  return {
    title: `Event ${partial.id}`,
    displayDate: '2026-10-30',
    whenLabel: 'Fri, Oct 30 · 7pm',
    locationName: 'Festhalle',
    imageUrl: 'https://cdn.example/img.jpg',
    imageAlt: 'A crowd',
    description: 'A fun evening.',
    featured: false,
    tag: 'Music',
    occurrenceIds: [partial.id],
    ...partial,
  };
}

const opts = { siteUrl: 'https://dertown.org' };

const issue: NewsletterIssue = {
  sendDate: '2026-10-29',
  subject: 'Halloween weekend in Der Town',
  previewText: 'Costumes, concerts, and a pumpkin walk',
  intro: 'Spooky season is here & so are the events.',
  featured: [
    { event: event({ id: 'evt-1', title: 'Beer & <b>Brats</b>' }), blurb: 'Grab a "brat".' },
  ],
  thisWeek: [
    { event: event({ id: 'evt-2', displayDate: '2026-10-30' }) },
    { event: event({ id: 'evt-3', displayDate: '2026-10-31', whenLabel: 'Sat, Oct 31 · 10am' }) },
  ],
  planAhead: [
    { event: event({ id: 'evt-4', displayDate: '2026-11-20' }), blurb: 'Tickets go fast.' },
  ],
};

const sparse = event({
  id: 'evt-s',
  imageUrl: null,
  imageAlt: null,
  locationName: null,
  description: null,
  tag: null,
});
const sparseIssue: NewsletterIssue = {
  ...issue,
  featured: [{ event: sparse }],
  thisWeek: [{ event: sparse }],
  planAhead: [{ event: sparse }],
};

const sectionedIssue: NewsletterIssue = {
  ...issue,
  intro: 'Catch [the lighting](event:evt-h1) or [read more](https://example.com/a?b=1&c=2).',
  snowReport: {
    title: 'Snow report',
    lines: [
      { icon: '🏘️', label: 'In town', summary: 'Dry & sunny.' },
      { icon: '🏔️', label: 'Stevens Pass', summary: '3–7" Tuesday.' },
    ],
    note: 'Keep up the snow dances.',
  },
  sections: [
    {
      title: 'Holiday Highlights',
      intro: 'Tis the season.',
      featured: {
        event: event({ id: 'evt-h1', title: 'Tree Lighting' }),
        blurb: 'Lights on.',
        emoji: '🎄',
      },
      entries: [{ event: event({ id: 'evt-h2', title: 'Carols' }), blurb: 'Sing along.' }],
    },
    {
      title: 'For the Kids',
      entries: [{ event: event({ id: 'evt-k1', title: 'LEGO Club', description: 'Snippet K1.' }) }],
    },
    { title: 'Cheer on the Kodiaks', entries: [] },
  ],
};

/** Event photos only: the logo and calendar icons are fixed /email/ assets. */
const countImgTags = (html: string) =>
  (html.match(/<img\b[^>]*>/gi) ?? []).filter((tag) => !tag.includes('/email/')).length;

function runTests(): boolean {
  console.log('🧪 Testing newsletter rendering\n');
  let allTestsPassed = true;
  const html = renderNewsletter(issue, opts);

  allTestsPassed =
    check('unsubscribe placeholder', html.includes('{{{RESEND_UNSUBSCRIBE_URL}}}'), true) &&
    allTestsPassed;
  allTestsPassed =
    check(
      'event link is absolute',
      html.includes('href="https://dertown.org/events/evt-1"'),
      true
    ) && allTestsPassed;
  allTestsPassed =
    check('raw markup in a title is not rendered', html.includes('Beer & <b>Brats</b>'), false) &&
    allTestsPassed;
  allTestsPassed =
    check('title is escaped', html.includes('Beer &amp; &lt;b&gt;Brats&lt;/b&gt;'), true) &&
    allTestsPassed;
  allTestsPassed =
    check('blurb quotes are escaped', html.includes('Grab a &quot;brat&quot;.'), true) &&
    allTestsPassed;
  allTestsPassed =
    check('intro is escaped', html.includes('here &amp; so are'), true) && allTestsPassed;
  allTestsPassed =
    check('no image means no img tag', countImgTags(renderNewsletter(sparseIssue, opts)), 0) &&
    allTestsPassed;
  allTestsPassed =
    check(
      'no null/undefined leaks',
      /\b(null|undefined)\b/.test(renderNewsletter(sparseIssue, opts)),
      false
    ) && allTestsPassed;
  allTestsPassed =
    check(
      'day headings',
      html.includes('Friday, Oct 30') && html.includes('Saturday, Oct 31'),
      true
    ) && allTestsPassed;
  allTestsPassed =
    check('no style or script tags', /<(style|script)\b/i.test(html), false) && allTestsPassed;
  allTestsPassed =
    check('newsletter name in header', html.includes('This Week in Der Town'), true) &&
    allTestsPassed;
  allTestsPassed =
    check('preview text present', html.includes('Costumes, concerts, and a pumpkin walk'), true) &&
    allTestsPassed;
  allTestsPassed =
    check(
      'featured image goes through the image CDN',
      html.includes('https://dertown.org/.netlify/images?url='),
      true
    ) && allTestsPassed;

  // Seasonal palette: the issue's send month picks the season, like the site.
  allTestsPassed =
    check(
      'october issue uses the fall hero for the header',
      html.includes('background:#2b4a33'),
      true
    ) && allTestsPassed;
  allTestsPassed =
    check('october issue uses the fall page color', html.includes('background:#f8f0e3'), true) &&
    allTestsPassed;
  allTestsPassed =
    check('october issue has the fall highlight stripe', html.includes('#c43b00'), true) &&
    allTestsPassed;
  const novemberHtml = renderNewsletter({ ...issue, sendDate: '2026-11-05' }, opts);
  allTestsPassed =
    check(
      'november issue switches to the holiday palette',
      [novemberHtml.includes('background:#2f5d55'), novemberHtml.includes('background:#2b4a33')],
      [true, false]
    ) && allTestsPassed;
  allTestsPassed =
    check('no 8-digit hex colors', /#[0-9a-f]{8}\b/i.test(html + novemberHtml), false) &&
    allTestsPassed;

  const taggedHtml = renderNewsletter(
    {
      ...issue,
      featured: [],
      planAhead: [],
      thisWeek: [
        { event: event({ id: 'g', tag: 'Sports' }) },
        { event: event({ id: 'a', tag: 'Arts & Culture' }) },
      ],
    },
    opts
  );
  allTestsPassed =
    check(
      'no event-type tag chips',
      taggedHtml.includes('>Sports<') || taggedHtml.includes('Arts &amp; Culture'),
      false
    ) && allTestsPassed;

  const text = renderNewsletterText(issue, opts);
  allTestsPassed =
    check('text version has links', text.includes('https://dertown.org/events/evt-1'), true) &&
    allTestsPassed;
  allTestsPassed =
    check('text version is not escaped', text.includes('Beer & <b>Brats</b>'), true) &&
    allTestsPassed;
  allTestsPassed =
    check('text version has unsubscribe', text.includes('{{{RESEND_UNSUBSCRIBE_URL}}}'), true) &&
    allTestsPassed;

  const seriesIssue: NewsletterIssue = {
    ...issue,
    featured: [],
    thisWeek: [{ event: event({ id: 'parent-1', occurrenceIds: ['child-1', 'child-2'] }) }],
    planAhead: [],
  };
  const seriesHtml = renderNewsletter(seriesIssue, opts);
  allTestsPassed =
    check(
      'series links to its first public occurrence, not the hidden parent',
      [seriesHtml.includes('/events/child-1"'), seriesHtml.includes('/events/parent-1"')],
      [true, false]
    ) && allTestsPassed;
  allTestsPassed =
    check(
      'text version links series to first occurrence',
      renderNewsletterText(seriesIssue, opts).includes('/events/child-1'),
      true
    ) && allTestsPassed;

  const confirm = renderConfirmEmail('https://dertown.org/newsletter/confirm?token=abc&x=1');
  allTestsPassed =
    check(
      'confirm subject',
      confirm.subject,
      'Confirm your subscription to This Week in Der Town'
    ) && allTestsPassed;
  allTestsPassed =
    check('confirm html has escaped url', confirm.html.includes('token=abc&amp;x=1'), true) &&
    allTestsPassed;
  allTestsPassed =
    check('confirm text has url', confirm.text.includes('token=abc&x=1'), true) && allTestsPassed;
  const winterConfirm = renderConfirmEmail('https://dertown.org/c', '2026-01-15');
  const summerConfirm = renderConfirmEmail('https://dertown.org/c', '2026-07-15');
  allTestsPassed =
    check('confirm email follows the season', winterConfirm.html !== summerConfirm.html, true) &&
    allTestsPassed;

  allTestsPassed =
    check(
      'header shows the logo',
      html.includes('src="https://dertown.org/email/logo-white.png"') &&
        html.includes('alt="Der Town"'),
      true
    ) && allTestsPassed;
  allTestsPassed =
    check(
      'every event has an add-to-calendar link to its .ics, with a tooltip',
      (html.match(/\/ical\/" title="Add to your calendar"/g) ?? []).length === 4 &&
        html.includes('href="https://dertown.org/api/events/evt-1/ical/"'),
      true
    ) && allTestsPassed;

  allTestsPassed =
    check(
      'footer names Der Town, not the raw site URL',
      html.includes(
        'See every event at <a href="https://dertown.org" style="color:#2b4a33;">Der Town</a>'
      ) || />See every event at <a href="https:\/\/dertown\.org"[^>]*>Der Town<\/a>/.test(html),
      true
    ) && allTestsPassed;
  allTestsPassed =
    check('calendar icon is the plus version', html.includes('/email/calendar-plus.png'), true) &&
    allTestsPassed;

  const sectioned = renderNewsletter(sectionedIssue, opts);
  allTestsPassed =
    check(
      'sections render in order',
      [
        'SNOW REPORT',
        'Featured',
        'Holiday Highlights',
        'For the Kids',
        'Also this week',
        'Plan ahead',
      ]
        .map((t) => sectioned.toLowerCase().indexOf(t.toLowerCase()))
        .every((i, n, all) => i > 0 && (n === 0 || i > all[n - 1])),
      true
    ) && allTestsPassed;
  allTestsPassed =
    check('empty section is left out', sectioned.includes('Cheer on the Kodiaks'), false) &&
    allTestsPassed;
  allTestsPassed =
    check(
      'snow report lines have icon, label and summary',
      [
        '🏘️',
        '<strong>In town:</strong> Dry &amp; sunny.',
        '<strong>Stevens Pass:</strong> 3–7&quot; Tuesday.',
        'Keep up the snow dances.',
      ].every((t) => sectioned.includes(t)),
      true
    ) && allTestsPassed;
  allTestsPassed =
    check(
      'intro links to events and out, escaped',
      sectioned.includes('href="https://dertown.org/events/evt-h1"') &&
        sectioned.includes('>the lighting</a>') &&
        sectioned.includes('href="https://example.com/a?b=1&amp;c=2"') &&
        !sectioned.includes('[the lighting]'),
      true
    ) && allTestsPassed;
  let unknownLinkThrows = false;
  try {
    renderNewsletter({ ...sectionedIssue, intro: 'See [this](event:nope).' }, opts);
  } catch {
    unknownLinkThrows = true;
  }
  allTestsPassed =
    check('link to an event not in the issue fails loudly', unknownLinkThrows, true) &&
    allTestsPassed;
  allTestsPassed =
    check(
      'section blurbs shown',
      ['Lights on.', 'Sing along.', 'Tis the season.'].every((b) => sectioned.includes(b)),
      true
    ) && allTestsPassed;
  allTestsPassed =
    check('without sections the list is "This week"', html.includes('Also this week'), false) &&
    allTestsPassed;
  allTestsPassed =
    check(
      'section rows without a blurb skip the description snippet',
      sectioned.includes('Snippet K1.'),
      false
    ) && allTestsPassed;
  allTestsPassed =
    check('emoji goes before the title', sectioned.includes('>🎄 Tree Lighting</a>'), true) &&
    allTestsPassed;
  const sectionedText = renderNewsletterText(sectionedIssue, opts);
  allTestsPassed =
    check(
      'text has snow report, sections and "Also this week"',
      [
        'SNOW REPORT',
        'HOLIDAY HIGHLIGHTS',
        '* 🎄 Tree Lighting',
        'FOR THE KIDS',
        'ALSO THIS WEEK',
      ].every((t) => sectionedText.includes(t)) && !sectionedText.includes('CHEER ON THE KODIAKS'),
      true
    ) && allTestsPassed;
  allTestsPassed =
    check(
      'issueEntries includes section events for the pre-send check',
      issueEntries(sectionedIssue).map((e) => e.event.id),
      ['evt-1', 'evt-h1', 'evt-h2', 'evt-k1', 'evt-2', 'evt-3', 'evt-4']
    ) && allTestsPassed;

  return allTestsPassed;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const success = runTests();
  process.exit(success ? 0 : 1);
}
export { runTests };
