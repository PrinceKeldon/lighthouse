# 17 — Remember+ (S3)

Status: v1.0 — 21 December 2026, enrichment branch
Depends on: `COMPETITIVE_RESEARCH_2026-12-19.md` §2 S3, `docs/14-lighthouse-plus-vision.md`
(Pillars 2–4: Reflection History, Strength Insights, Remember+),
`docs/00-charter.md` (The Lighthouse Test), `docs/01-experience-manifesto.md` §6
(refusals), ADR-004 (honesty rule), `docs/15-believable-affirmations-s2.md`
(Wood 2009 — specific, not global)

---

## What it is

The calendar-based Remember in Milestone 0 is the seed. Remember+
adds pattern resurfacing grounded entirely in the reader's own
entries, computed on the device, in human language:

- **A strength pattern** — "Courage quietly appeared 12 times this
  month." A plain-language fact about the reader's own entries, never
  a score, grade, rank, streak, or progress bar.
- **A resurface** — "Six months ago, you wrote: …" — one past
  entry's own words, from a while back, quoted back unchanged.

No AI, no server computation, no model. Counting and date-matching
is enough for v1 — the research's own cost estimate (MEDIUM, "local
computation over the user's entries; no AI needed for v1"). The AI
version (doc 14's Reflection Companion noticing patterns) comes
later, Phase 4, and is not built here.

## The Lighthouse Test

1. **Does it help someone remember they matter?** Yes — the pattern
   and the resurfaced words are the reader's own evidence, held up
   to them. Nothing here is written for them.
2. **Does it increase trust?** Yes — it can only say what the
   entries already say. It never invents a pattern, and when there
   is too little data it says nothing at all rather than guessing.
3. **Would we explain it face-to-face in someone's hardest week?**
   Yes — "we noticed this strength keeps showing up in your own
   words this month" needs no euphemism, and it makes no judgement
   about whether that is good or bad.
4. **Does it reduce anxiety?** Yes — no score to fall short of, no
   streak to break, no comparison, no "improving/worsening". The
   tone is noticing, not evaluating. Nothing interrupts, nothing
   notifies, nothing badges.
5. **Would we build it if nobody knew?** Yes — it is for the reader
   alone. There is no sharing feature, so there is nothing to show
   off with.

## Computation — pure, local, from data already fetched

`app/src/lib/rememberPlus.ts` — two pure functions, no imports
beyond types, no I/O:

- `computeStrengthPattern(entries, strengths, now)` — counts, per
  strength, the entries tagged with it in the current calendar
  month (local time). Returns the top strength only when it appears
  at least **3 times** this month; ties go to the strength whose
  latest entry this month is most recent. Returns null otherwise.
  Entries dated in the future and tags pointing at a deleted
  strength are ignored, never counted.
- `pickResurfaceEntry(entries, excludeCreatedAt, now)` — the entry
  closest to six months ago, among entries at least **30 days** old
  with non-empty text, excluding the entry the Remember card already
  shows (by `created_at`), so the two cards never quote the same
  words twice. Deterministic: the same entry shows until a nearer
  one exists. Returns null when nothing qualifies.

### Why those thresholds

- **3 in a month.** One or two mentions is a coincidence, not a
  pattern; three is the smallest count that reads as "keeps showing
  up" without inventing meaning. The number is a named constant
  (`REMEMBER_PLUS_MIN_MONTHLY_COUNT`) so it can be revisited with
  real usage, not silently tuned.
- **30 days old.** A resurface has to be genuinely from a while
  back, so the app never re-shows yesterday's reflection as if it
  were a memory.
- **Closest to six months ago.** Doc 14's example is "Six months
  ago you wrote…". Picking the nearest entry to that anchor keeps
  the line honest at any catalogue age: a reader with a year of
  entries sees one from about six months back, not their oldest.
  The lead-in uses the entry's real relative time
  (`formatRelativeTime`), so the words always match the date —
  "6 months ago", "11 months ago", "2 years ago" — never a rounded
  claim the data does not support.

### Silence, not an empty state

When either function returns null, that line is not rendered, and
when both return null the whole card is not rendered. A new user, or
a user with one entry, sees nothing at all — no "write more to
unlock this", no placeholder, no prompt to produce data. Silence
beats a fake insight, and an empty state would be a nudge to write
for the app's sake, which is the opposite of the Charter.

## Data — no new table, no new endpoint

One new read function, `getEntriesForPatterns` in
`app/src/hooks/useEntries.ts`: a single select of `text, created_at,
strength_tags` from the `entries` table the app already reads,
ordered newest first. That is the union of the columns the app
already selects across its existing queries (`getRecentEntries`
selects `text, created_at`; `getStrengths` selects
`strength_tags`) — no new table, no new RPC, no new endpoint, no
new native capability, no widget payload change.

Trade-off, stated plainly: the Today screen now makes one more
read of the entries table on load (in addition to the Remember RPC
and the strength-tag counts in `getStrengths`). Folding this into
`getStrengths` would
change that hook's return shape for both screens that use it; the
separate read keeps the change contained to one new function, and
the table is the reader's own journal entries — small. If the
entries table ever grows large enough for the double read to matter,
the fold-in is the fix, not a new query.

Phase 2 note: field-level encryption is gated off
(`ENTRY_ENCRYPTION_ENABLED` is false, plaintext today). When it
lands, `getEntriesForPatterns` is a read path whose returned text
must go through `decryptEntryFromStorage` like the other read paths
— it is listed in `entryEncryption.ts`'s integration points.

## UI — where it lives, and why

- **Today screen, one quiet card directly beneath the existing
  Remember card.** Today is where the reader returns daily and
  where Remember already lives; the remembering surface stays in
  one place. No new tab, no navigation change, no restructuring.
- **Not the Strengths tab.** That tab already shows a per-strength
  entry count on every row; a pattern line there would restate
  numbers the reader can already see, and would read as a ranking
  of their strengths — exactly the judgement this feature refuses
  to make.
- **The card is optional by construction.** It renders only when at
  least one of the two lines exists, and disappears entirely
  otherwise. No interruption, no notification, no badge, no
  "you're doing great", no comparison to any other user.
- **Label:** `Remember+`, matching the feature name in doc 14 and
  the research. The pattern line is the strength name in the
  reader's own words (their strength names, not the library's), so
  "Courage quietly appeared 12 times this month" uses the name
  they gave it.

