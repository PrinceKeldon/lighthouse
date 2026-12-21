// Letters to Tomorrow — sure-sell S4 (COMPETITIVE_RESEARCH_2026-12-19.md §2 S4,
// docs/14-lighthouse-plus-vision.md "Letters to Tomorrow").
//
// Write a letter to yourself today; choose when it returns — tomorrow,
// one month, one year, a birthday, a specific future date. Not email,
// not a notification — a quiet moment waiting inside the app.
//
// Storage (v1, device-only): AsyncStorage, NOT SecureStore, NOT
// Supabase. Two reasons, both deliberate:
//  - SecureStore is for small secrets (tokens, keys). On Android its
//    values are capped at ~2KB; a letter is free text and can be far
//    longer. AsyncStorage holds it without truncation.
//  - A letter is user content, not a credential. It does not belong in
//    the credential store, and it does not belong on a server in v1:
//    there is no Supabase table or migration for letters, and nothing
//    here ever sends a letter anywhere. Cross-device backup / sync is
//    a future Plus item — see docs/16-letters-to-tomorrow-s4.md, not
//    code. If that ever ships, it must be opt-in, encrypted before
//    upload, and honest about what "synced" means (ADR-004).
//
// Privacy (Charter principle 4, ADR-004): a letter is potentially the
// most personal content in the app. It never leaves the device in v1,
// never appears in an error report, breadcrumb, log, or widget payload.
// Every catch block below reports a static context tag only — never
// letter text, never a return date, never a count that could identify
// one. The widget (src/lib/widgetData.ts) is never fed letter data,
// and account deletion clears letters explicitly
// (src/lib/accountDeletion.ts) because the server-side cascade cannot
// reach device-local storage.
//
// Return: one quiet local notification on the return date, on its own
// LOW-importance, no-sound channel (same character as the reflection
// reminders, but a separate channel so the two can be controlled and
// cancelled independently). One prompt, no repeat, no countdown, no
// nagging. If notifications are off or permission is declined, the
// letter still waits inside the app — the notification is a courtesy,
// never the letter itself. The letter is readable only on or after
// its return date; before that it waits, and the list never shows
// letter text, only dates.
//
// Scheduling model: one one-shot DATE trigger per letter, firing at
// 09:00 local on the return date. The identifier is stored with the
// letter so refreshLetterSchedules() (run on every launch) can tell
// whether the OS still has it and re-schedule if it was dropped.
// A letter that has been read needs no notification; one whose return
// date has passed needs none either — it is already waiting in the
// list.
//
// Android notes (same caveats as reflectionReminders.ts):
// - Channel settings only apply when the channel is first created;
//   if the user later changes them in system settings, their choice
//   wins. That's correct.
// - No exact-alarm permission is needed: the DATE trigger is
//   inexact, which is fine for a "sometime in the morning" return.
// - Samsung's aggressive battery optimisation can delay or drop
//   scheduled notifications. Same guidance as reminders: Settings →
//   Battery → Lighthouse → "Unrestricted". A device setting, not
//   something the app can fix in code. If a notification is dropped,
//   the letter is still waiting in the app — nothing is lost.

import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { getContent } from '@/src/lib/locale';
import { reportError } from './errorReporting';

export const LETTER_CHANNEL_ID = 'letters-to-tomorrow';

/** Local 09:00 — the return notification fires in the morning, when
 *  the reader is starting the day, not in the middle of it. The exact
 *  time is never shown in the UI; the letter "arrives" on a date. */
const RETURN_HOUR = 9;

export type LetterReturnChoice = 'tomorrow' | 'one-month' | 'one-year' | 'birthday' | 'date';

export type Letter = {
  id: string;
  /** The reader's own words. Never logged, never reported, never sent. */
  text: string;
  /** ISO timestamp of when the letter was written. */
  createdAt: string;
  /** ISO timestamp of the return moment (local 09:00 on the return date). */
  returnAt: string;
  choice: LetterReturnChoice;
  /** expo-notifications identifier of the scheduled return prompt,
   *  or null when no notification is scheduled (permission declined,
   *  or the return date has passed / the letter has been read). */
  notificationId: string | null;
  /** ISO timestamp of when the letter was first read, or null. */
  readAt: string | null;
};

