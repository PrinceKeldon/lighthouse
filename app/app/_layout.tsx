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
import { useEffect, useRef } from 'react';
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
  }, []);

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
            title: 'Privacy Policy',
            headerStyle: { backgroundColor: colors.background },
            headerTintColor: colors.oceanAccent,
            headerTitleStyle: { color: colors.text, fontFamily: LighthouseFonts.headingMedium },
            headerShadowVisible: false,
          }}
        />
        <Stack.Screen
          name="terms"
          options={{
            title: 'Terms of Service',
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
            title: 'Letters to Tomorrow',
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
    </ThemeProvider>
  );
}

// Sentry wraps the root component so uncaught errors and native crashes
// are reported (when a DSN is configured — see errorReporting.ts).
export default Sentry.wrap(RootLayout);
