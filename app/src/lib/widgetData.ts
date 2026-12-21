// Home-screen widget data — sure-sell #1 (COMPETITIVE_RESEARCH_2026-12-19.md §S1).
//
// What the widget shows: today's reminder (the same Lighthouse of the
// day as the Today screen) plus one real piece of the user's OWN
// evidence — a Remember entry if there is one, otherwise the evidence
// count for today's Lighthouse ("Courage — recognised 5 times").
// Never a stranger's sentence, never a count that behaves like a
// streak, never urgency.
//
// How the data gets there: the widget process has no Supabase session,
// so the app composes the payload and pushes it into the app's private
// SharedPreferences via the native module (widgetBridge.ts). The
// widget re-renders from those prefs. Nothing leaves the device.
//
// Update path (explicit — the widget cannot fetch on its own):
// - App launch (_layout.tsx): refreshWidgetData() — fetches fresh
//   evidence and pushes it. If there is no session yet (first launch)
//   it skips silently; Today refreshes after onboarding.
// - Today screen: after loadTodayData and after saving a reflection,
//   the already-fetched values are written straight to the widget —
//   no extra queries.
// - The widget's own 30-minute update tick only re-renders the stored
//   payload. If the user doesn't open the app for days, the widget
//   keeps showing the last-synced day — honestly, and without nagging.
//   That staleness is the documented trade-off of a widget with no
//   background sync (see WIDGET_2026-12-19.md).
//
// Failure policy: the widget must never break the app. Every fetch
// here is individually guarded; offline just means "no fresh evidence
// this time", and the outer catch swallows anything unexpected.

import { Platform } from 'react-native';
import { supabase } from '../api/supabase';
import { CONTENT } from '../constants/Content';
import { formatRelativeTime } from '../constants/LighthouseTheme';
import { pickLighthouseOfDay, type Lighthouse } from './lighthouseOfDay';
import { setWidgetData, refreshWidget } from './widgetBridge';

export type WidgetRemember = {
  text: string;
  created_at: string;
};

export type WidgetPayload = {
  version: 1;
  /** Local date (YYYY-MM-DD) the payload was composed on. */
  date: string;
  lighthouseName: string;
  /** Today's reminder line (the Lighthouse of the day). */
  reminder: string;
  /** The shared reflection prompt ("Has there been a moment
   *  recently…?") — S2: the Wood-2009 question belongs wherever the
   *  affirmation appears, including the home screen. The widget
   *  hides it when the field is absent (older payloads), so this is
   *  backward compatible. */
  reflectionPrompt: string;
  /** One real Remember entry, or null. */
  rememberText: string | null;
  /** Human "when" for the Remember entry, or null. */
  rememberWhen: string | null;
  /** Times today's Lighthouse has been recognised, or 0. */
  evidenceCount: number;
};

function localDateString(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Pure composition — the same payload whether it comes from the
 *  Today screen's already-fetched values or from refreshWidgetData(). */
export function buildWidgetPayload(
  lighthouse: Lighthouse,
  remember: WidgetRemember | null,
  evidenceCount: number
): WidgetPayload {
  return {
    version: 1,
    date: localDateString(new Date()),
    lighthouseName: lighthouse.name,
    reminder: lighthouse.reminder,
    reflectionPrompt: CONTENT.today.reflectionPrompt,
    rememberText: remember ? remember.text : null,
    rememberWhen: remember ? formatRelativeTime(remember.created_at) : null,
    evidenceCount,
  };
}

/** Write a composed payload straight to the widget. No-op on iOS /
 *  Expo Go (no native module there). */
export async function writeWidgetPayload(payload: WidgetPayload): Promise<void> {
  if (Platform.OS !== 'android') return;
  await setWidgetData(JSON.stringify(payload));
}

/** Clear the widget's stored payload — used by account deletion
 *  (src/lib/accountDeletion.ts). An empty JSON object makes the
 *  provider fall back to its placeholder text and hide the evidence
 *  views, so no entry text survives on the home screen after the
 *  account is gone. The payload is device-local SharedPreferences;
 *  deleting the account server-side does not touch it, so the app
 *  must clear it explicitly. */
export async function clearWidgetData(): Promise<void> {
  if (Platform.OS !== 'android') return;
  await setWidgetData('{}');
  await refreshWidget();
}

/** Full refresh: fetch fresh evidence and push it. Called on app
 *  launch. Skips silently when there is no session yet. */
export async function refreshWidgetData(): Promise<void> {
  if (Platform.OS !== 'android') return;
  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    const lighthouse = await pickLighthouseOfDay();

    // Remember entry — mirrors useEntries.getRememberEntry
    // (calendar-date RPC). Offline: keep going without it.
    let remember: WidgetRemember | null = null;
    try {
      const { data, error } = await (supabase as any).rpc('get_remember_entry', {
        u_id: user.id,
      });
      if (!error) {
        const row = Array.isArray(data) ? data[0] : data;
        if (row && row.text) remember = { text: row.text, created_at: row.created_at };
      }
    } catch (_e) {
      // Offline — the widget keeps its previous payload.
    }

    // Evidence count for today's Lighthouse — mirrors
    // useEntries.getStrengths (strengths + entry tag counts).
    let evidenceCount = 0;
    try {
      const { data: strengths } = await supabase
        .from('strengths')
        .select('id, name')
        .eq('user_id', user.id);
      // Column-projected selects infer `never` against this Database
      // type (same reason useEntries casts its queries to `any`) —
      // cast to the shape we actually asked for.
      const match = ((strengths || []) as { id: string; name: string }[]).find(
        (s) => s.name.trim().toLowerCase() === lighthouse.name.trim().toLowerCase()
      );
      if (match) {
        const { data: entries } = await supabase
          .from('entries')
          .select('strength_tags')
          .eq('user_id', user.id);
        evidenceCount = (entries || []).filter((e: any) =>
          (e.strength_tags || []).includes(match.id)
        ).length;
      }
    } catch (_e) {
      // Offline — the widget keeps its previous payload.
    }

    await writeWidgetPayload(buildWidgetPayload(lighthouse, remember, evidenceCount));
  } catch (e) {
    // The widget must never break the app.
    console.error('Widget refresh failed:', e);
  }
}