const STORAGE_KEY = 'lighthouse_letters_v1';

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const MONTH_NAMES_DE = [
  'Januar', 'Februar', 'März', 'April', 'Mai', 'Juni',
  'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember',
];

/** "21 December 2026" — month names, no locale dependency, no
 *  surprises across devices. Used for return dates and written dates
 *  in the list and read views. German: "21. Dezember 2026" (day
 *  with a dot, as German writes it). The `locale` parameter
 *  defaults to English; callers pass the active locale (S7). */
export function formatLetterDate(iso: string, locale: 'de' | 'en' = 'en'): string {
  const d = new Date(iso);
  if (locale === 'de') {
    return `${d.getDate()}. ${MONTH_NAMES_DE[d.getMonth()]} ${d.getFullYear()}`;
  }
  return `${d.getDate()} ${MONTH_NAMES[d.getMonth()]} ${d.getFullYear()}`;
}

/** Short month name for the birthday / date steppers ("Dec" / "Dez"). */
export function shortMonthName(monthIndex: number, locale: 'de' | 'en' = 'en'): string {
  if (locale === 'de') {
    return ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'][monthIndex];
  }
  return MONTH_NAMES[monthIndex].slice(0, 3);
}

function randomUuid(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = Math.floor(Math.random() * 16);
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function daysInMonth(year: number, month: number): number {
  return new Date(year, month + 1, 0).getDate();
}

/** Local date at 09:00. */
function atReturnHour(year: number, month: number, day: number): Date {
  return new Date(year, month, day, RETURN_HOUR, 0, 0, 0);
}

function addMonthsClamped(from: Date, months: number): Date {
  const year = from.getFullYear();
  const month = from.getMonth() + months;
  const targetYear = year + Math.floor(month / 12);
  const targetMonth = ((month % 12) + 12) % 12;
  const day = Math.min(from.getDate(), daysInMonth(targetYear, targetMonth));
  return atReturnHour(targetYear, targetMonth, day);
}

/**
 * The return moment for a choice, from a given "today". Pure — no
 * storage, no notifications — so the date maths is testable by
 * reading and never depends on device state.
 *
 * - tomorrow: the next calendar day.
 * - one-month: the same day next month (31 January → 28 February —
 *   clamped to the last day of the month, never an invalid date).
 * - one-year: the same date next year (29 February → 28 February).
 * - birthday: the next occurrence of the given month/day. If it is
 *   still ahead this year it returns this year; if it is today or
 *   already past, next year. A birthday is never "today" — a letter
 *   needs a wait.
 * - date: the given day, as picked. The caller validates it is after
 *   today; this function trusts that.
 */
export function computeReturnDate(
  choice: LetterReturnChoice,
  from: Date,
  options?: { month?: number; day?: number; year?: number },
): Date {
  const today = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  switch (choice) {
    case 'tomorrow':
      return atReturnHour(today.getFullYear(), today.getMonth(), today.getDate() + 1);
    case 'one-month':
      return addMonthsClamped(today, 1);
    case 'one-year':
      return addMonthsClamped(today, 12);
    case 'birthday': {
      const month = options?.month ?? 0;
      const day = Math.min(options?.day ?? 1, daysInMonth(today.getFullYear(), month));
      const thisYear = atReturnHour(today.getFullYear(), month, day);
      // Strictly after today's calendar date: a birthday today (or
      // already past this year) returns next year. A letter needs a wait.
      const thisYearDate = new Date(today.getFullYear(), month, day);
      if (thisYearDate.getTime() > today.getTime()) return thisYear;
      return atReturnHour(today.getFullYear() + 1, month, Math.min(day, daysInMonth(today.getFullYear() + 1, month)));
    }
    case 'date': {
      const year = options?.year ?? today.getFullYear();
      const month = options?.month ?? 0;
      const day = Math.min(options?.day ?? 1, daysInMonth(year, month));
      return atReturnHour(year, month, day);
    }
  }
}

/** True when the letter is waiting to be read (return date reached,
 *  not yet read). Derived, never stored — the list and the Today card
 *  both read it from the same place. */
export function isLetterReturned(letter: Letter, now: Date = new Date()): boolean {
  return new Date(letter.returnAt).getTime() <= now.getTime();
}

/** True when the letter is still on its way. */
export function isLetterWaiting(letter: Letter, now: Date = new Date()): boolean {
  return !isLetterReturned(letter, now);
}

/** Load all letters, newest first. Returns [] on any failure — a
 *  storage error must never break the screen that shows them. */
export async function loadLetters(): Promise<Letter[]> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Letter[];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((l) => l && typeof l.id === 'string' && typeof l.text === 'string' && typeof l.returnAt === 'string')
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  } catch (e) {
    // Static context only — never the stored content.
    reportError(e, 'letters-load');
    return [];
  }
}

