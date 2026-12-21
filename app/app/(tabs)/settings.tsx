import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, Pressable, ActivityIndicator, Alert, ScrollView, Switch } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Link, useRouter } from 'expo-router';
import { CONTENT } from '@/src/constants/Content';
import { LighthousePaper, LighthouseRadii, LighthouseFonts } from '@/src/constants/LighthouseTheme';
import { useColorScheme } from '@/src/components/useColorScheme';
import { supabase } from '@/src/api/supabase';
import {
  loadReminderSettings,
  saveReminderSettings,
  ensureReminderChannel,
  requestReminderPermission,
  scheduleReminder,
  cancelReminderSchedule,
  type ReflectionReminderSettings,
} from '@/src/lib/reflectionReminders';

export default function SettingsScreen() {
  const router = useRouter();
  const colorScheme = useColorScheme();
  const insets = useSafeAreaInsets();
  const colors = LighthousePaper[colorScheme === 'dark' ? 'dark' : 'light'];
  const [tier, setTier] = useState<'free' | 'plus' | 'founding_supporter'>('free');
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState(false);
  const [reminderSettings, setReminderSettings] = useState<ReflectionReminderSettings | null>(null);
  const [remindersBusy, setRemindersBusy] = useState(false);

  useEffect(() => {
    loadReminderSettings().then(setReminderSettings).catch((e) => {
      console.error('Error loading reflection reminder settings:', e);
    });
  }, []);

  useEffect(() => {
    async function fetchTier() {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return;

        const { data, error } = await supabase
          .from('subscriptions')
          .select('tier')
          .eq('user_id', user.id)
          .single();

        if (error && error.code !== 'PGRST116') throw error; // PGRST116 = no rows found
        if (data) setTier((data as { tier: 'free' | 'plus' | 'founding_supporter' }).tier);
      } catch (e) {
        console.error('Error fetching tier:', e);
      } finally {
        setLoading(false);
      }
    }
    fetchTier();
  }, []);

  const handleSupportPress = async () => {
    // Purchase flow is not yet wired to a live App Store/Play Store
    // product (tracked in 12-roadmap.md's Release Gate). This is
    // intentionally honest rather than simulating a fake purchase —
    // per ADR-002, nothing about pricing should ever feel unclear.
    Alert.alert(
      'Support Lighthouse',
      "This is almost ready. We'll let you know the moment it's here."
    );
  };

  const handleDeleteAccount = async () => {
    Alert.alert(
      'Delete Account',
      'Are you absolutely sure? This will permanently delete all your entries and strengths. This action cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete Everything',
          style: 'destructive',
          onPress: async () => {
            setDeleting(true);
            try {
              const { error } = await supabase.rpc('delete_user_account');
              if (error) throw error;

              await supabase.auth.signOut();
              router.replace('/onboarding');
            } catch (e) {
              console.error('Error deleting account:', e);
              Alert.alert('Error', 'Could not delete account. Please try again later.');
            } finally {
              setDeleting(false);
            }
          }
        },
      ]
    );
  };

  // Random reflection reminders (closed-test issue 3, Milestone 1).
  // Permission is only ever requested here, when the user turns the
  // toggle on — never unprompted, never on launch. If declined, the
  // toggle stays off and nothing is scheduled.
  const handleReminderToggle = async (value: boolean) => {
    if (!reminderSettings || remindersBusy) return;
    setRemindersBusy(true);
    try {
      if (value) {
        await ensureReminderChannel();
        const granted = await requestReminderPermission();
        if (!granted) {
          Alert.alert(
            CONTENT.settings.reminders.permissionDeniedTitle,
            CONTENT.settings.reminders.permissionDeniedMessage,
          );
          return;
        }
        const next = { ...reminderSettings, enabled: true };
        await saveReminderSettings(next);
        await scheduleReminder(next);
        setReminderSettings(next);
      } else {
        const next = { ...reminderSettings, enabled: false };
        await cancelReminderSchedule();
        await saveReminderSettings(next);
        setReminderSettings(next);
      }
    } catch (e) {
      console.error('Error changing reflection reminder setting:', e);
      Alert.alert('Error', 'Could not change that setting. Please try again later.');
    } finally {
      setRemindersBusy(false);
    }
  };

  // Hours are picked with steppers (no new picker dependency). The
  // window must stay valid: From 0–22, To 1–23, and To always after
  // From — changing one clamps the other instead of allowing an
  // impossible window. Changing the window re-rolls the random time
  // inside it straight away.
  const handleHourChange = async (which: 'startHour' | 'endHour', delta: number) => {
    if (!reminderSettings || remindersBusy) return;
    const next = { ...reminderSettings };
    if (which === 'startHour') {
      next.startHour = Math.min(22, Math.max(0, next.startHour + delta));
      if (next.endHour <= next.startHour) next.endHour = Math.min(23, next.startHour + 1);
    } else {
      next.endHour = Math.min(23, Math.max(1, next.endHour + delta));
      if (next.startHour >= next.endHour) next.startHour = Math.max(0, next.endHour - 1);
    }
    setRemindersBusy(true);
    try {
      await saveReminderSettings(next);
      if (next.enabled) await scheduleReminder(next);
      setReminderSettings(next);
    } catch (e) {
      console.error('Error changing reflection reminder hours:', e);
      Alert.alert('Error', 'Could not change that setting. Please try again later.');
    } finally {
      setRemindersBusy(false);
    }
  };

  const formatHour = (hour: number) => `${String(hour).padStart(2, '0')}:00`;

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      // Closed-test fix (Aug 2026, Galaxy S10 Plus + S25 Ultra): the
      // "Delete Account & Data" button sat partially behind the bottom
      // nav. The earlier hardcoded paddingBottom (60) was not enough —
      // the tab bar plus the Android gesture/system-nav inset is taller
      // than that on those devices. Use the real bottom inset and clear
      // the tab bar (~56–64px) with room to spare, instead of guessing.
      contentContainerStyle={[styles.contentContainer, { paddingBottom: insets.bottom + 96 }]}
    >
      <View style={styles.section}>
        <Text style={[styles.sectionTitle, { color: colors.secondaryText }]}>Notifications</Text>
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border, shadowColor: colors.shadow }]}>
          <View style={styles.row}>
            <Link href="/privacy" style={[styles.label, { color: colors.oceanAccent }]}>Privacy Policy</Link>
            <Text style={[styles.label, { color: colors.secondaryText }]}>{CONTENT.settings.version}</Text>
          </View>
          <View style={styles.row}>
            <Link href="/terms" style={[styles.label, { color: colors.oceanAccent }]}>Terms of Service</Link>
          </View>
        </View>

        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border, shadowColor: colors.shadow, marginTop: 12 }]}>
          <View style={styles.row}>
            <Text style={[styles.label, { color: colors.text }]}>{CONTENT.settings.reminders.title}</Text>
            <Switch
              value={reminderSettings?.enabled ?? false}
              disabled={reminderSettings === null || remindersBusy}
              onValueChange={handleReminderToggle}
              accessibilityLabel="Reflection reminders"
              accessibilityHint="One quiet prompt a day, at a random time inside hours you choose"
              trackColor={{ false: colors.border, true: colors.sage }}
              thumbColor={colors.background}
              ios_backgroundColor={colors.border}
            />
          </View>
          <Text style={[styles.reminderDescription, { color: colors.secondaryText }]}>
            {CONTENT.settings.reminders.description}
          </Text>
          {reminderSettings?.enabled && (
            <>
              <View style={styles.row}>
                <Text style={[styles.label, { color: colors.secondaryText }]}>{CONTENT.settings.reminders.fromLabel}</Text>
                <View style={styles.stepper}>
                  <Pressable
                    style={[styles.stepperButton, { borderColor: colors.border }]}
                    onPress={() => handleHourChange('startHour', -1)}
                    disabled={remindersBusy}
                    accessibilityRole="button"
                    accessibilityLabel="Earlier start hour"
                    // 36dp visual, 48dp touch target (WCAG / Material
                    // minimum) via hitSlop — same for all four steppers.
                    hitSlop={6}
                  >
                    <Text style={[styles.stepperButtonText, { color: colors.text }]}>−</Text>
                  </Pressable>
                  <Text style={[styles.hourText, { color: colors.text, fontFamily: LighthouseFonts.heading }]}>
                    {formatHour(reminderSettings.startHour)}
                  </Text>
                  <Pressable
                    style={[styles.stepperButton, { borderColor: colors.border }]}
                    onPress={() => handleHourChange('startHour', 1)}
                    disabled={remindersBusy}
                    accessibilityRole="button"
                    accessibilityLabel="Later start hour"
                    hitSlop={6}
                  >
                    <Text style={[styles.stepperButtonText, { color: colors.text }]}>+</Text>
                  </Pressable>
                </View>
              </View>
              <View style={styles.row}>
                <Text style={[styles.label, { color: colors.secondaryText }]}>{CONTENT.settings.reminders.toLabel}</Text>
                <View style={styles.stepper}>
                  <Pressable
                    style={[styles.stepperButton, { borderColor: colors.border }]}
                    onPress={() => handleHourChange('endHour', -1)}
                    disabled={remindersBusy}
                    accessibilityRole="button"
                    accessibilityLabel="Earlier end hour"
                    hitSlop={6}
                  >
                    <Text style={[styles.stepperButtonText, { color: colors.text }]}>−</Text>
                  </Pressable>
                  <Text style={[styles.hourText, { color: colors.text, fontFamily: LighthouseFonts.heading }]}>
                    {formatHour(reminderSettings.endHour)}
                  </Text>
                  <Pressable
                    style={[styles.stepperButton, { borderColor: colors.border }]}
                    onPress={() => handleHourChange('endHour', 1)}
                    disabled={remindersBusy}
                    accessibilityRole="button"
                    accessibilityLabel="Later end hour"
                    hitSlop={6}
                  >
                    <Text style={[styles.stepperButtonText, { color: colors.text }]}>+</Text>
                  </Pressable>
                </View>
              </View>
              <Text style={[styles.reminderNote, { color: colors.secondaryText }]}>
                {CONTENT.settings.reminders.enabledNote}
              </Text>
            </>
          )}
        </View>
      </View>

      <View style={styles.section}>
        <Text style={[styles.sectionTitle, { color: colors.secondaryText }]}>Subscription</Text>

        <View
          style={[styles.tierCard, { backgroundColor: colors.card, borderColor: colors.border, shadowColor: colors.shadow }]}
          accessible
          accessibilityLabel={loading ? 'Current plan: loading' : `Current plan: ${tier}`}
        >
          <Text style={[styles.tierLabel, { color: colors.secondaryText }]}>{CONTENT.settings.subscription.label}</Text>
          <Text style={[styles.tierValue, { color: colors.text, fontFamily: LighthouseFonts.heading }]}>
            {loading ? 'Loading...' : tier.charAt(0).toUpperCase() + tier.slice(1)}
          </Text>
        </View>

        <Pressable
          style={[styles.supportButton, { backgroundColor: colors.sage }]}
          onPress={handleSupportPress}
          accessibilityRole="button"
          accessibilityLabel="Support Lighthouse"
        >
          <Text style={styles.supportButtonText}>{CONTENT.settings.subscription.supportButton}</Text>
        </Pressable>

        <Text style={[styles.supportNote, { color: colors.secondaryText }]}>
          {CONTENT.settings.subscription.supportNote}
        </Text>

        <Text style={[styles.comingSoonNote, { color: colors.secondaryText }]}>
          Lighthouse+ is on its way — deeper reflection tools, built the
          same quiet way as everything here. No rush; we'll let you know.
        </Text>
      </View>

      <View style={[styles.section, { marginTop: 20, marginBottom: 0 }]}>
        <Text style={[styles.sectionTitle, { color: colors.secondaryText }]}>Danger Zone</Text>
        <Pressable
          style={[styles.deleteButton, { borderColor: colors.dangerAccent, opacity: deleting ? 0.5 : 1 }]}
          onPress={handleDeleteAccount}
          disabled={deleting}
          accessibilityRole="button"
          accessibilityLabel="Delete account and all data"
          accessibilityHint="Permanently deletes your account, entries and strengths. This cannot be undone."
        >
          {deleting ? (
            <ActivityIndicator color={colors.dangerAccent} />
          ) : (
            <Text style={[styles.deleteButtonText, { color: colors.dangerAccent }]}>Delete Account & Data</Text>
          )}
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  contentContainer: {
    padding: 20,
    // paddingBottom is set dynamically on the ScrollView (real safe-area
    // inset + clearance above the tab bar) — see the comment there.
  },
  section: {
    marginBottom: 30,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 1.5,
    marginBottom: 12,
  },
  card: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: LighthouseRadii.card,
    padding: 6,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 1,
    shadowRadius: 8,
    elevation: 1,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  label: {
    fontSize: 17,
  },
  reminderDescription: {
    fontSize: 14,
    lineHeight: 20,
    paddingHorizontal: 12,
    paddingBottom: 10,
  },
  reminderNote: {
    fontSize: 13,
    lineHeight: 19,
    fontStyle: 'italic',
    opacity: 0.8,
    paddingHorizontal: 12,
    paddingBottom: 12,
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
  hourText: {
    fontSize: 18,
    minWidth: 64,
    textAlign: 'center',
  },
  tierCard: {
    padding: 22,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: LighthouseRadii.card,
    alignItems: 'center',
    marginBottom: 16,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 1,
    shadowRadius: 8,
    elevation: 1,
  },
  tierLabel: {
    fontSize: 14,
    marginBottom: 6,
  },
  tierValue: {
    fontSize: 24,
  },
  supportButton: {
    padding: 15,
    borderRadius: 14,
    alignItems: 'center',
  },
  supportButtonText: {
    color: '#2F3A45',
    fontSize: 16,
    fontWeight: '600',
  },
  supportNote: {
    marginTop: 12,
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
  },
  comingSoonNote: {
    marginTop: 20,
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 19,
    fontStyle: 'italic',
    opacity: 0.8,
  },
  deleteButton: {
    padding: 15,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    backgroundColor: 'transparent',
  },
  deleteButtonText: {
    fontSize: 16,
    fontWeight: '600',
  },
});
