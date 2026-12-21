# 16 — Letters to Tomorrow (S4)

Status: v1.0 — 21 December 2026, enrichment branch
Depends on: `COMPETITIVE_RESEARCH_2026-12-19.md` §2 S4, `docs/14-lighthouse-plus-vision.md`
("Letters to Tomorrow"), `docs/00-charter.md` (The Lighthouse Test),
`docs/01-experience-manifesto.md` §6 (refusals), ADR-004 (honesty rule)

---

## What it is

Write a letter to yourself today; choose when it returns — tomorrow,
one month, one year, a birthday, a specific future date. Not email, not
a notification — a quiet moment waiting inside the app. On the return
date, one quiet local prompt invites the reader back; the letter waits
inside the app to be read. After reading, the only choice is an honest
one: keep it, or let it go.

## The Lighthouse Test

1. **Does it help someone remember they matter?** Yes — the letter is
   the reader's own words, returned to them. It is the purest
   expression of "remember, don't invent": nothing here is generated,
   nothing is written for them.
2. **Does it increase trust?** Yes — it is a promise kept over time
   (a year, if asked), with nothing leaving the device and nothing
   asked in return.
3. **Would we explain it face-to-face in someone's hardest week?**
   Yes — "write to yourself, it comes back when you ask it to, nobody
   else ever sees it" needs no euphemism.
4. **Does it reduce anxiety?** Yes — no countdown, no repeated nags,
   no streak, no "you missed it". The letter waits; the reader decides.
5. **Would we build it if nobody knew?** Yes — it is for the reader,
   not for a launch post. There is no sharing feature, so there is
   nothing to show off with.

## Storage — the decision, and why

**AsyncStorage** (`@react-native-async-storage/async-storage`, already
a dependency), key `lighthouse_letters_v1`, one JSON array. Not
SecureStore, not Supabase. Both rejections are deliberate:

- **Not SecureStore.** SecureStore is for small secrets (tokens,
  keys). On Android its values are capped at ~2KB; a letter is free
  text and can be far longer. Truncating a letter silently would be
  the worst possible failure for this feature. A letter is also user
  content, not a credential — it does not belong in the credential
  store.
- **Not Supabase (v1).** No table, no migration, no sync. The letter
  never leaves the device in v1. That is the privacy promise, and it
  is also the honest one: the app cannot yet encrypt field-level data
  (Phase 2, ADR-003), so putting the most personal content in the app
  on a server would overstate the guarantee (ADR-004).

Honesty limit, stated plainly: AsyncStorage is not encrypted beyond
what the OS provides. The copy says "stays on this phone" — which is
true — and never says "encrypted" or "no one can read it", because
that is not yet true. Field-level encryption (Phase 2) is what would
make a stronger claim honest.

## Return — scheduling model

- One **one-shot DATE trigger** per letter, firing at **09:00 local**
  on the return date (expo-notifications `SchedulableTriggerInputTypes.DATE`).
  Morning, when the reader is starting the day. The exact time is
  never shown in the UI; the letter "arrives" on a date.
- Its own Android channel, `letters-to-tomorrow`: LOW importance, no
  sound, no badge — the same character as the reflection reminders,
  but a **separate channel**, so the two can be controlled and
  cancelled independently.
- The notification body never contains letter text: only "A letter
  from you is waiting in Lighthouse." (`CONTENT.letters.notificationBody`).
- Permission is requested **only when saving a letter** — the one
  moment the question makes sense. If declined, the letter is still
  saved; the prompt is a courtesy, never the letter itself. The saved
  confirmation says honestly which it is.
- `refreshLetterSchedules()` runs on every launch: for each waiting
  letter, it checks the OS still has the prompt and re-schedules it
  if it was dropped. It never asks for permission — it only schedules
  when permission is already granted. A letter that has been read, or
  whose return date has passed, needs no prompt.
- The return date maths is pure (`computeReturnDate` in
  `src/lib/letters.ts`): tomorrow, same-day-next-month clamped to the
  last day of the month (31 January → 28 February), same-date-next-year
  (29 February → 28 February), birthday = next occurrence strictly
  after today's calendar date (a birthday today returns next year —
  a letter needs a wait), specific date validated after today.

### The reminder coexistence fix

`src/lib/reflectionReminders.ts` used `cancelAllScheduledNotificationsAsync()`
in both `scheduleReminder` and `cancelReminderSchedule` — safe when the
reminder was the only scheduled notification in the app, and silently
fatal to letters once they exist: every daily reminder re-roll would
have killed every pending letter prompt. Both call sites now cancel
**only the reminder's own stored identifier**
(`cancelStoredReminder`). Reminder behaviour is unchanged — at most
one reminder scheduled, gone when toggled off — and the two quiet
loops can no longer cancel each other. This was the one change to
reminder code, and it changes no reminder behaviour.

## UI — where it lives, and why

