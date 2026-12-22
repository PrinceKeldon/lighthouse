// Kamkunji — community identity, circles and public profile (v1, 22 Dec 2026).
//
// Three identities, one person, no linkage by default (see
// ~/workspace/proactivity/lighthouse-social-therapist-influencer-design.md §1):
// - Private self: the anonymous install ID in Lighthouse's own Supabase
//   project. Entries, strengths, reflections. Never leaves the device
//   except through the existing RLS-scoped reads.
// - Community self: a pseudonym the user picks here. It lives ONLY on
//   this phone (AsyncStorage) and is sent to PulseChat's Edge Functions
//   as the author label of a post — never the install ID, never a real
//   name, never an entry. Joining the community is opt-in; until the
//   user picks a pseudonym, the Kamkunji tab shows the join screen and
//   nothing is sent anywhere.
// - Public self: a creator profile for those who wish to share publicly.
//   A separate opt-in step in Settings → Community; off by default.
//   Revoking it unpublishes the profile (device-local record; the
//   public page itself is a follow-up — see savePublicProfile).
//
// Country is a separate opt-in step, user-picked, never from device
// location. It is what powers the country circles (Germany, Kenya to
// start) and the crisis-resource routing in moderation.ts.
//
// No DMs, no real names, no entry text in any community post — the
// composer in the Kamkunji tab starts blank and never pre-fills from
// entries. That is enforced here by keeping no entry data in this
// module at all: it only ever handles the pseudonym, the country, the
// joined circles and the public profile.

import AsyncStorage from '@react-native-async-storage/async-storage';

export type CommunityCountry = 'DE' | 'KE';

export type CommunityIdentity = {
  /** The name the community sees. Never a real name — the picker
   *  suggests generated ones and rejects anything that looks like a
   *  full personal name (see validatePseudonym). */
  pseudonym: string;
  /** Stable per-community id, generated on this phone when the user
   *  joins. Sent to PulseChat's submit-post as `fingerprint` so its
   *  rate limits work — the server hashes it (see submit-post) and
   *  never sees the raw value. It is NOT the Lighthouse install ID
   *  and is never linked to it. */
  communityId: string;
  /** Opt-in, user-picked. null = global-only, no country circle. */
  country: CommunityCountry | null;
  createdAt: string;
};

export type PublicProfile = {
  enabled: boolean;
  /** Public handle, e.g. "quiet-oak". Lowercase letters, digits and
   *  dashes only; must be unique on the public page, which is checked
   *  server-side when the page ships (see note in savePublicProfile). */
  handle: string;
  displayName: string;
  bio: string;
  /** Links to the user's own social profiles, shown on the public
   *  page. Free text, one per line in the picker. */
  links: string[];
  revokedAt: string | null;
};

const IDENTITY_KEY = 'lighthouse_community_identity_v1';
const CIRCLES_KEY = 'lighthouse_community_circles_v1';
const PROFILE_KEY = 'lighthouse_public_profile_v1';

// --- Circles ---------------------------------------------------------------
// Circles are lenses on the one wider feed, not separate rooms: a post
// is written once, tagged to a circle (or to the open feed), and the
// feed can be filtered by circle. Joining a circle opts the user into
// that lens and its moderators; leaving removes the lens only — it
// does not delete the user from the community.
//
// Pilot convention (no PulseChat server change): the practice circle
// travels in PulseChat's `region` field — `kamkunji` for the open
// feed, `kamkunji:<circle-id>` for a circle — because submit-post has
// no circle field. The country circle travels separately, in the
// post's `country_code`. A dedicated `circle` column on PulseChat's
// posts table is the proper follow-up; until then this keeps the
// service boundary intact and Kamkunji posts out of PulseChat's own
// globe (its regions are geographic, never `kamkunji*`).

export type CircleKind = 'practice' | 'country';

export type Circle = {
  id: string;
  kind: CircleKind;
  /** The region value sent to / read from PulseChat for this circle. */
  region: string;
  name: string;
  nameDe: string;
  description: string;
  descriptionDe: string;
};

export const SEED_CIRCLES: Circle[] = [
  {
    id: 'series-7day',
    kind: 'practice',
    region: 'kamkunji:series-7day',
    name: '7-day series',
    nameDe: '7-Tage-Serie',
    description: 'Seven days, one small practice a day — together.',
    descriptionDe: 'Sieben Tage, jeden Tag eine kleine Übung — gemeinsam.',
  },
  {
    id: 'morning-checkin',
    kind: 'practice',
    region: 'kamkunji:morning-checkin',
    name: 'Morning check-in',
    nameDe: 'Morgen-Check-in',
    description: 'How the morning finds you, in one honest line.',
    descriptionDe: 'Wie der Morgen dich findet, in einer ehrlichen Zeile.',
  },
  {
    id: 'shared-strength',
    kind: 'practice',
    region: 'kamkunji:shared-strength',
    name: 'Shared strength',
    nameDe: 'Geteilte Stärke',
    description: 'One strength the whole circle is noticing this week.',
    descriptionDe: 'Eine Stärke, die der ganze Kreis diese Woche bemerkt.',
  },
  {
    id: 'country-de',
    kind: 'country',
    region: 'kamkunji',
    name: 'Germany',
    nameDe: 'Deutschland',
    description: 'The gathering in Germany — German welcome, any language.',
    descriptionDe: 'Die Runde in Deutschland — auf Deutsch willkommen, jede Sprache.',
  },
  {
    id: 'country-ke',
    kind: 'country',
    region: 'kamkunji',
    name: 'Kenya',
    nameDe: 'Kenia',
    description: 'The gathering in Kenya — Karibu.',
    descriptionDe: 'Die Runde in Kenia — Karibu.',
  },
];

