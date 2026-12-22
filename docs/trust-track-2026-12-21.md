# Trust track — buildable parts (21 Dec 2026)

Enrichment item 1, built on branch `enrichment`. This note is the
single place that says what was built, what still needs Keldon, and
what was deliberately not done. The Release Gate items it touches are
in `docs/12-roadmap.md`; the quality bar is the competitive research
§3. Nothing here is claimed as device-verified — every check that
needs a real phone is listed as such.

## What was built

### 1. Error reporting — Sentry (`0ea7324`)
- `@sentry/react-native` 7.2.0 (Expo SDK 54 line), config plugin,
  Metro wrapped for release source maps.
- **Correction, 22 Dec 2026:** the config plugin was removed from
  `app.json` again (commit `9c4981b`) — registering it with no Sentry
  organization/project made release Android builds fail at the
  source-map upload step (EAS build c3965953). It goes back in only
  when a Sentry project exists; see `docs/sentry-setup.md` step 7.
- `app/src/lib/errorReporting.ts`: init at startup, `Sentry.wrap`
  on the root, `reportError()` for caught errors (reminder/widget/
  session-bootstrap call sites).
- Privacy-safe: no DSN exists, so nothing is sent; breadcrumbs off
  entirely; no tracing, no replay; Sentry user is an anonymous
  install id only; `sendDefaultPii: false`.
- **Keldon:** see `docs/sentry-setup.md` — create the project, set
  `EXPO_PUBLIC_SENTRY_DSN` as an EAS env var, optionally set
  `SENTRY_AUTH_TOKEN` for source maps. About 15 minutes.

### 2. Performance / accessibility pass (`1c9b855`)
- Lists were already virtualised (FlatList); render windows bounded.
- Light secondary text darkened #7D7D7D → #666666: 3.88:1 failed
  WCAG AA, now 5.41:1. All other text colours pass AA in both themes
  (computed, not eyeballed).
- TalkBack labels/roles on every interactive element that lacked
  them (Delete Account with a hint, Support, reminder Switch,
  steppers, Strength rows, Reflect/Save/Cancel, onboarding, tabs,
  welcome). Star rows hidden from TalkBack.
- Touch targets: 36dp steppers get hitSlop 6 (48dp effective);
  back/close/cancel get hitSlop 8–12.
- Font scaling: Strength detail + Explore modal titles get the same
  `adjustsFontSizeToFit` guard as the Today/Welcome/Onboarding
  headings (issue 2 must not regress).
- Cold start: dropped the unused SpaceMono font from `useFonts`.
- Android 16: prebuild confirms the app targets API 36 by default;
  `predictiveBackGestureEnabled` is now deliberately **true** —
  the app has no custom back handling to protect, and the `false`
  opt-out only delays the platform default (on API 36 the system
  enables predictive back by default and stops calling
  `onBackPressed`). Edge-to-edge is enforced with no opt-out present.
- Verified: `tsc --noEmit` passes; `npx expo prebuild --platform
  android` succeeds (output deleted, not committed; the prebuild
  also confirmed the Sentry Gradle plugin applies and the manifest
  carries `enableOnBackInvokedCallback="true"`).

### 3. IAP + restore + deletion, code side (`5bb6d9f`)
- `app/src/lib/subscriptions.ts`: ADR-002 catalogue ($1.99/mo,
  $19/yr, Founding Supporter lifetime), a `SubscriptionStore` seam,
  tier reads from the SELECT-only `subscriptions` table,
  restore-purchase flow that re-reads the tier from the server, and
  the cancel path as one tap to the Play Store subscriptions page.
  The only registered store is `NotConfiguredStore` — nothing can
  charge anyone.
- Settings wires Support / Restore / Manage-or-cancel through the
  service, with honest "not available yet" copy.
- Deletion hardened: after `delete_user_account()` succeeds, the
  app clears the scheduled reminder + its stored settings, the
  widget payload (last Remember entry text in SharedPreferences),
  and the visit counter — so no notification and no entry text
  outlives the account. A failed RPC touches nothing local.
  Verified in code against the RPC + RLS (the RPC deletes
  `auth.users`; the cascades wipe strengths/entries/subscriptions).

### 4. Field-level encryption, Phase 2 — gated OFF
- `docs/decisions/ADR-005-phase2-encryption-plan.md`: the design,
  revisited against Dec 2026 Supabase. **Material change from
  ADR-003:** Supabase lists pgsodium as pending deprecation and
  does not recommend its Transparent Column Encryption for new work.
  The revised plan is Vault (KEK store) + pgcrypto (column crypto)
  + per-user DEKs, inside SECURITY DEFINER functions. Same
  guarantee as ADR-003, different mechanism. Includes key rotation
  (KEK re-wrap without re-encrypting entries), audit logging
  (key-lifecycle events only), the backup-policy line item
  (Vault secrets are NOT in pg_dump — restore must be rehearsed on
  staging first), and the dual-write → backfill → cutover rollout.