- **No new tab.** The tab bar stays Today / Strengths / Settings.
  Letters is a **stack screen** (`app/letters.tsx`), reached from a
  **Letters card on the Today screen** and from a tapped return
  notification. Today is where the reader returns daily; a quiet card
  there is the least invasive entry point, and it costs no navigation
  restructuring. Settings was the alternative; it is where things go
  to be configured, not where things wait to be found.
- **List:** dates only, never letter text. Two sections — Arrived,
  then Still on its way. A waiting letter cannot be opened early:
  tapping it says plainly when it arrives.
- **Compose:** free text, return choice as five plain options
  (Tomorrow / In one month / In one year / On a birthday / On a
  date). Birthday and specific date use steppers, like the reminder
  hour steppers in Settings — no new picker dependency, and changing
  one value clamps the others instead of allowing an impossible date.
  Specific dates are capped at ten years ahead.
- **Read:** the letter, its written and arrived dates, and nothing
  else. No sharing, no streak, no "you did it". The only choice is
  keep it (it stays readable) or let it go (delete, with a plain
  confirmation that there is no copy anywhere else).
- **Today card:** counts only ("2 letters on their way · 1 has
  arrived"), refreshed on focus as well as on mount, so a letter
  just written or read is reflected at once.

## Privacy — the rules this feature lives by

- Letters never leave the device in v1. No server, no sync, no email.
- Letter text never appears in a log, an error report, a breadcrumb,
  or a widget payload. Every catch block in `src/lib/letters.ts`
  reports a static context tag only. The widget is never fed letter
  data. Sentry's breadcrumbs are already off globally
  (`src/lib/errorReporting.ts`); this feature relies on that and adds
  nothing that could leak.
- Account deletion clears letters explicitly
  (`clearLettersOnDelete`, wired into `src/lib/accountDeletion.ts`):
  pending prompts cancelled, stored letters deleted. The server-side
  cascade cannot reach device-local storage, so the app must do it —
  a letter outliving the account would be the same failure as a
  reminder outliving consent.
- A deleted letter is gone: no server copy, no backup, no trash.
  The confirmation says so.

## Copy

All letter copy lives in `CONTENT.letters`
(`app/src/constants/Content.ts`) — no letter strings hardcoded in
screens, per the established rule. Charter tone: plain, believable,
no grand claims, no urgency. Nothing promises what the code cannot
do: the saved confirmation distinguishes "it will come back" (prompt
set) from "it will be waiting here" (notifications off), because
implying a prompt that does not exist would be a broken promise.

## Future server sync — a note, not code

Cross-device backup / sync is a plausible Plus item (doc 14's
pillars), but it is **not built here** and must not be assumed:

- It must be **opt-in**, never default — a letter's default is the
  device it was written on.
- It must be **encrypted before upload** (Phase 2 field-level
  encryption, ADR-003) — the server must never hold a readable
  letter.
- The copy must stay honest about what "synced" means: a backup the
  reader controls, not a cloud the app reads.
- Deletion must propagate: letting a letter go on one device must let
  it go everywhere, or the delete promise is a lie.

Until those four are true, letters stay device-only.

## Files

- `app/src/lib/letters.ts` — storage, return-date maths, scheduling,
  refresh, read/delete, deletion cleanup.
- `app/app/letters.tsx` — list / compose / read screen.
- `app/src/constants/Content.ts` — `CONTENT.letters` (all copy).
- `app/app/(tabs)/index.tsx` — Letters card on Today.
- `app/app/_layout.tsx` — `letters` stack screen; launch upkeep;
  notification tap handling (warm state navigates to `/letters`;
  cold start lands on Today, where the card shows the arrived
  letter — forcing navigation would fight the welcome redirect).
- `app/src/lib/reflectionReminders.ts` — targeted cancel (see above).
- `app/src/lib/accountDeletion.ts` — letters cleared on delete.

## Open items

- **Real-device check (Keldon):** write a letter for tomorrow,
  confirm the 09:00 prompt fires and opens the letters screen, and
  that the letter reads well on the device. Also confirm the prompt
  does *not* fire twice, and that turning reflection reminders on/off
  does not disturb a waiting letter's prompt. Samsung battery
  optimisation can delay or drop scheduled notifications — if a
  prompt is late or missing, check Settings → Battery → Lighthouse →
  "Unrestricted" first; the letter itself is never lost, it waits in
  the app.
- **Copy read-through (Keldon):** the letter copy is Charter-toned
  by design, but it has not had a real-user read. In particular:
  "Send it on its way" (compose save button) and the
  saved-without-prompt wording.
- **Cold-start tap:** a tapped return notification on a cold start
  lands on Today rather than opening the letter directly (deliberate
  — see Files, `_layout.tsx`). If that feels like a broken promise
  in testing, the fix is a pending-deep-link after the welcome
  redirect, not forcing navigation in the launch effect.
- **Long letters:** AsyncStorage holds long text, but no upper limit
  is enforced in v1. If a tester writes something very long, watch
  for save latency; a generous cap with an honest message would be
  the fix, not silent truncation.
