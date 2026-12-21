// Random reflection reminders — closed-test issue 3 (Milestone 1).
//
// Charter (docs/00-charter.md): "Quiet, not loud." One opt-in, user-
// controlled prompt, at most once a day, at a random time inside hours
// the user chooses. No streaks, no counts, no urgency, no "you missed a
// day" — a gentle tap on the shoulder, not a retention machine.
//
// Privacy (ADR-004): everything here is local. Local notifications only —
// no push tokens, no server, nothing leaves the device. The app never
// asks for notification permission unprompted; the only prompt is the
// user turning the toggle on in Settings.
//
// The sleep/wake half of the original request is deliberately NOT built:
// Android has no public "screen unlocked, show my activity" API for a
// regular app, and abusing lock-screen overlays would get the app
// flagged. What the user gets instead is a notification they see when
// they next pick the phone up. Say that plainly to testers; don't
// promise a wake prompt.
//
// Scheduling model: one DAILY repeating trigger at a random time inside
// the window. The time is re-rolled once a day — on app launch (and
// whenever the user changes the toggle or the hours) — so the prompt
// stays genuinely unpredictable. If the user doesn't open the app for
// days, the last-rolled time keeps repeating; still at most one a day,
// still inside the window.
//
// Android notes:
// - Channel is LOW importance with no sound (quiet by construction).
//   Channel settings only apply when the channel is first created; if
//   the user later changes them in system settings, re-setting here
//   won't override their choice. That's correct — their choice wins.
// - No exact-alarm permission is needed: the DAILY trigger is inexact,
//   which is fine for a "sometime inside these hours" prompt.
// - Samsung's aggressive battery optimisation can delay or drop
//   scheduled notifications. If a tester reports missing prompts, the
//   first thing to check is Settings → Battery → Lighthouse →
//   "Unrestricted" (or the battery-optimisation exemption). This is a
//   device setting, not something the app can fix in code.

import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import * as SecureStore from 'expo-secure-store';
import { getContent, getLocale, resolveLighthouseEntry } from '@/src/lib/locale';
import { CONTENT } from '@/src/constants/Content';

export const REMINDER_CHANNEL_ID = 'reflection-reminders';

export type ReflectionReminderSettings = {
  enabled: boolean;
  /** Window start, 0–23 (inclusive). */
  startHour: number;
  /** Window end, 1–23 (exclusive). Must be greater than startHour. */
  endHour: number;
};

export const DEFAULT_REMINDER_SETTINGS: ReflectionReminderSettings = {
  enabled: false,
  startHour: 8,
  endHour: 20,
};

const SETTINGS_KEY = 'reflection_reminder_settings';
// Local date (YYYY-MM-DD) the current schedule was rolled on. Re-roll
// whenever this is not today, so the time is fresh each day.
const ROLLED_ON_KEY = 'reflection_reminder_rolled_on';
// Identifier of the scheduled notification, so a refresh can tell
// whether the OS still has it (e.g. the user cleared it, or the OS
// dropped it) and re-schedule instead of silently going quiet.
const SCHEDULED_ID_KEY = 'reflection_reminder_identifier';

export function isValidWindow(settings: ReflectionReminderSettings): boolean {
  return (
    Number.isInteger(settings.startHour) &&
    Number.isInteger(settings.endHour) &&
    settings.startHour >= 0 &&
    settings.startHour <= 22 &&
    settings.endHour >= 1 &&
    settings.endHour <= 23 &&
    settings.endHour > settings.startHour
  );
}

export async function loadReminderSettings(): Promise<ReflectionReminderSettings> {
  try {
    const raw = await SecureStore.getItemAsync(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_REMINDER_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<ReflectionReminderSettings>;
    const merged = { ...DEFAULT_REMINDER_SETTINGS, ...parsed };
    return isValidWindow(merged) ? merged : { ...DEFAULT_REMINDER_SETTINGS, enabled: false };
  } catch (e) {
    console.error('Error loading reflection reminder settings:', e);
    return { ...DEFAULT_REMINDER_SETTINGS };
  }
}

export async function saveReminderSettings(
  settings: ReflectionReminderSettings,
): Promise<void> {
  await SecureStore.setItemAsync(SETTINGS_KEY, JSON.stringify(settings));
}

function localDateString(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** The reminder line for a given day — rotates through the existing
 *  CONTENT.lighthouses[].reminder lines by day, so no new copy is needed
 *  and no server is involved. Same 2026-01-01 epoch as Today's
 *  "Lighthouse of the day", minus the install seed, so the line is the
 *  same for everyone on the same day. Localised (S7): the line is
 *  resolved for the active locale at schedule time, so a German
 *  device gets the German line in the notification. */
export function reminderBodyForDate(date: Date): string {
  const lighthouses = CONTENT.lighthouses;
  const epoch = new Date('2026-01-01T00:00:00Z');
  const dayIndex = Math.floor((date.getTime() - epoch.getTime()) / (1000 * 60 * 60 * 24));
  const index = ((dayIndex % lighthouses.length) + lighthouses.length) % lighthouses.length;
  return resolveLighthouseEntry(lighthouses[index], getLocale()).reminder;
}

/** Create the Android channel (no-op on iOS). Must run before the
 *  permission prompt on Android 13+, or the prompt never appears.
 *  The channel name is the one the user sees in system settings;
 *  it follows the active locale (S7). Note the Android caveat that
 *  channel settings only apply when the channel is first created —
 *  a user who installed in English keeps the English channel name
 *  in system settings until the channel is recreated; the
 *  notification itself is always in the current language. */
export async function ensureReminderChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  const content = getContent();
  await Notifications.setNotificationChannelAsync(REMINDER_CHANNEL_ID, {
    name: content.settings.reminders.title,
    description: content.settings.reminders.description,
    importance: Notifications.AndroidImportance.LOW,
    sound: null,
    showBadge: false,
  });
}

/** Ask for notification permission. Only ever called from the user
 *  turning the Settings toggle on — never unprompted. Returns true only
 *  if the OS granted permission. If declined, the caller leaves the
 *  toggle off; the app does not ask again until the user flips it again. */
export async function requestReminderPermission(): Promise<boolean> {
  await ensureReminderChannel();
  const { status: existing } = await Notifications.getPermissionsAsync();
  if (existing === 'granted') return true;
  const { status } = await Notifications.requestPermissionsAsync();
  return status === 'granted';
}

/** Pick a random minute inside the window. If the picked time today has
 *  already passed, the prompt lands tomorrow instead — never in the past,
 *  never twice in one day. */
function pickNextFireTime(
  settings: ReflectionReminderSettings,
  now: Date,
): { hour: number; minute: number; date: Date } {
  const startMinutes = settings.startHour * 60;
  const endMinutes = settings.endHour * 60;
  const picked = startMinutes + Math.floor(Math.random() * (endMinutes - startMinutes));
  const hour = Math.floor(picked / 60);
  const minute = picked % 60;
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hour, minute);
  // Small buffer so a time "right now" doesn't fire immediately.
  const date = today.getTime() > now.getTime() + 60_000 ? today : new Date(today.getTime() + 24 * 60 * 60 * 1000);
  return { hour: date.getHours(), minute: date.getMinutes(), date };
}

