# 18 — Export as a trust signal (S6)

Status: v1.0 — 21 December 2026, enrichment branch
Depends on: `COMPETITIVE_RESEARCH_2026-12-19.md` §2 S6, `docs/14-lighthouse-plus-vision.md`
(Pillar 7: Export), `docs/00-charter.md` (The Lighthouse Test), ADR-002
(subscriptions), ADR-004 (honesty rule)

---

## What it is

One-tap, FREE export of the user's own entries from Settings, via the
system share sheet, in three formats: plain text, Markdown and PDF.
The point is the one the research names: the cheapest credible proof
that the user's entries are theirs — and the answer to the user's
biggest unspoken fear, "what if this app disappears like Happify?"

## The Lighthouse Test

1. Does it help someone remember they matter? — Indirectly, and that
   is enough: it is the guarantee underneath the remembering. Entries
   you can take with you are entries worth writing.
2. Does it increase trust? — That is the whole feature.
3. Would we explain it face-to-face in someone's hardest week? —
   "Your words are yours. Take them whenever you want." Yes.
4. Does it reduce anxiety? — The exit is visible before it is ever
   needed. Nothing is held hostage.
5. Would we build it if nobody knew? — Yes. It is invisible when it
   works: one tap, share sheet, done.

## What shipped

- `app/src/lib/exportEntries.ts` — fetch, format, share. Pure
  formatters (`formatEntriesAsText`, `formatEntriesAsMarkdown`,
  `formatEntriesAsHtml`) plus `exportEntries(format)`, which fetches
  the user's own entries, builds the file, and opens the share sheet.
- `app/app/(tabs)/settings.tsx` — a "Your entries" section between
  Subscription and Danger Zone: a plain-language description and three
  one-tap buttons (plain text, Markdown, PDF). No tier check, no
  celebration, no badge on success.
- `app/src/constants/Content.ts` — all export copy under
  `settings.export`, with the rest of the app's copy.
- New dependencies (SDK-54-safe, via `npx expo install`):
  `expo-sharing` 14.0.8, `expo-file-system` 19.0.24, `expo-print`
  15.0.8. PDF shipped — `expo-print` needed no native config beyond
  the package: `printToFileAsync({ html })` renders the file.

## Decisions

**Free, not Plus — FLAGGED CONFLICT.** Doc 14 lists export as a Plus
feature (Pillar 7, inside the €4.99/mo proposal) and ADR-002 lists it
among the paid practice tools ("packs, series, backup, insights,
export, themes, AI"). The brief for this item is explicit — export is
FREE, not paywalled — and the research (§2 S6) recommends moving it to
free on the same reasoning: the trust it buys is worth more than the
conversion it might cost. The brief wins here. This does not resolve
the wider ADR-002 vs doc-14 pricing conflict (still open, still needs
its own ADR-002 v1.2); it only settles export. If a future pricing
decision re-gates export, that would be a deliberate reversal of a
trust promise made to users in the meantime, and should be treated as
one.

**All entries, in date order, local time.** The read is paginated
(1000-row pages, oldest first) so Supabase's page size can never
silently truncate a long journal. Each entry carries its strength
name(s); a tag whose strength no longer exists is left out rather
than invented. Dates use the device locale — the user's local time,
not UTC.

**A failed read throws.** The `useEntries` hook returns `[]` on error,
which is right for a screen and wrong here: "nothing to export" after
a failed network call would be a lie about an empty journal. The
export fetch lives in the lib (not the hook) and throws, so Settings
shows "Couldn't export — nothing was sent anywhere" instead.

**Empty state is plain.** Settings reads the entry count on mount; at
zero it shows "Nothing to export yet" instead of the buttons. If the
count itself cannot be read, the buttons stay visible and the export
attempt reports the real failure.

**Privacy, stated honestly (ADR-004).** The file is built on the
phone and leaves it only through the share sheet the user picks —
nothing is uploaded by the export itself. The read is RLS-scoped to
the signed-in user (`.eq('user_id', user.id)`), so other users' data
cannot appear. The copy never claims encryption: until Phase 2
field-level encryption ships, entries are plaintext on the server,
and the export file contains them as stored. The temporary file lives
in the cache directory under a fixed name per format; it is NOT
deleted right after sharing, because on Android the share target
reads the file after the share intent returns — deleting immediately
could hand the receiving app a dead file. The fixed name means the
next export overwrites it, so nothing accumulates.

**expo-file-system v19.** The package-root legacy functions
(`writeAsStringAsync` etc.) are deprecated in v19 and throw at
runtime. This item uses the v19 API — `File`, `Directory`, `Paths` —
verified against the installed type definitions.

**Quiet by design.** No "you exported!" state, no count shown as a
score, no streak language. The entry count appears only inside the
file header ("Exported 21 December 2026 · 12 entries") as a fact
about the file's contents, never in the UI as a number to optimise.

## What was verified

- `./node_modules/.bin/tsc --noEmit` from `app/` — clean, exit 0.
- The three pure formatters run in Node against the compiled lib
  (Expo/Supabase imports stubbed): dates render in local time,
  strength names attach, unknown tags drop, multi-line entry text
  survives, HTML is escaped (`<with>` → `&lt;with&gt;`).
- Read by inspection: the fetch queries `entries` and `strengths`
  with `.eq('user_id', user.id)`; `expo-print` needs no config
  plugin; `Sharing.isAvailableAsync()` is checked before opening
  the sheet; no tier/Plus check touches the export path.

## Not verified — needs Keldon / a real device

- The share sheet actually opening on Android, and the file reading
  well in the app the user picks (Files, Drive, email, …) — for all
  three formats, including the PDF from `expo-print`.
- The export with a real, long journal (pagination path) — the code
  loops, but no account here has >1000 entries to prove it against.
- The empty state on a genuinely fresh account (count 0).

## Note on `app/AGENTS.md`

That file says to read the Expo v57 docs before writing any code.
This repo is on Expo SDK 54 (`expo ~54.0.0` in `app/package.json`)
and the task specified the SDK-54-safe route, so the SDK 54 APIs
were used and verified against the installed packages instead. The
AGENTS.md note looks stale for this repo; worth correcting or
removing rather than following into a version mismatch.
