// Subscriptions — Lighthouse Plus (trust track, 21 Dec 2026).
//
// The purchase flow was a stub: Settings showed a "Support
// Lighthouse" button that only ever opened an alert, and the Release
// Gate item "working subscription purchase flow" was open. This module
// is the code side of closing it — the service abstraction, the
// product catalogue from ADR-002, restore-purchase and cancel-path
// handling — with the actual store implementation deliberately gated
// behind registration, because no store products, license testers or
// credentials exist yet.
//
// What this module does NOT do (by design):
// - It never performs a real purchase and never can charge anyone:
//   the only registered store is NotConfiguredStore, whose every
//   method returns STORE_NOT_CONFIGURED. A real store implementation
//   (react-native-iap, or RevenueCat) is registered with
//   registerSubscriptionStore() once the Play Console products exist
//   — see docs/trust-track-2026-12-21.md for that checklist.
// - It never writes the tier. The subscriptions table is SELECT-only
//   for the client (RLS: "Users view their own subscription status");
//   the tier may only change server-side, from a verified Play
//   Real-Time Developer Notification webhook. A client that could set
//   its own tier would be a free-Plus hole, and a client that trusts
//   the store receipt alone would be a forgery hole. That webhook /
//   Edge Function does not exist yet and is flagged as required
//   before launch in the trust-track note.
// - No free trials, no auto-converting anything, no paywalling the
//   core (ADR-002, Charter §6): the free tier — daily affirmation,
//   reflection, entries, Strengths, basic reminders — is never gated
//   by anything in this module. Plus only ever deepens the practice.
//
// Cancellation: there is no in-app cancel button and there must never
// be a multi-screen cancel maze (the Balance anti-pattern from the
// competitive research §1.1). Cancellation happens where Google puts
// it — the Play Store subscriptions page — via
// openManageSubscription(). That is one tap from Settings, and the
// user stays in control of the store relationship.

import { Linking, Platform } from 'react-native';
import { supabase } from '../api/supabase';

export type SubscriptionTier = 'free' | 'plus' | 'founding_supporter';

export type BillingPeriod = 'monthly' | 'yearly' | 'one-time';

export type SubscriptionProduct = {
  /** Play Console product id. Proposed ids — Keldon creates these
   *  exact ids in Play Console (see docs/trust-track-2026-12-21.md).
   *  Nothing in the app depends on them existing yet. */
  id: string;
  tier: SubscriptionTier;
  title: string;
  /** Display price from ADR-002. The store is the source of truth at
   *  purchase time; this label is only ever shown in "not available
   *  yet" copy, never as a charge. */
  priceLabel: string;
  billingPeriod: BillingPeriod;
  description: string;
};

/** The Lighthouse Plus catalogue, exactly as ADR-002 v1.2 decided it
 *  ($1.99/mo, $19/yr, Founding Supporter lifetime). The pricing
 *  conflict with doc 14 (€4.99/mo, €39.99/yr, no lifetime) is NOT
 *  resolved here — ADR-002 is the working assumption, per the trust
 *  track brief, and the conflict still needs Keldon's decision before
 *  launch. Note the Supporter price is a range ($49–79): a product
 *  needs one price, so the range must collapse to a single number
 *  when the product is created. */
export const SUBSCRIPTION_PRODUCTS: SubscriptionProduct[] = [
  {
    id: 'lighthouse_plus_monthly',
    tier: 'plus',
    title: 'Lighthouse Plus — Monthly',
    priceLabel: '$1.99/month',
    billingPeriod: 'monthly',
    description: 'Deeper reflection tools, month to month. Cancel anytime.',
  },
  {
    id: 'lighthouse_plus_yearly',
    tier: 'plus',
    title: 'Lighthouse Plus — Yearly',
    priceLabel: '$19/year',
    billingPeriod: 'yearly',
    description: 'Deeper reflection tools for a year. Cancel anytime.',
  },
  {
    id: 'founding_supporter_lifetime',
    tier: 'founding_supporter',
    title: 'Founding Supporter',
    priceLabel: '$49–$79 one-time',
    billingPeriod: 'one-time',
    description: 'Lifetime Lighthouse Plus, one payment, for the people who believed first.',
  },
];

export type StoreResult =
  | { ok: true }
  | {
      ok: false;
      code:
        | 'STORE_NOT_CONFIGURED'
        | 'USER_CANCELLED'
        | 'STORE_ERROR'
        | 'NOTHING_TO_RESTORE';
      message?: string;
    };

