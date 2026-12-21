import React, { useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, Pressable, Animated } from 'react-native';
import { useRouter } from 'expo-router';
import { LighthousePaper, LighthouseFonts } from '@/src/constants/LighthouseTheme';
import { useColorScheme } from '@/src/components/useColorScheme';
import { LighthouseMark } from '@/src/components/LighthouseMark';
import { ensureSession } from '@/src/api/supabase';
import { reportError } from '@/src/lib/errorReporting';
import { useContent } from '@/src/lib/locale';

// Kept intentionally simple: a warm minimum display time, not a hard
// requirement — someone in a hurry can tap through immediately. The
// session bootstrap (previously blocking at the root layout level) now
// happens here, in parallel with the branding being visible, rather than
// as a blank screen before anything renders.
const MIN_DISPLAY_MS = 2800;

export default function WelcomeScreen() {
  const router = useRouter();
  const colorScheme = useColorScheme();
  const colors = LighthousePaper[colorScheme === 'dark' ? 'dark' : 'light'];
  // Localised (S7): the tagline and accessibility labels follow the
  // active locale — German-first on a German device.
  const content = useContent();

  const fade = useRef(new Animated.Value(0)).current;
  const [minDisplayElapsed, setMinDisplayElapsed] = useState(false);
  const [sessionSettled, setSessionSettled] = useState(false);
  const navigatedRef = useRef(false);

  useEffect(() => {
    Animated.timing(fade, { toValue: 1, duration: 700, useNativeDriver: true }).start();

    const timer = setTimeout(() => setMinDisplayElapsed(true), MIN_DISPLAY_MS);

    // Resolve either way — onboarding.tsx's own hasCompletedOnboarding
    // check already fails safe toward showing onboarding if there's no
    // session, so a session error here shouldn't block navigation.
    ensureSession()
      .catch((e) => reportError(e, 'session-bootstrap'))
      .finally(() => setSessionSettled(true));

    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (navigatedRef.current) return;
    if (minDisplayElapsed && sessionSettled) {
      navigatedRef.current = true;
      router.replace('/onboarding');
    }
  }, [minDisplayElapsed, sessionSettled]);

  return (
    <Pressable
      style={[styles.container, { backgroundColor: colors.background }]}
      onPress={() => setMinDisplayElapsed(true)}
      accessibilityRole="button"
      accessibilityLabel={content.ui.welcome.continueA11y}
      accessibilityHint={content.ui.welcome.continueHint}
    >
      <Animated.View style={{ opacity: fade, alignItems: 'center' }}>
        <LighthouseMark color={colors.oceanAccent} scale={4} />
        {/* Closed-test fix (Aug 2026): on narrow Samsung screens with
            enlarged system font size, "LIGHTHOUSE" (32px + 6px letter
            spacing) was wider than the content area and broke mid-word
            ("LIGHTHOUS / E"). Shrink the title to fit on one line
            instead of ever breaking the word. */}
        <Text
          style={[styles.title, { color: colors.text, fontFamily: LighthouseFonts.heading }]}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.6}
        >
          LIGHTHOUSE
        </Text>
        <Text
          style={[styles.tagline, { color: colors.secondaryText, fontFamily: LighthouseFonts.quote }]}
        >
          {content.ui.welcome.tagline}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 40,
  },
  title: {
    fontSize: 32,
    letterSpacing: 6,
    marginTop: 26,
    textAlign: 'center',
  },
  tagline: {
    fontSize: 17,
    lineHeight: 26,
    textAlign: 'center',
    marginTop: 16,
    maxWidth: 280,
  },
});
