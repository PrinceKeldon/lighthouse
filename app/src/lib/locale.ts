// Locale — German localisation (S7, 21 Dec 2026).
//
// Keldon decided German is internationalisation in the one app, not a
// separate German version, launched German-first. There is no i18n
// library: the app needs exactly two locales and a small lookup, not
// i18next. expo-localization only answers "which language is this
// device?" — the lookup itself is purpose-built here.
//
// How it works:
// - Detection: the device locale (expo-localization), 'de' when the
//   language code starts with 'de' (de-DE, de-AT, de-CH all count),
//   'en' otherwise. German-first means a German device opens in
//   German with nothing to configure.
// - Stored choice wins: the Settings language picker writes
//   AsyncStorage ('lighthouse_locale_v1'); on launch the stored
//   value is used when present, the device locale when not. The
//   choice is device-local only — it never leaves the phone and is
//   not part of the account, so it survives no server round-trip and
//   needs none.
// - Lookup: `resolveContent(locale)` returns the full CONTENT shape
//   for the locale, merged over English — any German string that is
//   missing falls back to the English one, field by field, so a
//   half-finished translation can never leave a blank screen.
// - React: `useLocale()` / `useContent()` are useSyncExternalStore
//   over a tiny module store, so every screen re-renders in the new
//   language the moment the setting changes, with no provider to
//   wrap and no prop drilling.
// - Outside React (notification bodies, the widget payload, the
//   export file, the app-lock prompt): `getLocale()` reads the
//   current module value synchronously at the moment the string is
//   needed. `initLocale()` runs at launch (app/_layout.tsx) before
//   the launch upkeep that schedules notifications, so the first
//   scheduled reminder is already in the right language.

import { useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Localization from 'expo-localization';
import {
  CONTENT,
  CONTENT_DE,
  type DeepPartial,
  type LocalizedContent,
  type LighthouseEntry,
  type ResolvedLighthouse,
} from '@/src/constants/Content';

export type SupportedLocale = 'de' | 'en';

export const SUPPORTED_LOCALES: SupportedLocale[] = ['de', 'en'];

/** Until initLocale() has run (or if detection fails), English.
 *  The welcome screen can show English for one beat on a German
 *  device before init resolves — a fast AsyncStorage read, not a
 *  network call, and the switch happens before onboarding. */
export const DEFAULT_LOCALE: SupportedLocale = 'en';

const STORAGE_KEY = 'lighthouse_locale_v1';

function isSupported(value: string | null): value is SupportedLocale {
  return value === 'de' || value === 'en';
}

/** Device locale, reduced to the two the app speaks. Anything that
 *  is not German is English — there is no third locale to fall
 *  through to. */
export function detectDeviceLocale(): SupportedLocale {
  try {
    const locales = Localization.getLocales();
    const code = locales[0]?.languageCode ?? '';
    return code.toLowerCase().startsWith('de') ? 'de' : 'en';
  } catch {
    return DEFAULT_LOCALE;
  }
}

// --- Module store -------------------------------------------------------

let currentLocale: SupportedLocale = DEFAULT_LOCALE;
let localeReady = false;
const listeners = new Set<() => void>();

function emit(): void {
  listeners.forEach((l) => l());
}

/** The active locale right now. Synchronous, for code outside React. */
export function getLocale(): SupportedLocale {
  return currentLocale;
}

/** True once initLocale() has resolved (stored choice or device
 *  locale). Launch upkeep that schedules localised notifications
 *  waits for this (see app/_layout.tsx). */
export function isLocaleReady(): boolean {
  return localeReady;
}

/** Launch: stored choice wins, device locale is the default. Never
 *  throws — a storage failure falls back to the device locale. */
export async function initLocale(): Promise<SupportedLocale> {
  try {
    const stored = await AsyncStorage.getItem(STORAGE_KEY);
    currentLocale = isSupported(stored) ? stored : detectDeviceLocale();
  } catch {
    currentLocale = detectDeviceLocale();
  }
  localeReady = true;
  emit();
  return currentLocale;
}

/** The Settings language picker. Persists, then every screen
 *  re-renders in the new language. Never throws — a storage failure
 *  still switches the running app. */
export async function setLocale(locale: SupportedLocale): Promise<void> {
  currentLocale = locale;
  try {
    await AsyncStorage.setItem(STORAGE_KEY, locale);
  } catch {
    // The switch already happened in memory; the next launch would
    // fall back to the device locale. Nothing the user can act on.
  }
  emit();
}

function subscribeLocale(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function useLocale(): SupportedLocale {
  return useSyncExternalStore(subscribeLocale, getLocale, getLocale);
}

// --- Content resolution -------------------------------------------------

function mergeDeep<T>(base: T, override: DeepPartial<T> | undefined): T {
  if (!override) return base;
  if (typeof base !== 'object' || base === null) return (override as T) ?? base;
  if (Array.isArray(base)) return base;
  const out: Record<string, unknown> = { ...(base as Record<string, unknown>) };
  for (const key of Object.keys(override)) {
    const b = (base as Record<string, unknown>)[key];
    const o = (override as Record<string, unknown>)[key];
    if (o === undefined) continue;
    if (
      typeof b === 'object' && b !== null && !Array.isArray(b) &&
      typeof o === 'object' && o !== null && !Array.isArray(o)
    ) {
      out[key] = mergeDeep(b, o as DeepPartial<typeof b>);
    } else {
      out[key] = o;
    }
  }
  return out as T;
}

/**
 * One lighthouse entry, resolved for a locale.
 *
 * `name` stays the stable English name — it is the strength key in
 * the database (findOrCreateStrength matches on it), so switching
 * language must not split a user's evidence across two strength
 * rows ('Hope' vs 'Hoffnung'). Only `displayName` is localised;
 * screens show that, lookups use `name`. Each German field falls
 * back to its English line individually, so a missing line never
 * blanks the card.
 */
export function resolveLighthouseEntry(
  entry: LighthouseEntry,
  locale: SupportedLocale,
): ResolvedLighthouse {
  if (locale === 'en') {
    return {
      name: entry.name,
      displayName: entry.name,
      reminder: entry.reminder,
      reflection: entry.reflection,
      smaller: entry.smaller,
    };
  }
  return {
    name: entry.name,
    displayName: entry.nameDe ?? entry.name,
    reminder: entry.reminderDe ?? entry.reminder,
    reflection: entry.reflectionDe ?? entry.reflection,
    smaller: entry.smallerDe ?? entry.smaller,
  };
}

/**
 * The full CONTENT shape for a locale. English is returned as-is;
 * German is CONTENT_DE merged over English (per-field fallback),
 * with the lighthouse array resolved through resolveLighthouseEntry
 * — the German fields live on the entries themselves (see the S2
 * note, docs/15-believable-affirmations-s2.md), not in CONTENT_DE.
 */
export function resolveContent(locale: SupportedLocale): LocalizedContent {
  const lighthouses = CONTENT.lighthouses.map((entry) =>
    resolveLighthouseEntry(entry, locale),
  );
  if (locale === 'en') return { ...CONTENT, lighthouses };
  const merged = mergeDeep<typeof CONTENT>(CONTENT, CONTENT_DE as DeepPartial<typeof CONTENT>);
  return { ...merged, lighthouses };
}

/** The localised CONTENT shape for the active locale, for screens. */
export function useContent(): LocalizedContent {
  const locale = useLocale();
  return resolveContent(locale);
}

/** The localised CONTENT shape for the active locale, for code
 *  outside React (notification bodies, widget payload, export). */
export function getContent(): LocalizedContent {
  return resolveContent(getLocale());
}
