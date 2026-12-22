// Moderation minimum for Kamkunji v1 (22 Dec 2026).
//
// Three layers, in order of strength:
// 1. Automated flagging (this file): a small, plain-language keyword
//    screen in English and German. It runs on the device BEFORE a post
//    is sent and on every post the feed shows. It is a tripwire, not a
//    diagnosis — it cannot tell a crisis from a quote, so it never
//    deletes or shames; it routes to care.
// 2. Report / block (this file, device-local): a report hides the post
//    on this phone immediately and records it for the moderators; a
//    block hides everything from that author (by the post's author
//    label — posts are anonymous, so the block key is the pseudonym
//    shown with the post). Server-side moderation (a report endpoint
//    on PulseChat, per-circle human moderators starting with Keldon +
//    a small team) is the follow-up: there is no report Edge Function
//    today, so a report cannot yet reach a moderator. The UI says so
//    plainly — "hidden for you" — and never claims a moderator was
//    notified.
// 3. Crisis routing: a post that signals self-harm or crisis is never
//    answered by peers as medical advice. The composer refuses to send
//    it and shows care resources for the user's country instead; a
//    flagged post in the feed is hidden behind a care card with the
//    same resources. Peers never see a "you should" medical answer.
//
// No DMs, so there is nothing private to moderate — everything is in
// the open feed, where moderation can see it.

import AsyncStorage from '@react-native-async-storage/async-storage';
import type { CommunityCountry } from './community';

// --- Crisis detection ------------------------------------------------------
// Plain words and phrases, English + German. Deliberately narrow:
// "I want to die", not "dying" — a wide net would flag every hard
// day, and a hard day is exactly what Kamkunji is for.

const CRISIS_PATTERNS: RegExp[] = [
  /\bkill myself\b/i,
  /\b(kill|end) (my|me)\b/i,
  /\bwant to die\b/i,
  /\b(don't|do not|dont) want to (live|be here|go on)\b/i,
  /\bsuicid(e|al)\b/i,
  /\bself[- ]?harm\b/i,
  /\bhurt myself\b/i,
  /\bno reason to live\b/i,
  /\bbetter off dead\b/i,
  /\bich will (nicht mehr leben|sterben)\b/i,
  /\bselbstmord\b/i,
  /\bmich (umbringen|töten)\b/i,
  /\bwill nicht mehr (leben|weitermachen)\b/i,
  /\bkeinen grund (mehr )?(zu leben|weiterzumachen)\b/i,
  /\bselbstverletz/i,
  /\bmir weh tun\b/i,
];

export function looksLikeCrisis(text: string): boolean {
  return CRISIS_PATTERNS.some((pattern) => pattern.test(text));
}

// --- Care resources ----------------------------------------------------------

export type CareResource = {
  name: string;
  detail: string;
  /** A tel: link where one exists; null for a website. */
  link: string | null;
};

const CARE_RESOURCES: Record<string, CareResource[]> = {
  DE: [
    {
      name: 'Telefonseelsorge',
      detail: 'Free, confidential, 24 hours a day. Call 0800 111 0 111 or 0800 111 0 222.',
      link: 'tel:08001110111',
    },
    {
      name: 'Nummer gegen Kummer',
      detail: 'For young people: 116 111, free and confidential.',
      link: 'tel:116111',
    },
  ],
  KE: [
    {
      name: 'Befrienders Kenya',
      detail: 'Emotional support by phone: +254 722 178 177.',
      link: 'tel:+254722178177',
    },
    {
      name: 'Kenya Red Cross',
      detail: 'Counselling helpline: 1199, free.',
      link: 'tel:1199',
    },
  ],
};

export const GENERIC_CARE_RESOURCES: CareResource[] = [
  {
    name: 'Find a Helpline',
    detail: 'Free, confidential support lines in your country, in your language.',
    link: 'https://findahelpline.org',
  },
];

/** Resources for the user's picked country first, then the generic
 *  directory. A user with no country picked gets the generic list. */
export function careResourcesFor(country: CommunityCountry | null): CareResource[] {
  if (!country) return GENERIC_CARE_RESOURCES;
  return [...(CARE_RESOURCES[country] ?? []), ...GENERIC_CARE_RESOURCES];
}

// --- Report / block (device-local, v1) -------------------------------------

const REPORTED_KEY = 'lighthouse_community_reported_v1';
const BLOCKED_KEY = 'lighthouse_community_blocked_v1';

async function loadStringList(key: string): Promise<string[]> {
  try {
    const raw = await AsyncStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as string[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function loadReportedPostIds(): Promise<string[]> {
  return loadStringList(REPORTED_KEY);
}

export async function loadBlockedAuthors(): Promise<string[]> {
  return loadStringList(BLOCKED_KEY);
}

/** Report a post: hidden on this phone at once. The report is kept
 *  so it can be sent to the moderators when the report endpoint
 *  ships — until then it is a local record, and the UI must say so. */
export async function reportPost(postId: string): Promise<void> {
  const current = await loadReportedPostIds();
  if (!current.includes(postId)) {
    await AsyncStorage.setItem(REPORTED_KEY, JSON.stringify([...current, postId]));
  }
}

/** Block an author label: every post carrying it is hidden on this
 *  phone. Posts are anonymous, so the key is the pseudonym shown
 *  with the post — a new pseudonym is a new author, which is a known
 *  limit of anonymous blocking, stated here rather than hidden. */
export async function blockAuthor(authorLabel: string): Promise<void> {
  const current = await loadBlockedAuthors();
  if (!current.includes(authorLabel)) {
    await AsyncStorage.setItem(BLOCKED_KEY, JSON.stringify([...current, authorLabel]));
  }
}

export function isPostHidden(
  postId: string,
  authorLabel: string,
  reported: string[],
  blockedAuthors: string[],
): boolean {
  return reported.includes(postId) || blockedAuthors.includes(authorLabel);
}