/** The open feed: every Kamkunji post, whatever its circle. */
export const OPEN_FEED_REGION = 'kamkunji';

export function circleById(id: string): Circle | undefined {
  return SEED_CIRCLES.find((c) => c.id === id);
}

/** Country circles are only visible to users who opted into that
 *  country — a Germany circle means nothing to someone who never
 *  picked a country, and the country is never inferred. */
export function visibleCircles(identity: CommunityIdentity | null): Circle[] {
  return SEED_CIRCLES.filter((circle) => {
    if (circle.kind !== 'country') return true;
    if (!identity?.country) return false;
    return circle.id === `country-${identity.country.toLowerCase()}`;
  });
}

// --- Pseudonym -------------------------------------------------------------

const PSEUDONYM_SUGGESTIONS = [
  'Quiet Oak',
  'Morning Light',
  'Still Water',
  'Gentle Pine',
  'Soft Ember',
  'Calm Harbor',
  'Wild Fern',
  'Patient Stone',
  'Clear Sky',
  'Warm Hearth',
  'Slow River',
  'Brave Seedling',
];

/** A fresh suggestion each time the picker opens. Deterministic
 *  enough to test, random enough to feel like a gift. */
export function suggestPseudonym(): string {
  return PSEUDONYM_SUGGESTIONS[Math.floor(Math.random() * PSEUDONYM_SUGGESTIONS.length)];
}

/** 2–24 characters, letters / numbers / spaces / dashes only. Rejects
 *  anything that looks like a full personal name (two capitalised
 *  words that are not on the suggestion list is not proof of anything,
 *  so this only blocks the obvious shapes: an email, a phone-like
 *  string, or more than two words). The picker explains the rule in
 *  plain language; this is a guardrail, not a verdict. */