async function saveLetters(letters: Letter[]): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(letters));
}

/** Create the Android channel (no-op on iOS). Must run before any
 *  letter notification is scheduled. The channel name follows the
 *  active locale (S7); the same first-creation caveat as the
 *  reminder channel applies (see reflectionReminders.ts). */
export async function ensureLetterChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  const content = getContent();
  await Notifications.setNotificationChannelAsync(LETTER_CHANNEL_ID, {
    name: content.letters.title,
    description: content.letters.intro,
    importance: Notifications.AndroidImportance.LOW,
    sound: null,
    showBadge: false,
  });
}

/** Ask for notification permission. Only ever called from saving a
 *  letter — the user just asked for something to return to them, so
 *  this is the one moment the question makes sense. Never unprompted,
 *  never on launch. Returns true only if the OS granted permission.
 *  A "no" is a complete answer: the letter is still saved, and it
 *  still waits in the app. */
export async function requestLetterPermission(): Promise<boolean> {
  await ensureLetterChannel();
  const { status: existing } = await Notifications.getPermissionsAsync();
  if (existing === 'granted') return true;
  const { status } = await Notifications.requestPermissionsAsync();
  return status === 'granted';
}

/** Schedule the single return prompt for a letter. Returns the
 *  notification identifier, or null when nothing was scheduled (the
 *  return moment is already past — the letter is already waiting in
 *  the app — or scheduling failed). The notification body never
 *  contains letter text: only that a letter is waiting. */
export async function scheduleLetterNotification(letter: Letter): Promise<string | null> {
  const fireDate = new Date(letter.returnAt);
  if (fireDate.getTime() <= Date.now()) return null;
  try {
    const identifier = await Notifications.scheduleNotificationAsync({
      content: {
        title: 'Lighthouse',
        // Localised at schedule time (S7): the body follows the
        // language the app is in when the letter is written, not
        // the language it happens to be in when the date arrives.
        body: getContent().letters.notificationBody,
        data: { screen: 'letters', letterId: letter.id },
        // Quiet by construction: no sound, no badge. On Android the
        // channel (LOW, no sound) governs this; on iOS, sound: false.
        sound: false,
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: fireDate,
        channelId: LETTER_CHANNEL_ID,
      },
    });
    return identifier;
  } catch (e) {
    reportError(e, 'letters-schedule');
    return null;
  }
}

/** Cancel one letter's return prompt, if it has one. Best-effort:
 *  a missing identifier is not an error. */
export async function cancelLetterNotification(letter: Letter): Promise<void> {
  if (!letter.notificationId) return;
  try {
    await Notifications.cancelScheduledNotificationAsync(letter.notificationId);
  } catch (e) {
    reportError(e, 'letters-cancel');
  }
}

/**
 * Write a letter and schedule its return. Permission is requested
 * here, at the moment of saving, and only here. If permission is
 * declined (or scheduling fails), the letter is still saved with a
 * null notification id — it waits in the app regardless. Returns the
 * saved letter, so the caller can show the honest confirmation
 * ("it will come back on …") including whether a prompt was set.
 */
