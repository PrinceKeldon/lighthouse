# 19 — App lock (S8)

Status: v1.0 — 21 December 2026, enrichment branch
Depends on: `COMPETITIVE_RESEARCH_2026-12-19.md` §2 S8, `docs/00-charter.md`
(The Lighthouse Test), ADR-002 (subscriptions), ADR-004 (honesty rule)

---

## What it is

A FREE settings toggle — "App lock" in Settings → Privacy — that asks
for the phone's own PIN, pattern, fingerprint or face before Lighthouse
opens, on launch and on return from background. It uses
`expo-local-authentication` and nothing else: the OS lock, never a PIN
of the app's own. There is nothing extra to forget, and no lockout the
user cannot escape with their own device credentials.

The point is the one the research names: Daylio's PIN lock is
Premium-only, Stoic's biometric security is Premium. Lighthouse making
it free turns a paid feature elsewhere into a trust proof here — your
entries are yours, and the lock is on the door, not in the shop. It is
also the most visible privacy feature a user can *see*: encryption is
invisible, a lock screen is not.

## The Lighthouse Test

1. Does it help someone remember they matter? — Indirectly, and that
   is enough: it is the guarantee underneath the remembering. Words
   you can keep private are words worth writing.
2. Does it increase trust? — That is the whole feature.
3. Would we explain it face-to-face in someone's hardest week? —
   "Only you can open this, with the lock already on your phone."
   Yes.
4. Does it reduce anxiety? — The door is visibly shut when the phone
   is passed to someone else. Nothing is held hostage: there is no
   PIN to forget and no timer to wait out.
5. Would we build it if nobody knew? — Yes. It is invisible when it
   works: unlock, and it is gone.

## How it fits together

- `app/src/lib/appLock.ts` — the whole mechanism in one place:
  the setting in SecureStore (`lighthouse_app_lock_enabled`, `'1'` /
  `'0'`, same convention as `reflectionReminders.ts`), the device
  check, and the one authentication attempt. No attempt is ever
  logged or reported — not to Sentry, not to the console.
- `app/src/components/AppLockGate.tsx` — the full-screen cover that
  sits above the navigation stack. It asks for the device lock as
  soon as it appears; a cancelled or failed attempt leaves it up
  with a plain retry.
- `app/app/_layout.tsx` (`RootLayoutNav`) — decides when the gate
  mounts: on launch once the setting has loaded, and on return from
  background (the `AppState` listener re-reads the setting, so a
  change made in Settings — or cleared by account deletion — takes
  effect without an event bus). It deliberately does *not* re-engage
  on in-app navigation: switching tabs changes the pathname, and
  re-locking there would lock the user out of their own session. One
  successful unlock covers the foreground segment until the app is
  backgrounded again.
- `app/app/(tabs)/settings.tsx` — the one toggle, in a new Privacy
  section, with the honest copy from `CONTENT.settings.appLock`.
- `app/src/lib/accountDeletion.ts` — clears the stored setting when
  the account is deleted, so a lock never outlives the account it
  was protecting.
- `app/app.json` — `NSFaceIDUsageDescription`, so Face ID works on
  iOS instead of silently falling back to the device passcode.

## Decisions, and why

**The OS lock, never our own PIN.** A custom PIN is a second secret
to forget, a lockout to design, and a support burden. The device
lock already exists, already has a fallback the user knows, and
already has the OS's own protections. The research's cost estimate
("a few days including edge cases") assumed exactly this.

**The device check is `getEnrolledLevelAsync()`, not
`isEnrolledAsync()`.** The latter only reports enrolled biometrics —
a PIN-only phone would wrongly read as "no lock", and the toggle
would refuse to turn on for a user whose lock is perfectly good.
`SecurityLevel.SECRET` means a PIN / pattern is set; `NONE` means
nothing is. The check returns `null` when it fails outright, and the
toggle treats that as "couldn't tell", never as "no lock".

**Turning it on asks for the lock once first.** A lock the user
cannot pass is worse than no lock at all. A cancelled or failed
attempt simply leaves the toggle off, with no fuss. Turning it off
needs no challenge: if the app is open, the user already passed the
lock (or never had it on).

**No device lock, no pretence.** If the phone has no PIN, pattern
or fingerprint, the toggle says so plainly and offers to open the
phone settings. The app never claims to be locked when it isn't.
The same honesty applies on the gate itself: if the device lock is
removed while the app lock is on, the gate says so and offers two
ways forward — open the phone settings to set a lock, or turn the
app lock off. The "turn off" escape is deliberate: a lock that
cannot be passed must never trap someone out of their own entries.

**No lockout timer, ever.** The OS already has its own temporary
biometric lockout after too many failed tries, and offers the device
credential as the way back in. Lighthouse adds nothing on top:
nothing it adds may stand between the user and their own entries.

**The gate never fights onboarding.** A fresh install has nothing
to protect yet, and the toggle only exists in Settings, which is
only reachable after onboarding. The gate only mounts on a
protectable route — anything except `/welcome` and `/onboarding`.
A first-time user never sees it; a returning user sees it the
moment the tabs land.

**Honesty about what it is not (ADR-004).** The lock is a gate on
the door, not encryption. It does not encrypt entries and does not
change what the server stores. The Settings copy says so in plain
language ("This locks the door, not the words"), and the code
comment in `appLock.ts` says the same. Never describe it as
encryption, end-to-end or otherwise.

## What it deliberately does not do

- No custom PIN, no PIN recovery, no lockout timer, no attempt
  counting, no logging or reporting of attempts.
- No new data model, no server call, no new notification.
- No hiding content from the OS recents screen or screenshots —
  the gate covers the app from the moment JS runs, but on iOS the
  last screen can flash for a beat before JS resumes. That is an
  OS-level limit, stated here rather than silently promised away.
  (A native `SplashScreen`-style cover or `FLAG_SECURE` would be a
  separate, native decision if it ever matters.)
- No paywall: free, like export (S6). ADR-002's Plus tier is
  untouched.

## Verification

- `./node_modules/.bin/tsc --noEmit` from `app/` — clean.
- Read-through checks: the `expo-local-authentication` 17.0.9 type
  definitions (installed for SDK 54) for `getEnrolledLevelAsync`
  vs `isEnrolledAsync` semantics, `authenticateAsync` options, and
  the Face ID usage-description requirement.
- Not verified in this environment (no device, no emulator run):
  the real-device checks Keldon needs to do are listed in the
  report-back — toggle on, kill, reopen, unlock; the no-device-lock
  case; background return; and the PIN-only (no biometrics) case,
  which is the one most likely to surprise.
