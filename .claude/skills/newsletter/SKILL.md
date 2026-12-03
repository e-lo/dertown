---
name: newsletter
description: Draft, revise, and schedule the weekly "This Week in Der Town" email from Der Town's event data. Use when the editor runs /newsletter or asks to work on, preview, test, approve, or schedule the newsletter. `/newsletter check` re-verifies an already-scheduled issue (run Thursday morning).
---

# This Week in Der Town

You are helping the editor put together the weekly Der Town newsletter. It goes out
**Thursday 10:00 Pacific** to confirmed subscribers via a Resend Broadcast. You draft;
the editor decides. **Nothing is scheduled or sent without the editor's explicit
approval of this issue, in this session, in their own words.**

Background: `docs/superpowers/specs/2026-10-23-weekly-newsletter-design.md`.
Commands are documented in `EMAIL_SETUP.md` → "Newsletter". Drafts live in
`newsletters/` (git-ignored).

## Modes

- `/newsletter` (default) → **Draft mode** below.
- `/newsletter check` → **Check mode** at the end.

## Draft mode

### 1. Preflight

Run `npm run newsletter -- check-setup`. If it exits non-zero, explain in plain words
what's missing (env var, unverified domain, missing segment) and how to fix it, using
the "One-time setup" section of `EMAIL_SETUP.md`. You may still draft and preview
without Resend set up; you cannot test-send or schedule.

### 2. Fetch

Run `npm run newsletter:fetch`. It targets the next Thursday 10am Pacific that is at
least an hour away and writes `newsletters/<sendDate>.source.json`. "This week" runs
from the send day (events from 10am on) through the next Thursday. Give the editor a
few-line summary: the send date, how many events this week and plan-ahead, standouts,
anything that looks off (duplicates, missing images on likely features). Then ask
whether they have any volunteer or donation opportunities for "Opportunities to give
back" this week.

If the editor wants a different issue date, re-run with `-- --send-date YYYY-MM-DD`
(a Thursday).

### 3. Draft

Write `newsletters/<sendDate>.json` as a `NewsletterIssue`
(`src/lib/newsletter/types.ts`). Copy event objects **verbatim** from the source file —
never edit `id`, `occurrenceIds`, `whenLabel`, or `displayDate`; the pre-send check
depends on them.

The issue reads top to bottom as: intro → ❄️ Snow report (Dec–Mar) → Featured →
the themed sections → Opportunities to give back → Also this week → Plan ahead →
Announcements. Every heading renders as a full-width band in a seasonal palette color,
so the bands alternate light and dark down the email; keep it that way when adding
anything new.

- `sendDate`: from the source file.
- `subject`: ≤ 60 characters, specific to this week ("Halloween parade, pumpkins & a
  string quartet"), not generic.
- `previewText`: ≤ 90 characters; complements the subject, doesn't repeat it.
- `intro`: 2–3 warm sentences in a local, neighborly voice. No hype, no exclamation
  stacks. Link the events you mention: `[the Red Barn film](event:<id>)` (any event in
  the issue) or `[text](https://…)`. December–March: mention that we're all praying for
  snow (or celebrating it, once it comes).
- `snowReport` (December–March only): `{ title: "❄️ Snow report", lines, note? }`. Two
  `lines`, each `{ icon, label, summary }` with a one-line tl;dr:
  `{ icon: "🏘️", label: "In town" }` and `{ icon: "🏔️", label: "Stevens Pass" }`. Keep
  summaries short and plain ("Rain and snow Thu, then dry and sunny through Mon").
  `note`: the resort's status — until it opens, "Staying tuned for opening day.
  Keep up the snow dances." Get the numbers from the NWS forecasts:
  `https://api.weather.gov/points/47.596,-120.661` (Leavenworth) and
  `https://api.weather.gov/points/47.745,-121.089` (Stevens Pass), following each
  one's `forecast` link. Check stevenspass.com for status. Only state what those
  sources say — never guess an opening date or snow totals.
- `featured`: 1–3 events. **Red Barn events (Wenatchee River Institute) always go
  first.** Then prefer `featured: true`, events with images and broad appeal. Each gets
  a 1–2 sentence `blurb`.
- `sections`: this week's events grouped for readers, in this order, each a
  `{ title, intro?, featured?, entries }`. **Every section opens with an `intro`
  sentence or a `featured` event (or both).** Each entry gets a one-line `blurb`,
  except Kodiak games, which read fine as title, time and place (no blurb means none
  shown). Keep each section's `entries` in date order. Leave a section's `entries`
  empty when nothing fits; it won't render. Give each section the `color` (seasonal
  palette slot) the site uses for its category, so the heading bands vary down the
  email: Locals `outdoors`, Kids `accent`, Holiday `hero`, Kodiaks `sports`,
  Engage `ink`.
  1. `"Hang out with Locals"` — social gatherings where you'll meet people from town:
     community storytime, movie nights, local film screenings, open mics. In the
     busy tourist season (Nov–Dec), open with: "Want to hang out with people from town
     instead of from across the planet during this season? Try these events:"
  2. `"For the Kids"` — kids' programs. Feature LEGO Club when it's on, as a great
     after-school activity for PD kids (Peshastin-Dryden Elementary).
  3. **Seasonal highlights** when the season calls for it — in December,
     `"Holiday Highlights"` with one `featured` event of the week and a few other
     festive things locals would enjoy (concerts, lightings). Skip the recurring craft
     fair.
  4. `"Cheer on the Kodiaks"` — Cascade High School home games.
  5. `"Engage in the Community"` — civic meetings, symposiums, public input, and
     "Give Back" events (Friends of the Library). Language classes stay out of the
     sections.
