# 20 — German localisation (S7)

Status: v1.0 — 21 December 2026, enrichment branch
Depends on: `COMPETITIVE_RESEARCH_2026-12-19.md` §1.9 and §2 S7,
`docs/00-charter.md` (The Lighthouse Test), `docs/09-copy-guidelines.md`,
`docs/15-believable-affirmations-s2.md` (the believability rule and the
i18n structure sketched there)

---

## The decision, restated

German is internationalisation in the one app, not a separate German
version, launched German-first. The gap this closes is the one the
research found: there is no German-language affirmations/evidence app
of any standing — 7Mind is German but meditation, not affirmations;
I Am is in 13 languages but not German-first; Balloon shut down in
November 2026. The cost the research put on this item (MEDIUM) was
i18n infrastructure (none existed) + German content library + German
store listing, with the warning to do the UI strings and the
affirmation library properly or not at all — machine-translated
affirmations would break the believability rule on day one. Nothing
here is machine-translated.

## Architecture

### No i18n library

The app needs exactly two locales and a small lookup, not i18next.
`expo-localization` (~17.0.9, SDK 54) was added for one job only:
answering "which language is this device?" The lookup itself is
purpose-built in `app/src/lib/locale.ts`.

### How it works

- **Detection:** `detectDeviceLocale()` reads the device's first
  locale; `de` when the language code starts with `de` (de-DE, de-AT,
  de-CH all count), `en` otherwise. German-first means a German device
  opens in German with nothing to configure.
- **Stored choice wins:** the Settings language picker writes
  AsyncStorage (`lighthouse_locale_v1`). On launch the stored value is
  used when present, the device locale when not. The choice is
  device-local only — it never leaves the phone, is not part of the
  account, and needs no server round-trip.
- **Lookup with English fallback:** `resolveContent(locale)` returns
  the full `CONTENT` shape for the locale. German is `CONTENT_DE`
  merged over English, so any German string that is missing falls
  back to the English one, field by field — a half-finished
  translation can never leave a blank screen. Verified by a runtime
  check (delete a German field, resolve again, the English line
  returns).
- **React:** `useLocale()` / `useContent()` are `useSyncExternalStore`
  over a tiny module store, so every screen re-renders in the new
  language the moment the setting changes, with no provider to wrap
  and no prop drilling. Screens never read `CONTENT` directly for
  localised copy.
- **Outside React** (notification bodies, the widget payload, the
  export file, the app-lock prompt): `getLocale()` / `getContent()`
  read the module value synchronously at the moment the string is
  needed. `initLocale()` runs at launch (`app/_layout.tsx`) and the
  launch upkeep that schedules notifications waits for it, so the
  first scheduled reminder is already in the right language.

### Where the copy lives

All of it in `app/src/constants/Content.ts`, in two places, and
nowhere else (the S2 sketch, followed exactly):

- **Per lighthouse**, parallel fields (`nameDe`, `reminderDe`,
  `reflectionDe`, `smallerDe`). The German lines are written in
  German, not translated — same job, German words.
- **Everything else**, as `CONTENT_DE`: the same shape as `CONTENT`,
  in German. The lighthouse array is deliberately NOT mirrored
  there — its German fields live on the entries.
- **`CONTENT.ui`**: every other user-facing string (buttons,
  placeholders, section titles, accessibility labels and hints)
  that used to be hardcoded in screens. No screen file holds a
  user-facing literal any more — verified by grep after conversion.

### The one decision that protects existing users

A lighthouse's `name` stays the stable English name everywhere: it
is the strength key in the database (Today and Explore match
strengths on it). Localising it would split a user's evidence across
two strength rows (`Hope` vs `Hoffnung`) the moment they switched
language. Only `displayName` is localised; screens show that,
lookups use `name`. The same rule applies to the widget payload
(`lighthouseName` stable, `lighthouseDisplayName` shown) and to
user-created strength names, which are the user's own words and are
never translated. The onboarding starter suggestions are localised
(`Mut`, `Geduld`, `Dranbleiben`), because they are suggestions, not
stored content.

### Dates and relative time

