import { useFonts } from 'expo-font';
import {
  Newsreader_400Regular,
  Newsreader_400Regular_Italic,
  Newsreader_500Medium,
  Newsreader_600SemiBold,
} from '@expo-google-fonts/newsreader';
import { Stack, usePathname, useRouter } from 'expo-router';
import { DarkTheme, DefaultTheme, ThemeProvider } from '@react-navigation/native';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import 'react-native-reanimated';
import * as Notifications from 'expo-notifications';

import { useColorScheme } from '@/src/components/useColorScheme';
import { LighthousePaper, LighthouseFonts } from '@/src/constants/LighthouseTheme';
import {
  ensureReminderChannel,
  refreshReminderSchedule,
} from '@/src/lib/reflectionReminders';
// Error reporting (trust track, Release Gate): Sentry, initialised at
// module scope before anything renders. With no DSN configured it is a
// deliberate no-op — see src/lib/errorReporting.ts and
// docs/sentry-setup.md. Privacy-safe by construction: no entry text, no
// user identifiers beyond an anonymous install id, no breadcrumbs.
import * as Sentry from '@sentry/react-native';
import { initErrorReporting, reportError } from '@/src/lib/errorReporting';

// Home-screen widget (sure-sell #1): daily upkeep for the widget
// payload — fresh evidence pushed whenever the app launches, so the
// widget shows today, not last week. Skips silently before a session
// exists; Today refreshes after onboarding.
import { refreshWidgetData } from '@/src/lib/widgetData';
// Letters to Tomorrow (S4): launch upkeep for the return prompts —
// re-schedule any the OS dropped — and the channel they fire on.
// Letters never touch the widget payload.
import {
  ensureLetterChannel,
  refreshLetterSchedules,
} from '@/src/lib/letters';
// App lock (S8): the device-local gate (see RootLayoutNav) and its
// stored setting.
import { AppLockGate } from '@/src/components/AppLockGate';
import { loadAppLockEnabled } from '@/src/lib/appLock';
// German localisation (S7): the locale is initialised once, at
// launch, before the upkeep below schedules any localised
// notification — see initLocale / isLocaleReady in src/lib/locale.ts.
import { initLocale, useContent } from '@/src/lib/locale';

initErrorReporting();

// Random reflection reminders (closed-test issue 3, Milestone 1).
// Quiet by construction: no sound, no badge — just a banner and a list
// entry. Set at module scope, as expo-notifications requires.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

export {
  ErrorBoundary,
} from 'expo-router';

export const unstable_settings = {
  initialRouteName: 'welcome',
};

SplashScreen.preventAutoHideAsync();

// App lock (S8): a route is protectable when there is content worth
// protecting behind it. /welcome is branding, /onboarding is the
// first-entry flow — a fresh install has nothing to protect yet, and
// the lock toggle only exists in Settings, which is only reachable
// after onboarding. Everything else (the tabs, including the index
// route that can resolve to '/', letters, privacy, terms, the modal)
// is protectable. An empty pathname (unresolved on the very first
// render) is not.
function isProtectableRoute(path: string | null | undefined): boolean {
  return !!path && path !== '/welcome' && path !== '/onboarding';
}

function RootLayout() {
  const [loaded, error] = useFonts({
    // SpaceMono was loaded here but is only referenced by the unused
    // Expo-template StyledText/EditScreenInfo components — nothing in
    // the app renders it. Dropping it keeps one font file out of the
    // cold-start path (splash waits for fonts). 21 Dec 2026.
    Newsreader_400Regular,
    Newsreader_400Regular_Italic,
    Newsreader_500Medium,
    Newsreader_600SemiBold,
  });

  useEffect(() => {
    if (error) throw error;
  }, [error]);

  // Session bootstrap (ensureSession) used to block here, showing a
  // blank screen while it resolved. It now happens inside welcome.tsx
  // instead, in parallel with the branding being visible — the native
  // splash only needs to wait for fonts, not the network round-trip.
  useEffect(() => {
    if (loaded) {
      SplashScreen.hideAsync();
    }
  }, [loaded]);

  if (!loaded) {
    return null;
  }

  return <RootLayoutNav />;
}