## Copy

All Remember+ copy lives in `CONTENT.rememberPlus`
(`app/src/constants/Content.ts`) — no Remember+ strings hardcoded
in screens, per the established rule. Charter tone throughout:
plain, specific, believable (Wood 2009). The count appears only as
a plain-language fact inside a sentence ("12 times this month"),
never on its own as a number to optimise. German variants (S7)
belong here as parallel fields when i18n lands, like the rest of
Content.ts.

## Privacy — the rules this feature lives by

- Computation happens on the device, from entries already fetched
  for this screen. Nothing about a pattern leaves the device; there
  is no analytics event, no log line containing entry text or a
  strength name, and no widget payload change.
- The resurface quotes the reader's own words inside the app only
  — the same trust boundary as the Remember card it sits under.
- Account deletion needs no change: Remember+ stores nothing of
  its own. Delete the entries and the patterns go with them.

## Files

- `app/src/lib/rememberPlus.ts` — pure pattern/resurface computation.
- `app/src/hooks/useEntries.ts` — `getEntriesForPatterns` (one read
  of the entries table; listed in `entryEncryption.ts` as a Phase 2
  read path).
- `app/src/constants/Content.ts` — `CONTENT.rememberPlus` (all copy).
- `app/app/(tabs)/index.tsx` — Remember+ card on Today, beneath
  Remember; renders only when a pattern or a resurface exists.

## Open items

- **Real-user read-through (Keldon):** the resurfacing lines are
  Charter-toned by design, but they have not had a real-user read.
  In particular: does "quietly appeared 12 times this month" land
  as noticing, or does it still feel like a count being kept? And
  does the resurface lead-in read naturally at "11 months ago" and
  "2 years ago", not just at six months?
- **Thresholds are a first guess:** 3-in-a-month and 30-days-old
  are deliberate but untested. If real usage shows the card almost
  never appears, or appears with counts that feel trivial, revisit
  the constants — with real usage, not by silent tuning.
- **Device check (Keldon):** on a real device with real entries,
  confirm the card appears only when a pattern exists, shows the
  entry from about six months back (not the Remember entry, not
  yesterday's reflection), and shows nothing at all for a fresh
  account.
- **The double read:** if the entries table grows large, fold
  `getEntriesForPatterns` into `getStrengths` (one read, entries
  returned alongside strengths) rather than adding a third query.