`formatRelativeTime`, `formatLetterDate` and `shortMonthName` take a
locale: German reads "heute", "gestern", "vor 3 Tagen",
"vor 2 Wochen", "vor 4 Monaten", "vor 1 Jahr"; letter dates read
"21. Dezember 2026" (day with a dot, as German writes it), short
months "Jan, Feb, Mär, Apr, Mai, Jun, Jul, Aug, Sep, Okt, Nov, Dez".
The strings come from the app's language choice, not the OS
language. The export file's dates already followed the device locale
through `toLocaleDateString`; its title and header now follow the
app locale too.

### Notifications, widget, export, app lock

- **Reminder body** (`reminderBodyForDate`) and **letter return
  body** resolve for the active locale at schedule time — a German
  device gets the German line in the notification. The Android
  channel names follow the locale too, with one honest caveat:
  channel settings only apply when the channel is first created, so
  a user who installed in English keeps the English channel name in
  system settings until the channel is recreated; the notification
  itself is always in the current language.
- **Widget:** the payload carries localised labels and the whole
  evidence line, composed in JS where the locale is known — the
  native Kotlin never assembles a sentence, so it can never get a
  plural or a word order wrong. Payloads composed before S7 fall
  back to the English labels. (The widget itself is still
  unverified on a device build — see open items.)
- **Export:** the file's title ("Meine Lighthouse-Einträge") and
  header follow the locale.
- **App lock:** the OS dialog labels (prompt, Cancel, fallback)
  follow the locale.

### What did not change

The daily loop, reminder behaviour, and every feature's logic are
untouched — this item is language, not features. No streaks, badges,
leaderboards, free trials, paywalled core, AI companion, ads,
trackers or social features were added; none of the Charter rules
were bent. The one visible behaviour change is the new Language
section in Settings (Deutsch / English).

## The German affirmation library

All ten lighthouses, re-written in German. The believability rule
(Wood, Perunovic & Lee 2009; see docs/15) applies to the German
lines exactly as it does to the English ones: specific, not global;
inside the reader's latitude of acceptance; no absolutist claims.
The shared reflection prompt is German too — "Gab es in letzter
Zeit einen Moment, der dich daran erinnert, dass das vielleicht
schon stimmt?" — the same Wood-2009 mechanic (evidence first, claim
second) in German words.

The app speaks **du** throughout, as German wellbeing apps do —
never the formal Sie. That is a deliberate choice, not a default:
Lighthouse is a companion, not an institution.

| Lighthouse | Reminder (De) | Check | Reflection (De) | Smaller (De) | Check |
|---|---|---|---|---|---|
| Hoffnung | Durch schwere Tage bist du schon einmal gekommen. | Past evidence, verifiable from the reader's own life — the same fix as the English rewrite. No promise about the future. | Was hat dich weitergehen lassen, auch nur ein kleines Stück? | Gestern hast du es geschafft. | Verifiable from yesterday; a fact, not a promise. |
| Ruhe | Stille musst du dir nicht verdienen. | A stance the app owns (permission), not a claim about the reader — the shape `09` cites as acceptable. | Wie würde es sich anfühlen, einen Moment lang einfach anzuhalten? | Ein ruhiger Atemzug genügt. | One breath: specific, countable, true on a hard day. |
| Neuanfang | Heute kann ein Anfang sein, auch ein kleiner. | "Kann sein" + "klein" keeps it inside latitude; no "every day" absolutism. | Wann hast du schon einmal von vorn angefangen? | Ein Anfang kann ein kleiner Schritt sein. | One step, not a new life. |
| Selbstwert | Dein Wert ist nichts, was du dir verdienen musst. | A philosophical stance the app owns — the exact shape `09` cites. | Was an dir hängt nicht davon ab, was du leistest? | Jetzt gerade musst du nichts beweisen. | Bounded to right now. |
| Leiser Mut | Mut ist nicht immer laut. | Specific, observational; "nicht immer" softens rather than asserts. | Wann bist du leise weitergemacht, auch wenn es niemand gesehen hat? | Leise weiterzumachen zählt auch. | "Zählt auch" — includes, never grades. |
| Frieden | Nicht alles muss jetzt gelöst werden. | Leaves room for what does need solving — the same fix as the English rewrite. | Wie würde es sich anfühlen, das für einen Moment abzulegen? | Dieser eine Moment braucht keine Antwort. | One moment, not the whole situation. |
| Liebe | Fang mit Liebe an, auch mit ein bisschen. | The invitation, bounded to what today can hold. | Wen oder was hast du gut geliebt, auch unvollkommen? | Ein freundlicher Gedanke ist ein Anfang. | One thought; a start, not a transformation. |
| Wachstum | Schritt für Schritt bist du gewachsen. | Past tense, verifiable from the reader's own life — not the present-tense universal the English line used to be. | Was ist heute anders an dir als vor einem Jahr? | Eine kleine Veränderung ist schon Wachstum. | "Schon" — small counts, no threshold to clear. |
| Loslassen | Du darfst etwas ablegen, auch nur für einen Moment. | Permission, one thing, one moment — never a command to release what the reader may not be able to name. | Gibt es etwas, das du trägst und das du ablegen könntest? | Du kannst es für jetzt einfach ruhen lassen. | A pause, not a release; "für jetzt" bounds it. |
| Dankbarkeit | Bemerk eine kleine gute Sache, die schon da ist. | Bounded to "eine kleine"; presumes nothing about how the day feels. | Was ist heute an etwas ganz Gewöhnlichem gut gelaufen? | Etwas Gewöhnliches ist heute gut gelaufen. | Ordinary, today, already happened. |