function RootLayoutNav() {
  const colorScheme = useColorScheme();
  const colors = LighthousePaper[colorScheme === 'dark' ? 'dark' : 'light'];
  const pathname = usePathname();
  const router = useRouter();
  const hasCheckedInitialRoute = useRef(false);

  // App lock (S8, 21 Dec 2026). The gate lives here, above the whole
  // stack, because it must cover every post-onboarding screen — not
  // just one tab.
  //
  // When it engages: on launch (once the stored setting has loaded
  // and the route is protectable), and on return from background
  // (the AppState listener re-reads the setting, so a change made in
  // Settings — or cleared by account deletion — takes effect without
  // an event bus). It deliberately does NOT re-engage on in-app
  // navigation: switching tabs changes the pathname, and re-locking
  // there would lock the user out of their own session.
  // hasUnlockedRef tracks the one successful unlock per foreground
  // segment; backgrounding resets it.
  const [appLockEnabled, setAppLockEnabled] = useState(false);
  const [appLocked, setAppLocked] = useState(false);
  const appLockEnabledRef = useRef(false);
  const pathnameRef = useRef(pathname);
  const hasUnlockedRef = useRef(false);
  // Localisation (S7): the stored language choice (or the device
  // locale) is loaded once at launch. The upkeep effect below waits
  // for it, so the first scheduled reminder / letter prompt is
  // already in the right language.
  const [localeReady, setLocaleReady] = useState(false);
  const content = useContent();

  useEffect(() => {
    initLocale()
      .then(() => setLocaleReady(true))
      .catch(() => setLocaleReady(true));
  }, []);

  // Load the lock setting once at launch. If it is on and the app
  // has already landed somewhere protectable (e.g. iOS state
  // restoration landing straight on Today), lock immediately.
  useEffect(() => {
    loadAppLockEnabled()
      .then((enabled) => {
        setAppLockEnabled(enabled);
        appLockEnabledRef.current = enabled;
        if (
          enabled &&
          isProtectableRoute(pathnameRef.current) &&
          !hasUnlockedRef.current
        ) {
          setAppLocked(true);
        }
      })
      .catch(() => {});
  }, []);

  // Keep the pathname ref current for the AppState listener, and
  // re-read the stored lock setting on every navigation: the cached
  // value decides synchronously (so the gate is already up when the
  // tabs land, with no flash of content), while the re-read keeps
  // the cache honest after a Settings change or account deletion.
  useEffect(() => {
    pathnameRef.current = pathname;
    loadAppLockEnabled()
      .then((enabled) => {
        setAppLockEnabled(enabled);
        appLockEnabledRef.current = enabled;
      })
      .catch(() => {});
    if (
      appLockEnabledRef.current &&
      isProtectableRoute(pathname) &&
      !hasUnlockedRef.current
    ) {
      setAppLocked(true);
    }
  }, [pathname]);

  // Return from background: re-read the setting (a change made in
  // Settings takes effect here) and lock again if it is on and the
  // current route is protectable. Leaving the app resets the
  // unlocked flag, so the next foreground return always re-locks.
  // Note: on iOS the last screen can flash for a beat before JS
  // resumes and the gate mounts — an OS-level limit, not something
  // the gate can prevent; the gate still covers everything from the
  // moment JS runs.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background' || state === 'inactive') {
        hasUnlockedRef.current = false;
        return;
      }
      if (state !== 'active') return;
      loadAppLockEnabled()
        .then((enabled) => {
          setAppLockEnabled(enabled);
          appLockEnabledRef.current = enabled;
          if (enabled && isProtectableRoute(pathnameRef.current)) {
            hasUnlockedRef.current = false;
            setAppLocked(true);
          }
        })
        .catch(() => {});
    });
    return () => {
      subscription.remove();
    };
  }, []);

  // Reflection reminders (closed-test issue 3): daily upkeep for the
  // quiet prompt loop. Runs once per launch: makes sure the Android
  // channel exists, re-rolls the random time when the stored roll is
  // stale (or the OS lost the scheduled notification), and wires up
  // taps — a tapped reminder opens the Today tab.
  //
  // Cold start: if the app was launched from a reminder tap, the
  // response is cleared here without forcing navigation. The welcome →
  // onboarding → tabs boot flow already lands an onboarded user on
  // Today, and forcing a replace would fight the welcome redirect
  // below. Anyone with reminders enabled has completed onboarding, so
  // the boot flow is enough.
  useEffect(() => {
    if (!localeReady) return;
    ensureReminderChannel().catch((e) =>
      reportError(e, 'reminder-channel'),
    );
    refreshReminderSchedule().catch((e) =>
      reportError(e, 'reminder-schedule'),
    );
    // Letters to Tomorrow (S4): make sure the return-prompt channel
    // exists and any waiting letter's prompt is still scheduled with
    // the OS. Runs after the reminder refresh; the reminder's cancel
    // is targeted at its own identifier (see reflectionReminders.ts),
    // so the two quiet loops cannot cancel each other.
    ensureLetterChannel().catch((e) =>
      reportError(e, 'letter-channel'),
    );
    refreshLetterSchedules().catch((e) =>
      reportError(e, 'letter-schedule'),
    );
    refreshWidgetData().catch((e) =>
      reportError(e, 'widget-refresh'),
    );

    const lastResponse = Notifications.getLastNotificationResponse();
    if (lastResponse?.notification.request.content.data?.screen === 'today') {
      Notifications.clearLastNotificationResponse();
    }
    // A tapped letter notification, on a cold start, is cleared the
    // same way: the welcome → onboarding → tabs boot flow already
    // lands an onboarded user on Today, and the Letters card there
    // shows the arrived letter. Forcing a replace would fight the
    // welcome redirect below. (Warm state is different — see the
    // listener, which navigates straight to /letters.)
    if (lastResponse?.notification.request.content.data?.screen === 'letters') {
      Notifications.clearLastNotificationResponse();
    }

    const subscription = Notifications.addNotificationResponseReceivedListener(
      (response) => {
        if (response.notification.request.content.data?.screen === 'today') {
          router.replace('/(tabs)');
        }
        // A tapped letter notification, while the app is already
        // running, opens the letters screen directly.
        if (response.notification.request.content.data?.screen === 'letters') {
          router.push('/letters');
        }
      },
    );
    return () => {
      subscription.remove();
    };
    // Runs once the locale is ready (and only then) — see the guard
    // at the top of this effect. The listener itself is registered
    // a beat later than before; a tap during that beat is still
    // handled by the cold-start path above it.
  }, [localeReady]);

  // iOS can hand the app an "initial URL" on launch based on its own
  // native state restoration (Scene lifecycle), independent of whether
  // the process was actually force-quit — this can override
  // initialRouteName and land directly on a previous screen (e.g. Today)
  // instead of welcome. Android doesn't have this mechanism.
  //
  // IMPORTANT: usePathname() can be empty/unresolved on the very first
  // render, before Expo Router finishes resolving the actual route. This
  // effect deliberately depends on [pathname] and waits for a genuinely
  // non-empty value before deciding anything — marking "checked" too
  // early (on an empty pathname) would permanently skip the real check.
  // Also: only /welcome itself is whitelisted. '/' is NOT excluded,
  // since the tabs index route (Today) may itself resolve to '/'.
  useEffect(() => {
    if (hasCheckedInitialRoute.current) return;
    if (!pathname) return;

    hasCheckedInitialRoute.current = true;

    if (pathname !== '/welcome') {
      router.replace('/welcome');
    }
  }, [pathname]);

  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <Stack>
        <Stack.Screen name="welcome" options={{ headerShown: false }} />
        <Stack.Screen name="onboarding" options={{ headerShown: false }} />
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen
          name="privacy"
          options={{
            title: content.ui.stack.privacyTitle,
            headerStyle: { backgroundColor: colors.background },
            headerTintColor: colors.oceanAccent,
            headerTitleStyle: { color: colors.text, fontFamily: LighthouseFonts.headingMedium },
            headerShadowVisible: false,
          }}
        />
        <Stack.Screen
          name="terms"
          options={{
            title: content.ui.stack.termsTitle,
            headerStyle: { backgroundColor: colors.background },
            headerTintColor: colors.oceanAccent,
            headerTitleStyle: { color: colors.text, fontFamily: LighthouseFonts.headingMedium },
            headerShadowVisible: false,
          }}
        />
        {/* Letters to Tomorrow (S4): a stack screen, not a tab — the
            tab bar stays Today / Strengths / Settings. Reached from
            the Letters card on Today and from a tapped return
            notification. */}
        <Stack.Screen
          name="letters"
          options={{
            title: content.ui.stack.lettersTitle,
            headerStyle: { backgroundColor: colors.background },
            headerTintColor: colors.oceanAccent,
            headerTitleStyle: { color: colors.text, fontFamily: LighthouseFonts.headingMedium },
            headerShadowVisible: false,
          }}
        />
        {/* modal.tsx renders its own header (title + Close), so the native
            one is hidden here to avoid a duplicate title bar. */}
        <Stack.Screen name="modal" options={{ presentation: 'modal', headerShown: false }} />
      </Stack>
      {/* App lock gate (S8): a full-screen cover above the stack.
          It only mounts on a protectable route (see
          isProtectableRoute) and while the lock is on — the
          welcome / onboarding flow is never gated. */}
      {appLocked && appLockEnabled && isProtectableRoute(pathname) && (
        <AppLockGate
          onUnlocked={() => {
            hasUnlockedRef.current = true;
            setAppLocked(false);
          }}
        />
      )}
    </ThemeProvider>
  );
}

// Sentry wraps the root component so uncaught errors and native crashes
// are reported (when a DSN is configured — see errorReporting.ts).
export default Sentry.wrap(RootLayout);
