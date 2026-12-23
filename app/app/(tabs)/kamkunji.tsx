// Kamkunji — the gathering (v1, 22 Dec 2026).
//
// The wider community feed, feed-first: newest practice-led posts,
// filterable by practice circle and by country circle. Circles are
// lenses on the one feed, not separate rooms — a post is written once,
// tagged to a circle (or to the open feed), and the filter just
// changes the lens.
//
// The feed is PulseChat's live feed (get-live-feed), today's posts
// only — it resets at midnight UTC, like PulseChat's daily pulse.
// Posts are anonymous: the feed carries no author, so a post shows
// the pseudonym only when it is one of MY posts (recorded
// device-locally on submit — see community.ts). Everyone else's post
// shows as "Someone in the gathering".
//
// Composer rules (hard):
// - Starts blank. It NEVER pre-fills from entries — there is no code
//   path from an entry to this composer, by design.
// - 10–500 characters (PulseChat's own limit, enforced server-side).
// - Crisis tripwire first: if the text signals self-harm or crisis,
//   the post is NOT sent. The user sees care resources for their
//   country instead, and peers never see a medical answer.
// - Emotion is one of PulseChat's 6, picked by the user (the server
//   would otherwise guess with AI — the user's own choice is better
//   here, and it is one less surprise).
//
// Reactions reuse PulseChat's 6 emotions plus "this helped", stored
// on this phone only (see community.ts) — no public like counts,
// ever. A report hides the post on this phone immediately; there is
// no report endpoint on PulseChat yet, so the UI says "hidden for
// you" and never claims a moderator was notified.
//
// No DMs, no real names, no entry text. Joining is opt-in: without a
// pseudonym this tab shows the join screen, and nothing is sent
// anywhere until the user joins.

import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  Pressable,
  TextInput,
  ActivityIndicator,
  Alert,
  RefreshControl,
  ScrollView,
  Linking,
} from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useContent, getLocale } from '@/src/lib/locale';
import { LighthousePaper, LighthouseRadii, LighthouseFonts } from '@/src/constants/LighthouseTheme';
import { useColorScheme } from '@/src/components/useColorScheme';
import { reportError } from '@/src/lib/errorReporting';
import {
  fetchKamkunjiFeed,
  submitKamkunjiPost,
  type KamkunjiFeedPost,
  type PulseChatEmotion,
} from '@/src/lib/pulseChatApi';
import {
  loadCommunityIdentity,
  loadJoinedCircles,
  saveCommunityIdentity,
  saveJoinedCircles,
  loadMyReactions,
  loadMyPosts,
  recordMyPost,
  toggleMyReaction,
  suggestPseudonym,
  validatePseudonym,
  visibleCircles,
  circleById,
  SEED_CIRCLES,
  OPEN_FEED_REGION,
  KAMKUNJI_EMOTIONS,
  type CommunityIdentity,
  type KamkunjiReaction,
  type MyPostRecord,
} from '@/src/lib/community';
import {
  looksLikeCrisis,
  careResourcesFor,
  reportPost,
  loadReportedPostIds,
} from '@/src/lib/moderation';

type Filter = 'all' | string; // 'all', a practice-circle id, or a country-circle id

const EMOTION_ICON: Record<string, string> = {
  joy: '😊',
  hope: '🌅',
  sadness: '🌧️',
  fear: '👁️',
  anger: '🔥',
  apathy: '—',
};

