// App lock (S8, 21 Dec 2026) — FREE, device-local gate.
//
// Uses the phone's own lock (PIN / pattern / fingerprint / face) via
// expo-local-authentication. Lighthouse never invents a PIN of its
// own: there is nothing extra to forget, and no lockout the user
// cannot escape with their own device credentials.
//
// Privacy (ADR-004 honesty): this is a gate on the door, not
// encryption. It does not encrypt entries and does not change what
// the server stores. The Settings copy says so plainly; never claim
// more, anywhere.
//
// No authentication attempt is ever logged or reported — not to
// Sentry, not to the console, not anywhere. Success and failure are
// both silent; the gate simply stays up, or it doesn't.
//
// The setting itself lives in SecureStore (same convention as
// reflectionReminders.ts) — device-local, never synced, never sent.

import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';
import { getContent } from '@/src/lib/locale';

const ENABLED_KEY = 'lighthouse_app_lock_enabled';

export async function loadAppLockEnabled(): Promise<boolean> {
  try {
    return (await SecureStore.getItemAsync(ENABLED_KEY)) === '1';
  } catch (e) {
    console.error('Error loading app lock setting:', e);
    return false;
  }
}

export async function saveAppLockEnabled(enabled: boolean): Promise<void> {
  await SecureStore.setItemAsync(ENABLED_KEY, enabled ? '1' : '0');
}

/** Delete the stored setting — used by account deletion
 *  (src/lib/accountDeletion.ts), so a lock never outlives the
 *  account it was protecting. */
export async function clearAppLockLocalData(): Promise<void> {
  await SecureStore.deleteItemAsync(ENABLED_KEY);
}

/**
 * Does this phone have a lock the app lock can ask for?
 *
 * getEnrolledLevelAsync() is the right check here — isEnrolledAsync()
 * only reports enrolled biometrics, so a PIN-only phone would wrongly
 * read as "no lock". SecurityLevel.SECRET means a PIN / pattern is
 * set; BIOMETRIC_* means biometrics are enrolled (which on Android
 * also implies a device credential exists as fallback).
 *
 * Returns null when the check itself fails — the caller must not
 * pretend that means "no lock", only "couldn't tell".
 */
export async function checkDeviceLock(): Promise<boolean | null> {
  try {
    const level = await LocalAuthentication.getEnrolledLevelAsync();
    return level !== LocalAuthentication.SecurityLevel.NONE;
  } catch (_e) {
    return null;
  }
}

/**
 * One authentication attempt against the device lock. Falls back to
 * the device PIN / pattern when biometrics are unavailable or fail
 * (disableDeviceFallback: false, the default — a phone with no
 * biometrics still has a lock worth asking for).
 *
 * Returns true only on success. A cancelled, failed or errored
 * attempt returns false — never throws, never reports. The OS's own
 * temporary biometric lockout (too many failed tries) surfaces here
 * as a plain failure; the gate stays up with a retry, and the OS
 * itself offers the device credential as the way back in. There is
 * deliberately no app-side lockout timer: nothing Lighthouse adds
 * may stand between the user and their own entries.
 */
export async function authenticate(): Promise<boolean> {
  try {
    // Localised at attempt time (S7): the OS dialog follows the
    // language the app is in.
    const copy = getContent().settings.appLock;
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage: copy.promptMessage,
      cancelLabel: copy.cancelLabel,
      fallbackLabel: copy.fallbackLabel,
      disableDeviceFallback: false,
    });
    return result.success;
  } catch (_e) {
    // A thrown error (e.g. no hardware at all) is a failed attempt,
    // not a crash — the gate stays up with a retry.
    return false;
  }
}
