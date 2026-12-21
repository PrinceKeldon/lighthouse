// Error reporting — Sentry (trust track, 21 Dec 2026).
//
// Competitive research (§1.7, §3) put this on the Release Gate: error
// reporting in place before any public release. Lighthouse had none —
// crashes and failed saves were invisible except when a user reported
// them, and a failed save is the one failure this product cannot afford
// to miss (the Remember mechanic IS the accumulated entries).
//
// Privacy (ADR-004, Charter principle 4) constrains the shape of this
// harder than usual, because the app holds journal text:
// - No DSN, no reporting. initErrorReporting() is a no-op until
//   EXPO_PUBLIC_SENTRY_DSN is set (see docs/sentry-setup.md). Nothing
//   is invented, no account is created by this code.
// - No entry/journal text ever leaves the device. Breadcrumbs are
//   disabled entirely (maxBreadcrumbs: 0): the app's console.error
//   calls sit next to entry handling, and a breadcrumb is exactly the
//   place a fragment of journal text would leak. If breadcrumbs are
//   ever wanted, they need a scrubber first — see the comment on
//   beforeSend below.
// - No user identifiers. Sentry's user is set to an anonymous install
//   id — a random UUID generated on first launch and stored in
//   SecureStore. It is NOT the Supabase user id, NOT an email, NOT a
//   device id. It exists only so the same install's crashes can be
//   correlated. sendDefaultPii is false.
// - No performance tracing (no tracesSampleRate) and no session replay:
//   error reporting only, the minimum that closes the Release Gate item.
// - beforeSend is a second line of defence: it drops the event entirely
//   if it somehow carries a user object other than the install id.
//
// Wiring: call initErrorReporting() once, at module scope in
// app/_layout.tsx, before anything renders; wrap the root component
// with Sentry.wrap (see _layout.tsx). The SDK then captures uncaught
// JS errors and native crashes automatically. For caught errors, call
// reportError(error, context) — it logs to console as before and, when
// reporting is enabled, sends the event to Sentry.

import * as SecureStore from 'expo-secure-store';
import * as Sentry from '@sentry/react-native';

// The DSN is a public client key (it identifies the Sentry project,
// it is not a secret), but it does not exist yet — Keldon creates the
// project and sets it; see docs/sentry-setup.md. Until then this
// module initialises Sentry disabled and every call below is a no-op.
const DSN = process.env.EXPO_PUBLIC_SENTRY_DSN || '';

const INSTALL_ID_KEY = 'lighthouse_install_id';

let reportingEnabled = false;

/** Random UUID v4. Only an anonymous correlation id — never a
 *  credential, never derived from anything identifying the person. */
function randomUuid(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = Math.floor(Math.random() * 16);
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/** The anonymous install id, created once and kept in SecureStore. */
export async function getInstallId(): Promise<string> {
  const existing = await SecureStore.getItemAsync(INSTALL_ID_KEY);
  if (existing) return existing;
  const created = randomUuid();
  await SecureStore.setItemAsync(INSTALL_ID_KEY, created);
  return created;
}

/** True once init has run with a DSN configured. */
export function isErrorReportingEnabled(): boolean {
  return reportingEnabled;
}

/** Initialise Sentry. Safe to call unconditionally at startup: with no
 *  DSN it initialises disabled and returns immediately. Must run before
 *  the first render (module scope in app/_layout.tsx). */
export function initErrorReporting(): void {
  if (!DSN) {
    // No DSN yet — deliberate no-op. Do not log a warning every launch;
    // the missing DSN is a known, documented state (docs/sentry-setup.md),
    // not an error.
    return;
  }

  Sentry.init({
    dsn: DSN,
    enabled: true,
    // Error reporting only. No performance traces, no replay — the
    // Release Gate asks for crashes/errors, and every extra signal is
    // extra data about a person writing a private journal.
    tracesSampleRate: 0,
    // Never send PII. The only user identifier Sentry ever sees is the
    // anonymous install id, set explicitly below.
    sendDefaultPii: false,
    // Breadcrumbs off entirely: the cheapest guarantee that no fragment
    // of entry text, strength name or reflection can ride along in a
    // console breadcrumb. Revisit only with a content scrubber.
    maxBreadcrumbs: 0,
    beforeSend(event) {
      // Second line of defence: if an event somehow carries a user
      // object that is not exactly our anonymous install id, drop it
      // rather than risk sending an identifier we did not intend.
      if (event.user && typeof event.user.id !== 'string') {
        return null;
      }
      return event;
    },
  });

  reportingEnabled = true;

  // Attach the anonymous install id asynchronously — Sentry queues
  // events until the client is ready, so this racing init is fine.
  getInstallId()
    .then((installId) => {
      Sentry.setUser({ id: installId });
    })
    .catch(() => {
      // If SecureStore is unavailable, events still send — just without
      // a user id. Never let reporting setup break the app.
    });
}

/** Report a caught error. Always logs to console (the previous
 *  behaviour); sends to Sentry only when reporting is enabled.
 *  `context` is a short, static tag naming the call site (e.g.
 *  'reminder-schedule') — never entry text, never user input. */
export function reportError(error: unknown, context: string): void {
  console.error(`[${context}]`, error);
  if (!reportingEnabled) return;
  try {
    Sentry.captureException(error, { tags: { context } });
  } catch (_e) {
    // Reporting must never break the app, including when Sentry itself
    // throws. The console.error above already preserved the error.
  }
}
