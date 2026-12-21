// Remember+ (S3) — local pattern resurfacing.
//
// Pure functions over entries the app already fetches. No AI, no
// server computation, no model, no storage, no notification: the
// reader's own entries are counted and re-read on this device only,
// and the result is a sentence in human language, never a score.
//
// Two kinds of noticing, both from the same entry list:
//
//   1. A strength pattern — which strength has shown up most in the
//      current calendar month, stated as a plain-language fact
//      ("Courage quietly appeared 12 times this month"). A count is
//      a fact, not a grade: no rank, no streak, no progress bar, no
//      comparison to any other user, no "improving/worsening".
//   2. A resurface — one past entry's own words, from a while back
//      ("Six months ago you wrote…"). The pick is deterministic:
//      the entry closest to six months ago, so the same entry shows
//      until a nearer one exists — no reshuffling, no randomness.
//
// Both return null when there is not enough to say honestly. Silence
// beats a fake insight: a new user, or one entry, sees nothing at
// all — no empty state, no "write more to unlock this".

export type PatternEntry = {
  text: string;
  created_at: string;
  strength_tags: string[];
};

export type StrengthRef = { id: string; name: string };

// A pattern is only worth stating when a strength has shown up at
// least this many times in the current calendar month. One or two
// mentions is a coincidence, not a pattern; three is the smallest
// count that reads as "keeps showing up" without inventing meaning.
export const REMEMBER_PLUS_MIN_MONTHLY_COUNT = 3;

// A resurfaced entry has to be genuinely from a while back — at
// least this many days old — so the app never re-shows yesterday's
// reflection as if it were a memory.
export const REMEMBER_PLUS_MIN_RESURFACE_AGE_DAYS = 30;

export type StrengthPattern = { strengthName: string; count: number };

/**
 * The strength that has appeared most in the current calendar month
 * (local time), or null when no strength reaches the minimum count.
 * Ties go to the strength whose latest entry this month is most
 * recent — deterministic, and it keeps the line about the strength
 * the reader most recently lived. Entries dated in the future (clock
 * skew) and entries tagged with a strength that no longer exists
 * are ignored, never counted.
 */
export function computeStrengthPattern(
  entries: PatternEntry[],
  strengths: StrengthRef[],
  now: Date = new Date(),
): StrengthPattern | null {
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  const nowMs = now.getTime();

  const counts = new Map<string, { count: number; latest: number }>();
  for (const entry of entries) {
    const at = new Date(entry.created_at).getTime();
    if (Number.isNaN(at) || at < monthStart || at > nowMs) continue;
    for (const tagId of entry.strength_tags || []) {
      const seen = counts.get(tagId) ?? { count: 0, latest: 0 };
      seen.count += 1;
      seen.latest = Math.max(seen.latest, at);
      counts.set(tagId, seen);
    }
  }

  let best: { id: string; count: number; latest: number } | null = null;
  for (const [id, seen] of counts) {
    if (seen.count < REMEMBER_PLUS_MIN_MONTHLY_COUNT) continue;
    if (
      !best ||
      seen.count > best.count ||
      (seen.count === best.count && seen.latest > best.latest)
    ) {
      best = { id, count: seen.count, latest: seen.latest };
    }
  }
  if (!best) return null;

  const strength = strengths.find((s) => s.id === best.id);
  if (!strength) return null;
  return { strengthName: strength.name, count: best.count };
}

/**
 * One past entry to resurface — the entry closest to six months ago
 * — or null when there is nothing old enough to show. Candidates
 * must be at least REMEMBER_PLUS_MIN_RESURFACE_AGE_DAYS old, have
 * non-empty text, and must not be the entry the Remember card is
 * already showing (by created_at), so the two cards never quote the
 * same words twice on one screen.
 */
export function pickResurfaceEntry(
  entries: PatternEntry[],
  excludeCreatedAt: string | null,
  now: Date = new Date(),
): PatternEntry | null {
  const minAgeMs = REMEMBER_PLUS_MIN_RESURFACE_AGE_DAYS * 24 * 60 * 60 * 1000;
  const sixMonthsAgo = new Date(
    now.getFullYear(),
    now.getMonth() - 6,
    now.getDate(),
  ).getTime();
  const nowMs = now.getTime();

  let best: PatternEntry | null = null;
  let bestDistance = Infinity;
  for (const entry of entries) {
    const at = new Date(entry.created_at).getTime();
    if (Number.isNaN(at) || at > nowMs) continue;
    if (nowMs - at < minAgeMs) continue;
    if (excludeCreatedAt !== null && entry.created_at === excludeCreatedAt) continue;
    if (!entry.text || !entry.text.trim()) continue;
    const distance = Math.abs(at - sixMonthsAgo);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = entry;
    }
  }
  return best;
}
