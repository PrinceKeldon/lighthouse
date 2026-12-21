import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TextInput, Pressable, ActivityIndicator, Alert, KeyboardAvoidingView, Platform, ScrollView } from 'react-native';
import { useRouter } from 'expo-router';
import { useContent } from '@/src/lib/locale';
import { LighthousePaper, LighthouseFonts } from '@/src/constants/LighthouseTheme';
import { useColorScheme } from '@/src/components/useColorScheme';
import { useEntries } from '@/src/hooks/useEntries';
import { hasCompletedOnboarding } from '@/src/api/supabase';
import { LighthouseMark } from '@/src/components/LighthouseMark';

// Light starter suggestions only — per 06-user-journeys.md, the app
// offers a few gentle tags or the user names their own. Never a full
// category picker; this is not configuration, it's a light nudge after
// the entry itself has already been written. They live in
// CONTENT.ui.onboarding (S7, localised): a German user is offered
// 'Mut' / 'Geduld' / 'Dranbleiben', and names their own strength in
// whichever language they think in — user content is never
// translated.

export default function OnboardingScreen() {
  const router = useRouter();
  const colorScheme = useColorScheme();
  const colors = LighthousePaper[colorScheme === 'dark' ? 'dark' : 'light'];
  const content = useContent();
  const [checkingReturningUser, setCheckingReturningUser] = useState(true);
  const [step, setStep] = useState<'intro' | 'entry' | 'strength'>('intro');
  const [entry, setEntry] = useState('');
  const [strengthName, setStrengthName] = useState('');
  const { createEntry, findOrCreateStrength, loading } = useEntries();

  // Onboarding is a one-time Day 1 flow, not something re-triggered every
  // launch. A returning user (same persisted session) goes straight to
  // Today instead — this also prevents creating a duplicate orphaned
  // entry/Strength every time the app reopens.
  useEffect(() => {
    hasCompletedOnboarding().then((done) => {
      if (done) {
        router.replace('/(tabs)');
      } else {
        setCheckingReturningUser(false);
      }
    });
  }, []);

  if (checkingReturningUser) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <ActivityIndicator color={colors.oceanAccent} />
      </View>
    );
  }

  const handleContinueToStrength = () => {
    if (!entry.trim()) return;
    setStep('strength');
  };

  const handleComplete = async () => {
    if (!strengthName.trim()) return;

    const strengthResult = await findOrCreateStrength(strengthName);
    if (!strengthResult.success || !strengthResult.strength) {
      Alert.alert('', content.ui.common.saveFailed);
      return;
    }

    const result = await createEntry(entry, strengthResult.strength.id, 'onboarding_prompt');
    if (result.success) {
      router.replace('/(tabs)');
    } else {
      Alert.alert('', content.ui.common.saveFailed);
    }
  };

  if (step === 'intro') {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <ScrollView contentContainerStyle={[styles.content, { flexGrow: 1, justifyContent: 'center' }]}>
          <LighthouseMark color={colors.oceanAccent} />
          {/* Closed-test fix (Aug 2026): same mid-word break as the
              welcome title — shrink "Welcome to Lighthouse" to fit
              instead of ever splitting the word "Lighthouse". */}
          <Text
            style={[styles.introTitle, { color: colors.text, fontFamily: LighthouseFonts.heading }]}
            numberOfLines={2}
            adjustsFontSizeToFit
            minimumFontScale={0.7}
          >
            {content.ui.onboarding.introTitle}
          </Text>
          <Text style={[styles.introBody, { color: colors.text }]}>
            {content.ui.onboarding.introBody}
          </Text>

          <View style={styles.introSteps}>
            <Text style={[styles.introStep, { color: colors.text }]}>
              {content.ui.onboarding.step1}
            </Text>
            <Text style={[styles.introStep, { color: colors.text }]}>
              {content.ui.onboarding.step2}
            </Text>
            <Text style={[styles.introStep, { color: colors.text }]}>
              {content.ui.onboarding.step3}
            </Text>
          </View>

          <Text style={[styles.introBody, { color: colors.secondaryText }]}>
            {content.ui.onboarding.introClose}
          </Text>

          <Pressable
            style={[styles.button, { backgroundColor: colors.sage }]}
            onPress={() => setStep('entry')}
            accessibilityRole="button"
            accessibilityLabel={content.ui.onboarding.tryItButton}
          >
            <Text style={styles.buttonText}>{content.ui.onboarding.tryItButton}</Text>
          </Pressable>
        </ScrollView>
      </View>
    );
  }

  if (step === 'entry') {
    return (
      <KeyboardAvoidingView
        style={[styles.container, { backgroundColor: colors.background }]}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={[styles.content, { flexGrow: 1, justifyContent: 'center' }]}
          keyboardShouldPersistTaps="handled"
        >
          <LighthouseMark color={colors.oceanAccent} />
          <Text style={[styles.prompt, { color: colors.text, fontFamily: LighthouseFonts.quote }]}>
            {content.onboarding.prompt}
          </Text>

          <TextInput
            style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.card }]}
            placeholder={content.ui.onboarding.entryPlaceholder}
            placeholderTextColor={colors.secondaryText}
            accessibilityLabel={content.ui.onboarding.entryA11y}
            multiline
            value={entry}
            onChangeText={setEntry}
          />

          <Pressable
            style={[styles.button, { backgroundColor: colors.sage, opacity: !entry.trim() ? 0.5 : 1 }]}
            onPress={handleContinueToStrength}
            disabled={!entry.trim()}
            accessibilityRole="button"
            accessibilityLabel={content.ui.onboarding.continueA11y}
          >
            <Text style={styles.buttonText}>{content.ui.onboarding.continueButton}</Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    );
  }

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: colors.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={[styles.content, { flexGrow: 1, justifyContent: 'center' }]}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={[styles.prompt, { color: colors.text, fontFamily: LighthouseFonts.headingMedium }]}>
          {content.ui.onboarding.strengthTitle}
        </Text>
        <Text style={[styles.subtext, { color: colors.secondaryText }]}>
          {content.ui.onboarding.strengthSub}
        </Text>

        <View style={styles.chipRow}>
          {content.ui.onboarding.starterSuggestions.map((suggestion) => (
            <Pressable
              key={suggestion}
              style={[
                styles.chip,
                {
                  borderColor: colors.oceanAccent,
                  backgroundColor: strengthName === suggestion ? colors.sage : 'transparent',
                },
              ]}
              onPress={() => setStrengthName(suggestion)}
              accessibilityRole="button"
              accessibilityLabel={`Name this strength ${suggestion}`}
            >
              <Text style={{ color: strengthName === suggestion ? '#2F3A45' : colors.oceanAccent }}>
                {suggestion}
              </Text>
            </Pressable>
          ))}
        </View>

        <TextInput
          style={[styles.input, styles.strengthInput, { color: colors.text, borderColor: colors.border, backgroundColor: colors.card }]}
          placeholder="Or name your own..."
          placeholderTextColor={colors.secondaryText}
          accessibilityLabel="Name your own strength"
          value={strengthName}
          onChangeText={setStrengthName}
        />

        <Pressable
          style={[styles.button, { backgroundColor: colors.sage, opacity: loading || !strengthName.trim() ? 0.7 : 1 }]}
          onPress={handleComplete}
          disabled={!strengthName.trim() || loading}
          accessibilityRole="button"
          accessibilityLabel={content.ui.onboarding.finishA11y}
        >
          {loading ? (
            <ActivityIndicator color="white" />
          ) : (
            <Text style={styles.buttonText}>{content.ui.onboarding.continueButton}</Text>
          )}
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    gap: 20,
    padding: 30,
    alignItems: 'stretch',
  },
  prompt: {
    fontSize: 24,
    textAlign: 'center',
    lineHeight: 32,
    marginBottom: 20,
  },
  introTitle: {
    fontSize: 26,
    textAlign: 'center',
    marginTop: 16,
    marginBottom: 4,
  },
  introBody: {
    fontSize: 17,
    lineHeight: 25,
    textAlign: 'center',
  },
  introSteps: {
    gap: 14,
    marginVertical: 6,
  },
  introStep: {
    fontSize: 16,
    lineHeight: 24,
    textAlign: 'left',
  },
  subtext: {
    fontSize: 14,
    textAlign: 'center',
    marginTop: -15,
  },
  input: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 14,
    padding: 15,
    fontSize: 18,
    minHeight: 120,
    textAlignVertical: 'top',
  },
  strengthInput: {
    minHeight: 50,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    justifyContent: 'center',
  },
  chip: {
    borderWidth: 1,
    borderRadius: 20,
    paddingVertical: 8,
    paddingHorizontal: 16,
  },
  button: {
    padding: 15,
    borderRadius: 14,
    alignItems: 'center',
    marginTop: 20,
  },
  buttonText: {
    color: '#2F3A45',
    fontSize: 18,
    fontWeight: '600',
  },
});
