import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, FlatList, Pressable, Modal, TextInput, ActivityIndicator, Alert, KeyboardAvoidingView, Platform, ScrollView } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useContent } from '@/src/lib/locale';
import { LighthousePaper, LighthouseRadii, LighthouseFonts } from '@/src/constants/LighthouseTheme';
import { useColorScheme } from '@/src/components/useColorScheme';
import { useEntries } from '@/src/hooks/useEntries';
// Share card (Kamkunji v1): share a strength or a single entry. The
// modal shows exactly what will be public, and entry words stay off
// unless the user turns them on.
import ShareCardModal, { type ShareItem } from '@/src/components/ShareCardModal';
import { loadCommunityIdentity, type CommunityIdentity } from '@/src/lib/community';

type StrengthWithCount = { id: string; name: string; count: number };

export default function StrengthsScreen() {
  const router = useRouter();
  const colorScheme = useColorScheme();
  const colors = LighthousePaper[colorScheme === 'dark' ? 'dark' : 'light'];
  // Localised (S7): all copy follows the active locale. Strength
  // names themselves are the user's own words — never translated.
  const content = useContent();
  const { createEntry, getStrengths, findOrCreateStrength, getEntriesForStrength, loading } = useEntries();

  const [strengths, setStrengths] = useState<StrengthWithCount[]>([]);
  const [fetchingStrengths, setFetchingStrengths] = useState(true);
  const [isEntryModalVisible, setEntryModalVisible] = useState(false);
  const [newEntryText, setNewEntryText] = useState('');
  const [newStrengthName, setNewStrengthName] = useState('');
  const [selectedStrength, setSelectedStrength] = useState<StrengthWithCount | null>(null);
  const [entries, setEntries] = useState<string[]>([]);
  // Share card state. The identity is only used to offer the
  // "Include my name" toggle with the user's pseudonym.
  const [shareItem, setShareItem] = useState<ShareItem | null>(null);
  const [shareVisible, setShareVisible] = useState(false);
  const [identity, setIdentity] = useState<CommunityIdentity | null>(null);

  const loadStrengths = useCallback(async () => {
    setFetchingStrengths(true);
    const data = await getStrengths();
    setStrengths(data as StrengthWithCount[]);
    setFetchingStrengths(false);
  }, []);

  // Refresh every time this screen is focused, not just on first mount —
  // so an entry created via Today's Reflect prompt shows up here too.
  useFocusEffect(
    useCallback(() => {
      loadStrengths();
      loadCommunityIdentity().then(setIdentity).catch(() => {});
    }, [loadStrengths])
  );

  const openShare = (item: ShareItem) => {
    setShareItem(item);
    setShareVisible(true);
  };

  const handleCreateEntry = async () => {
    if (!newStrengthName.trim() || !newEntryText.trim()) return;

    const strengthResult = await findOrCreateStrength(newStrengthName);
    if (!strengthResult.success || !strengthResult.strength) {
      Alert.alert('', content.ui.common.saveFailed);
      return;
    }

    const result = await createEntry(
      newEntryText,
      strengthResult.strength.id,
      'manual_strength_entry'
    );

    if (result.success) {
      setNewEntryText('');
      setNewStrengthName('');
      setEntryModalVisible(false);
      loadStrengths();
    } else {
      Alert.alert('', content.ui.common.saveFailed);
    }
  };

  const handleStrengthPress = async (strength: StrengthWithCount) => {
    setSelectedStrength(strength);
    const fetched = await getEntriesForStrength(strength.id);
    setEntries((fetched as any[]).map(e => e.text));
  };

  const renderStrength = ({ item }: { item: StrengthWithCount }) => (
    <Pressable
      style={[styles.item, { backgroundColor: colors.card, borderColor: colors.border, shadowColor: colors.shadow }]}
      onPress={() => handleStrengthPress(item)}
      accessibilityRole="button"
      accessibilityLabel={content.ui.strengths.entryA11y(item.name, item.count)}
    >
      <Text style={[styles.itemName, { color: colors.text }]}>{item.name}</Text>
      <Text style={[styles.itemCount, { color: colors.secondaryText }]}>
        {content.ui.strengths.entriesCount(item.count)}
      </Text>
    </Pressable>
  );

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={styles.header}>
        <Text style={[styles.title, { color: colors.text, fontFamily: LighthouseFonts.heading }]}>{content.ui.strengths.title}</Text>
        <Pressable
          style={[styles.addButton, { backgroundColor: colors.sage }]}
          onPress={() => {
            setNewStrengthName(selectedStrength?.name || '');
            setEntryModalVisible(true);
          }}
          accessibilityRole="button"
          accessibilityLabel={content.ui.strengths.addA11y}
        >
          <Text style={styles.addButtonText}>{content.ui.strengths.addButton}</Text>
        </Pressable>
      </View>

      {!selectedStrength && (
        <Pressable
          style={[styles.exploreCard, { backgroundColor: colors.card, borderColor: colors.border, shadowColor: colors.shadow }]}
          onPress={() => router.push('/modal')}
          accessibilityRole="button"
          accessibilityLabel={content.ui.strengths.exploreA11y}
        >
          <Text style={[styles.exploreCardText, { color: colors.oceanAccent }]}>
            {content.ui.strengths.exploreCard}
          </Text>
        </Pressable>
      )}

      {selectedStrength ? (
        <View style={styles.detailView}>
          <Pressable
            onPress={() => setSelectedStrength(null)}
            style={styles.backButton}
            accessibilityRole="button"
            accessibilityLabel={content.ui.strengths.backA11y}
            hitSlop={12}
          >
            <Text style={{ color: colors.oceanAccent }}>{content.ui.strengths.backButton}</Text>
          </Pressable>
          <Text
            style={[styles.detailTitle, { color: colors.text, fontFamily: LighthouseFonts.heading }]}
            numberOfLines={2}
            adjustsFontSizeToFit
            minimumFontScale={0.7}
          >
            {selectedStrength.name}
          </Text>
          <Pressable
            style={[styles.shareButton, { borderColor: colors.border }]}
            onPress={() =>
              openShare({
                kind: 'strength',
                headline: selectedStrength.name,
                subline: content.ui.strengths.entriesCount(selectedStrength.count),
              })
            }
            accessibilityRole="button"
            accessibilityLabel={content.ui.strengths.shareStrengthA11y(selectedStrength.name)}
          >
            <Text style={{ color: colors.oceanAccent, fontWeight: '600' }}>
              {content.ui.strengths.shareButton}
            </Text>
          </Pressable>
          <FlatList
            data={entries}
            keyExtractor={(_, index) => index.toString()}
            renderItem={({ item }) => (
              <View style={[styles.entryItem, { backgroundColor: colors.card, borderColor: colors.border, shadowColor: colors.shadow }]}>
                <Text style={[styles.entryText, { color: colors.text, fontFamily: LighthouseFonts.quote }]}>"{item}"</Text>
                <Pressable
                  style={styles.entryShareButton}
                  onPress={() =>
                    openShare({
                      kind: 'entry',
                      headline: selectedStrength.name,
                      subline: content.ui.strengths.shareEntrySubline(selectedStrength.name),
                      entryText: item,
                    })
                  }
                  accessibilityRole="button"
                  accessibilityLabel={content.ui.strengths.shareEntryA11y}
                  hitSlop={8}
                >
                  <Text style={{ color: colors.oceanAccent, fontSize: 14, fontWeight: '600' }}>
                    {content.ui.strengths.shareButton}
                  </Text>
                </Pressable>
              </View>
            )}
            ListEmptyComponent={<Text style={{ textAlign: 'center', color: colors.secondaryText }}>{content.ui.strengths.noEntries}</Text>}
          />
        </View>
      ) : fetchingStrengths ? (
        <View style={styles.emptyState}>
          <ActivityIndicator color={colors.oceanAccent} />
        </View>
      ) : strengths.length === 0 ? (
        <View style={styles.emptyState}>
          <Text style={[styles.emptyText, { color: colors.secondaryText }]}>
            {content.strengths.emptyStateText}
          </Text>
        </View>
      ) : (
        <FlatList
          data={strengths}
          renderItem={renderStrength}
          keyExtractor={(item) => item.id}
          initialNumToRender={12}
          maxToRenderPerBatch={12}
          windowSize={10}
        />
      )}

      <Modal
        animationType="slide"
        transparent={true}
        visible={isEntryModalVisible}
        onRequestClose={() => setEntryModalVisible(false)}
      >
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <ScrollView
            style={[styles.modalContent, { backgroundColor: colors.background }]}
            contentContainerStyle={{ gap: 20, padding: 30, paddingBottom: 50 }}
            keyboardShouldPersistTaps="handled"
          >
            <Text style={[styles.modalTitle, { color: colors.text, fontFamily: LighthouseFonts.headingMedium }]}>
              {content.ui.strengths.modalTitle}
            </Text>

            <Text style={[styles.fieldLabel, { color: colors.secondaryText }]}>
              {content.ui.strengths.fieldLabel}
            </Text>
            <TextInput
              style={[styles.input, styles.strengthInput, { color: colors.text, borderColor: colors.border, backgroundColor: colors.card }]}
              placeholder={content.ui.strengths.strengthPlaceholder}
              placeholderTextColor={colors.secondaryText}
              accessibilityLabel={content.ui.strengths.strengthA11y}
              value={newStrengthName}
              onChangeText={setNewStrengthName}
            />

            <TextInput
              style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.card }]}
              placeholder={content.ui.strengths.entryPlaceholder}
              placeholderTextColor={colors.secondaryText}
              accessibilityLabel={content.ui.strengths.entryFieldA11y}
              multiline
              value={newEntryText}
              onChangeText={setNewEntryText}
            />

            <View style={styles.modalActions}>
              <Pressable
                style={styles.cancelButton}
                onPress={() => setEntryModalVisible(false)}
                accessibilityRole="button"
                accessibilityLabel={content.ui.strengths.cancelA11y}
                hitSlop={8}
              >
                <Text style={{ color: colors.secondaryText }}>{content.ui.common.cancel}</Text>
              </Pressable>
              <Pressable
                style={[styles.saveButton, { backgroundColor: colors.sage }]}
                onPress={handleCreateEntry}
                disabled={!newEntryText.trim() || !newStrengthName.trim() || loading}
                accessibilityRole="button"
                accessibilityLabel={content.ui.strengths.saveA11y}
              >
                {loading ? <ActivityIndicator color="#2F3A45" size="small" /> : <Text style={styles.saveButtonText}>{content.ui.common.save}</Text>}
              </Pressable>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>

      <ShareCardModal
        visible={shareVisible}
        item={shareItem}
        identity={identity}
        onClose={() => {
          setShareVisible(false);
          setShareItem(null);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 20,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
    marginTop: 10,
  },
  exploreCard: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: LighthouseRadii.card,
    paddingVertical: 16,
    alignItems: 'center',
    marginBottom: 20,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 1,
    shadowRadius: 12,
    elevation: 2,
  },
  exploreCardText: {
    fontSize: 15,
    fontWeight: '600',
  },
  title: {
    fontSize: 26,
  },
  addButton: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
  },
  addButtonText: {
    color: '#2F3A45',
    fontSize: 14,
    fontWeight: '600',
  },
  emptyState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 40,
  },
  emptyText: {
    fontSize: 18,
    textAlign: 'center',
    lineHeight: 26,
  },
  item: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 16,
    paddingHorizontal: 18,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: LighthouseRadii.card,
    marginBottom: 12,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 1,
    shadowRadius: 8,
    elevation: 1,
  },
  itemName: {
    fontSize: 18,
    fontWeight: '500',
  },
  itemCount: {
    fontSize: 14,
  },
  detailView: {
    flex: 1,
  },
  backButton: {
    marginBottom: 20,
  },
  detailTitle: {
    fontSize: 28,
    marginBottom: 20,
  },
  entryItem: {
    paddingVertical: 16,
    paddingHorizontal: 18,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: LighthouseRadii.card,
    marginBottom: 12,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 1,
    shadowRadius: 8,
    elevation: 1,
  },
  entryText: {
    fontSize: 18,
    lineHeight: 26,
  },
  shareButton: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    marginBottom: 16,
  },
  entryShareButton: {
    alignSelf: 'flex-end',
    paddingTop: 10,
  },
  modalOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  modalContent: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '85%',
  },
  modalTitle: {
    fontSize: 20,
    textAlign: 'center',
  },
  input: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 14,
    padding: 15,
    fontSize: 18,
    minHeight: 100,
    textAlignVertical: 'top',
  },
  strengthInput: {
    minHeight: 50,
  },
  fieldLabel: {
    fontSize: 13,
    marginBottom: -10,
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cancelButton: {
    padding: 10,
  },
  saveButton: {
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 14,
  },
  saveButtonText: {
    color: '#2F3A45',
    fontWeight: '600',
  },
});
