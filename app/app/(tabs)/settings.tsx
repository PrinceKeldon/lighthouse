import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, Pressable, ActivityIndicator, Alert, ScrollView, Switch, Linking, TextInput } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Link, useRouter } from 'expo-router';
import { useContent, useLocale, setLocale, type SupportedLocale } from '@/src/lib/locale';
import { LighthousePaper, LighthouseRadii, LighthouseFonts } from '@/src/constants/LighthouseTheme';
import { useColorScheme } from '@/src/components/useColorScheme';
import { supabase } from '@/src/api/supabase';
import { clearLocalDataOnDelete } from '@/src/lib/accountDeletion';
import { reportError } from '@/src/lib/errorReporting';
import {
  fetchSubscriptionTier,
  openManageSubscription,
  purchaseProduct,
  restorePurchases,
  SUBSCRIPTION_PRODUCTS,
  type SubscriptionTier,
} from '@/src/lib/subscriptions';
import {
  loadReminderSettings,
  saveReminderSettings,
  ensureReminderChannel,
  requestReminderPermission,
  scheduleReminder,
  cancelReminderSchedule,
  type ReflectionReminderSettings,
} from '@/src/lib/reflectionReminders';
import {
  countOwnEntries,
  exportEntries,
  type ExportFormat,
} from '@/src/lib/exportEntries';
import {
  loadAppLockEnabled,
  saveAppLockEnabled,
  checkDeviceLock,
  authenticate,
} from '@/src/lib/appLock';
// Community (Kamkunji, v1, 22 Dec 2026). The identity lives here:
// pseudonym, country opt-in, public profile, leave. Each is chosen
// separately; nothing is linked to the private entries.
import {
  loadCommunityIdentity,
  saveCommunityIdentity,
  leaveCommunity,
  loadPublicProfile,
  savePublicProfile,
  validatePseudonym,
  validateHandle,
  type CommunityIdentity,
  type CommunityCountry,
  type PublicProfile,
} from '@/src/lib/community';