function timeAgo(iso: string): string {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return '';
  const minutes = Math.max(0, Math.floor((Date.now() - then) / 60000));
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

export default function KamkunjiScreen() {
  const colorScheme = useColorScheme();
  const colors = LighthousePaper[colorScheme === 'dark' ? 'dark' : 'light'];
  const content = useContent();

  const [identity, setIdentity] = useState<CommunityIdentity | null>(null);
  const [identityLoaded, setIdentityLoaded] = useState(false);
  const [joined, setJoined] = useState<string[]>([]);
  const [posts, setPosts] = useState<KamkunjiFeedPost[]>([]);
  const [feedState, setFeedState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<Filter>('all');
  const [reported, setReported] = useState<string[]>([]);
  const [myReactions, setMyReactions] = useState<Record<string, KamkunjiReaction>>({});
  const [myPosts, setMyPosts] = useState<Record<string, MyPostRecord>>({});

  // Join form (shown when there is no identity yet).
  const [pseudonym, setPseudonym] = useState('');
  const [joinBusy, setJoinBusy] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);

  // Composer.
  const [draft, setDraft] = useState('');
  const [draftEmotion, setDraftEmotion] = useState<PulseChatEmotion>('hope');
  const [draftCircle, setDraftCircle] = useState<string>('open');
  const [posting, setPosting] = useState(false);

  const loadFeed = useCallback(async () => {
    setFeedState('loading');
    const result = await fetchKamkunjiFeed();
    if (result.ok) {
      setPosts(result.posts);
      setFeedState('ready');
    } else {
      setFeedState('error');
    }
  }, []);

  const loadAll = useCallback(async () => {
    const [id, circles, reactions, mine, reportedIds] = await Promise.all([
      loadCommunityIdentity(),
      loadJoinedCircles(),
      loadMyReactions(),
      loadMyPosts(),
      loadReportedPostIds(),
    ]);
    setIdentity(id);
    setJoined(circles);
    setMyReactions(reactions);
    setMyPosts(mine);
    setReported(reportedIds);
    setIdentityLoaded(true);
    if (id) {
      setPseudonym(id.pseudonym);
      await loadFeed();
    }
  }, [loadFeed]);

  useFocusEffect(
    useCallback(() => {
      loadAll();
    }, [loadAll]),
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadFeed();
    setRefreshing(false);
  }, [loadFeed]);

  // --- Join ---------------------------------------------------------------

  const handleJoin = async () => {
    const problem = validatePseudonym(pseudonym);
    if (problem) {
      const errors = content.ui.kamkunji.joinError as Record<string, string>;
      setJoinError(errors[problem] ?? content.ui.kamkunji.joinError.generic);
      return;
    }
    setJoinBusy(true);
    try {
      const saved = await saveCommunityIdentity(pseudonym, null, null);
      setIdentity(saved);
      setJoinError(null);
      await loadFeed();
    } catch (e) {
      reportError(e, 'kamkunji-join');
      setJoinError(content.ui.kamkunji.joinError.generic);
    } finally {
      setJoinBusy(false);
    }
  };

  // --- Circles --------------------------------------------------------------

  const handleToggleCircle = async (circleId: string) => {
    const next = joined.includes(circleId)
      ? joined.filter((id) => id !== circleId)
      : [...joined, circleId];
    setJoined(next);
    await saveJoinedCircles(next);
  };

  // --- Post -----------------------------------------------------------------

  const showCareResources = () => {
    const resources = careResourcesFor(identity?.country ?? null);
    Alert.alert(
      content.ui.kamkunji.crisisTitle,
      content.ui.kamkunji.crisisMessage,
      [
        ...resources.map((resource) => ({
          text: resource.name,
          onPress: () => {
            if (resource.link) Linking.openURL(resource.link).catch(() => {});
          },
        })),
        { text: content.ui.common.close, style: 'cancel' },
      ],
    );
  };

  const handlePost = async () => {
    if (!identity || posting) return;
    const text = draft.trim();
    if (text.length < 10) {
      Alert.alert(content.ui.kamkunji.tooShortTitle, content.ui.kamkunji.tooShortMessage);
      return;
    }
    if (text.length > 500) {
      Alert.alert(content.ui.kamkunji.tooLongTitle, content.ui.kamkunji.tooLongMessage);
      return;
    }
    // Crisis tripwire: never send, never shame — route to care.
    if (looksLikeCrisis(text)) {
      showCareResources();
      return;
    }
    setPosting(true);
    try {
      const circle = draftCircle === 'open' ? null : circleById(draftCircle);
      const region = circle ? circle.region : OPEN_FEED_REGION;
      const result = await submitKamkunjiPost({
        text,
        emotion: draftEmotion,
        region,
        country: identity.country === 'DE' ? 'Germany' : identity.country === 'KE' ? 'Kenya' : null,
        countryCode: identity.country ?? null,
        fingerprint: identity.communityId,
        langCode: getLocale(),
      });
      if (!result.ok) {
        if (result.reason === 'rate-limited') {
          Alert.alert(content.ui.kamkunji.rateLimitedTitle, content.ui.kamkunji.rateLimitedMessage);
        } else {
          Alert.alert(content.ui.kamkunji.postFailedTitle, content.ui.kamkunji.postFailedMessage);
        }
        return;
      }
      await recordMyPost(result.postId, { pseudonym: identity.pseudonym, region });
      setMyPosts((current) => ({
        ...current,
        [result.postId]: { pseudonym: identity.pseudonym, region },
      }));
      setDraft('');
      setDraftCircle('open');
      await loadFeed();
    } catch (e) {
      reportError(e, 'kamkunji-post');
      Alert.alert(content.ui.kamkunji.postFailedTitle, content.ui.kamkunji.postFailedMessage);
    } finally {
      setPosting(false);
    }
  };

  // --- Reactions / report -----------------------------------------------------

  const handleReact = async (postId: string, reaction: KamkunjiReaction) => {
    const next = await toggleMyReaction(postId, reaction);
    setMyReactions((current) => {
      const copy = { ...current };
      if (next === null) delete copy[postId];
      else copy[postId] = next;
      return copy;
    });
  };

  const handlePostOptions = (post: KamkunjiFeedPost) => {
    Alert.alert(
      content.ui.kamkunji.postOptionsTitle,
      undefined,
      [
        {
          text: content.ui.kamkunji.reportButton,
          onPress: async () => {
            await reportPost(post.id);
            setReported((current) => [...current, post.id]);
          },
        },
        { text: content.ui.common.cancel, style: 'cancel' },
      ],
    );
  };

  // --- Filtering --------------------------------------------------------------

  const circles = visibleCircles(identity);
  const practiceCircles = circles.filter((c) => c.kind === 'practice');

  const visiblePosts = posts.filter((post) => {
    // Reported posts are hidden on this phone. There is no author
    // label to block against — PulseChat posts are anonymous — so
    // the block list is not consulted here (see moderation.ts).
    if (reported.includes(post.id)) return false;
    if (looksLikeCrisis(post.text)) return false; // Hidden behind the care card below instead.
    if (filter === 'all') return true;
    const circle = circleById(filter);
    if (!circle) return true;
    if (circle.kind === 'practice') return post.region === circle.region;
    if (circle.kind === 'country') {
      const code = circle.id === 'country-de' ? 'DE' : 'KE';
      return post.country_code === code;
    }
    return true;
  });

  const crisisPosts = posts.filter((post) => looksLikeCrisis(post.text));

  // --- Render -------------------------------------------------------------------

  if (!identityLoaded) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator color={colors.oceanAccent} />
      </View>
    );
  }

  // Not joined yet: the join screen. Nothing is sent anywhere until
  // the user picks a pseudonym and joins.
  if (!identity) {
    return (
      <ScrollView
        style={[styles.container, { backgroundColor: colors.background }]}
        contentContainerStyle={styles.joinContent}
      >
        <Text style={[styles.title, { color: colors.text, fontFamily: LighthouseFonts.heading }]}>
          {content.ui.kamkunji.title}
        </Text>
        <Text style={[styles.subtitle, { color: colors.secondaryText }]}>
          {content.ui.kamkunji.subtitle}
        </Text>
        <Text style={[styles.promise, { color: colors.text }]}>
          {content.ui.kamkunji.promise}
        </Text>
        <TextInput
          style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.card }]}
          placeholder={content.ui.kamkunji.pseudonymPlaceholder}
          placeholderTextColor={colors.secondaryText}
          accessibilityLabel={content.ui.kamkunji.pseudonymA11y}
          value={pseudonym}
          onChangeText={(value) => {
            setPseudonym(value);
            setJoinError(null);
          }}
          autoCapitalize="words"
          maxLength={24}
        />
        <Pressable
          style={[styles.suggestButton, { borderColor: colors.border }]}
          onPress={() => {
            setPseudonym(suggestPseudonym());
            setJoinError(null);
          }}
          accessibilityRole="button"
          accessibilityLabel={content.ui.kamkunji.suggestA11y}
        >
          <Text style={[styles.suggestButtonText, { color: colors.oceanAccent }]}>
            {content.ui.kamkunji.suggestButton}
          </Text>
        </Pressable>
        {joinError ? (
          <Text style={[styles.errorText, { color: colors.dangerAccent }]}>{joinError}</Text>
        ) : null}
        <Pressable
          style={[styles.joinButton, { backgroundColor: colors.sage, opacity: joinBusy ? 0.5 : 1 }]}
          onPress={handleJoin}
          disabled={joinBusy}
          accessibilityRole="button"
          accessibilityLabel={content.ui.kamkunji.joinA11y}
        >
          {joinBusy ? (
            <ActivityIndicator color="#2F3A45" size="small" />
          ) : (
            <Text style={styles.joinButtonText}>{content.ui.kamkunji.joinButton}</Text>
          )}
        </Pressable>
        <Text style={[styles.joinNote, { color: colors.secondaryText }]}>
          {content.ui.kamkunji.joinNote}
        </Text>
      </ScrollView>
    );
  }

  const filterChips: { id: Filter; label: string }[] = [
    { id: 'all', label: content.ui.kamkunji.filterAll },
    ...joined
      .map((id) => circleById(id))
      .filter((c): c is NonNullable<typeof c> => !!c)
      .map((c) => ({
        id: c.id,
        label: getLocale() === 'de' ? c.nameDe : c.name,
      })),
  ];

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={styles.header}>
        <Text style={[styles.title, { color: colors.text, fontFamily: LighthouseFonts.heading }]}>
          {content.ui.kamkunji.title}
        </Text>
        <Text style={[styles.subtitle, { color: colors.secondaryText }]}>
          {content.ui.kamkunji.subtitle}
        </Text>
      </View>

      {/* Circles as lenses: joining opts into the lens and its
          moderators; leaving removes the lens only. */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.circleRow}
        contentContainerStyle={styles.circleRowContent}
      >
        {circles.map((circle) => {
          const isJoined = joined.includes(circle.id);
          const label = getLocale() === 'de' ? circle.nameDe : circle.name;
          return (
            <Pressable
              key={circle.id}
              style={[
                styles.circleChip,
                {
                  borderColor: isJoined ? colors.oceanAccent : colors.border,
                  backgroundColor: isJoined ? colors.card : 'transparent',
                },
              ]}
              onPress={() => handleToggleCircle(circle.id)}
              accessibilityRole="button"
              accessibilityState={{ selected: isJoined }}
              accessibilityLabel={`${label} — ${isJoined ? content.ui.kamkunji.joinedLabel : content.ui.kamkunji.joinCircleLabel}`}
            >
              <Text style={{ color: isJoined ? colors.text : colors.secondaryText }}>
                {isJoined ? '✓ ' : '+ '}{label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* Filter chips: the open feed, then each joined circle. */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.filterRow}
        contentContainerStyle={styles.circleRowContent}
      >
        {filterChips.map((chip) => {
          const selected = filter === chip.id;
          return (
            <Pressable
              key={chip.id}
              style={[
                styles.filterChip,
                {
                  backgroundColor: selected ? colors.sage : 'transparent',
                  borderColor: colors.border,
                },
              ]}
              onPress={() => setFilter(chip.id)}
              accessibilityRole="button"
              accessibilityState={{ selected }}
            >
              <Text style={{ color: selected ? '#2F3A45' : colors.secondaryText, fontWeight: selected ? '600' : '400' }}>
                {chip.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* Composer — starts blank, never pre-fills from entries. */}
      <View style={[styles.composer, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <TextInput
          style={[styles.composerInput, { color: colors.text }]}
          placeholder={content.ui.kamkunji.composerPlaceholder}
          placeholderTextColor={colors.secondaryText}
          accessibilityLabel={content.ui.kamkunji.composerA11y}
          multiline
          value={draft}
          onChangeText={setDraft}
          maxLength={500}
        />
        <View style={styles.composerRow}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            {KAMKUNJI_EMOTIONS.map((emotion) => {
              const selected = draftEmotion === emotion.id;
              return (
                <Pressable
                  key={emotion.id}
                  style={[
                    styles.emotionChip,
                    { borderColor: selected ? colors.oceanAccent : colors.border },
                  ]}
                  onPress={() => setDraftEmotion(emotion.id)}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  accessibilityLabel={getLocale() === 'de' ? emotion.labelDe : emotion.label}
                >
                  <Text>{emotion.icon}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
          <Text style={{ color: colors.secondaryText, fontSize: 12 }}>
            {draft.length}/500
          </Text>
        </View>
        <View style={styles.composerRow}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <Pressable
              style={[styles.circleChip, { borderColor: draftCircle === 'open' ? colors.oceanAccent : colors.border }]}
              onPress={() => setDraftCircle('open')}
              accessibilityRole="button"
              accessibilityState={{ selected: draftCircle === 'open' }}
            >
              <Text style={{ color: colors.text }}>{content.ui.kamkunji.filterAll}</Text>
            </Pressable>
            {practiceCircles
              .filter((c) => joined.includes(c.id))
              .map((circle) => (
                <Pressable
                  key={circle.id}
                  style={[styles.circleChip, { borderColor: draftCircle === circle.id ? colors.oceanAccent : colors.border }]}
                  onPress={() => setDraftCircle(circle.id)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: draftCircle === circle.id }}
                >
                  <Text style={{ color: colors.text }}>
                    {getLocale() === 'de' ? circle.nameDe : circle.name}
                  </Text>
                </Pressable>
              ))}
          </ScrollView>
          <Pressable
            style={[styles.postButton, { backgroundColor: colors.sage, opacity: posting || draft.trim().length < 10 ? 0.5 : 1 }]}
            onPress={handlePost}
            disabled={posting || draft.trim().length < 10}
            accessibilityRole="button"
            accessibilityLabel={content.ui.kamkunji.postA11y}
          >
            {posting ? (
              <ActivityIndicator color="#2F3A45" size="small" />
            ) : (
              <Text style={styles.postButtonText}>{content.ui.kamkunji.postButton}</Text>
            )}
          </Pressable>
        </View>
        <Text style={[styles.composerHint, { color: colors.secondaryText }]}>
          {content.ui.kamkunji.composerHint}
        </Text>
      </View>

      {/* A flagged post is never shown as a normal post: the care card
          takes its place, with resources for the user's country. */}
      {crisisPosts.length > 0 ? (
        <View style={[styles.careCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.careTitle, { color: colors.text }]}>
            {content.ui.kamkunji.crisisTitle}
          </Text>
          <Text style={[styles.careBody, { color: colors.secondaryText }]}>
            {content.ui.kamkunji.crisisFeedNote}
          </Text>
          {careResourcesFor(identity.country).map((resource) => (
            <Pressable
              key={resource.name}
              onPress={() => {
                if (resource.link) Linking.openURL(resource.link).catch(() => {});
              }}
            >
              <Text style={[styles.careLink, { color: colors.oceanAccent }]}>
                {resource.name} — {resource.detail}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}

      {feedState === 'loading' ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.oceanAccent} />
        </View>
      ) : feedState === 'error' ? (
        <View style={styles.center}>
          <Text style={[styles.emptyText, { color: colors.secondaryText }]}>
            {content.ui.kamkunji.feedError}
          </Text>
          <Pressable
            style={[styles.secondaryButton, { borderColor: colors.border }]}
            onPress={loadFeed}
            accessibilityRole="button"
          >
            <Text style={{ color: colors.oceanAccent }}>{content.ui.kamkunji.retryButton}</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          data={visiblePosts}
          keyExtractor={(item) => item.id}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          ListEmptyComponent={
            <Text style={[styles.emptyText, { color: colors.secondaryText }]}>
              {content.ui.kamkunji.feedEmpty}
            </Text>
          }
          renderItem={({ item }) => {
            const mine = myPosts[item.id];
            const author = mine ? mine.pseudonym : content.ui.kamkunji.anonymousAuthor;
            const circle = SEED_CIRCLES.find((c) => c.region === item.region);
            const circleLabel = circle
              ? getLocale() === 'de'
                ? circle.nameDe
                : circle.name
              : null;
            const myReaction = myReactions[item.id];
            return (
              <View style={[styles.post, { backgroundColor: colors.card, borderColor: colors.border, shadowColor: colors.shadow }]}>
                <View style={styles.postHeader}>
                  <Text style={{ color: colors.secondaryText, fontSize: 14 }}>
                    {EMOTION_ICON[item.emotion] ?? '🌅'} {author}
                    {circleLabel ? ` · ${circleLabel}` : ''}
                    {item.country_code && item.country_code !== 'XX' ? ` · ${item.country_code}` : ''}
                  </Text>
                  <Text style={{ color: colors.secondaryText, fontSize: 12 }}>{timeAgo(item.posted_at)}</Text>
                </View>
                <Text style={[styles.postText, { color: colors.text }]}>{item.text}</Text>
                <View style={styles.reactionRow}>
                  {KAMKUNJI_EMOTIONS.map((emotion) => {
                    const selected = myReaction === emotion.id;
                    return (
                      <Pressable
                        key={emotion.id}
                        style={[
                          styles.reactionChip,
                          { borderColor: selected ? colors.oceanAccent : colors.border },
                        ]}
                        onPress={() => handleReact(item.id, emotion.id)}
                        accessibilityRole="button"
                        accessibilityState={{ selected }}
                        accessibilityLabel={`${getLocale() === 'de' ? emotion.labelDe : emotion.label}`}
                      >
                        <Text>{emotion.icon}</Text>
                      </Pressable>
                    );
                  })}
                  <Pressable
                    style={[
                      styles.helpedChip,
                      { borderColor: myReaction === 'helped' ? colors.oceanAccent : colors.border },
                    ]}
                    onPress={() => handleReact(item.id, 'helped')}
                    accessibilityRole="button"
                    accessibilityState={{ selected: myReaction === 'helped' }}
                    accessibilityLabel={content.ui.kamkunji.helpedA11y}
                  >
                    <Text style={{ color: myReaction === 'helped' ? colors.text : colors.secondaryText, fontSize: 13 }}>
                      {content.ui.kamkunji.helpedLabel}
                    </Text>
                  </Pressable>
                  <Pressable
                    style={styles.optionsButton}
                    onPress={() => handlePostOptions(item)}
                    accessibilityRole="button"
                    accessibilityLabel={content.ui.kamkunji.postOptionsA11y}
                    hitSlop={8}
                  >
                    <Text style={{ color: colors.secondaryText }}>···</Text>
                  </Pressable>
                </View>
              </View>
            );
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 20,
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  header: {
    marginTop: 10,
    marginBottom: 12,
  },
  title: {
    fontSize: 28,
  },
  subtitle: {
    fontSize: 15,
    marginTop: 4,
  },
  joinContent: {
    padding: 20,
    paddingTop: 60,
  },
  promise: {
    fontSize: 15,
    lineHeight: 22,
    marginBottom: 24,
  },
  input: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 14,
    padding: 15,
    fontSize: 18,
    marginBottom: 12,
  },
  suggestButton: {
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    marginBottom: 12,
  },
  suggestButtonText: {
    fontSize: 15,
    fontWeight: '600',
  },
  errorText: {
    fontSize: 14,
    marginBottom: 12,
  },
  joinButton: {
    padding: 15,
    borderRadius: 14,
    alignItems: 'center',
  },
  joinButtonText: {
    color: '#2F3A45',
    fontSize: 16,
    fontWeight: '600',
  },
  joinNote: {
    marginTop: 16,
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
  },
  circleRow: {
    marginBottom: 8,
  },
  circleRowContent: {
    gap: 8,
    paddingRight: 8,
  },
  filterRow: {
    marginBottom: 12,
  },
  circleChip: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 16,
    borderWidth: 1,
  },
  filterChip: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 16,
    borderWidth: 1,
  },
  composer: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: LighthouseRadii.card,
    padding: 12,
    marginBottom: 16,
  },
  composerInput: {
    fontSize: 16,
    lineHeight: 22,
    minHeight: 64,
    textAlignVertical: 'top',
  },
  composerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
    gap: 8,
  },
  emotionChip: {
    padding: 8,
    borderRadius: 16,
    borderWidth: 1,
    marginRight: 6,
  },
  postButton: {
    paddingVertical: 10,
    paddingHorizontal: 18,
    borderRadius: 14,
  },
  postButtonText: {
    color: '#2F3A45',
    fontWeight: '600',
  },
  composerHint: {
    fontSize: 12,
    lineHeight: 17,
    marginTop: 8,
    fontStyle: 'italic',
  },
  careCard: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: LighthouseRadii.card,
    padding: 16,
    marginBottom: 16,
  },
  careTitle: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 6,
  },
  careBody: {
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 10,
  },
  careLink: {
    fontSize: 14,
    lineHeight: 22,
  },
  post: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: LighthouseRadii.card,
    padding: 16,
    marginBottom: 12,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 1,
    shadowRadius: 8,
    elevation: 1,
  },
  postHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  postText: {
    fontSize: 16,
    lineHeight: 23,
    marginBottom: 12,
  },
  reactionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  reactionChip: {
    paddingVertical: 6,
    paddingHorizontal: 9,
    borderRadius: 14,
    borderWidth: 1,
  },
  helpedChip: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 14,
    borderWidth: 1,
  },
  optionsButton: {
    padding: 6,
    marginLeft: 'auto',
  },
  emptyText: {
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
    padding: 24,
  },
  secondaryButton: {
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    marginTop: 12,
  },
});