- `app/supabase/migrations/20261221000000_phase2_field_level_encryption.sql`:
  the migration, written but **NOT applied** to any project. It
  carries a guard block that raises an error unless deliberately
  removed. Syntax-checked with a Postgres parser (25 statements);
  it has NOT been executed against any database — execution on a
  staging project is part of the Phase 2 rollout, not this commit.
- `app/src/lib/entryEncryption.ts`: the client seam, gated OFF
  (`ENTRY_ENCRYPTION_ENABLED = false`), pass-through today, and
  fail-closed if ever enabled without the server functions.
- **No user-facing copy changed.** The honesty constraint (ADR-004)
  stands: the privacy policy still says entry content is not yet
  protected by field-level encryption, and that sentence changes
  only in the release where the cutover is verified.

## What still needs Keldon

### Sentry (15 min)
See `docs/sentry-setup.md`. Create the project, set
`EXPO_PUBLIC_SENTRY_DSN`, optionally `SENTRY_AUTH_TOKEN`.

### Play Console — products & testers
- [ ] Create the three products with the exact ids in
      `SUBSCRIPTION_PRODUCTS` (`lighthouse_plus_monthly`,
      `lighthouse_plus_yearly`, `founding_supporter_lifetime`).
- [ ] Decide the Founding Supporter price: ADR-002 says $49–79, a
      range — a product needs one number. (Also still open: resolve
      the ADR-002 vs doc 14 pricing conflict before launch; ADR-002
      is the working assumption.)
- [ ] Add license testers and a test account, and run a test
      purchase + restore + cancel on a real device before any
      paying user can reach the flow.
- [ ] Register the real store implementation
      (`react-native-iap` or RevenueCat) with
      `registerSubscriptionStore()` — code only, after the products
      exist.
- [ ] Build the server side the client deliberately does not do:
      a Play Real-Time Developer Notification webhook that verifies
      receipts and writes the tier. Without it, a purchase can never
      change the tier (the client cannot write it — RLS forbids it).
- [ ] Data Safety form: declare Sentry (crash reports, anonymous
      install id only — no journal content), the Supabase backend,
      and account deletion. Keep it accurate to what the app
      actually sends.
- [ ] Web account-deletion page (Google requires it alongside the
      in-app flow), and enter its URL in the Data Safety form.
      Deactivation does not count — it must delete.

### Legal / policy (Release Gate)
- [ ] Privacy Policy legally reviewed (the in-app draft is honest
      about the current baseline, including the no-field-level-
      encryption sentence — do not let a review soften that line
      until encryption ships).
- [ ] Terms of Service legally reviewed.
- [ ] Support email / contact channel set up and monitored.

### Real Samsung checks (no EAS build was allowed, so none of these
### are verified — do not tick them from this work)
- [ ] Cold start timing on a mid-range Samsung (target under ~2s).
- [ ] TalkBack end to end (labels are in code; the flow is not
      verified on a device).
- [ ] Largest font size on a narrow phone (the mid-word-wrap guards
      are in code; the rendering is not verified).
- [ ] Edge-to-edge rendering on Android 16 (config verified in
      prebuild output; pixels not seen).
- [ ] Delete Account button fully visible and tappable with gesture
      navigation (the inset fix is in code from issue 1; re-verify
      after the Settings changes in this track).
- [ ] Reminder fires once and stops cleanly when turned off, and
      fires nothing after account deletion (the deletion cleanup is
      new code — test it on device).
- [ ] Restore-purchase and cancel paths on a real device with a
      license tester (blocked on the Play Console items above).
- [ ] A Sentry test event from a preview build once the DSN is set.

## Deliberately NOT done (and why)

- **No live purchase flow.** No store products, testers or
  credentials exist; wiring a real checkout now could charge
  someone. The seam is ready; the store is not.
- **No useEntries rewiring for encryption.** The save path was
  fixed and confirmed working on 21 Dec 2026; the encryption seam
  documents its exact integration points instead of touching a
  working write path while the gate is off.
- **No migration applied, no live schema or data touched.** The
  Phase 2 file is written for review, guarded against accidental
  application, and syntax-checked only.
- **No notification changes** beyond issue 3's one-quiet-prompt
  ceiling. The deletion cleanup cancels reminders; it does not add,
  change or re-time any.
- **No streaks, badges, leaderboards, trials, paywalled core, AI
  companion, ads, trackers, or social features.** The Charter and
  ADR-002 forbid them; this track adds none.
- **No pricing-conflict resolution.** ADR-002 ($1.99/mo, $19/yr +
  Founding Supporter) is the working assumption; doc 14's
  conflicting prices are Keldon's decision, not this track's.
- **No device verification claimed.** Everything that needs a phone
  is listed above as unverified, not asserted.