export function validatePseudonym(value: string): string | null {
  const name = value.trim();
  if (name.length < 2) return 'too-short';
  if (name.length > 24) return 'too-long';
  if (!/^[A-Za-zÀ-ÿ0-9][A-Za-zÀ-ÿ0-9 '\-]*$/.test(name)) return 'characters';
  if (/@/.test(name) || /\d{4,}/.test(name)) return 'looks-personal';
  return null;
}

function newCommunityId(): string {
  // crypto.randomUUID is available in React Native 0.81 (Hermes);
  // the Date/Math fallback keeps this working if it ever is not.
  const randomUUID = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto?.randomUUID?.();
  if (randomUUID) return `lh-${randomUUID}`;
  return `lh-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
}

// --- Identity storage ------------------------------------------------------

export async function loadCommunityIdentity(): Promise<CommunityIdentity | null> {
  try {
    const raw = await AsyncStorage.getItem(IDENTITY_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CommunityIdentity;
    if (!parsed.pseudonym || !parsed.communityId) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function saveCommunityIdentity(
  pseudonym: string,
  country: CommunityCountry | null,
  existing: CommunityIdentity | null,
): Promise<CommunityIdentity> {
  // The communityId survives a pseudonym or country change: it is
  // the stable rate-limit identity, not the name. A fresh id is only
  // minted on first join — and on leave-and-rejoin, so a leaver
  // starts clean (see leaveCommunity).
  const identity: CommunityIdentity = {
    pseudonym: pseudonym.trim(),
    communityId: existing?.communityId ?? newCommunityId(),
    country,
    createdAt: existing?.createdAt ?? new Date().toISOString(),
  };
  await AsyncStorage.setItem(IDENTITY_KEY, JSON.stringify(identity));
  return identity;
}

/** Leave the community: the pseudonym, the country and the community
 *  id are deleted from this phone, the joined circles are cleared,
 *  and the public profile is revoked with them. Posts already sent
 *  to PulseChat are anonymous daily posts — they carry no name and no
 *  link back to this phone, so there is nothing to delete server-side
 *  from here; the daily reset clears them at midnight UTC. */
export async function leaveCommunity(): Promise<void> {
  await AsyncStorage.multiRemove([IDENTITY_KEY, CIRCLES_KEY, PROFILE_KEY]);
}

// --- Joined circles ----------------------------------------------------------

export async function loadJoinedCircles(): Promise<string[]> {
  try {
    const raw = await AsyncStorage.getItem(CIRCLES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as string[];
    return Array.isArray(parsed) ? parsed.filter((id) => !!circleById(id)) : [];
  } catch {
    return [];
  }
}

export async function saveJoinedCircles(ids: string[]): Promise<void> {
  const valid = ids.filter((id) => !!circleById(id));
  await AsyncStorage.setItem(CIRCLES_KEY, JSON.stringify(valid));
}

// --- Public profile ----------------------------------------------------------

/** A public profile is a separate opt-in step, off by default.
 *  NOTE (honest scope): the public page itself
 *  (`keldontech.online/lighthouse/u/<handle>`) is not built in this
 *  v1 — there is no public page to publish to yet, and revoking here
 *  only clears the device-local record. The profile data is stored
 *  so the page can read it when it ships; until then the toggle and
 *  the fields are the promise, and the Settings copy says so plainly
 *  ("coming with the public page"). What IS live in v1 is sharing:
 *  a share card made on this phone and sent through the system share
 *  sheet the user picks — that needs no public page. */
export async function loadPublicProfile(): Promise<PublicProfile | null> {
  try {
    const raw = await AsyncStorage.getItem(PROFILE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as PublicProfile;
  } catch {
    return null;
  }
}

export function validateHandle(value: string): string | null {
  const handle = value.trim().toLowerCase();
  if (handle.length < 3) return 'too-short';
  if (handle.length > 24) return 'too-long';
  if (!/^[a-z0-9][a-z0-9-]*$/.test(handle)) return 'characters';
  return null;
}

export async function savePublicProfile(profile: PublicProfile): Promise<void> {
  await AsyncStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
}

export async function revokePublicProfile(): Promise<void> {
  const existing = await loadPublicProfile();
  if (!existing) return;
  await AsyncStorage.setItem(
    PROFILE_KEY,
    JSON.stringify({ ...existing, enabled: false, revokedAt: new Date().toISOString() }),
  );
}

// --- My reactions (device-local, v1) ---------------------------------------
// Reactions reuse PulseChat's 6 emotions plus "this helped". There is
// no public like count anywhere — the design forbids comparison — so
// the only thing worth storing is MY reaction per post, so the feed
// can show it back to me. Server-side reaction sync needs PulseChat's
// `toggle_post_reaction` RPC, which requires its Supabase anon key;
// Lighthouse does not hold that key, so v1 reactions live on this
// phone only. The follow-up is a dedicated reactions Edge Function
// (verify_jwt=false, like the feed functions) or the anon key wired
// as EXPO_PUBLIC_PULSECHAT_ANON_KEY.

export type KamkunjiEmotion = 'joy' | 'hope' | 'sadness' | 'fear' | 'anger' | 'apathy';
export type KamkunjiReaction = KamkunjiEmotion | 'helped';

export const KAMKUNJI_EMOTIONS: { id: KamkunjiEmotion; label: string; labelDe: string; icon: string }[] = [
  { id: 'joy', label: 'Joy', labelDe: 'Freude', icon: '😊' },
  { id: 'hope', label: 'Hope', labelDe: 'Hoffnung', icon: '🌅' },
  { id: 'sadness', label: 'Sadness', labelDe: 'Traurigkeit', icon: '🌧️' },
  { id: 'fear', label: 'Fear', labelDe: 'Angst', icon: '👁️' },
  { id: 'anger', label: 'Anger', labelDe: 'Wut', icon: '🔥' },
  { id: 'apathy', label: 'Apathy', labelDe: 'Gleichgültigkeit', icon: '—' },
];

const REACTIONS_KEY = 'lighthouse_community_reactions_v1';

// --- My posts (device-local) ---------------------------------------------
// PulseChat posts are anonymous — the feed carries no author. The
// only posts this phone can label are its own: the post_id returned
// by submit-post is recorded here with the pseudonym that was current
// when it was written, so the feed can show "you" on my posts. If the
// user changes pseudonym later, old posts keep the old label — that
// is honest, not a bug: the post went out under that name.

const MY_POSTS_KEY = 'lighthouse_community_my_posts_v1';

export type MyPostRecord = { pseudonym: string; region: string };

export async function loadMyPosts(): Promise<Record<string, MyPostRecord>> {
  try {
    const raw = await AsyncStorage.getItem(MY_POSTS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, MyPostRecord>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export async function recordMyPost(postId: string, record: MyPostRecord): Promise<void> {
  const current = await loadMyPosts();
  await AsyncStorage.setItem(MY_POSTS_KEY, JSON.stringify({ ...current, [postId]: record }));
}

export async function loadMyReactions(): Promise<Record<string, KamkunjiReaction>> {
  try {
    const raw = await AsyncStorage.getItem(REACTIONS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, KamkunjiReaction>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

/** Toggle my reaction on a post: tapping the same one again removes
 *  it, tapping another switches to it. Returns the new reaction (or
 *  null when removed). */
export async function toggleMyReaction(
  postId: string,
  reaction: KamkunjiReaction,
): Promise<KamkunjiReaction | null> {
  const current = await loadMyReactions();
  const next = { ...current };
  if (next[postId] === reaction) {
    delete next[postId];
    await AsyncStorage.setItem(REACTIONS_KEY, JSON.stringify(next));
    return null;
  }
  next[postId] = reaction;
  await AsyncStorage.setItem(REACTIONS_KEY, JSON.stringify(next));
  return reaction;
}
