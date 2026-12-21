# 15 — Believable affirmations (S2)

Status: v1.0 — 21 December 2026, enrichment branch
Depends on: `COMPETITIVE_RESEARCH_2026-12-19.md` §1.8 and §2 S2, `docs/00-charter.md`
(The Lighthouse Test), `docs/09-copy-guidelines.md` (honesty rule)

---

## The rule

Wood, Perunovic & Lee (2009), *Psychological Science*: repeating a
positive self-statement made people with low self-esteem feel *worse*,
not better. Statements outside a person's "latitude of acceptance" get
rejected and can boomerang, reminding the person of the gap between the
claim and their reality. Specific statements backfire less than global
ones. The same study found low-self-esteem participants felt better
when allowed to consider how a statement was *both* true and not true.

Applied to Lighthouse's library, every line must pass three checks:

1. **Specific, not global** — about one moment, one thing, one day;
   never about everything, always, every day.
2. **Inside the reader's latitude of acceptance** — believable on a
   hard day, not only on a good one. Past evidence ("you've done this
   before") is inside; future promises ("there is light ahead") are
   outside, because we cannot know them.
3. **No grand absolutist claims** — "always", "everything", "every",
   "nothing", "never" are red flags. A stance the app owns
   ("Your worth isn't something you earn") is different from a claim
   about the reader's life, and is allowed — see `09-copy-guidelines.md`.

The reflection prompt is the Wood-2009 fix, operationalised: evidence
first, claim second. *"Has there been a moment recently that reminds
you this might already be true?"* asks the reader to find the proof in
their own life instead of taking the claim on trust.

## Editorial pass — 21 December 2026

All 10 lighthouses, reminder + reflection lines, plus the shared
reflection prompt and the other affirmation-adjacent copy in the app.
Seven reminders were rewritten; three pass unchanged; no reflection
question needed changing (all ten already ask for evidence from the
reader's own life). The shared reflection prompt is unchanged — it
already is the fix.

### Rewritten

| Lighthouse | Was | Problem | Became |
|---|---|---|---|
| Hope | "There is still light ahead." | A promise about the future we cannot know — outside latitude on a dark day, and it fails the honesty rule in `09`. | "You've found your way through dark days before." — past evidence, verifiable from the reader's own life. |
| Beginning Again | "Every day is a new beginning." | "Every" is absolutist; on a bad day it reads as a demand, not an opening. | "Today can be a beginning, even a small one." — "can be" + "small" keeps it inside latitude. |
| Peace | "Nothing needs solving right now." | "Nothing" is absolutist; on a hard day, plenty genuinely needs solving. | "Not everything needs solving right now." — leaves room for what does. |
| Love | "Start with love, again and again." | "Again and again" presumes repeated success the reader may not have. | "Start with love, even a little." — the invitation, bounded to what today can hold. |
| Growth | "Little by little, you grow." | Present-tense universal claim; feels false to someone who feels stuck. | "Little by little, you've grown." — past tense, verifiable from the reader's own life. |
| Let Go | "Release what no longer serves you." | A command that presumes the reader can identify — and release — what to let go of. Too big on a hard day. | "You can set something down, even for a moment." — permission, one thing, one moment. |
| Gratitude | "Notice the good that's already here." | Presumes good is present in a felt way; on a dark day that presumption stings. | "Notice one small good thing, already here." — bounded to "one small". |

### Unchanged — and why they pass

| Lighthouse | Line | Why it passes |
|---|---|---|
| Rest | "You don't have to earn stillness." | Permission, not a claim about the reader. A stance, inside latitude. |
| Self Worth | "Your worth isn't something you earn." | A philosophical stance the app owns — the exact shape `09-copy-guidelines.md` cites as acceptable. |
| Quiet Courage | "Courage isn't always loud." | Specific, observational, true by definition of the word "always" being softened rather than asserted. |
| All 10 | Reflection questions (e.g. "When did you quietly keep going, even when no one noticed?") | Every one asks for evidence from the reader's own life. That is the Wood-2009 mechanic; none asserts a claim. |
| Shared prompt | "Has there been a moment recently that reminds you this might already be true?" | Unchanged. This *is* the fix — it asks the reader to consider how the line is both true and not true, which is exactly what Wood 2009 found helps. |

### Smaller variants (one per lighthouse)

Each lighthouse carries a pre-written `smaller` line — a smaller,
truer version of the same line, for days when even the rewritten
reminder feels too big. Never generated on the fly, never a bigger
claim. All ten are written to be verifiable from the reader's own
yesterday, not from a promise about tomorrow:

- Hope — "You got through yesterday."
- Rest — "Even one quiet breath counts."
- Beginning Again — "A beginning can be one small step."
- Self Worth — "You don't have to prove anything right now."
- Quiet Courage — "Quietly keeping going counts too."
- Peace — "This one moment doesn't need an answer."
- Love — "One kind thought is a start."
- Growth — "One small change is still growth."
- Let Go — "You can pause carrying it, just for now."
- Gratitude — "Something ordinary today went alright."

### Other copy checked

- Onboarding prompt ("What's one thing you've done, even once, that
  you're quietly proud of?") — passes: "even once" keeps it small
  and evidence-based. Unchanged.
- Strengths empty state ("A quiet place for moments that remind you
  you were patient…") — flagged, not changed: it assumes the
  strength is Patience for every user, which is a different problem
  (a generic placeholder, not a believability failure). For a later
  pass, not S2.
- Footer ("Every one of them mattered.") — passes: a stance about
  returning, not a claim about the reader. Unchanged.

## The "too big to believe today?" affordance

On the Today screen, under the reminder card, a quiet control reads
"Too big to believe today?" One tap swaps the reminder for the
lighthouse's pre-written `smaller` variant; the control then reads
"Back to the first line" and one tap restores it. The same control
appears in the Explore detail view, which shows the same reminder
line. Design constraints, all deliberate:

- **Pre-written only.** The smaller version comes from the library.
  Nothing is generated, paraphrased, or escalated.
- **No tracking.** It is plain component state (`useState`), never
  stored in SecureStore, never sent anywhere, and it resets when the
  screen is left. The app does not count how often it is used.
- **No guilt.** The control is small, unbordered, secondary-colour
  text. It never suggests the reader *should* believe the bigger
  line, and it never frames the smaller one as a failure.
- **No change to the loop.** The daily pick, the Remember entry, the
  evidence count, and the Reflect flow are untouched; the control
  only changes which line is displayed.

## Where the reflection prompt is attached

| Surface | Prompt attached? | Notes |
|---|---|---|
| Today screen | Yes — under the reminder, inside the card | Was defined in `Content.ts` but never rendered anywhere before S2. Now a quiet italic line under the quote, for both the full and the smaller line. |
| Explore detail | Via the per-lighthouse reflection question | The reflection card already asks the evidence question for that lighthouse; a second, shared prompt would be redundant. The smaller-variant control is present. |
| Home-screen widget | Yes — small line under the reminder | Added to the widget payload and the native layout/provider. Hidden when the field is absent, so older payloads render as before. Not yet verified on a device build — see open items. |
| Reminder notification body | No — deliberately | The body stays the reminder line only. Changing notification copy is a behaviour change, and the notification deep-links to the Today screen, where the prompt now sits under the line. No scheduling or channel change. |

## Structure for the German library (S7)

All affirmation text lives in `app/src/constants/Content.ts`, one
place; no screen hardcodes an affirmation string. German variants
belong here too, as parallel fields per lighthouse (`reminderDe`,
`smallerDe`, `reflectionDe`) with the shared `Lighthouse` type
(`app/src/lib/lighthouseOfDay.ts`) gaining the matching optional
fields, and screens reading the active locale's field with an English
fallback. Do not split affirmation text across screens or locale
files, and do not re-run this editorial pass per language — the
believability rule applies to the German lines too, checked by a
German reader, not by translation alone.

## Open items

- **Real-user read-through.** These rewrites were judged against the
  rule on paper. Keldon (or a beta reader on a hard day) reading the
  ten lines aloud is the real test — especially Hope, Peace and Let
  Go, where the rewrite changed the line's shape, not just its size.
- **Widget on a device build.** The prompt's native rendering (new
  TextView + provider binding in the config plugin) is code-reviewed
  and template-checked, but the widget only renders after prebuild +
  EAS build. Verify on a real device that the prompt line appears
  and the layout still fits a 4×2 widget.
- **`09-copy-guidelines.md` v0.2.** The believability rule belongs
  in the copy guidelines as a standing rule, not only in this S2
  note. Bumping `09` to v0.2 with a short section (and the Wood-2009
  citation) is a small follow-up; it was left out of S2 to keep this
  change to content + the one control.
- **Strengths empty state.** The "you were patient" assumption noted
  above — a later pass, not S2.
