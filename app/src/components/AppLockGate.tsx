import React, { useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, Pressable, ActivityIndicator, Linking } from 'react-native';
import { useColorScheme } from '@/src/components/useColorScheme';
import { LighthousePaper, LighthouseFonts } from '@/src/constants/LighthouseTheme';
import { LighthouseMark } from '@/src/components/LighthouseMark';
import { useContent } from '@/src/lib/locale';
import {
  authenticate,
  checkDeviceLock,
  saveAppLockEnabled,
} from '@/src/lib/appLock';

// App lock gate (S8, 21 Dec 2026).
//
// A full-screen cover that sits above the whole navigation stack
// whenever the app lock is on and the user is past onboarding
// (see app/_layout.tsx for when it mounts). It renders nothing
// behind it — the content underneath is never visible while the
// gate is up.
//
// Behaviour, deliberately calm:
// - It asks for the device lock as soon as it appears (launch, and
//   return from background). A cancelled or failed attempt simply
//   leaves the gate up with a plain retry — no guilt trip, no
//   lockout timer, no count of attempts.
// - If the phone turns out to have no lock set up any more (the
//   user removed it in system settings), the gate says so plainly
//   and offers two honest ways forward: open the phone settings to
//   set a lock, or turn the app lock off. A lock that cannot be
//   passed must never trap someone out of their own entries — the
//   "turn off" escape is deliberate, not an oversight.

type Props = {
  onUnlocked: () => void;
};

export function AppLockGate({ onUnlocked }: Props) {
  const colorScheme = useColorScheme();
  const colors = LighthousePaper[colorScheme === 'dark' ? 'dark' : 'light'];
  const [authenticating, setAuthenticating] = useState(false);
  // null = not checked yet (or the check failed — indistinguishable
  // from "unknown", so the gate just offers a retry). Set after a
  // failed attempt, so the no-lock escape only appears when the
  // device really has nothing to ask for.
  const [deviceHasLock, setDeviceHasLock] = useState<boolean | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const tryUnlock = async () => {
    if (authenticating) return;
    setAuthenticating(true);
    try {
      const ok = await authenticate();
      if (!ok) {
        // Stay locked. Re-check whether the device still has a lock
        // at all, so the gate can offer the honest escape instead of
        // an endless retry when there is nothing to ask for.
        const hasLock = await checkDeviceLock();
        if (mountedRef.current) setDeviceHasLock(hasLock);
        return;
      }
      onUnlocked();
    } finally {
      if (mountedRef.current) setAuthenticating(false);
    }
  };

  // Ask as soon as the gate appears. Runs once per mount — the gate
  // remounts on every lock (launch, foreground return), so this is
  // the launch/return prompt, not a loop.
  useEffect(() => {
    tryUnlock();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleOpenSettings = () => {
    Linking.openSettings().catch(() => {
      // Nowhere to open (e.g. a restricted profile): stay on the
      // gate. The "turn off" escape below is still available.
    });
  };

  const handleTurnOff = async () => {
    // The deliberate escape hatch: if the phone has no lock, the app
    // lock cannot work, and must never stand between the user and
    // their own entries.
    await saveAppLockEnabled(false);
    onUnlocked();
  };

  // Localised (S7): the gate's copy follows the active locale.
  const content = useContent();
  const copy = content.settings.appLock;

  return (
    <View
      style={[styles.container, { backgroundColor: colors.background }]}
      accessible
      accessibilityLabel={copy.lockTitle}
    >
      <LighthouseMark color={colors.oceanAccent} scale={3} />
      <Text
        style={[styles.title, { color: colors.text, fontFamily: LighthouseFonts.heading }]}
      >
        {copy.lockTitle}
      </Text>
      <Text style={[styles.message, { color: colors.secondaryText }]}>
        {copy.lockMessage}
      </Text>

      {deviceHasLock === false ? (
        <>
          <Text style={[styles.message, { color: colors.secondaryText }]}>
            {copy.noLockMessage}
          </Text>
          <Pressable
            style={[styles.button, { backgroundColor: colors.sage }]}
            onPress={handleOpenSettings}
            disabled={authenticating}
            accessibilityRole="button"
            accessibilityLabel={copy.openSettingsButton}
          >
            <Text style={styles.buttonText}>{copy.openSettingsButton}</Text>
          </Pressable>
          <Pressable
            style={[styles.secondaryButton, { borderColor: colors.border }]}
            onPress={handleTurnOff}
            disabled={authenticating}
            accessibilityRole="button"
            accessibilityLabel={copy.turnOffButton}
          >
            <Text style={[styles.secondaryButtonText, { color: colors.oceanAccent }]}>
              {copy.turnOffButton}
            </Text>
          </Pressable>
        </>
      ) : (
        <Pressable
          style={[styles.button, { backgroundColor: colors.sage, opacity: authenticating ? 0.5 : 1 }]}
          onPress={tryUnlock}
          disabled={authenticating}
          accessibilityRole="button"
          accessibilityLabel={copy.unlockButton}
        >
          {authenticating ? (
            <ActivityIndicator color="#2F3A45" />
          ) : (
            <Text style={styles.buttonText}>{copy.unlockButton}</Text>
          )}
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    // Absolute over the whole stack: the gate is a cover, not a
    // screen — nothing underneath is visible while it is up.
    ...StyleSheet.absoluteFillObject,
    zIndex: 100,
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 40,
  },
  title: {
    fontSize: 24,
    marginTop: 26,
    textAlign: 'center',
  },
  message: {
    fontSize: 16,
    lineHeight: 24,
    textAlign: 'center',
    marginTop: 12,
    maxWidth: 300,
  },
  button: {
    marginTop: 28,
    paddingVertical: 15,
    paddingHorizontal: 32,
    borderRadius: 14,
    alignItems: 'center',
    minWidth: 200,
  },
  buttonText: {
    color: '#2F3A45',
    fontSize: 16,
    fontWeight: '600',
  },
  secondaryButton: {
    marginTop: 12,
    paddingVertical: 15,
    paddingHorizontal: 32,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    minWidth: 200,
  },
  secondaryButtonText: {
    fontSize: 16,
    fontWeight: '600',
  },
});