/** Cancel the reminder's own scheduled notification, if it has one.
 *  Targeted, by the stored identifier — NOT cancel-all. Letters to
 *  Tomorrow (src/lib/letters.ts) schedules its own one-shot return
 *  prompts, and a blanket cancel here would silently kill them every
 *  time the reminder re-rolls (daily) or the user changes the hours.
 *  Cancelling only the reminder's identifier keeps the reminder
 *  behaviour exactly the same — at most one reminder scheduled, gone
 *  when toggled off — while letting the two quiet loops coexist. */
async function cancelStoredReminder(): Promise<void> {
  const scheduledId = await SecureStore.getItemAsync(SCHEDULED_ID_KEY);
  if (!scheduledId) return;
  try {
    await Notifications.cancelScheduledNotificationAsync(scheduledId);
  } catch (_e) {
    // The OS may already have dropped it; that is not an error.
  }
}

/** Cancel any existing reminder and schedule a fresh one at a new random
 *  time inside the window. Returns the fire time (for logging only — the
 *  exact time is never shown in the UI, so it stays unpredictable). */
export async function scheduleReminder(
  settings: ReflectionReminderSettings,
): Promise<{ hour: number; minute: number; date: Date } | null> {
  if (!isValidWindow(settings)) return null;
  const now = new Date();
  const fire = pickNextFireTime(settings, now);
  await cancelStoredReminder();
  const identifier = await Notifications.scheduleNotificationAsync({
    content: {
      title: 'Lighthouse',
      body: reminderBodyForDate(fire.date),
      data: { screen: 'today' },
      // Quiet by construction: no sound, no badge. On Android the
      // channel (LOW, no sound) governs this; on iOS, sound: false.
      sound: false,
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DAILY,
      hour: fire.hour,
      minute: fire.minute,
      channelId: REMINDER_CHANNEL_ID,
    },
  });
  await SecureStore.setItemAsync(ROLLED_ON_KEY, localDateString(now));
  await SecureStore.setItemAsync(SCHEDULED_ID_KEY, identifier);
  return fire;
}

/** Cancel the reminder entirely — used when the user turns it off.
 *  Cancels only the reminder's own scheduled notification (see
 *  cancelStoredReminder): Letters to Tomorrow return prompts are
 *  untouched. */
export async function cancelReminderSchedule(): Promise<void> {
  await cancelStoredReminder();
  await SecureStore.deleteItemAsync(ROLLED_ON_KEY);
  await SecureStore.deleteItemAsync(SCHEDULED_ID_KEY);
}

/** Delete every locally stored reminder setting — used by account
 *  deletion (src/lib/accountDeletion.ts). The scheduled notification
 *  itself is cancelled by cancelReminderSchedule(); this removes the
 *  stored preferences so nothing can be re-scheduled after the
 *  account is gone. */
export async function clearReminderLocalData(): Promise<void> {
  await SecureStore.deleteItemAsync(SETTINGS_KEY);
  await SecureStore.deleteItemAsync(ROLLED_ON_KEY);
  await SecureStore.deleteItemAsync(SCHEDULED_ID_KEY);
}

/** Daily upkeep, called on every app launch and after any settings
 *  change. If reminders are off, make sure nothing is scheduled. If
 *  they're on, re-roll the time whenever the stored roll is stale
 *  (not today) or the OS no longer has the scheduled notification —
 *  so a cleared or dropped schedule never fails silently. */
export async function refreshReminderSchedule(): Promise<void> {
  const settings = await loadReminderSettings();
  if (!settings.enabled) {
    await cancelReminderSchedule();
    return;
  }
  if (!isValidWindow(settings)) return;
  const rolledOn = await SecureStore.getItemAsync(ROLLED_ON_KEY);
  const scheduledId = await SecureStore.getItemAsync(SCHEDULED_ID_KEY);
  const today = localDateString(new Date());
  if (rolledOn === today && scheduledId) {
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    if (scheduled.some((n) => n.identifier === scheduledId)) return;
    // The roll is from today but the OS lost the notification — re-roll.
  }
  await scheduleReminder(settings);
}
