// Share card (Kamkunji v1, 22 Dec 2026) — share from an entry, a
// strength, a streak or a completed series.
//
// The rule, from the design doc: a share is always a deliberate
// export of ONE chosen item, with a preview showing exactly what
// will be public, and no entry text included by default — the user
// must type or explicitly approve any personal detail.
//
// How it works:
// - The caller passes the item (kind + headline + subline + the entry
//   text, if there is one). The modal never reads entries itself.
// - Two toggles, both OFF by default: "Include my words" (the entry
//   text) and "Include my name" (the community pseudonym — only
//   offered when the user has joined the community). Nothing is
//   public until the user turns a toggle on and taps Share.
// - The preview IS the card: the same view that gets captured with
//   react-native-view-shot and sent to the system share sheet. What
//   the user sees is byte-for-byte what leaves the phone. The card
//   is an image (PNG) — no text is pasted alongside it except the
//   short caption the user can edit in the share sheet itself.
// - The image leaves the device ONLY through the share sheet the
//   user picks. Nothing is uploaded by this flow. The temporary PNG
//   lives in the app cache under a fixed name and is overwritten by
//   the next share.
// - A public profile is a separate opt-in (Settings → Community).
//   Sharing a card does NOT create or require one, and revoking the
//   profile does not delete images already posted elsewhere — the
//   preview copy says that plainly.
//
// Streak / series kinds: the modal accepts them, but the only live
// entry points in v1 are entry and strength (Strengths screen). There
// is no streak or series surface in the app yet to attach a share
// button to — wiring those is a follow-up once the 7-day series
// circle has completion tracking.

import React, { useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  Pressable,
  Switch,
  ActivityIndicator,
  Alert,
  Share,
  Platform,
} from 'react-native';
import { captureRef } from 'react-native-view-shot';
import * as Sharing from 'expo-sharing';
import { File, Paths } from 'expo-file-system';
import { useContent } from '@/src/lib/locale';
import { LighthousePaper, LighthouseRadii, LighthouseFonts } from '@/src/constants/LighthouseTheme';
import { useColorScheme } from '@/src/components/useColorScheme';
import { reportError } from '@/src/lib/errorReporting';
import type { CommunityIdentity } from '@/src/lib/community';

export type ShareItemKind = 'entry' | 'strength' | 'streak' | 'series';

export type ShareItem = {
  kind: ShareItemKind;
  /** The headline on the card, e.g. the strength name. Never entry text. */
  headline: string;
  /** One plain-language line, e.g. "recognised 12 times". */
  subline: string;
  /** The entry's own words — only ever shown when the user toggles
   *  "Include my words" on. Absent for strength / streak / series. */
  entryText?: string;
};

type ShareCardModalProps = {
  visible: boolean;
  item: ShareItem | null;
  /** The community identity, when the user has joined — used only to
   *  offer the "Include my name" toggle with their pseudonym. */
  identity: CommunityIdentity | null;
  onClose: () => void;
};

const CARD_FILE_NAME = 'lighthouse-share-card.png';