Sentence-shape variety (docs/09) holds in German too: permission
("Du darfst…", "Stille musst du dir nicht verdienen"), observation
("Mut ist nicht immer laut"), question (all ten reflections),
grounded fact ("Gestern hast du es geschafft", "Schritt für Schritt
bist du gewachsen"). No shape dominates the batch.

## German UI copy — notes on choices

- **Welcome tagline:** "Eine Affirmations-App und ein stiller
  Begleiter für dein Wohlbefinden." Keldon's exact first-page
  wording is kept as both lines together ("An affirmation app" and
  "a wellbeing companion"), in German words.
- **"Heutige Erinnerung"** for "Today's Reminder" — the card label,
  not "Tägliche Erinnerung", which would sound like a chore.
- **"Nachdenken"** for "Reflect" — the verb the app already uses
  for the feature name (Reflexions-Erinnerungen), kept consistent.
- **"Beweis"** for "Evidence" — singular, as the English card uses
  the singular noun for the section.
- **Letters:** "Briefe an morgen" for the title; "Auf den Weg
  schicken" for the save button (the letter goes on its way, it is
  not "sent" anywhere); "Loslassen" for letting a letter go — the
  same word as the Let Go lighthouse, deliberately.
- **App lock:** "App-Sperre" — the word German users meet in their
  phone settings ("Bildschirmsperre"), not a literal "App-Schloss".
- **Export:** "Klartext" for plain text, "Teilen-Menü" for share
  sheet — the words the OS itself uses.
- **Subscription:** "Aktueller Tarif", "Abo verwalten oder
  kündigen" — "Tarif" is what German Play Store pages say, not
  "Plan". The not-available message states the ADR-002 prices
  plainly: "1,99 $ im Monat oder 19 $ im Jahr".
- **"Gefahrenzone"** for "Danger Zone" — kept, because the section
  is a warning by design; softening it would hide what it is.

## Review list — for a native German speaker

These lines were written, not translated, and need a human eye
before they ship. Each is flagged rather than guessed silently:

1. **Welcome tagline** — "ein stiller Begleiter für dein
   Wohlbefinden": is "Begleiter" the right word, or does
   "Begleitung" fit the brand better?
2. **Onboarding introClose** — "Keine richtigen Antworten. Nur du —
   aufmerksam für dich selbst." A gender-neutral workaround for
   "Just you, noticing you" (German participles gender the reader);
   does it land, or is there a warmer phrasing?
3. **Onboarding prompt** — "Was ist eine Sache, die du getan hast,
   auch nur ein einziges Mal, auf die du leise stolz bist?": the
   comma structure is heavy; is there a smoother phrasing that keeps
   "auch nur ein einziges Mal"?
4. **"Heute zu groß, um es zu glauben?"** — does the "too big to
   believe today?" control read naturally in German?
5. **Self Worth reflection** — "Was an dir hängt nicht davon ab,
   was du leistest?": check the phrasing, especially "hängt … ab".
