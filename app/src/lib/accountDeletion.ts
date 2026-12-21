// Account deletion — local cleanup (trust track, 21 Dec 2026).
//
// The server side of deletion is the delete_user_account() RPC
// (app/supabase/migrations/20260713000000_delete_account.sql): it
// deletes the auth.users row, and the ON DELETE CASCADEs wipe
// strengths, entries and subscriptions. That is the part the privacy
// policy promises.
//
// But deletion is not complete if the *device* keeps traces: a
// scheduled reflection reminder would still fire after the account is
// gone (a notification outliving consent is exactly the failure the
// competitive research §1.3 calls a trust violation), the widget's
// SharedPreferences payload still holds the last Remember entry text,
// and SecureStore still holds the visit count and reminder settings.
// This module clears all of that. It runs AFTER the RPC succeeds —
// if the RPC fails, nothing local is touched, so a failed deletion
// never orphans the user from their own data.
//
// Best-effort by design: every step is individually guarded and the
// function never throws. A leftover widget payload is a lesser failure
// than a deletion flow that crashes halfway through.

import * as SecureStore from 'expo-secure-store';
import { reportError } from './errorReporting';
import {
  cancelReminderSchedule,
  clearReminderLocalData,
} from './reflectionReminders';
import { clearWidgetData } from './widgetData';
import { clearLettersOnDelete } from './letters';
import { clearAppLockLocalData } from './appLock';

// Device-local visit counter (Today screen). Same key as
// app/(tabs)/index.tsx — kept in sync by hand; if the key ever
// changes there, change it here too.
const VISIT_COUNT_KEY = 'today_visit_count_v2';

/** Clear every device-local trace of the account. Runs after
 *  delete_user_account() succeeds. Never throws. */
export async function clearLocalDataOnDelete(): Promise<void> {
  // 1. Stop the quiet prompt loop: cancel the scheduled notification
  //    AND delete the stored settings, so nothing can re-schedule it.
  try {
    await cancelReminderSchedule();
  } catch (e) {
    reportError(e, 'delete-cancel-reminders');
  }
  try {
    await clearReminderLocalData();
  } catch (e) {
    reportError(e, 'delete-clear-reminder-settings');
  }

  // 2. Clear the home-screen widget payload (last Remember entry text
  //    lives in SharedPreferences — the server-side cascade cannot
  //    reach it).
  try {
    await clearWidgetData();
  } catch (e) {
    reportError(e, 'delete-clear-widget');
  }

  // 3. Device-local counters.
  try {
    await SecureStore.deleteItemAsync(VISIT_COUNT_KEY);
  } catch (e) {
    reportError(e, 'delete-clear-visit-count');
  }

  // 4. Letters to Tomorrow (device-only, AsyncStorage): cancel every
  //    pending return prompt and delete every letter. A letter
  //    outliving the account would be the same failure as a reminder
  //    outliving consent — and the server-side cascade cannot reach
  //    device-local storage, so the app must clear it explicitly.
  try {
    await clearLettersOnDelete();
  } catch (e) {
    reportError(e, 'delete-clear-letters');
  }

  // 5. The app lock setting (S8, device-local, SecureStore): a lock
  //    outliving the account would ask the next install's owner for
  //    a device credential before an empty app — confusing at best.
  //    Clearing it means a fresh start begins unlocked, as it
  //    should; the new account can turn the lock on again in
  //    Settings.
  try {
    await clearAppLockLocalData();
  } catch (e) {
    reportError(e, 'delete-clear-app-lock');
  }

  // 6. The anonymous install id (errorReporting) is deliberately NOT
  //    deleted: it identifies the install, not the person, and keeping
  //    it means a crash in the deletion flow itself can still be
  //    correlated. It carries no account data.
}
