# Sentry setup — what Keldon needs to do

Status: **wired, not live.** The app is ready to report crashes and
errors to Sentry the moment a project exists. Nothing is reported today
— there is no Sentry project and no DSN, and the code deliberately
invents neither.

## What is already done (code, 21 Dec 2026)

- `@sentry/react-native` 7.2.0 installed (Expo SDK 54-compatible line,
  chosen by `npx expo install`).
- `src/lib/errorReporting.ts`: `initErrorReporting()` runs at startup
  from `app/_layout.tsx`; the root component is wrapped with
  `Sentry.wrap`. Uncaught JS errors and native crashes are captured
  automatically; caught errors go through `reportError(error, context)`.
- `metro.config.js` wraps the Metro config with Sentry's
  `getSentryExpoConfig`, so release bundles get source maps.
- The config plugin is **deliberately NOT registered in `app.json`
  yet.** Registering `@sentry/react-native` with no organization or
  project configured makes every release (preview/production) Android
  build fail: at prebuild the plugin injects a source-map upload step
  (`sentry.gradle`) into the Gradle build, and `sentry-cli` exits
  with "An organization ID or slug is required" — that one step fails
  the whole build. (This is what killed EAS build c3965953 on
  22 Dec 2026; the JS bundle itself built fine.) The plugin goes back
  in only when a Sentry project exists — see step 7.

## Privacy — what Sentry will and will not see

- **No entry, reflection or strength text.** Breadcrumbs are disabled
  entirely (`maxBreadcrumbs: 0`), because a breadcrumb is exactly
  where a fragment of journal text would leak. No tracing, no session
  replay.
- **No user identifiers.** Sentry's user is an anonymous install id —
  a random UUID generated on first launch, stored in SecureStore. It is
  not the Supabase user id, not an email, not a device id.
- `sendDefaultPii: false`. A `beforeSend` hook drops any event that
  somehow carries a user object other than the install id.

If this ever changes, the privacy policy (`app/privacy.tsx`) must be
updated in the same commit — it currently says nothing about Sentry,
because nothing is sent yet.

## Steps for Keldon (about 15 minutes)

1. Create a free Sentry account at https://sentry.io/signup/
   (the free Developer plan covers this app's volume).
2. Create a project: platform **React Native**, name it `lighthouse`.
3. Copy the **DSN** from the project settings
   (Settings → Projects → lighthouse → Client Keys (DSN)).
   It looks like `https://<key>@o<org>.ingest.sentry.io/<project>`.
   The DSN is a public client key, not a secret — it only identifies
   the project — but keep it in config, not pasted into code.
4. Set it as an EAS environment variable so every build (preview and
   production) picks it up:
   - EAS dashboard → lighthouse project → Environment variables →
     add `EXPO_PUBLIC_SENTRY_DSN` = the DSN, for **all environments**.
   - Or from the terminal: `eas env:set --name EXPO_PUBLIC_SENTRY_DSN --value <dsn>`
5. For local development builds, put the same value in
   `app/.env.local` (git-ignored, never committed):
   `EXPO_PUBLIC_SENTRY_DSN=https://...`
6. Rebuild (EAS preview is enough) and confirm the first event:
   Sentry → Issues should show a test error. To force one, throw once
   from a dev build — do not ship a test crash to testers.
7. For readable release stack traces, re-register the config plugin
   and give it the project to upload to — only now that the project
   exists. In `app/app.json`, add `"@sentry/react-native"` back to
   `plugins`, with the organization and project:
   `["@sentry/react-native", { "organization": "<org-slug>",
   "project": "lighthouse" }]`. Then create a Sentry auth token
   (sentry.io → Settings → Auth Tokens, scopes `project:releases`
   and `org:read`) and set it as the EAS secret `SENTRY_AUTH_TOKEN`.
   The config plugin then uploads source maps during EAS builds.
   Without the token, crash reports still arrive — their stack
   traces are just harder to read. Do not re-add the plugin without
   the organization/project — that is exactly what broke build
   c3965953 (see above).

## What "done" looks like

- The Release Gate item "Error reporting in place" (`docs/12`) can be
  ticked once a preview build with the DSN set has produced at least
  one test event in Sentry, and a real crash from the closed test
  appears there with a readable stack trace.
- Until then, the app behaves exactly as before: no network calls to
  Sentry, no extra permissions, no visible change.