6. **Let Go smaller** — "Du kannst es für jetzt einfach ruhen
   lassen.": does "ruhen lassen" carry the pause meaning, or does it
   read as putting something to rest for good?
7. **Gratitude reflection** — "Was ist heute an etwas ganz
   Gewöhnlichem gut gelaufen?": check the "an etwas …" construction.
8. **Remember+ patternLine** — "Mut ist diesen Monat leise 12 Mal
   aufgetaucht.": check the verb — "aufgetaucht" vs "vorgekommen"
   vs "erschienen".
9. **Tier name** — "Gründungsunterstützer" for Founding Supporter:
   check against "Gründungsmitglied".
10. **Letters savedWithoutPrompt** — "also wird er dich nicht
    antippen": is "antippen" the right verb for a notification tap,
    or does it sound like a poke?
11. **App lock description** — "Sie nutzt die Sperre deines
    Telefons": the pronoun "Sie" refers to "App-Sperre"; check it
    reads clearly and not as if Lighthouse-the-company is meant.
12. **"Reflexions-Erinnerungen"** as the feature name — check
    hyphenation and capitalisation against what German users expect.
13. **"Beweis"** (singular) as the Evidence card title — check
    against "Beweise".
14. **Shared reflection prompt** — "Gab es in letzter Zeit einen
    Moment, der dich daran erinnert, dass das vielleicht schon
    stimmt?": check "in letzter Zeit" vs "kürzlich" and the
    "vielleicht schon stimmt" ending.

## Verification

- `./node_modules/.bin/tsc --noEmit` from `app/`: clean, zero
  errors (run after every change; the last run passed with the
  full screen conversion in place).
- Runtime check of the real locale code (compiled with stubbed
  native modules, in `/tmp/i18n-test` — not committed): 34 checks,
  all passing, covering device detection (de-DE → `de`),
  init/set/persist round-trip, every German lighthouse line,
  German UI strings, the English fallback (delete a German field,
  the English line returns), and German relative-time formatting
  ("heute", "gestern", "vor 3 Tagen", "vor 2 Wochen", "vor 1 Monat",
  "vor 4 Monaten", "vor 1 Jahr").
- Read-through checks: every German line checked against the three
  believability checks in the table above; every screen re-read
  after conversion to confirm no hardcoded string survived (grep:
  no screen imports `CONTENT` directly any more; the only remaining
  English literals in screens are code comments).
- **Not verified here, and not claimable:** the language switch on
  a real device (needs an EAS build — deliberately not submitted);
  the widget rendering German labels (needs prebuild + build);
  German notification bodies arriving on a real phone.

## Open items

- **Native German speaker's read-through** of the German copy —
  the review list above. Flagged explicitly: the lines were
  written, not translated, and need a human eye.
- **Real-device check** that switching language works end to end:
  German device → German on first launch; picker switches every
  screen at once; the choice survives a restart; a language switch
  does not split a user's evidence (strength names stay English
  keys — verify in the Strengths screen after switching).
- **Privacy Policy / Terms bodies** are still English (56/58 lines
  of legal text in `app/privacy.tsx` / `app/terms.tsx`). Only their
  titles are localised. Translating legal text is a separate task —
  it needs a proper translation, not a pass alongside UI copy.
- **German store listing** is drafted only (`docs/21`); nothing
  submitted to any store. The EUR price point is still open (see
  docs/21).
- **Widget on a device build** (pre-existing open item from S2):
  the German labels ride the same payload mechanism, so they are
  covered by the same verification step.
- **One-beat flash:** before `initLocale()` resolves on a cold
  start, the welcome screen can show English for a beat on a
  German device (a fast AsyncStorage read, not a network call).
  Acceptable for v1; if it ever shows, the fix is to gate the
  first render on locale readiness, not to move detection earlier.
- **Android channel names:** a user who installed in English keeps
  the English channel name in system settings until the channel is
  recreated (OS behaviour, documented in the code). No action.
- **Strengths empty state** still assumes Patience for every user
  (flagged in S2, not fixed here — a different problem, a generic
  placeholder, not a believability failure). The German line
  carries the same assumption; fixing it is a later pass, in both
  languages at once.