export default function SettingsScreen() {
  const router = useRouter();
  const colorScheme = useColorScheme();
  const insets = useSafeAreaInsets();
  const colors = LighthousePaper[colorScheme === 'dark' ? 'dark' : 'light'];
  // Localised (S7): all copy follows the active locale. The
  // language picker below writes the choice; every screen
  // re-renders in the new language at once.
  const content = useContent();
  const locale = useLocale();
  const tierLabels = useTierLabels();
  const [tier, setTier] = useState<SubscriptionTier>('free');
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState(false);
  const [storeBusy, setStoreBusy] = useState(false);
  const [reminderSettings, setReminderSettings] = useState<ReflectionReminderSettings | null>(null);
  const [remindersBusy, setRemindersBusy] = useState(false);
  // App lock (S8). null while the stored setting is still loading —
  // the toggle stays disabled until then, so it never shows the
  // wrong state for a beat.
  const [appLockEnabled, setAppLockEnabled] = useState<boolean | null>(null);
  const [appLockBusy, setAppLockBusy] = useState(false);
  const [exportBusy, setExportBusy] = useState(false);
  // How many entries the user has, for the honest empty state below.
  // null means the count itself could not be read — the buttons stay
  // visible and the export attempt reports the real failure, rather
  // than the screen claiming there is nothing to export.
  const [entryCount, setEntryCount] = useState<number | null>(null);
  // Community (Kamkunji, v1). null identity = not joined; the
  // pseudonym field then joins (same save as the Kamkunji tab's join
  // screen). The profile draft is local until saved.
  const [identity, setIdentity] = useState<CommunityIdentity | null>(null);
  const [communityLoaded, setCommunityLoaded] = useState(false);
  const [pseudonymDraft, setPseudonymDraft] = useState('');
  const [communityBusy, setCommunityBusy] = useState(false);
  const [communityMessage, setCommunityMessage] = useState<string | null>(null);
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [profileDraft, setProfileDraft] = useState({ handle: '', displayName: '', bio: '', links: '' });

  useEffect(() => {
    Promise.all([loadCommunityIdentity(), loadPublicProfile()])
      .then(([id, prof]) => {
        setIdentity(id);
        if (id) setPseudonymDraft(id.pseudonym);
        setProfile(prof);
        if (prof) {
          setProfileDraft({
            handle: prof.handle,
            displayName: prof.displayName,
            bio: prof.bio,
            links: prof.links.join('\n'),
          });
        }
      })
      .catch(() => {})
      .finally(() => setCommunityLoaded(true));
  }, []);

  useEffect(() => {
    loadReminderSettings().then(setReminderSettings).catch((e) => {
      console.error('Error loading reflection reminder settings:', e);
    });
  }, []);

  useEffect(() => {
    loadAppLockEnabled().then(setAppLockEnabled).catch(() => setAppLockEnabled(false));
  }, []);

  useEffect(() => {
    fetchSubscriptionTier()
      .then(setTier)
      .catch((e) => {
        reportError(e, 'fetch-tier');
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    countOwnEntries().then(setEntryCount).catch(() => {
      // Null stays null: the buttons stay visible, see above.
    });
  }, []);

  // Export as a trust signal (S6). Free, one tap per format, no tier
  // check — the point is the user can leave with their words. On
  // success nothing is shown: no celebration, no badge. One tap,
  // share sheet, done.
  const handleExportPress = async (format: ExportFormat) => {
    if (exportBusy) return;
    setExportBusy(true);
    try {
      const result = await exportEntries(format);
      if (result.ok) {
        // Keep the empty state truthful if this was the last export
        // before a deletion elsewhere — re-reading is cheap.
        countOwnEntries().then(setEntryCount).catch(() => {});
      } else if (result.reason === 'no-entries') {
        Alert.alert(
          content.settings.export.emptyTitle,
          content.settings.export.emptyMessage,
        );
      } else {
        Alert.alert(
          content.settings.export.unavailableTitle,
          content.settings.export.unavailableMessage,
        );
      }
    } catch (e) {
      reportError(e, 'export-entries');
      Alert.alert(
        content.settings.export.errorTitle,
        content.settings.export.errorMessage,
      );
    } finally {
      setExportBusy(false);
    }
  };

  const handleSupportPress = async () => {
    // The purchase flow goes through the subscription service
    // (src/lib/subscriptions.ts). No store is registered yet, so this
    // honestly answers "not available yet" — never a fake checkout,
    // never a price shown as if it could be charged. The day a store
    // is registered, this same button starts the real purchase of the
    // yearly plan; the monthly plan and Founding Supporter are offered
    // alongside it in the store sheet, not chosen for the user here.
    if (storeBusy) return;
    setStoreBusy(true);
    try {
      const yearly = SUBSCRIPTION_PRODUCTS.find((p) => p.id === 'lighthouse_plus_yearly')!;
      const result = await purchaseProduct(yearly.id);
      if (!result.ok && result.code === 'STORE_NOT_CONFIGURED') {
        Alert.alert(
          content.settings.subscription.notAvailableTitle,
          content.settings.subscription.notAvailableMessage,
        );
      } else if (!result.ok && result.code === 'USER_CANCELLED') {
        // The user changed their mind in the store sheet. That is a
        // complete, respectable outcome — say nothing.
      } else if (!result.ok) {
        Alert.alert(content.ui.common.errorTitle, content.ui.common.storeError);
      } else {
        setTier(await fetchSubscriptionTier());
      }
    } catch (e) {
      reportError(e, 'purchase');
      Alert.alert(content.ui.common.errorTitle, content.ui.common.storeError);
    } finally {
      setStoreBusy(false);
    }
  };

  const handleRestorePress = async () => {
    // Restore-purchase path (Release Gate): asks the store to re-issue
    // entitlements, then re-reads the tier from the server — the tier
    // row is the source of truth, not the store's answer.
    if (storeBusy) return;
    setStoreBusy(true);
    try {
      const result = await restorePurchases();
      if (!result.ok && result.code === 'STORE_NOT_CONFIGURED') {
        Alert.alert(
          content.settings.subscription.notAvailableTitle,
          content.settings.subscription.notAvailableMessage,
        );
      } else if (!result.ok && result.code === 'USER_CANCELLED') {
        // The user changed their mind. A complete, respectable
        // outcome — say nothing.
      } else if (!result.ok && result.code === 'NOTHING_TO_RESTORE') {
        Alert.alert(
          content.settings.subscription.restoreNothingTitle,
          content.settings.subscription.restoreNothingMessage,
        );
      } else if (!result.ok) {
        Alert.alert(content.ui.common.errorTitle, content.ui.common.purchasesError);
      } else {
        setTier(result.tier);
        Alert.alert(
          content.settings.subscription.restoreFoundTitle,
          content.settings.subscription.restoreFoundMessage + result.tier + '.',
        );
      }
    } catch (e) {
      reportError(e, 'restore-purchases');
      Alert.alert(content.ui.common.errorTitle, content.ui.common.purchasesError);
    } finally {
      setStoreBusy(false);
    }
  };

  const handleManagePress = async () => {
    // The cancel path lives in the Play Store, one tap away — no
    // in-app cancel maze. Works even before any purchase exists: the
    // store page simply shows the user's subscriptions.
    const opened = await openManageSubscription();
    if (!opened) {
      Alert.alert(content.ui.common.errorTitle, content.settings.subscription.manageUnavailableMessage);
    }
  };

  const handleDeleteAccount = async () => {
    Alert.alert(
      content.ui.settings.deleteTitle,
      content.ui.settings.deleteMessage,
      [
        { text: content.ui.common.cancel, style: 'cancel' },
        {
          text: content.ui.settings.deleteConfirm,
          style: 'destructive',
          onPress: async () => {
            setDeleting(true);
            try {
              const { error } = await supabase.rpc('delete_user_account');
              if (error) throw error;

              // Server-side deletion succeeded (the RPC deletes the
              // auth.users row; the cascades wipe strengths, entries
              // and subscriptions). Now clear the device-local traces
              // the server cannot reach — scheduled reminders, the
              // widget payload holding the last Remember entry, local
              // counters — so nothing outlives the account. This runs
              // only after the RPC succeeds: a failed deletion must
              // never orphan the user from their own data.
              // See src/lib/accountDeletion.ts.
              await clearLocalDataOnDelete();

              await supabase.auth.signOut();
              router.replace('/onboarding');
            } catch (e) {
              reportError(e, 'delete-account');
              Alert.alert(content.ui.common.errorTitle, content.ui.common.deleteError);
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
            content.settings.reminders.permissionDeniedTitle,
            content.settings.reminders.permissionDeniedMessage,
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
      Alert.alert(content.ui.common.errorTitle, content.ui.common.settingError);
    } finally {
      setRemindersBusy(false);
    }
  };

  // App lock (S8, 21 Dec 2026). FREE — the phone's own lock, never
  // a PIN of the app's own. Turning it on is a small ceremony, on
  // purpose:
  // - First, check the phone actually has a lock. If it doesn't,
  //   say so plainly and offer to open the phone settings — never
  //   pretend the app is locked when it isn't. The toggle stays off.
  // - Then ask for the lock once, before switching on. A lock the
  //   user cannot pass is worse than no lock at all; a cancelled or
  //   failed attempt simply leaves it off, with no fuss.
  // Turning it off needs no challenge: if the app is open, the user
  // already passed the lock (or never had it on). The gate itself
  // re-reads the setting whenever the app returns from background
  // (see app/_layout.tsx), so the change takes effect from the next
  // time the app is left and reopened.
  const handleAppLockToggle = async (value: boolean) => {
    if (appLockBusy || appLockEnabled === null) return;
    setAppLockBusy(true);
    try {
      if (value) {
        const hasLock = await checkDeviceLock();
        if (hasLock === null) {
          Alert.alert(
            content.settings.appLock.checkFailedTitle,
            content.settings.appLock.checkFailedMessage,
          );
          return;
        }
        if (!hasLock) {
          Alert.alert(
            content.settings.appLock.noLockTitle,
            content.settings.appLock.noLockMessage,
            [
              { text: content.settings.appLock.notNowButton, style: 'cancel' },
              {
                text: content.settings.appLock.openSettingsButton,
                onPress: () => {
                  Linking.openSettings().catch(() => {});
                },
              },
            ],
          );
          return;
        }
        const ok = await authenticate();
        if (!ok) return;
        await saveAppLockEnabled(true);
        setAppLockEnabled(true);
      } else {
        await saveAppLockEnabled(false);
        setAppLockEnabled(false);
      }
    } catch (e) {
      console.error('Error changing app lock setting:', e);
      Alert.alert(content.ui.common.errorTitle, content.ui.common.settingError);
    } finally {
      setAppLockBusy(false);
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
      Alert.alert(content.ui.common.errorTitle, content.ui.common.settingError);
    } finally {
      setRemindersBusy(false);
    }
  };

  // Community (Kamkunji, v1). The pseudonym is the only thing the
  // gathering ever sees; the country is a separate opt-in; the public
  // profile is a third, separate opt-in. Saving the pseudonym when
  // there is no identity yet IS joining — the same save the Kamkunji
  // tab's join screen uses.
  const handleSavePseudonym = async () => {
    if (communityBusy) return;
    const problem = validatePseudonym(pseudonymDraft);
    if (problem) {
      const errors = content.ui.kamkunji.joinError as Record<string, string>;
      Alert.alert(content.ui.common.errorTitle, errors[problem] ?? content.ui.kamkunji.joinError.generic);
      return;
    }
    setCommunityBusy(true);
    try {
      const saved = await saveCommunityIdentity(pseudonymDraft, identity?.country ?? null, identity);
      setIdentity(saved);
      setCommunityMessage(content.settings.community.savedMessage + saved.pseudonym + '.');
    } catch (e) {
      reportError(e, 'save-pseudonym');
      Alert.alert(content.ui.common.errorTitle, content.ui.common.settingError);
    } finally {
      setCommunityBusy(false);
    }
  };

  const handleCountryPick = async (country: CommunityCountry | null) => {
    if (communityBusy || !identity) return;
    setCommunityBusy(true);
    try {
      const saved = await saveCommunityIdentity(identity.pseudonym, country, identity);
      setIdentity(saved);
      setCommunityMessage(null);
    } catch (e) {
      reportError(e, 'save-community-country');
      Alert.alert(content.ui.common.errorTitle, content.ui.common.settingError);
    } finally {
      setCommunityBusy(false);
    }
  };

  const handleProfileToggle = async (enabled: boolean) => {
    if (communityBusy || !identity) return;
    if (enabled) {
      const problem = validateHandle(profileDraft.handle);
      if (problem) {
        Alert.alert(content.ui.common.errorTitle, content.settings.community.handleHint);
        return;
      }
    }
    setCommunityBusy(true);
    try {
      const next: PublicProfile = {
        enabled,
        handle: profileDraft.handle.trim().toLowerCase(),
        displayName: profileDraft.displayName.trim(),
        bio: profileDraft.bio.trim(),
        links: profileDraft.links.split('\n').map((l) => l.trim()).filter(Boolean),
        revokedAt: enabled ? null : new Date().toISOString(),
      };
      await savePublicProfile(next);
      setProfile(next);
      setCommunityMessage(enabled ? null : content.settings.community.revokedMessage);
    } catch (e) {
      reportError(e, 'save-public-profile');
      Alert.alert(content.ui.common.errorTitle, content.ui.common.settingError);
    } finally {
      setCommunityBusy(false);
    }
  };

  const handleLeaveCommunity = async () => {
    Alert.alert(
      content.settings.community.leaveTitle,
      content.settings.community.leaveMessage,
      [
        { text: content.ui.common.cancel, style: 'cancel' },
        {
          text: content.settings.community.leaveConfirm,
          style: 'destructive',
          onPress: async () => {
            setCommunityBusy(true);
            try {
              await leaveCommunity();
              setIdentity(null);
              setProfile(null);
              setPseudonymDraft('');
              setProfileDraft({ handle: '', displayName: '', bio: '', links: '' });
              setCommunityMessage(content.settings.community.leftMessage);
            } catch (e) {
              reportError(e, 'leave-community');
              Alert.alert(content.ui.common.errorTitle, content.ui.common.settingError);
            } finally {
              setCommunityBusy(false);
            }
          },
        },
      ],
    );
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
        <Text style={[styles.sectionTitle, { color: colors.secondaryText }]}>{content.ui.settings.notificationsTitle}</Text>
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border, shadowColor: colors.shadow }]}>
          <View style={styles.row}>
            <Link href="/privacy" style={[styles.label, { color: colors.oceanAccent }]}>{content.ui.settings.privacyLink}</Link>
            <Text style={[styles.label, { color: colors.secondaryText }]}>{content.settings.version}</Text>
          </View>
          <View style={styles.row}>
            <Link href="/terms" style={[styles.label, { color: colors.oceanAccent }]}>{content.ui.settings.termsLink}</Link>
          </View>
        </View>

        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border, shadowColor: colors.shadow, marginTop: 12 }]}>
          <View style={styles.row}>
            <Text style={[styles.label, { color: colors.text }]}>{content.settings.reminders.title}</Text>
            <Switch
              value={reminderSettings?.enabled ?? false}
              disabled={reminderSettings === null || remindersBusy}
              onValueChange={handleReminderToggle}
              accessibilityLabel={content.ui.settings.remindersA11y}
              accessibilityHint={content.ui.settings.remindersHint}
              trackColor={{ false: colors.border, true: colors.sage }}
              thumbColor={colors.background}
              ios_backgroundColor={colors.border}
            />
          </View>
          <Text style={[styles.reminderDescription, { color: colors.secondaryText }]}>
            {content.settings.reminders.description}
          </Text>
          {reminderSettings?.enabled && (
            <>
              <View style={styles.row}>
                <Text style={[styles.label, { color: colors.secondaryText }]}>{content.settings.reminders.fromLabel}</Text>
                <View style={styles.stepper}>
                  <Pressable
                    style={[styles.stepperButton, { borderColor: colors.border }]}
                    onPress={() => handleHourChange('startHour', -1)}
                    disabled={remindersBusy}
                    accessibilityRole="button"
                    accessibilityLabel={content.ui.settings.earlierStartA11y}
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
                    accessibilityLabel={content.ui.settings.laterStartA11y}
                    hitSlop={6}
                  >
                    <Text style={[styles.stepperButtonText, { color: colors.text }]}>+</Text>
                  </Pressable>
                </View>
              </View>
              <View style={styles.row}>
                <Text style={[styles.label, { color: colors.secondaryText }]}>{content.settings.reminders.toLabel}</Text>
                <View style={styles.stepper}>
                  <Pressable
                    style={[styles.stepperButton, { borderColor: colors.border }]}
                    onPress={() => handleHourChange('endHour', -1)}
                    disabled={remindersBusy}
                    accessibilityRole="button"
                    accessibilityLabel={content.ui.settings.earlierEndA11y}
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
                    accessibilityLabel={content.ui.settings.laterEndA11y}
                    hitSlop={6}
                  >
                    <Text style={[styles.stepperButtonText, { color: colors.text }]}>+</Text>
                  </Pressable>
                </View>
              </View>
              <Text style={[styles.reminderNote, { color: colors.secondaryText }]}>
                {content.settings.reminders.enabledNote}
              </Text>
            </>
          )}
        </View>
      </View>

      <View style={styles.section}>
        <Text style={[styles.sectionTitle, { color: colors.secondaryText }]}>{content.ui.settings.privacyTitle}</Text>
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border, shadowColor: colors.shadow }]}>
          <View style={styles.row}>
            <Text style={[styles.label, { color: colors.text }]}>{content.settings.appLock.title}</Text>
            <Switch
              value={appLockEnabled ?? false}
              disabled={appLockEnabled === null || appLockBusy}
              onValueChange={handleAppLockToggle}
              accessibilityLabel={content.ui.settings.appLockA11y}
              accessibilityHint={content.ui.settings.appLockHint}
              trackColor={{ false: colors.border, true: colors.sage }}
              thumbColor={colors.background}
              ios_backgroundColor={colors.border}
            />
          </View>
          <Text style={[styles.reminderDescription, { color: colors.secondaryText }]}>
            {content.settings.appLock.description}
          </Text>
          <Text style={[styles.reminderNote, { color: colors.secondaryText }]}>
            {content.settings.appLock.honestyNote}
          </Text>
        </View>
      </View>

      {/* Language (S7): Deutsch / English. The choice is stored
          locally and every screen re-renders at once; the device
          locale is only the default for a fresh install. The option
          labels stay in their own language. */}
      <View style={styles.section}>
        <Text style={[styles.sectionTitle, { color: colors.secondaryText }]}>{content.settings.language.title}</Text>
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border, shadowColor: colors.shadow }]}>
          {(['de', 'en'] as SupportedLocale[]).map((option) => {
            const selected = option === locale;
            return (
              <Pressable
                key={option}
                style={styles.row}
                onPress={() => {
                  void setLocale(option);
                }}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                accessibilityLabel={option === 'de' ? content.settings.language.german : content.settings.language.english}
              >
                <Text style={[styles.label, { color: selected ? colors.text : colors.secondaryText, fontWeight: selected ? '600' : '400' }]}>
                  {option === 'de' ? content.settings.language.german : content.settings.language.english}
                </Text>
                {selected && <Text style={[styles.label, { color: colors.oceanAccent }]}>✓</Text>}
              </Pressable>
            );
          })}
          <Text style={[styles.reminderDescription, { color: colors.secondaryText }]}>
            {content.settings.language.note}
          </Text>
        </View>
      </View>

      {/* Community (Kamkunji, v1). Pseudonym, country opt-in and
          public profile — three separate choices, each off by
          default, none linked to the private entries. */}
      <View style={styles.section}>
        <Text style={[styles.sectionTitle, { color: colors.secondaryText }]}>{content.settings.community.title}</Text>
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border, shadowColor: colors.shadow }]}>
          <Text style={[styles.reminderDescription, { color: colors.secondaryText }]}>
            {content.settings.community.description}
          </Text>
          <Text style={[styles.label, { color: colors.text, paddingHorizontal: 12, paddingBottom: 6 }]}>
            {content.settings.community.pseudonymLabel}
          </Text>
          <TextInput
            style={[styles.communityInput, { color: colors.text, borderColor: colors.border, backgroundColor: colors.background }]}
            placeholder={content.settings.community.pseudonymPlaceholder}
            placeholderTextColor={colors.secondaryText}
            value={pseudonymDraft}
            onChangeText={(value) => {
              setPseudonymDraft(value);
              setCommunityMessage(null);
            }}
            autoCapitalize="words"
            maxLength={24}
            editable={communityLoaded && !communityBusy}
          />
          <Text style={[styles.reminderNote, { color: colors.secondaryText }]}>
            {content.settings.community.pseudonymHint}
          </Text>
          <Pressable
            style={[styles.secondaryButton, { borderColor: colors.border, opacity: communityBusy ? 0.5 : 1, marginTop: 4, marginHorizontal: 12, marginBottom: 12 }]}
            onPress={handleSavePseudonym}
            disabled={communityBusy || !communityLoaded}
            accessibilityRole="button"
          >
            <Text style={[styles.secondaryButtonText, { color: colors.oceanAccent }]}>
              {content.settings.community.saveButton}
            </Text>
          </Pressable>
          {communityMessage ? (
            <Text style={[styles.reminderDescription, { color: colors.text }]}>
              {communityMessage}
            </Text>
          ) : null}

          {identity ? (
            <>
              <Text style={[styles.label, { color: colors.text, paddingHorizontal: 12, paddingBottom: 6, paddingTop: 8 }]}>
                {content.settings.community.countryTitle}
              </Text>
              {(
                [
                  { value: null as CommunityCountry | null, label: content.settings.community.countryNone },
                  { value: 'DE' as CommunityCountry, label: content.settings.community.countryGermany },
                  { value: 'KE' as CommunityCountry, label: content.settings.community.countryKenya },
                ]
              ).map((option) => {
                const selected = identity.country === option.value;
                return (
                  <Pressable
                    key={option.label}
                    style={styles.row}
                    onPress={() => handleCountryPick(option.value)}
                    disabled={communityBusy}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                  >
                    <Text style={[styles.label, { color: selected ? colors.text : colors.secondaryText, fontWeight: selected ? '600' : '400' }]}>
                      {option.label}
                    </Text>
                    {selected && <Text style={[styles.label, { color: colors.oceanAccent }]}>✓</Text>}
                  </Pressable>
                );
              })}
              <Text style={[styles.reminderNote, { color: colors.secondaryText }]}>
                {content.settings.community.countryHint}
              </Text>

              <Text style={[styles.label, { color: colors.text, paddingHorizontal: 12, paddingBottom: 6, paddingTop: 8 }]}>
                {content.settings.community.profileTitle}
              </Text>
              <Text style={[styles.reminderDescription, { color: colors.secondaryText }]}>
                {content.settings.community.profileHint}
              </Text>
              <Text style={[styles.reminderNote, { color: colors.secondaryText }]}>
                {content.settings.community.profileComingNote}
              </Text>
              <View style={styles.row}>
                <Text style={[styles.label, { color: colors.text }]}>{content.settings.community.enableProfileLabel}</Text>
                <Switch
                  value={profile?.enabled ?? false}
                  disabled={communityBusy}
                  onValueChange={handleProfileToggle}
                  trackColor={{ false: colors.border, true: colors.sage }}
                  thumbColor={colors.background}
                  ios_backgroundColor={colors.border}
                />
              </View>
              {profile?.enabled ? (
                <>
                  <TextInput
                    style={[styles.communityInput, { color: colors.text, borderColor: colors.border, backgroundColor: colors.background }]}
                    placeholder={content.settings.community.handleLabel}
                    placeholderTextColor={colors.secondaryText}
                    value={profileDraft.handle}
                    onChangeText={(value) => setProfileDraft((d) => ({ ...d, handle: value }))}
                    autoCapitalize="none"
                    maxLength={24}
                  />
                  <TextInput
                    style={[styles.communityInput, { color: colors.text, borderColor: colors.border, backgroundColor: colors.background }]}
                    placeholder={content.settings.community.displayNameLabel}
                    placeholderTextColor={colors.secondaryText}
                    value={profileDraft.displayName}
                    onChangeText={(value) => setProfileDraft((d) => ({ ...d, displayName: value }))}
                  />
                  <TextInput
                    style={[styles.communityInput, { color: colors.text, borderColor: colors.border, backgroundColor: colors.background }]}
                    placeholder={content.settings.community.bioLabel}
                    placeholderTextColor={colors.secondaryText}
                    value={profileDraft.bio}
                    onChangeText={(value) => setProfileDraft((d) => ({ ...d, bio: value }))}
                    multiline
                  />
                  <TextInput
                    style={[styles.communityInput, { color: colors.text, borderColor: colors.border, backgroundColor: colors.background }]}
                    placeholder={content.settings.community.linksLabel}
                    placeholderTextColor={colors.secondaryText}
                    value={profileDraft.links}
                    onChangeText={(value) => setProfileDraft((d) => ({ ...d, links: value }))}
                    multiline
                    autoCapitalize="none"
                  />
                  <Pressable
                    style={[styles.secondaryButton, { borderColor: colors.border, opacity: communityBusy ? 0.5 : 1, marginHorizontal: 12, marginBottom: 12 }]}
                    onPress={() => handleProfileToggle(true)}
                    disabled={communityBusy}
                    accessibilityRole="button"
                  >
                    <Text style={[styles.secondaryButtonText, { color: colors.oceanAccent }]}>
                      {content.settings.community.saveButton}
                    </Text>
                  </Pressable>
                </>
              ) : null}

              <Pressable
                style={[styles.secondaryButton, { borderColor: colors.dangerAccent, marginHorizontal: 12, marginBottom: 12, opacity: communityBusy ? 0.5 : 1 }]}
                onPress={handleLeaveCommunity}
                disabled={communityBusy}
                accessibilityRole="button"
              >
                <Text style={[styles.secondaryButtonText, { color: colors.dangerAccent }]}>
                  {content.settings.community.leaveButton}
                </Text>
              </Pressable>
            </>
          ) : null}
        </View>
      </View>

      <View style={styles.section}>
        <Text style={[styles.sectionTitle, { color: colors.secondaryText }]}>{content.ui.settings.subscriptionTitle}</Text>

        <View
          style={[styles.tierCard, { backgroundColor: colors.card, borderColor: colors.border, shadowColor: colors.shadow }]}
          accessible
          accessibilityLabel={loading ? content.ui.settings.currentPlanLoading : content.ui.settings.currentPlan(tierLabels[tier])}
        >
          <Text style={[styles.tierLabel, { color: colors.secondaryText }]}>{content.settings.subscription.label}</Text>
          <Text style={[styles.tierValue, { color: colors.text, fontFamily: LighthouseFonts.heading }]}>
            {loading ? content.ui.common.loading : tierLabels[tier]}
          </Text>
        </View>

        <Pressable
          style={[styles.supportButton, { backgroundColor: colors.sage, opacity: storeBusy ? 0.5 : 1 }]}
          onPress={handleSupportPress}
          disabled={storeBusy}
          accessibilityRole="button"
          accessibilityLabel={content.ui.settings.supportA11y}
        >
          <Text style={styles.supportButtonText}>{content.settings.subscription.supportButton}</Text>
        </Pressable>

        <Text style={[styles.supportNote, { color: colors.secondaryText }]}>
          {content.settings.subscription.supportNote}
        </Text>

        <Pressable
          style={[styles.secondaryButton, { borderColor: colors.border }]}
          onPress={handleRestorePress}
          disabled={storeBusy}
          accessibilityRole="button"
          accessibilityLabel={content.ui.settings.restoreA11y}
        >
          <Text style={[styles.secondaryButtonText, { color: colors.oceanAccent }]}>
            {content.settings.subscription.restoreButton}
          </Text>
        </Pressable>

        <Pressable
          style={[styles.secondaryButton, { borderColor: colors.border }]}
          onPress={handleManagePress}
          accessibilityRole="button"
          accessibilityLabel={content.ui.settings.manageA11y}
        >
          <Text style={[styles.secondaryButtonText, { color: colors.oceanAccent }]}>
            {content.settings.subscription.manageButton}
          </Text>
        </Pressable>

        <Text style={[styles.supportNote, { color: colors.secondaryText }]}>
          {content.settings.subscription.cancelNote}
        </Text>

        <Text style={[styles.comingSoonNote, { color: colors.secondaryText }]}>
          {content.ui.settings.comingSoonNote}
        </Text>
      </View>

      <View style={styles.section}>
        <Text style={[styles.sectionTitle, { color: colors.secondaryText }]}>{content.settings.export.title}</Text>
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border, shadowColor: colors.shadow }]}>
          <Text style={[styles.exportDescription, { color: colors.secondaryText }]}>
            {content.settings.export.description}
          </Text>
          {entryCount === 0 ? (
            <Text style={[styles.exportDescription, { color: colors.secondaryText }]}>
              {content.settings.export.emptyNote}
            </Text>
          ) : (
            <>
              <Pressable
                style={[styles.secondaryButton, { borderColor: colors.border, opacity: exportBusy ? 0.5 : 1 }]}
                onPress={() => handleExportPress('text')}
                disabled={exportBusy}
                accessibilityRole="button"
                accessibilityLabel={content.ui.settings.exportTextA11y}
                accessibilityHint={content.ui.settings.exportTextHint}
              >
                <Text style={[styles.secondaryButtonText, { color: colors.oceanAccent }]}>
                  {content.settings.export.textButton}
                </Text>
              </Pressable>
              <Pressable
                style={[styles.secondaryButton, { borderColor: colors.border, opacity: exportBusy ? 0.5 : 1 }]}
                onPress={() => handleExportPress('markdown')}
                disabled={exportBusy}
                accessibilityRole="button"
                accessibilityLabel={content.ui.settings.exportMdA11y}
                accessibilityHint={content.ui.settings.exportMdHint}
              >
                <Text style={[styles.secondaryButtonText, { color: colors.oceanAccent }]}>
                  {content.settings.export.markdownButton}
                </Text>
              </Pressable>
              <Pressable
                style={[styles.secondaryButton, { borderColor: colors.border, opacity: exportBusy ? 0.5 : 1, marginBottom: 6 }]}
                onPress={() => handleExportPress('pdf')}
                disabled={exportBusy}
                accessibilityRole="button"
                accessibilityLabel={content.ui.settings.exportPdfA11y}
                accessibilityHint={content.ui.settings.exportPdfHint}
              >
                <Text style={[styles.secondaryButtonText, { color: colors.oceanAccent }]}>
                  {content.settings.export.pdfButton}
                </Text>
              </Pressable>
            </>
          )}
        </View>
      </View>

      <View style={[styles.section, { marginTop: 20, marginBottom: 0 }]}>
        <Text style={[styles.sectionTitle, { color: colors.secondaryText }]}>{content.ui.settings.dangerTitle}</Text>
        <Pressable
          style={[styles.deleteButton, { borderColor: colors.dangerAccent, opacity: deleting ? 0.5 : 1 }]}
          onPress={handleDeleteAccount}
          disabled={deleting}
          accessibilityRole="button"
          accessibilityLabel={content.ui.settings.deleteA11y}
          accessibilityHint={content.ui.settings.deleteHint}
        >
          {deleting ? (
            <ActivityIndicator color={colors.dangerAccent} />
          ) : (
            <Text style={[styles.deleteButtonText, { color: colors.dangerAccent }]}>{content.ui.settings.deleteButton}</Text>
          )}
        </Pressable>
      </View>
    </ScrollView>
  );
}

// Localised tier names (S7). These read from `content` at render
// time, so they follow the active locale — but TIER_LABELS is a
// module-level constant, so it cannot. It is built inside the
// component instead (see tierLabels below).
function useTierLabels(): Record<SubscriptionTier, string> {
  const content = useContent();
  return {
    free: content.settings.subscription.tierFree,
    plus: content.settings.subscription.tierPlus,
    founding_supporter: content.settings.subscription.tierFounding,
  };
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
  communityInput: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    padding: 12,
    fontSize: 16,
    marginHorizontal: 12,
    marginBottom: 6,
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
  exportDescription: {
    fontSize: 14,
    lineHeight: 20,
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 10,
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
  secondaryButton: {
    padding: 15,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    marginTop: 12,
  },
  secondaryButtonText: {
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
