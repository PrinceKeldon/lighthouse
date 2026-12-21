import React, { useState, useEffect, useCallback, useRef } from 'react';
import { View, Text, StyleSheet, Pressable, ScrollView, TextInput, ActivityIndicator, Animated, Alert, KeyboardAvoidingView, Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { useRouter, useFocusEffect } from 'expo-router';
import { LighthousePaper, LighthouseRadii, LighthouseFonts, formatRelativeTime } from '@/src/constants/LighthouseTheme';
import { useColorScheme } from '@/src/components/useColorScheme';
import { useEntries } from '@/src/hooks/useEntries';
import { LighthouseMark } from '@/src/components/LighthouseMark';
// "Lighthouse of the day" lives in the shared lib now (moved here
// verbatim) so Today and the home-screen widget cannot drift apart.
import { pickLighthouseOfDay, type Lighthouse } from '@/src/lib/lighthouseOfDay';
import { buildWidgetPayload, writeWidgetPayload } from '@/src/lib/widgetData';
// Letters to Tomorrow (S4): the Today card shows counts only — never
// letter text — and links to the letters screen. Counts refresh when
// the screen regains focus (returning from /letters), not just on
// mount, so a letter just written or read is reflected at once.
// Remember+ (S3): local pattern resurfacing — pure computation over
// entries already fetched, in src/lib/rememberPlus.ts. No AI, no
// server, no notification; a quiet card under Remember, rendered
// only when there is a pattern or a resurface to show.
import { computeStrengthPattern, pickResurfaceEntry, type StrengthPattern } from '@/src/lib/rememberPlus';
import { loadLetters, isLetterReturned } from '@/src/lib/letters';
import { useContent, useLocale } from '@/src/lib/locale';

type RememberEntry = { text: string; createdAt: string };

export default function TodayScreen() {
  const router = useRouter();
  const colorScheme = useColorScheme();
  const colors = LighthousePaper[colorScheme === 'dark' ? 'dark' : 'light'];
  // Localised (S7): all copy on this screen follows the active
  // locale. The lighthouse itself arrives already localised from
  // pickLighthouseOfDay — `displayName` is shown, `name` stays the
  // stable English strength key for lookups.
  const content = useContent();
  const locale = useLocale();

  const [lighthouse, setLighthouse] = useState<Lighthouse | null>(null);
  // "Too big to believe today?" — which version of the reminder is
  // showing. Plain component state, never stored: the app does not
  // track how often the smaller version is used, and the choice does
  // not survive leaving the screen. The smaller version is a
  // pre-written line from the library, never generated, never bigger.
  const [showingSmaller, setShowingSmaller] = useState(false);
  const [isReflecting, setIsReflecting] = useState(false);
  const [reflectionText, setReflectionText] = useState('');
  const [rememberEntry, setRememberEntry] = useState<RememberEntry | null>(null);
  const [evidenceCount, setEvidenceCount] = useState(0);
  const [visitCount, setVisitCount] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  // Remember+ (S3): null means "not loaded yet", not "nothing to
  // say". { pattern: null, resurface: null } means loaded and
  // silent — too little data to state a pattern honestly — and the
  // card renders nothing at all in that case.
  const [rememberPlus, setRememberPlus] = useState<{
    pattern: StrengthPattern | null;
    resurface: RememberEntry | null;
  } | null>(null);
  // Letters to Tomorrow (S4): counts only — waiting vs arrived. The
  // card never shows letter text, and a null summary means "not
  // loaded yet", not "no letters".
  const [letterSummary, setLetterSummary] = useState<{ waiting: number; arrived: number } | null>(null);

  const loadLetterSummary = useCallback(async () => {
    const letters = await loadLetters();
    setLetterSummary({
      waiting: letters.filter((l) => !isLetterReturned(l)).length,
      arrived: letters.filter((l) => isLetterReturned(l)).length,
    });
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadLetterSummary();
    }, [loadLetterSummary]),
  );

  const { createEntry, findOrCreateStrength, getStrengths, getRememberEntry, getEntriesForPatterns } = useEntries();

  const fade = useRef(new Animated.Value(0)).current;
  const rise = useRef(new Animated.Value(8)).current;
  const scrollViewRef = useRef<ScrollView>(null);
  const reflectCardY = useRef(0);

  const loadTodayData = useCallback(async (currentLighthouse: Lighthouse) => {
    const entry = await getRememberEntry();
    setRememberEntry(entry ? { text: entry.text, createdAt: entry.created_at } : null);

    const strengths = await getStrengths();
    const match = (strengths as { name: string; count: number }[]).find(
      (s) => s.name.trim().toLowerCase() === currentLighthouse.name.trim().toLowerCase()
    );
    const count = match?.count ?? 0;
    setEvidenceCount(count);

    // Remember+ (S3): patterns computed on the device from the
    // entries just fetched — the monthly strength pattern and one
    // resurface from about six months back, excluding the entry the
    // Remember card already shows. Either may be null; both null
    // means the card stays silent.
    const patternEntries = await getEntriesForPatterns();
    const resurface = pickResurfaceEntry(
      patternEntries,
      entry ? entry.created_at : null,
    );
    setRememberPlus({
      pattern: computeStrengthPattern(
        patternEntries,
        strengths as { id: string; name: string }[],
      ),
      resurface: resurface ? { text: resurface.text, createdAt: resurface.created_at } : null,
    });

    // Home-screen widget (sure-sell #1): push the same values this
    // screen just fetched — no extra queries. The widget shows today's
    // reminder plus this Remember entry / evidence count. Runs after a
    // reflection is saved too, since saving reloads this data.
    await writeWidgetPayload(
      buildWidgetPayload(
        currentLighthouse,
        entry ? { text: entry.text, created_at: entry.created_at } : null,
        count
      )
    );
  }, [getRememberEntry, getStrengths, getEntriesForPatterns]);

  useEffect(() => {
    async function setupToday() {
      const today = await pickLighthouseOfDay();
      setLighthouse(today);

      // Quiet visit counter — device-local, not a metric to optimise,
      // just the "you keep returning" note at the bottom of the screen.
      // Storage key renamed (was 'today_visit_count') to invalidate a
      // corrupted count left over from the pre-useCallback-fix infinite
      // loop, without requiring a full app reset that would orphan any
      // existing Strengths/entries under the current anonymous session.
      const stored = await SecureStore.getItemAsync('today_visit_count_v2');
      const nextCount = (stored ? parseInt(stored, 10) : 0) + 1;
      await SecureStore.setItemAsync('today_visit_count_v2', nextCount.toString());
      setVisitCount(nextCount);

      await loadTodayData(today);

      Animated.parallel([
        Animated.timing(fade, { toValue: 1, duration: 400, useNativeDriver: true }),
        Animated.timing(rise, { toValue: 0, duration: 400, useNativeDriver: true }),
      ]).start();
    }
    setupToday();
  }, [loadTodayData, fade, rise]);

  const handleSaveReflection = async () => {
    if (!lighthouse || !reflectionText.trim()) return;
    setSaving(true);
    try {
      const strengthResult = await findOrCreateStrength(lighthouse.name);
      if (!strengthResult.success || !strengthResult.strength) {
        Alert.alert('', content.ui.common.saveFailed);
        return;
      }
      const result = await createEntry(reflectionText, strengthResult.strength.id, 'daily_reflect');
      if (result.success) {
        setIsReflecting(false);
        setReflectionText('');
        await loadTodayData(lighthouse);
      } else {
        // Log the real error for debugging; never show technical error
        // strings to the user (09-copy-guidelines.md).
        console.error('Save reflection failed:', result.error);
        Alert.alert('', content.ui.common.saveFailed);
      }
    } finally {
      setSaving(false);
    }
  };

  if (!lighthouse) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background, justifyContent: 'center', alignItems: 'center' }]}>
        <ActivityIndicator color={colors.oceanAccent} />
      </View>
    );
  }

  const filledStars = Math.min(5, evidenceCount);

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: colors.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
    >
      <ScrollView
        ref={scrollViewRef}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        <Animated.View style={{ opacity: fade, transform: [{ translateY: rise }], width: '100%' }}>
          <View style={styles.hero}>
            <LighthouseMark color={colors.oceanAccent} />
            <Text style={[styles.eyebrow, { color: colors.secondaryText }]}>{content.ui.today.eyebrow}</Text>
            {/* Closed-test fix (Aug 2026): the daily check-in heading
                ("Lighthouse" / long strength names such as "Beginning
                Again") broke mid-word on narrow screens with enlarged
                system font size. Shrink to fit instead of breaking a
                word; two lines between words are still allowed. */}
            <Text
              style={[styles.lighthouseName, { color: colors.text, fontFamily: LighthouseFonts.heading }]}
              numberOfLines={2}
              adjustsFontSizeToFit
              minimumFontScale={0.7}
            >
              {lighthouse.displayName}
            </Text>
          </View>

          <View style={[styles.card, { backgroundColor: colors.card, shadowColor: colors.shadow, borderColor: colors.border }]}>
            <Text style={[styles.cardLabel, { color: colors.secondaryText }]}>{content.ui.today.reminderCardLabel}</Text>
            <Text style={[styles.reminderText, { color: colors.text, fontFamily: LighthouseFonts.quote }]}>
              "{showingSmaller ? lighthouse.smaller : lighthouse.reminder}"
            </Text>
            {/* The Wood-2009 prompt, attached to the affirmation itself:
                evidence first, claim second. A genuine question, not a
                test — it sits under the line it belongs to, and it is
                the same question whether the full line or the smaller
                one is showing. */}
            <View style={[styles.promptRule, { backgroundColor: colors.border }]} />
            <Text style={[styles.reflectionPrompt, { color: colors.secondaryText }]}>
              {content.today.reflectionPrompt}
            </Text>
          </View>

          {/* "Too big to believe today?" — a quiet, optional control.
              One tap swaps in the lighthouse's pre-written smaller
              variant; one tap brings the first line back. No guilt,
              no tracking, no change to anything else on the screen. */}
          <Pressable
            style={styles.tooBigButton}
            onPress={() => setShowingSmaller((v) => !v)}
            accessibilityRole="button"
            accessibilityLabel={showingSmaller ? content.today.backToFirstLabel : content.today.tooBigLabel}
            hitSlop={8}
          >
            <Text style={[styles.tooBigText, { color: colors.secondaryText }]}>
              {showingSmaller ? content.today.backToFirstLabel : content.today.tooBigLabel}
            </Text>
          </Pressable>

          {!isReflecting ? (
            <Pressable
              style={[styles.reflectButton, { borderColor: colors.oceanAccent }]}
              onPress={() => setIsReflecting(true)}
              accessibilityRole="button"
              accessibilityLabel={content.ui.today.reflectA11y}
            >
              <Text style={[styles.reflectButtonText, { color: colors.oceanAccent }]}>{content.ui.today.reflectButton}</Text>
            </Pressable>
          ) : (
            <View
              style={[styles.card, { backgroundColor: colors.card, shadowColor: colors.shadow, borderColor: colors.border }]}
              onLayout={(e) => { reflectCardY.current = e.nativeEvent.layout.y; }}
            >
              <Text style={[styles.cardLabel, { color: colors.secondaryText }]}>{content.ui.today.reflectTitle}</Text>
              <Text style={[styles.prompt, { color: colors.text, fontFamily: LighthouseFonts.quote }]}>
                {lighthouse.reflection}
              </Text>
              <TextInput
                style={[styles.input, { color: colors.text, borderColor: colors.border }]}
                placeholder={content.ui.today.reflectPlaceholder}
                placeholderTextColor={colors.secondaryText}
                accessibilityLabel={content.ui.today.reflectionA11y}
                multiline
                value={reflectionText}
                onChangeText={setReflectionText}
                onFocus={() => {
                  // Give the keyboard's slide-up animation a beat, then bring
                  // the whole Reflect card (prompt + input + Save button)
                  // above it, rather than leaving it to chance.
                  setTimeout(() => {
                    scrollViewRef.current?.scrollTo({ y: Math.max(0, reflectCardY.current - 24), animated: true });
                  }, 150);
                }}
              />
              <View style={styles.reflectActions}>
                <Pressable
                  onPress={() => { setIsReflecting(false); setReflectionText(''); }}
                  style={styles.cancelButton}
                  accessibilityRole="button"
                  accessibilityLabel={content.ui.today.cancelA11y}
                  hitSlop={8}
                >
                  <Text style={{ color: colors.secondaryText }}>{content.ui.common.cancel}</Text>
                </Pressable>
                <Pressable
                  style={[styles.saveButton, { backgroundColor: colors.sage, opacity: !reflectionText.trim() || saving ? 0.5 : 1 }]}
                  onPress={handleSaveReflection}
                  disabled={!reflectionText.trim() || saving}
                  accessibilityRole="button"
                  accessibilityLabel={content.ui.today.saveReflectionA11y}
                >
                  {saving ? <ActivityIndicator color="#2F3A45" size="small" /> : <Text style={styles.saveButtonText}>{content.ui.today.saveReflectionButton}</Text>}
                </Pressable>
              </View>
            </View>
          )}

          {rememberEntry && (
            <View style={[styles.card, { backgroundColor: colors.card, shadowColor: colors.shadow, borderColor: colors.border }]}>
              <Text style={[styles.cardLabel, { color: colors.secondaryText }]}>{content.ui.today.rememberTitle}</Text>
              <Text style={[styles.rememberText, { color: colors.text, fontFamily: LighthouseFonts.quote }]}>
                "{rememberEntry.text}"
              </Text>
              <Text style={[styles.rememberWhen, { color: colors.secondaryText }]}>
                {formatRelativeTime(rememberEntry.createdAt, locale)}
              </Text>
            </View>
          )}

          {/* Remember+ (S3): one quiet card directly under Remember.
              It renders only when there is a pattern or a resurface
              to show — a new user, or one entry, sees nothing at all
              rather than an empty state. No interruption, no
              notification, no badge, no score. */}
          {rememberPlus && (rememberPlus.pattern || rememberPlus.resurface) && (
            <View style={[styles.card, { backgroundColor: colors.card, shadowColor: colors.shadow, borderColor: colors.border }]}>
              <Text style={[styles.cardLabel, { color: colors.secondaryText }]}>{content.rememberPlus.title}</Text>
              {rememberPlus.pattern && (
                <Text style={[styles.rememberPlusPattern, { color: colors.text }]}>
                  {content.rememberPlus.patternLine(rememberPlus.pattern.strengthName, rememberPlus.pattern.count)}
                </Text>
              )}
              {rememberPlus.pattern && rememberPlus.resurface && (
                <View style={[styles.rememberPlusRule, { backgroundColor: colors.border }]} />
              )}
              {rememberPlus.resurface && (
                <View>
                  <Text style={[styles.rememberPlusLead, { color: colors.secondaryText }]}>
                    {content.rememberPlus.resurfaceLead(formatRelativeTime(rememberPlus.resurface.createdAt, locale))}
                  </Text>
                  <Text style={[styles.rememberText, { color: colors.text, fontFamily: LighthouseFonts.quote }]}>
                    "{rememberPlus.resurface.text}"
                  </Text>
                </View>
              )}
            </View>
          )}

          {evidenceCount > 0 && (
            <View style={[styles.card, { backgroundColor: colors.card, shadowColor: colors.shadow, borderColor: colors.border }]}>
              <Text style={[styles.cardLabel, { color: colors.secondaryText }]}>{content.ui.today.evidenceTitle}</Text>
              <Text style={[styles.evidenceName, { color: colors.text, fontFamily: LighthouseFonts.headingMedium }]}>
                {lighthouse.displayName}
              </Text>
              <Text style={[styles.evidenceCount, { color: colors.secondaryText }]}>
                {content.ui.today.evidenceCountLine(evidenceCount)}
              </Text>
              <Text style={[styles.stars, { color: colors.sandAccent }]} aria-hidden>
                {'★'.repeat(filledStars)}{'☆'.repeat(5 - filledStars)}
              </Text>
            </View>
          )}

          {/* Letters to Tomorrow (S4): one quiet card, no restructuring
              of the tabs. Counts only — never letter text — and a
              single way in. When there are no letters yet it is an
              invitation, not an empty state to fix. */}
          {letterSummary !== null && (
            <View style={[styles.card, { backgroundColor: colors.card, shadowColor: colors.shadow, borderColor: colors.border }]}>
              <Text style={[styles.cardLabel, { color: colors.secondaryText }]}>{content.letters.title}</Text>
              <Text style={[styles.lettersText, { color: colors.text }]}>
                {letterSummary.waiting === 0 && letterSummary.arrived === 0
                  ? content.letters.noLetters
                  : content.letters.countLine(letterSummary.waiting, letterSummary.arrived)}
              </Text>
              <Pressable
                style={[styles.lettersButton, { borderColor: colors.oceanAccent }]}
                onPress={() => router.push('/letters')}
                accessibilityRole="button"
                accessibilityLabel={
                  letterSummary.waiting === 0 && letterSummary.arrived === 0
                    ? content.letters.writeButton
                    : content.letters.openButton
                }
              >
                <Text style={[styles.lettersButtonText, { color: colors.oceanAccent }]}>
                  {letterSummary.waiting === 0 && letterSummary.arrived === 0
                    ? content.letters.writeButton
                    : content.letters.openButton}
                </Text>
              </Pressable>
            </View>
          )}

          {visitCount !== null && (
            <View style={styles.footer}>
              <View style={[styles.footerRule, { backgroundColor: colors.border }]} />
              <Text style={[styles.footerText, { color: colors.secondaryText }]}>
                {content.ui.today.footerLine(visitCount)}
              </Text>
              <View style={[styles.footerRule, { backgroundColor: colors.border }]} />
            </View>
          )}
        </Animated.View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    alignItems: 'center',
    padding: 24,
    paddingTop: 40,
    paddingBottom: 60,
    gap: 20,
  },
  hero: {
    width: '100%',
    alignItems: 'center',
    marginBottom: 4,
  },
  eyebrow: {
    fontSize: 12,
    letterSpacing: 3,
    marginBottom: 6,
  },
  lighthouseName: {
    fontSize: 32,
    textAlign: 'center',
  },
  card: {
    width: '100%',
    borderRadius: LighthouseRadii.card,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 22,
    marginTop: 16,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 1,
    shadowRadius: 12,
    elevation: 2,
  },
  cardLabel: {
    fontSize: 12,
    textTransform: 'uppercase',
    letterSpacing: 1.5,
    marginBottom: 12,
    fontWeight: '600',
  },
  reminderText: {
    fontSize: 22,
    lineHeight: 32,
    textAlign: 'center',
  },
  promptRule: {
    width: '40%',
    height: StyleSheet.hairlineWidth,
    alignSelf: 'center',
    marginTop: 18,
    marginBottom: 14,
  },
  reflectionPrompt: {
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
    fontStyle: 'italic',
  },
  tooBigButton: {
    alignSelf: 'center',
    paddingVertical: 8,
    paddingHorizontal: 12,
    marginTop: -8,
  },
  tooBigText: {
    fontSize: 14,
    fontStyle: 'italic',
  },
  reflectButton: {
    borderWidth: 1,
    paddingVertical: 12,
    paddingHorizontal: 28,
    borderRadius: LighthouseRadii.pill,
    marginTop: 20,
    alignSelf: 'center',
  },
  reflectButtonText: {
    fontSize: 16,
    fontWeight: '500',
  },
  prompt: {
    fontSize: 18,
    lineHeight: 26,
    marginBottom: 16,
  },
  input: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 15,
    fontSize: 17,
    minHeight: 100,
    textAlignVertical: 'top',
    marginBottom: 16,
  },
  reflectActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cancelButton: {
    padding: 10,
  },
  saveButton: {
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 14,
  },
  saveButtonText: {
    color: '#2F3A45',
    fontWeight: '600',
  },
  rememberText: {
    fontSize: 19,
    lineHeight: 27,
    marginBottom: 10,
  },
  rememberWhen: {
    fontSize: 13,
  },
  rememberPlusPattern: {
    fontSize: 17,
    lineHeight: 25,
  },
  rememberPlusRule: {
    width: '40%',
    height: StyleSheet.hairlineWidth,
    alignSelf: 'center',
    marginVertical: 16,
  },
  rememberPlusLead: {
    fontSize: 14,
    marginBottom: 8,
  },
  evidenceName: {
    fontSize: 20,
    marginBottom: 6,
  },
  evidenceCount: {
    fontSize: 14,
    marginBottom: 10,
  },
  stars: {
    fontSize: 18,
    letterSpacing: 3,
  },
  lettersText: {
    fontSize: 15,
    lineHeight: 22,
    marginBottom: 14,
  },
  lettersButton: {
    borderWidth: 1,
    paddingVertical: 11,
    paddingHorizontal: 24,
    borderRadius: LighthouseRadii.pill,
    alignSelf: 'flex-start',
  },
  lettersButtonText: {
    fontSize: 15,
    fontWeight: '500',
  },
  footer: {
    width: '100%',
    alignItems: 'center',
    marginTop: 24,
    gap: 18,
  },
  footerRule: {
    width: '40%',
    height: StyleSheet.hairlineWidth,
  },
  footerText: {
    fontSize: 14,
    lineHeight: 21,
    textAlign: 'center',
    fontStyle: 'italic',
  },
});