export async function createLetter(
  text: string,
  choice: LetterReturnChoice,
  options?: { month?: number; day?: number; year?: number },
): Promise<Letter> {
  const trimmed = text.trim();
  const returnAt = computeReturnDate(choice, new Date(), options);
  const letter: Letter = {
    id: randomUuid(),
    text: trimmed,
    createdAt: new Date().toISOString(),
    returnAt: returnAt.toISOString(),
    choice,
    notificationId: null,
    readAt: null,
  };

  // Permission first: asking after saving would leave a saved letter
  // whose prompt state the UI has already reported.
  let granted = false;
  try {
    granted = await requestLetterPermission();
  } catch (e) {
    reportError(e, 'letters-permission');
  }

  if (granted) {
    letter.notificationId = await scheduleLetterNotification(letter);
  }

  const letters = await loadLetters();
  letters.unshift(letter);
  await saveLetters(letters);
  return letter;
}

/** Mark a letter read — the moment it stops being "waiting" and
 *  becomes the reader's own words again. A read letter needs no
 *  return prompt, so any still-pending one is cancelled. */
export async function markLetterRead(id: string): Promise<void> {
  const letters = await loadLetters();
  const letter = letters.find((l) => l.id === id);
  if (!letter || letter.readAt) return;
  await cancelLetterNotification(letter);
  letter.notificationId = null;
  letter.readAt = new Date().toISOString();
  await saveLetters(letters);
}

/**
 * Let a letter go. Cancels its return prompt if one is still pending,
 * then removes it. This is the whole "delete" story: nothing more is
 * offered, and nothing of the letter survives — there is no server
 * copy, no backup, no trash.
 */
export async function deleteLetter(id: string): Promise<void> {
  const letters = await loadLetters();
  const letter = letters.find((l) => l.id === id);
  if (letter) await cancelLetterNotification(letter);
  await saveLetters(letters.filter((l) => l.id !== id));
}

/**
 * Launch upkeep, called on every app launch (after the reminder
 * refresh). For each waiting letter, make sure its return prompt is
 * still scheduled with the OS — re-schedule it if the OS dropped it.
 * Only schedules when permission is already granted; it never asks.
 * Letters whose return date has passed, or that have been read, need
 * no prompt — a stale identifier is cleared, not re-scheduled.
 */
export async function refreshLetterSchedules(): Promise<void> {
  const letters = await loadLetters();
  if (letters.length === 0) return;
  const { status } = await Notifications.getPermissionsAsync();
  if (status !== 'granted') return;

  let scheduled: Awaited<ReturnType<typeof Notifications.getAllScheduledNotificationsAsync>> = [];
  try {
    scheduled = await Notifications.getAllScheduledNotificationsAsync();
  } catch (e) {
    reportError(e, 'letters-refresh-list');
    return;
  }

  let changed = false;
  const now = new Date();
  for (const letter of letters) {
    if (letter.readAt || isLetterReturned(letter, now)) {
      if (letter.notificationId) {
        await cancelLetterNotification(letter);
        letter.notificationId = null;
        changed = true;
      }
      continue;
    }
    const stillScheduled =
      letter.notificationId !== null &&
      scheduled.some((n) => n.identifier === letter.notificationId);
    if (!stillScheduled) {
      letter.notificationId = await scheduleLetterNotification(letter);
      changed = true;
    }
  }
  if (changed) {
    try {
      await saveLetters(letters);
    } catch (e) {
      reportError(e, 'letters-refresh-save');
    }
  }
}

/** Delete every letter and cancel every pending return prompt — used
 *  by account deletion (src/lib/accountDeletion.ts). The server-side
 *  cascade cannot reach device-local storage, so the app must clear
 *  it explicitly; a letter outliving the account would be the same
 *  failure as a reminder outliving consent. Never throws. */
export async function clearLettersOnDelete(): Promise<void> {
  try {
    const letters = await loadLetters();
    for (const letter of letters) {
      await cancelLetterNotification(letter);
    }
  } catch (e) {
    reportError(e, 'delete-clear-letter-notifications');
  }
  try {
    await AsyncStorage.removeItem(STORAGE_KEY);
  } catch (e) {
    reportError(e, 'delete-clear-letters');
  }
}
