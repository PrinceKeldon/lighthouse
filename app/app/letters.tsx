// Letters to Tomorrow — list, compose and read views (S4).
//
// One stack screen (app/letters.tsx), reached from the Letters card
// on Today and from a tapped return notification. The tab bar is
// untouched — three tabs, as before.
//
// Privacy, read this before touching this file: a letter is the
// reader's own words, potentially the most personal content in the
// app. The list NEVER shows letter text — dates only. The read view
// shows the text of one letter, and only after its return date. No
// letter text is ever logged, reported, shared, or put in a widget
// payload. There is no share button anywhere in this file, on
// purpose: a letter is for the person who wrote it.
//
// Reading is a quiet moment: no streak, no count, no "you did it".
// After reading, the only choice offered is an honest one — keep it
// (it stays readable, nothing changes) or let it go (delete, with a
// plain confirmation that there is no copy anywhere else).

import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  TextInput,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import { useContent, useLocale } from '@/src/lib/locale';
import { LighthousePaper, LighthouseRadii, LighthouseFonts } from '@/src/constants/LighthouseTheme';
import { useColorScheme } from '@/src/components/useColorScheme';
import {
  loadLetters,
  createLetter,
  markLetterRead,
  deleteLetter,
  formatLetterDate,
  shortMonthName,
  isLetterReturned,
  type Letter,
  type LetterReturnChoice,
} from '@/src/lib/letters';

type LettersView = 'list' | 'compose' | 'read';

// Built inside the component (S7): the choice labels follow the
// active locale, so the list cannot go stale on a language switch.
function useReturnChoices(): { id: LetterReturnChoice; label: string }[] {
  const content = useContent();
  return [
    { id: 'tomorrow', label: content.letters.choiceTomorrow },
    { id: 'one-month', label: content.letters.choiceOneMonth },
    { id: 'one-year', label: content.letters.choiceOneYear },
    { id: 'birthday', label: content.letters.choiceBirthday },
    { id: 'date', label: content.letters.choiceDate },
  ];
}

function daysInMonth(year: number, month: number): number {
  return new Date(year, month + 1, 0).getDate();
}