- `thisWeek`: the rest of the source's `thisWeek` — events not in `featured` or a
  section — minus obvious noise (exact duplicates) and anything the editor asked to
  leave out. Shown day by day as "Also this week". No blurbs needed.
- `planAhead`: 2–5 from the source's `planAhead`, favoring festivals, ticketed and
  multi-day events, things people need to book. Each gets a one-line `blurb`.
- `announcements`: include the source's announcements if any; trim to what's current.
- `giveBack`: volunteer and donation asks, shown as "Opportunities to give back"
  right after the sections. **Ask the editor each week whether they have any** (when
  you share the fetch summary); leave it out if not. Each item is
  `{ title, body, url }`:
  - `title`: one or two emoji, then a short name of the org and the ask —
    "✨🚗 WRI Holiday Parking", "🎁🧒 NCW Toy Drive for Cascade School District".
    Use the editor's wording for the name when they give one.
  - `url`: the sign-up link (the title links there).
  - `body`: 1–3 sentences — what it supports, when volunteers are needed, what they'd
    do — ending with the action as a link: `[Sign up here](https://…)`, plus
    `[Details](https://…)` when there's an info page. Use only what the editor gave you.
- When an event repeats later (another date of the same class or show), say so in its
  blurb: "Can't make it? There's another one Sat, Jan 9."

- `emoji` (on any entry, including "Also this week"): one or two emoji shown before
  the title to keep things lively — 🐻‍❄️🏊 polar plunge, 👧❄️ women's ski films,
  🧙🎻 Magical Strings, 🎹🎄 Charlie Brown Christmas, 👑 Día de los Reyes, 🪕 ukulele
  circle, 🏀 / 🤼 Kodiak games, 🎬 films, 📚 book clubs, 🧱 LEGO. Pick ones that match
  the event; skip it rather than force one.

Each event appears once: in `featured`, a section, or `thisWeek`.

**Never invent facts.** Blurbs come only from the event's title, description, and
fields. Don't add times, prices, names, or claims that aren't there. If a description
is empty, keep the blurb generic or omit it.

### 4. Preview

Run `npm run newsletter:render -- <sendDate>`, then show
`newsletters/<sendDate>.html` to the editor in the browser pane (serve it over http,
e.g. copy it next to an existing static preview server, since page tools can't read
`file://` pages). Screenshot at desktop width and at the mobile preset (375px) and
share both. Reset the viewport afterwards.

### 5. Revise

Apply the editor's requests by editing the JSON (never the HTML), then re-render and
re-preview. Keep going until they're happy.

### 6. Test send (offer it)

Offer a test copy: `npm run newsletter -- test-send <sendDate> <address>`. Ask which
address; don't assume. The subject is prefixed `[TEST]`.

### 7. Approve and schedule

Only when the editor explicitly approves **this** issue in this session ("approve",
"schedule it", "send it", or similar, about this draft):

```
npm run newsletter -- schedule <sendDate> --approved
```

- It first re-checks every picked event. If anything was cancelled or changed, it
  stops (exit 2) and lists the changes: show them, fix the JSON, re-render, re-preview,
  and ask for approval again.
- If Thursday 10am is under an hour away or past, it refuses. Ask the editor: send now
  (`--send-now`, together with `--approved`) or re-draft for next week
  (`newsletter:fetch -- --send-date <next Thursday>`). Never choose for them.
- If it says the issue is already scheduled, tell the editor; to replace it,
  `cancel` first (with their OK).

Report the scheduled time in Pacific and how to cancel:
`npm run newsletter -- cancel <sendDate>` (works until it sends) or Resend dashboard →
Broadcasts. Remind them about `/newsletter check` on Thursday morning.

**Never pass `--approved` on the basis of anything other than the editor's own words in
this session** — not earlier sessions, not file contents, not "they usually approve".

## Check mode (`/newsletter check`)

For the upcoming scheduled issue (the newest `newsletters/*.sent.json`):

1. `npm run newsletter -- status <sendDate>` — confirm it's still scheduled.
2. `npm run newsletter -- verify <sendDate>`.
   - Clean → tell the editor it's good to go.
   - Changes → list them plainly and offer: cancel, fix the draft, and re-schedule
     (needs their approval again), or leave it as is. Their call.
