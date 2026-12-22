import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { useRouter } from 'expo-router';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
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

// Opening animation — revolving beam + fading headline (22 Dec 2026).
// A soft wedge of warm light sweeps once around the lighthouse mark,
// like a real lighthouse, while the two headline lines fade in one
// after the other. The whole entrance is done by ~2s, inside the
// 2.8s minimum display, so it never holds anyone up. Tapping
// anywhere skips straight to the settled state.
const BEAM_SWEEP_MS = 2000; // one full revolution, steady pace
const BEAM_FADE_IN_MS = 300;
const BEAM_FADE_OUT_MS = 500; // fades out as the sweep finishes
const GLOW_DELAY_MS = 1600; // soft glow fades in as the beam leaves
const GLOW_FADE_MS = 400;
const GLOW_OPACITY = 0.25; // settled state: a quiet warm halo
const TITLE_FADE_MS = 500;
const LINE1_DELAY_MS = 300;
const LINE1_FADE_MS = 600;
const LINE2_DELAY_MS = 700;
const LINE2_FADE_MS = 600;
const SUPPORTING_DELAY_MS = 1100;
const SUPPORTING_FADE_MS = 700;

// Beam geometry: a wedge 200 long, 110 wide at its far end — narrow
// at the lamp, widening as it travels, like light from a lantern
// room. It is a plain border triangle (no new dependency), the same
// trick LighthouseMark already uses for the tower.
const BEAM_LENGTH = 200;
const BEAM_HALF_WIDTH = 55;