/** The seam a real store implementation plugs into. Kept deliberately
 *  small: products, purchase, restore. No receipt handling here —
 *  receipts are verified server-side (see the module header), never
 *  trusted from the client. */
export interface SubscriptionStore {
  readonly name: string;
  getProducts(): Promise<SubscriptionProduct[]>;
  purchase(productId: string): Promise<StoreResult>;
  restorePurchases(): Promise<StoreResult>;
}

/** The only store that exists today. Every call answers honestly that
 *  no store is wired up — so no code path in the app can ever take
 *  money, show a fake price, or pretend a purchase happened. */
class NotConfiguredStore implements SubscriptionStore {
  readonly name = 'not-configured';

  async getProducts(): Promise<SubscriptionProduct[]> {
    return [...SUBSCRIPTION_PRODUCTS];
  }

  async purchase(_productId: string): Promise<StoreResult> {
    return {
      ok: false,
      code: 'STORE_NOT_CONFIGURED',
      message: 'No store is connected yet.',
    };
  }

  async restorePurchases(): Promise<StoreResult> {
    return {
      ok: false,
      code: 'STORE_NOT_CONFIGURED',
      message: 'No store is connected yet.',
    };
  }
}

let registeredStore: SubscriptionStore = new NotConfiguredStore();

/** Register the real store implementation (react-native-iap or
 *  RevenueCat) once Play Console products exist. Deliberately a
 *  runtime registration, not a build flag: the same build must behave
 *  honestly with and without a store. */
export function registerSubscriptionStore(store: SubscriptionStore): void {
  registeredStore = store;
}

export function getSubscriptionStore(): SubscriptionStore {
  return registeredStore;
}

export function isStoreConfigured(): boolean {
  return registeredStore.name !== 'not-configured';
}

/** Read the user's current tier from the subscriptions table (the
 *  only thing the client is allowed to read — RLS is SELECT-only).
 *  Absent row means free. */
export async function fetchSubscriptionTier(): Promise<SubscriptionTier> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return 'free';

  const { data, error } = await supabase
    .from('subscriptions')
    .select('tier')
    .eq('user_id', user.id)
    .single();

  // PGRST116 = no rows found: a user who never subscribed has no row.
  if (error && error.code !== 'PGRST116') throw error;
  return (data as { tier: SubscriptionTier } | null)?.tier ?? 'free';
}

/** Attempt a purchase through the registered store. Today this always
 *  returns STORE_NOT_CONFIGURED — the honest answer, surfaced to the
 *  user as "not available yet", never as a fake checkout. */
export async function purchaseProduct(productId: string): Promise<StoreResult> {
  return registeredStore.purchase(productId);
}

/** Restore result: success always carries the tier read back from the
 *  server afterwards, so the caller never has to guess whether the
 *  store's answer took effect. */
export type RestoreResult =
  | { ok: true; tier: SubscriptionTier }
  | {
      ok: false;
      code:
        | 'STORE_NOT_CONFIGURED'
        | 'USER_CANCELLED'
        | 'STORE_ERROR'
        | 'NOTHING_TO_RESTORE';
      message?: string;
    };

/** Restore purchases: asks the store to re-issue entitlements, then
 *  re-reads the tier from the server (the tier is the source of
 *  truth, not the store's answer — the server row only changes via
 *  the verified webhook). Returns NOTHING_TO_RESTORE when the store
 *  answered but the tier is still free. */
export async function restorePurchases(): Promise<RestoreResult> {
  const result = await registeredStore.restorePurchases();
  if (!result.ok) return result;
  const tier = await fetchSubscriptionTier();
  if (tier === 'free') {
    return {
      ok: false,
      code: 'NOTHING_TO_RESTORE',
      message: 'No purchases were found for this account.',
    };
  }
  return { ok: true, tier };
}

/** Open the store's subscription management page — the cancel path.
 *  Google Play subscriptions on Android, App Store subscriptions on
 *  iOS. This is a plain link to the store the user already trusts;
 *  Lighthouse never interposes its own cancel screens. Returns false
 *  when the link could not be opened. */
export async function openManageSubscription(): Promise<boolean> {
  const url =
    Platform.OS === 'ios'
      ? 'https://apps.apple.com/account/subscriptions'
      : 'https://play.google.com/store/account/subscriptions';
  const supported = await Linking.canOpenURL(url);
  if (!supported) return false;
  await Linking.openURL(url);
  return true;
}