export default function LettersScreen() {
  const router = useRouter();
  const colorScheme = useColorScheme();
  const colors = LighthousePaper[colorScheme === 'dark' ? 'dark' : 'light'];
  // Localised (S7): all copy and all dates follow the active
  // locale. Letter text itself is the user's own words — never
  // translated.
  const content = useContent();
  const locale = useLocale();
  const choices = useReturnChoices();

  const [view, setView] = useState<LettersView>('list');
  const [letters, setLetters] = useState<Letter[]>([]);
  const [loading, setLoading] = useState(true);
  const [reading, setReading] = useState<Letter | null>(null);

  // Compose state.
  const [draft, setDraft] = useState('');
  const [choice, setChoice] = useState<LetterReturnChoice>('one-year');
  const now = new Date();
  const [birthdayMonth, setBirthdayMonth] = useState(now.getMonth());
  const [birthdayDay, setBirthdayDay] = useState(now.getDate());
  const [dateDay, setDateDay] = useState(now.getDate());
  const [dateMonth, setDateMonth] = useState(now.getMonth());
  const [dateYear, setDateYear] = useState(now.getFullYear() + 1);
  const [composeError, setComposeError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedNote, setSavedNote] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setLetters(await loadLetters());
    setLoading(false);
  }, []);

  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh]),
  );

  const openLetter = async (letter: Letter) => {
    if (!isLetterReturned(letter)) {
      // Not readable yet. Say so plainly — do not open it early.
      Alert.alert('', content.letters.waitingNote(formatLetterDate(letter.returnAt, locale)));
      return;
    }
    setReading(letter);
    setView('read');
    // Marking read cancels any still-pending return prompt and records
    // the moment — the letter has arrived, and it stays readable.
    await markLetterRead(letter.id);
    setLetters(await loadLetters());
  };

  const handleSave = async () => {
    if (!draft.trim()) {
      setComposeError(content.letters.emptyTextError);
      return;
    }
    if (choice === 'date') {
      const picked = new Date(dateYear, dateMonth, dateDay);
      const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      if (picked.getTime() <= today.getTime()) {
        setComposeError(content.letters.datePastError);
        return;
      }
    }
    setComposeError(null);
    setSaving(true);
    try {
      const options =
        choice === 'birthday'
          ? { month: birthdayMonth, day: birthdayDay }
          : choice === 'date'
            ? { year: dateYear, month: dateMonth, day: dateDay }
            : undefined;
      const saved = await createLetter(draft, choice, options);
      // Honest confirmation: whether a return prompt was set depends
      // on notification permission, which the user may have declined.
      // Say which it is — never imply a prompt that does not exist.
      setSavedNote(
        saved.notificationId
          ? content.letters.savedWithPrompt(formatLetterDate(saved.returnAt, locale))
          : content.letters.savedWithoutPrompt(formatLetterDate(saved.returnAt, locale)),
      );
      setDraft('');
      await refresh();
    } finally {
      setSaving(false);
    }
  };

  const handleLetGo = (letter: Letter) => {
    Alert.alert(content.letters.letGoTitle, content.letters.letGoMessage, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: content.letters.letGoButton,
        style: 'destructive',
        onPress: async () => {
          await deleteLetter(letter.id);
          setReading(null);
          setView('list');
          await refresh();
        },
      },
    ]);
  };

  // Stepper helpers — same shape as the reminder hour steppers in
  // Settings (36dp visual, 48dp touch target via hitSlop). Changing
  // one value clamps the others instead of allowing an impossible
  // date (31 February never survives a month change).
  const clampDay = (year: number, month: number, day: number) =>
    Math.min(Math.max(1, day), daysInMonth(year, month));

  const stepper = (
    label: string,
    value: string,
    onMinus: () => void,
    onPlus: () => void,
    a11y: string,
  ) => (
    <View style={styles.stepperRow}>
      <Text style={[styles.stepperLabel, { color: colors.secondaryText }]}>{label}</Text>
      <View style={styles.stepper}>
        <Pressable
          style={[styles.stepperButton, { borderColor: colors.border }]}
          onPress={onMinus}
          accessibilityRole="button"
          accessibilityLabel={`${a11y}, earlier`}
          hitSlop={6}
        >
          <Text style={[styles.stepperButtonText, { color: colors.text }]}>−</Text>
        </Pressable>
        <Text style={[styles.stepperValue, { color: colors.text, fontFamily: LighthouseFonts.heading }]}>
          {value}
        </Text>
        <Pressable
          style={[styles.stepperButton, { borderColor: colors.border }]}
          onPress={onPlus}
          accessibilityRole="button"
          accessibilityLabel={`${a11y}, later`}
          hitSlop={6}
        >
          <Text style={[styles.stepperButtonText, { color: colors.text }]}>+</Text>
        </Pressable>
      </View>
    </View>
  );

  const renderList = () => {
    const arrived = letters.filter((l) => isLetterReturned(l));
    const waiting = letters.filter((l) => !isLetterReturned(l));
    return (
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={styles.headerRow}>
          <Text style={[styles.title, { color: colors.text, fontFamily: LighthouseFonts.heading }]}>
            {content.letters.title}
          </Text>
          <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel={content.ui.letters.closeA11y} hitSlop={12}>
            <Text style={{ color: colors.oceanAccent }}>{content.ui.common.close}</Text>
          </Pressable>
        </View>
        <Text style={[styles.intro, { color: colors.secondaryText }]}>{content.letters.intro}</Text>
        <Text style={[styles.privacyNote, { color: colors.secondaryText }]}>{content.letters.privacyNote}</Text>

        <Pressable
          style={[styles.composeButton, { backgroundColor: colors.sage }]}
          onPress={() => {
            setSavedNote(null);
            setComposeError(null);
            setView('compose');
          }}
          accessibilityRole="button"
          accessibilityLabel={content.letters.writeButton}
        >
          <Text style={styles.composeButtonText}>{content.letters.writeButton}</Text>
        </Pressable>

        {loading ? (
          <ActivityIndicator color={colors.oceanAccent} style={{ marginTop: 32 }} />
        ) : letters.length === 0 ? (
          <Text style={[styles.emptyText, { color: colors.secondaryText }]}>{content.letters.emptyList}</Text>
        ) : (
          <>
            {arrived.length > 0 && (
              <View style={styles.section}>
                <Text style={[styles.sectionLabel, { color: colors.secondaryText }]}>
                  {content.letters.listArrivedHeading}
                </Text>
                {arrived.map((letter) => (
                  <Pressable
                    key={letter.id}
                    style={[styles.letterRow, { backgroundColor: colors.card, borderColor: colors.border, shadowColor: colors.shadow }]}
                    onPress={() => openLetter(letter)}
                    accessibilityRole="button"
                    accessibilityLabel={content.ui.letters.arrivedA11y(formatLetterDate(letter.returnAt, locale))}
                  >
                    <Text style={[styles.letterRowDate, { color: colors.text }]}>
                      {formatLetterDate(letter.returnAt, locale)}
                    </Text>
                    <Text style={[styles.letterRowSub, { color: colors.secondaryText }]}>
                      {content.letters.writtenOn(formatLetterDate(letter.createdAt, locale))}
                    </Text>
                  </Pressable>
                ))}
              </View>
            )}
            {waiting.length > 0 && (
              <View style={styles.section}>
                <Text style={[styles.sectionLabel, { color: colors.secondaryText }]}>
                  {content.letters.listWaitingHeading}
                </Text>
                {waiting.map((letter) => (
                  <Pressable
                    key={letter.id}
                    style={[styles.letterRow, { backgroundColor: colors.card, borderColor: colors.border, shadowColor: colors.shadow }]}
                    onPress={() => openLetter(letter)}
                    accessibilityRole="button"
                    accessibilityLabel={content.ui.letters.arrivingA11y(formatLetterDate(letter.returnAt, locale))}
                  >
                    <Text style={[styles.letterRowDate, { color: colors.text }]}>
                      {content.letters.arrivesOn(formatLetterDate(letter.returnAt, locale))}
                    </Text>
                    <Text style={[styles.letterRowSub, { color: colors.secondaryText }]}>
                      {content.letters.writtenOn(formatLetterDate(letter.createdAt, locale))}
                    </Text>
                  </Pressable>
                ))}
              </View>
            )}
          </>
        )}
      </ScrollView>
    );
  };

  const renderCompose = () => (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
    >
      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        <Pressable
          onPress={() => setView('list')}
          style={styles.backButton}
          accessibilityRole="button"
          accessibilityLabel={content.ui.letters.backA11y}
          hitSlop={12}
        >
          <Text style={{ color: colors.oceanAccent }}>← {content.letters.backToLetters}</Text>
        </Pressable>

        <Text style={[styles.title, { color: colors.text, fontFamily: LighthouseFonts.heading }]}>
          {content.letters.composeTitle}
        </Text>
        <Text style={[styles.privacyNote, { color: colors.secondaryText }]}>{content.letters.privacyNote}</Text>

        {savedNote ? (
          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border, shadowColor: colors.shadow }]}>
            <Text style={[styles.savedTitle, { color: colors.text, fontFamily: LighthouseFonts.headingMedium }]}>
              {content.letters.savedTitle}
            </Text>
            <Text style={[styles.savedNote, { color: colors.secondaryText }]}>{savedNote}</Text>
            <Pressable
              style={[styles.composeButton, { backgroundColor: colors.sage, marginTop: 16 }]}
              onPress={() => setView('list')}
              accessibilityRole="button"
              accessibilityLabel={content.letters.backToLetters}
            >
              <Text style={styles.composeButtonText}>{content.letters.backToLetters}</Text>
            </Pressable>
          </View>
        ) : (
          <>
            <TextInput
              style={[styles.input, { color: colors.text, borderColor: colors.border }]}
              placeholder={content.letters.composePlaceholder}
              placeholderTextColor={colors.secondaryText}
              accessibilityLabel={content.ui.letters.letterA11y}
              multiline
              value={draft}
              onChangeText={(t) => {
                setDraft(t);
                if (composeError) setComposeError(null);
              }}
            />

            <Text style={[styles.sectionLabel, { color: colors.secondaryText, marginTop: 8 }]}>
              {content.letters.returnLabel}
            </Text>
            <View style={styles.choiceList}>
              {choices.map((c) => {
                const selected = choice === c.id;
                return (
                  <Pressable
                    key={c.id}
                    style={[
                      styles.choice,
                      { borderColor: selected ? colors.oceanAccent : colors.border, backgroundColor: selected ? colors.card : 'transparent' },
                    ]}
                    onPress={() => setChoice(c.id)}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    accessibilityLabel={c.label}
                  >
                    <Text style={[styles.choiceText, { color: selected ? colors.text : colors.secondaryText }]}>
                      {c.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {choice === 'birthday' && (
              <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border, shadowColor: colors.shadow }]}>
                {stepper(
                  content.letters.monthLabel,
                  shortMonthName(birthdayMonth, locale),
                  () => setBirthdayMonth((m) => (m + 11) % 12),
                  () => setBirthdayMonth((m) => (m + 1) % 12),
                  content.ui.letters.birthdayMonthA11y,
                )}
                {stepper(
                  content.letters.dayLabel,
                  String(birthdayDay),
                  () => setBirthdayDay((d) => clampDay(now.getFullYear(), birthdayMonth, d - 1)),
                  () => setBirthdayDay((d) => clampDay(now.getFullYear(), birthdayMonth, d + 1)),
                  content.ui.letters.birthdayDayA11y,
                )}
              </View>
            )}

            {choice === 'date' && (
              <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border, shadowColor: colors.shadow }]}>
                {stepper(
                  content.letters.dayLabel,
                  String(dateDay),
                  () => setDateDay((d) => clampDay(dateYear, dateMonth, d - 1)),
                  () => setDateDay((d) => clampDay(dateYear, dateMonth, d + 1)),
                  content.ui.letters.returnDayA11y,
                )}
                {stepper(
                  content.letters.monthLabel,
                  shortMonthName(dateMonth, locale),
                  () => {
                    setDateMonth((m) => (m + 11) % 12);
                    setDateDay((d) => clampDay(dateYear, (dateMonth + 11) % 12, d));
                  },
                  () => {
                    setDateMonth((m) => (m + 1) % 12);
                    setDateDay((d) => clampDay(dateYear, (dateMonth + 1) % 12, d));
                  },
                  content.ui.letters.returnMonthA11y,
                )}
                {stepper(
                  content.letters.yearLabel,
                  String(dateYear),
                  () => setDateYear((y) => Math.max(now.getFullYear(), y - 1)),
                  () => setDateYear((y) => Math.min(now.getFullYear() + 10, y + 1)),
                  content.ui.letters.returnYearA11y,
                )}
              </View>
            )}

            {composeError && (
              <Text style={[styles.errorText, { color: colors.dangerAccent }]}>{composeError}</Text>
            )}

            <Pressable
              style={[styles.composeButton, { backgroundColor: colors.sage, opacity: saving ? 0.5 : 1 }]}
              onPress={handleSave}
              disabled={saving}
              accessibilityRole="button"
              accessibilityLabel={content.letters.saveButton}
            >
              {saving ? (
                <ActivityIndicator color="#2F3A45" size="small" />
              ) : (
                <Text style={styles.composeButtonText}>{content.letters.saveButton}</Text>
              )}
            </Pressable>
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );

  const renderRead = () => {
    if (!reading) return null;
    return (
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <Pressable
          onPress={() => {
            setReading(null);
            setView('list');
          }}
          style={styles.backButton}
          accessibilityRole="button"
          accessibilityLabel={content.ui.letters.backA11y}
          hitSlop={12}
        >
          <Text style={{ color: colors.oceanAccent }}>← {content.letters.backToLetters}</Text>
        </Pressable>

        <Text style={[styles.readWhen, { color: colors.secondaryText }]}>
          {content.letters.writtenOn(formatLetterDate(reading.createdAt, locale))}
          {'\n'}
          {content.letters.arrivedOn(formatLetterDate(reading.returnAt, locale))}
        </Text>

        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border, shadowColor: colors.shadow }]}>
          <Text style={[styles.letterText, { color: colors.text, fontFamily: LighthouseFonts.quote }]}>
            {reading.text}
          </Text>
        </View>

        {/* The only choice after reading: keep it, or let it go.
            Keeping is the default — it stays readable, nothing
            changes. Letting go deletes it, with a plain confirmation.
            Nothing more is offered: no sharing, no streak, no
            "you did it". */}
        <View style={styles.readActions}>
          <Pressable
            style={[styles.keepButton, { backgroundColor: colors.sage }]}
            onPress={() => {
              setReading(null);
              setView('list');
            }}
            accessibilityRole="button"
            accessibilityLabel={content.letters.keepButton}
          >
            <Text style={styles.composeButtonText}>{content.letters.keepButton}</Text>
          </Pressable>
          <Pressable
            style={[styles.letGoButton, { borderColor: colors.dangerAccent }]}
            onPress={() => handleLetGo(reading)}
            accessibilityRole="button"
            accessibilityLabel={content.letters.letGoButton}
          >
            <Text style={[styles.letGoText, { color: colors.dangerAccent }]}>{content.letters.letGoButton}</Text>
          </Pressable>
        </View>
      </ScrollView>
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {view === 'list' && renderList()}
      {view === 'compose' && renderCompose()}
      {view === 'read' && renderRead()}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    padding: 24,
    paddingTop: 20,
    paddingBottom: 60,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  title: {
    fontSize: 24,
  },
  intro: {
    fontSize: 15,
    lineHeight: 22,
    marginTop: 10,
  },
  privacyNote: {
    fontSize: 13,
    lineHeight: 19,
    fontStyle: 'italic',
    opacity: 0.8,
    marginTop: 8,
  },
  composeButton: {
    padding: 15,
    borderRadius: 14,
    alignItems: 'center',
    marginTop: 20,
  },
  composeButtonText: {
    color: '#2F3A45',
    fontSize: 16,
    fontWeight: '600',
  },
  emptyText: {
    fontSize: 15,
    lineHeight: 22,
    fontStyle: 'italic',
    marginTop: 32,
    textAlign: 'center',
  },
  section: {
    marginTop: 28,
  },
  sectionLabel: {
    fontSize: 12,
    textTransform: 'uppercase',
    letterSpacing: 1.5,
    marginBottom: 12,
    fontWeight: '600',
  },
  letterRow: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: LighthouseRadii.card,
    padding: 16,
    marginBottom: 10,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 1,
    shadowRadius: 8,
    elevation: 1,
  },
  letterRowDate: {
    fontSize: 17,
    fontWeight: '600',
  },
  letterRowSub: {
    fontSize: 13,
    marginTop: 4,
  },
  backButton: {
    marginBottom: 16,
    alignSelf: 'flex-start',
  },
  input: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 15,
    fontSize: 17,
    lineHeight: 25,
    minHeight: 180,
    textAlignVertical: 'top',
    marginTop: 20,
  },
  choiceList: {
    marginTop: 4,
    gap: 8,
  },
  choice: {
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 13,
    paddingHorizontal: 16,
  },
  choiceText: {
    fontSize: 16,
  },
  card: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: LighthouseRadii.card,
    padding: 18,
    marginTop: 16,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 1,
    shadowRadius: 8,
    elevation: 1,
  },
  stepperRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
  },
  stepperLabel: {
    fontSize: 16,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  stepperButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperButtonText: {
    fontSize: 20,
    lineHeight: 22,
  },
  stepperValue: {
    fontSize: 18,
    minWidth: 64,
    textAlign: 'center',
  },
  errorText: {
    fontSize: 14,
    marginTop: 12,
    textAlign: 'center',
  },
  savedTitle: {
    fontSize: 20,
    marginBottom: 8,
  },
  savedNote: {
    fontSize: 15,
    lineHeight: 22,
  },
  readWhen: {
    fontSize: 13,
    lineHeight: 19,
    marginTop: 4,
  },
  letterText: {
    fontSize: 19,
    lineHeight: 28,
  },
  readActions: {
    marginTop: 24,
    gap: 12,
  },
  keepButton: {
    padding: 15,
    borderRadius: 14,
    alignItems: 'center',
  },
  letGoButton: {
    padding: 15,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    backgroundColor: 'transparent',
  },
  letGoText: {
    fontSize: 16,
    fontWeight: '600',
  },
});