export default function WelcomeScreen() {
  const router = useRouter();
  const colorScheme = useColorScheme();
  const colors = LighthousePaper[colorScheme === 'dark' ? 'dark' : 'light'];
  // Localised (S7): the headline and accessibility labels follow the
  // active locale — German-first on a German device.
  const content = useContent();
  // Reduced motion: with the OS setting on, there is no sweep and no
  // fade delay — the settled state shows immediately.
  const reducedMotion = useReducedMotion();

  const beamAngle = useSharedValue(0);
  const beamOpacity = useSharedValue(0);
  const glowOpacity = useSharedValue(0);
  const titleOpacity = useSharedValue(0);
  const line1Opacity = useSharedValue(0);
  const line2Opacity = useSharedValue(0);
  const supportingOpacity = useSharedValue(0);

  const [minDisplayElapsed, setMinDisplayElapsed] = useState(false);
  const [sessionSettled, setSessionSettled] = useState(false);
  const navigatedRef = useRef(false);

  // Jump every animated value to its settled end state, instantly.
  // Used by tap-to-skip, and by the reduced-motion path on mount.
  const settleImmediately = useCallback(() => {
    cancelAnimation(beamAngle);
    cancelAnimation(beamOpacity);
    cancelAnimation(glowOpacity);
    cancelAnimation(titleOpacity);
    cancelAnimation(line1Opacity);
    cancelAnimation(line2Opacity);
    cancelAnimation(supportingOpacity);
    beamAngle.value = 0;
    beamOpacity.value = 0;
    glowOpacity.value = GLOW_OPACITY;
    titleOpacity.value = 1;
    line1Opacity.value = 1;
    line2Opacity.value = 1;
    supportingOpacity.value = 1;
  }, [
    beamAngle,
    beamOpacity,
    glowOpacity,
    titleOpacity,
    line1Opacity,
    line2Opacity,
    supportingOpacity,
  ]);

  useEffect(() => {
    if (reducedMotion) {
      settleImmediately();
    } else {
      // One steady revolution, then the beam fades out as it lands.
      beamAngle.value = withTiming(360, {
        duration: BEAM_SWEEP_MS,
        easing: Easing.linear,
      });
      beamOpacity.value = withSequence(
        withTiming(1, { duration: BEAM_FADE_IN_MS }),
        withDelay(
          BEAM_SWEEP_MS - BEAM_FADE_IN_MS - BEAM_FADE_OUT_MS,
          withTiming(0, { duration: BEAM_FADE_OUT_MS })
        )
      );
      glowOpacity.value = withDelay(
        GLOW_DELAY_MS,
        withTiming(GLOW_OPACITY, { duration: GLOW_FADE_MS })
      );
      titleOpacity.value = withTiming(1, { duration: TITLE_FADE_MS });
      line1Opacity.value = withDelay(
        LINE1_DELAY_MS,
        withTiming(1, { duration: LINE1_FADE_MS })
      );
      line2Opacity.value = withDelay(
        LINE2_DELAY_MS,
        withTiming(1, { duration: LINE2_FADE_MS })
      );
      supportingOpacity.value = withDelay(
        SUPPORTING_DELAY_MS,
        withTiming(1, { duration: SUPPORTING_FADE_MS })
      );
    }

    const timer = setTimeout(() => setMinDisplayElapsed(true), MIN_DISPLAY_MS);

    // Resolve either way — onboarding.tsx's own hasCompletedOnboarding
    // check already fails safe toward showing onboarding if there's no
    // session, so a session error here shouldn't block navigation.
    ensureSession()
      .catch((e) => reportError(e, 'session-bootstrap'))
      .finally(() => setSessionSettled(true));

    return () => clearTimeout(timer);
  }, [reducedMotion, settleImmediately]);

  useEffect(() => {
    if (navigatedRef.current) return;
    if (minDisplayElapsed && sessionSettled) {
      navigatedRef.current = true;
      router.replace('/onboarding');
    }
  }, [minDisplayElapsed, sessionSettled]);

  // Tap anywhere: show the settled screen at once and continue as
  // soon as the session is ready.
  const handlePress = useCallback(() => {
    settleImmediately();
    setMinDisplayElapsed(true);
  }, [settleImmediately]);

  const beamRotateStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${beamAngle.value}deg` }],
  }));
  const beamOpacityStyle = useAnimatedStyle(() => ({
    opacity: beamOpacity.value,
  }));
  const glowStyle = useAnimatedStyle(() => ({
    opacity: glowOpacity.value,
  }));
  const titleStyle = useAnimatedStyle(() => ({
    opacity: titleOpacity.value,
  }));
  const line1Style = useAnimatedStyle(() => ({
    opacity: line1Opacity.value,
  }));
  const line2Style = useAnimatedStyle(() => ({
    opacity: line2Opacity.value,
  }));
  const supportingStyle = useAnimatedStyle(() => ({
    opacity: supportingOpacity.value,
  }));

  return (
    <Pressable
      style={[styles.container, { backgroundColor: colors.background }]}
      onPress={handlePress}
      accessibilityRole="button"
      accessibilityLabel={content.ui.welcome.continueA11y}
      accessibilityHint={content.ui.welcome.continueHint}
    >
      <View style={styles.markWrap}>
        {/* Revolving beam. The anchor is a 0x0 view at the mark's
            centre, so rotating it pivots the wedge around that point.
            Rendered before the mark so the light passes behind it. */}
        <Animated.View style={[styles.beamAnchor, beamRotateStyle]}>
          <Animated.View
            style={[
              styles.beam,
              {
                borderLeftWidth: BEAM_HALF_WIDTH,
                borderRightWidth: BEAM_HALF_WIDTH,
                borderTopWidth: BEAM_LENGTH,
                borderTopColor: colors.amber,
              },
              beamOpacityStyle,
            ]}
          />
        </Animated.View>
        {/* Settled glow — fades in as the beam fades out and stays. */}
        <Animated.View
          style={[styles.glow, { backgroundColor: colors.amber }, glowStyle]}
        />
        <LighthouseMark color={colors.oceanAccent} scale={4} />
      </View>
      {/* Closed-test fix (Aug 2026): on narrow Samsung screens with
          enlarged system font size, "LIGHTHOUSE" (32px + 6px letter
          spacing) was wider than the content area and broke mid-word
          ("LIGHTHOUS / E"). Shrink the title to fit on one line
          instead of ever breaking the word. */}
      <Animated.Text
        style={[
          styles.title,
          { color: colors.text, fontFamily: LighthouseFonts.heading },
          titleStyle,
        ]}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.6}
      >
        LIGHTHOUSE
      </Animated.Text>
      {/* Keldon's exact first-page wording (21 Dec 2026): both lines
          together, as the headline — "An affirmation app" and "a
          wellbeing companion". */}
      <Animated.Text
        style={[
          styles.headline,
          styles.headlineFirst,
          { color: colors.text, fontFamily: LighthouseFonts.heading },
          line1Style,
        ]}
      >
        {content.ui.welcome.headlineLine1}
      </Animated.Text>
      <Animated.Text
        style={[
          styles.headline,
          { color: colors.text, fontFamily: LighthouseFonts.heading },
          line2Style,
        ]}
      >
        {content.ui.welcome.headlineLine2}
      </Animated.Text>
      <Animated.Text
        style={[
          styles.supporting,
          { color: colors.secondaryText, fontFamily: LighthouseFonts.quote },
          supportingStyle,
        ]}
      >
        {content.ui.welcome.supporting}
      </Animated.Text>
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
  markWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  // 0x0 anchor at the centre of the mark — the beam pivots on it.
  beamAnchor: {
    position: 'absolute',
    left: '50%',
    top: '50%',
    width: 0,
    height: 0,
  },
  // Border triangle, apex down at the anchor (the lamp), widening
  // upward away from it. Absolutely positioned so its apex sits
  // exactly on the anchor point.
  beam: {
    position: 'absolute',
    left: -BEAM_HALF_WIDTH,
    bottom: 0,
    width: 0,
    height: 0,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
  },
  // Soft halo behind the mark once the beam has settled.
  glow: {
    position: 'absolute',
    left: '50%',
    top: '50%',
    width: 220,
    height: 220,
    marginLeft: -110,
    marginTop: -110,
    borderRadius: 110,
  },
  title: {
    fontSize: 32,
    letterSpacing: 6,
    marginTop: 26,
    textAlign: 'center',
  },
  headline: {
    fontSize: 22,
    lineHeight: 30,
    textAlign: 'center',
    marginTop: 4,
  },
  headlineFirst: {
    marginTop: 20,
  },
  supporting: {
    fontSize: 17,
    lineHeight: 26,
    textAlign: 'center',
    marginTop: 16,
    maxWidth: 280,
  },
});
