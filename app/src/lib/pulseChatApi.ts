// PulseChat as a remote API (Kamkunji pilot, 22 Dec 2026).
//
// Decision (presented to Keldon, 22 Dec): Lighthouse calls PulseChat's
// live Edge Functions as a remote API — faster to pilot, keeps the
// service boundary — instead of extracting packages/shared as a single
// chat core both apps consume. Community data lives in PulseChat's
// Supabase project; Lighthouse's private entry tables are never
// readable from there, and nothing here ever reads them.
//
// What this client uses, all already deployed on PulseChat:
// - get-live-feed — today's posts (the feed resets at 00:00 UTC, like
//   PulseChat's daily pulse). Filtered by `region`; Kamkunji posts
//   use region `kamkunji` (open feed) or `kamkunji:<circle-id>`.
// - submit-post — anonymous post, 10–500 characters, rate-limited
//   (3/minute, 10/hour per fingerprint, 20/hour per IP — enforced
//   server-side, see its source). `fingerprint` is the community id
//   from community.ts, hashed server-side; the raw value is never
//   stored.
//
// Auth: every PulseChat function runs with verify_jwt=false (see
// pulse-chat/supabase/config.toml), so no key is needed and none is
// held here. That is PulseChat's own public-anonymous design —
// Lighthouse does not widen it: the client sends exactly what the
// user chose to send (post text, emotion, country, circle region)
// and nothing else. No install id, no entry text, no real name.
//
// What this client deliberately does NOT do:
// - Reactions: PulseChat's reactions live behind its Supabase RPCs
//   (get_post_reactions / toggle_post_reaction), which need its anon
//   key. Lighthouse does not hold that key, so v1 reactions are
//   device-local (see community.ts). No like counts are shown either
//   way — the design forbids them.
// - Reporting to moderators: there is no report Edge Function today.
//   Reports are device-local until one ships (see moderation.ts).
// - Enrichment / translation: enrich-post needs PulseChat's cron
//   secret and translate-post is a display-time concern; neither is
//   called from here.
//
// Feed shape note: the feed is TODAY's posts only. A Kamkunji post
// written yesterday is gone from the feed after the midnight UTC
// reset — that is PulseChat's daily rhythm, inherited by the pilot.
// Persistent posts need a Kamkunji table of their own; that is a
// follow-up, not something this client pretends to offer.

export type KamkunjiFeedPost = {
  id: string;
  text: string;
  emotion: string;
  region: string;
  country: string | null;
  country_code: string | null;
  posted_at: string;
  day_id: string;
  parent_id: string | null;
  /** The author label PulseChat stores is not exposed to Lighthouse:
   *  posts are anonymous. The feed shows the pseudonym the user
   *  chose only for the user's OWN posts (matched by id, kept
   *  device-local in community.ts via the returned post_id). */
};

export type PulseChatEmotion = 'joy' | 'hope' | 'sadness' | 'fear' | 'anger' | 'apathy';

// PulseChat Supabase project (public ref from
// pulse-chat/supabase/config.toml — a project ref is not a secret).
const PULSECHAT_FUNCTIONS_BASE =
  'https://lrucwoqorqeywnjtdeif.supabase.co/functions/v1';

const KAMKUNJI_REGIONS = [
  'kamkunji',
  'kamkunji:series-7day',
  'kamkunji:morning-checkin',
  'kamkunji:shared-strength',
];

export type FeedFetchResult =
  | { ok: true; posts: KamkunjiFeedPost[] }
  | { ok: false; reason: 'network' | 'server' };

async function fetchRegion(region: string): Promise<KamkunjiFeedPost[]> {
  const url = `${PULSECHAT_FUNCTIONS_BASE}/get-live-feed?region=${encodeURIComponent(region)}&limit=50`;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`get-live-feed ${response.status}`);
  const body = (await response.json()) as { posts?: KamkunjiFeedPost[] };
  return Array.isArray(body.posts) ? body.posts : [];
}

/** Today's Kamkunji feed, newest first, across the open feed and all
 *  practice circles. One request per region, in parallel — the
 *  regions are exact-match filters server-side. A single region
 *  failing does not fail the feed: the others still show, and the
 *  caller is told only when ALL of them fail. */
export async function fetchKamkunjiFeed(): Promise<FeedFetchResult> {
  const results = await Promise.allSettled(KAMKUNJI_REGIONS.map(fetchRegion));
  const posts = results.flatMap((result) =>
    result.status === 'fulfilled' ? result.value : [],
  );
  if (posts.length === 0 && results.every((r) => r.status === 'rejected')) {
    return { ok: false, reason: 'network' };
  }
  // Newest first; de-duplicate by id in case a post ever matches two
  // regions (it cannot today — region is a single value — but the
  // feed must never show the same post twice).
  const seen = new Set<string>();
  const unique = posts.filter((post) => {
    if (seen.has(post.id)) return false;
    seen.add(post.id);
    return true;
  });
  unique.sort((a, b) => b.posted_at.localeCompare(a.posted_at));
  return { ok: true, posts: unique };
}

export type SubmitPostInput = {
  text: string;
  emotion: PulseChatEmotion;
  /** Practice-circle region, e.g. `kamkunji:morning-checkin`, or
   *  `kamkunji` for the open feed. */
  region: string;
  /** User-picked country, or null for global-only. */
  country: string | null;
  countryCode: string | null;
  /** The community id from community.ts (hashed server-side). */
  fingerprint: string;
  langCode: string | null;
};

export type SubmitPostResult =
  | { ok: true; postId: string; emotion: PulseChatEmotion }
  | { ok: false; reason: 'too-short' | 'too-long' | 'rate-limited' | 'network' | 'server' };

/** Send a Kamkunji post. The text is the user's own fresh words from
 *  the composer — this function never receives entry text, and the
 *  caller (the Kamkunji tab) is responsible for that: the composer
 *  starts blank and nothing pre-fills it. */
export async function submitKamkunjiPost(input: SubmitPostInput): Promise<SubmitPostResult> {
  const text = input.text.trim();
  if (text.length < 10) return { ok: false, reason: 'too-short' };
  if (text.length > 500) return { ok: false, reason: 'too-long' };

  try {
    const response = await fetch(`${PULSECHAT_FUNCTIONS_BASE}/submit-post`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        emotion: input.emotion,
        text,
        region: input.region,
        country: input.country ?? 'Unknown',
        country_code: input.countryCode ?? 'XX',
        continent: 'Unknown',
        lang_code: input.langCode,
        fingerprint: input.fingerprint,
      }),
    });
    if (response.status === 429) return { ok: false, reason: 'rate-limited' };
    if (!response.ok) return { ok: false, reason: 'server' };
    const body = (await response.json()) as { success?: boolean; post_id?: string; emotion?: string };
    if (!body.success || !body.post_id) return { ok: false, reason: 'server' };
    return { ok: true, postId: body.post_id, emotion: (body.emotion as PulseChatEmotion) ?? input.emotion };
  } catch {
    return { ok: false, reason: 'network' };
  }
}