export default function ShareCardModal({ visible, item, identity, onClose }: ShareCardModalProps) {
  const colorScheme = useColorScheme();
  const colors = LighthousePaper[colorScheme === 'dark' ? 'dark' : 'light'];
  const content = useContent();
  const cardRef = useRef<View>(null);
  const [includeWords, setIncludeWords] = useState(false);
  const [includeName, setIncludeName] = useState(false);
  const [sharing, setSharing] = useState(false);

  // Fresh toggles every time the modal opens for a new item — a
  // leftover "include my words" from the last share must never
  // carry over silently.
  const [lastItem, setLastItem] = useState<ShareItem | null>(null);
  if (item !== lastItem) {
    setLastItem(item);
    setIncludeWords(false);
    setIncludeName(false);
  }

  if (!item) return null;

  const showWords = includeWords && !!item.entryText;
  const showName = includeName && !!identity?.pseudonym;

  const handleShare = async () => {
    if (sharing) return;
    setSharing(true);
    try {
      // The card image, rendered from the preview the user just saw.
      // view-shot is not available on web — there the share falls
      // back to plain text, and the preview copy says so.
      if (Platform.OS === 'web' || !cardRef.current) {
        await Share.share({
          message: `${item.headline}\n${item.subline}${showWords && item.entryText ? `\n\n"${item.entryText}"` : ''}\n\n${content.ui.share.cardFooter}`,
        });
        return;
      }
      const uri = await captureRef(cardRef, { format: 'png', quality: 0.9 });
      const target = new File(Paths.cache, CARD_FILE_NAME);
      // Move the capture into the fixed cache name (overwrites the
      // previous card, so nothing accumulates) and hand it to the
      // system share sheet. move() is synchronous and throws if the
      // target already exists, so delete first.
      const source = new File(uri);
      if (!source.exists) throw new Error('Share card capture produced no file');
      if (target.exists) target.delete();
      source.move(target);
      const canShare = await Sharing.isAvailableAsync();
      if (!canShare) {
        Alert.alert(
          content.ui.share.unavailableTitle,
          content.ui.share.unavailableMessage,
        );
        return;
      }
      await Sharing.shareAsync(target.uri, {
        dialogTitle: content.ui.share.dialogTitle,
        mimeType: 'image/png',
      });
    } catch (e) {
      reportError(e, 'share-card');
      Alert.alert(content.ui.share.errorTitle, content.ui.share.errorMessage);
    } finally {
      setSharing(false);
    }
  };

  return (
    <Modal
      animationType="slide"
      transparent={false}
      visible={visible}
      onRequestClose={onClose}
    >
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <Text style={[styles.title, { color: colors.text, fontFamily: LighthouseFonts.heading }]}>
          {content.ui.share.title}
        </Text>
        <Text style={[styles.intro, { color: colors.secondaryText }]}>
          {content.ui.share.intro}
        </Text>

        {/* The preview IS the card — the same view captureRef reads.
            Nothing outside this view leaves the phone. */}
        <View style={styles.cardWrap}>
          <View
            ref={cardRef}
            collapsable={false}
            style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}
          >
            <Text style={[styles.cardEyebrow, { color: colors.oceanAccent }]}>
              {content.ui.share.cardEyebrow}
            </Text>
            <Text style={[styles.cardHeadline, { color: colors.text, fontFamily: LighthouseFonts.heading }]}>
              {item.headline}
            </Text>
            <Text style={[styles.cardSubline, { color: colors.secondaryText }]}>
              {item.subline}
            </Text>
            {showWords && item.entryText ? (
              <Text style={[styles.cardWords, { color: colors.text, fontFamily: LighthouseFonts.quote }]}>
                “{item.entryText}”
              </Text>
            ) : null}
            {showName && identity ? (
              <Text style={[styles.cardName, { color: colors.secondaryText }]}>
                — {identity.pseudonym}
              </Text>
            ) : null}
            <Text style={[styles.cardFooter, { color: colors.secondaryText }]}>
              {content.ui.share.cardFooter}
            </Text>
          </View>
        </View>

        {/* Choose what's included — both off by default. */}
        <View style={[styles.toggles, { borderColor: colors.border }]}>
          {item.entryText ? (
            <View style={styles.toggleRow}>
              <Text style={[styles.toggleLabel, { color: colors.text }]}>
                {content.ui.share.includeWordsLabel}
              </Text>
              <Switch
                value={includeWords}
                onValueChange={setIncludeWords}
                accessibilityLabel={content.ui.share.includeWordsA11y}
                trackColor={{ false: colors.border, true: colors.sage }}
                thumbColor={colors.background}
                ios_backgroundColor={colors.border}
              />
            </View>
          ) : null}
          {identity?.pseudonym ? (
            <View style={styles.toggleRow}>
              <Text style={[styles.toggleLabel, { color: colors.text }]}>
                {content.ui.share.includeNameLabel}
              </Text>
              <Switch
                value={includeName}
                onValueChange={setIncludeName}
                accessibilityLabel={content.ui.share.includeNameA11y}
                trackColor={{ false: colors.border, true: colors.sage }}
                thumbColor={colors.background}
                ios_backgroundColor={colors.border}
              />
            </View>
          ) : null}
          <Text style={[styles.toggleNote, { color: colors.secondaryText }]}>
            {content.ui.share.includeNote}
          </Text>
        </View>

        <View style={styles.actions}>
          <Pressable
            style={styles.cancelButton}
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel={content.ui.common.cancel}
            hitSlop={8}
          >
            <Text style={{ color: colors.secondaryText }}>{content.ui.common.cancel}</Text>
          </Pressable>
          <Pressable
            style={[styles.shareButton, { backgroundColor: colors.sage, opacity: sharing ? 0.5 : 1 }]}
            onPress={handleShare}
            disabled={sharing}
            accessibilityRole="button"
            accessibilityLabel={content.ui.share.shareA11y}
          >
            {sharing ? (
              <ActivityIndicator color="#2F3A45" size="small" />
            ) : (
              <Text style={styles.shareButtonText}>{content.ui.share.shareButton}</Text>
            )}
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 20,
    paddingTop: 56,
  },
  title: {
    fontSize: 26,
    marginBottom: 8,
  },
  intro: {
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 20,
  },
  cardWrap: {
    alignItems: 'center',
    marginBottom: 20,
  },
  card: {
    width: '100%',
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: LighthouseRadii.card,
    padding: 24,
    alignItems: 'center',
  },
  cardEyebrow: {
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 2,
    textTransform: 'uppercase',
    marginBottom: 12,
  },
  cardHeadline: {
    fontSize: 28,
    textAlign: 'center',
    marginBottom: 8,
  },
  cardSubline: {
    fontSize: 15,
    lineHeight: 21,
    textAlign: 'center',
  },
  cardWords: {
    fontSize: 18,
    lineHeight: 26,
    textAlign: 'center',
    marginTop: 16,
  },
  cardName: {
    fontSize: 14,
    marginTop: 16,
  },
  cardFooter: {
    fontSize: 12,
    marginTop: 20,
    letterSpacing: 1,
  },
  toggles: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 8,
    marginBottom: 20,
  },
  toggleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
  },
  toggleLabel: {
    fontSize: 16,
  },
  toggleNote: {
    fontSize: 13,
    lineHeight: 19,
    fontStyle: 'italic',
    opacity: 0.8,
    marginTop: 4,
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 'auto',
    paddingBottom: 12,
  },
  cancelButton: {
    padding: 10,
  },
  shareButton: {
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 14,
  },
  shareButtonText: {
    color: '#2F3A45',
    fontWeight: '600',
    fontSize: 16,
  },
});
