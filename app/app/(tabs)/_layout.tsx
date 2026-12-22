import { Tabs } from 'expo-router';
import { Text } from 'react-native';

import { LighthousePaper } from '@/src/constants/LighthouseTheme';
import { useColorScheme } from '@/src/components/useColorScheme';
import { useClientOnlyValue } from '@/src/components/useClientOnlyValue';
import { useContent } from '@/src/lib/locale';

export default function TabLayout() {
  const colorScheme = useColorScheme();
  const colors = LighthousePaper[colorScheme === 'dark' ? 'dark' : 'light'];
  // Localised (S7): tab titles follow the active locale.
  const content = useContent();

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors.oceanAccent,
        tabBarInactiveTintColor: colors.secondaryText,
        headerShown: useClientOnlyValue(false, true),
        tabBarStyle: {
          backgroundColor: colors.background,
          borderTopColor: colors.border,
        },
      }}>
      <Tabs.Screen
        name="index"
        options={{
          title: content.ui.tabs.today,
          tabBarAccessibilityLabel: content.ui.tabs.today,
          tabBarIcon: ({ color }) => <Text style={{ color }}>☀️</Text>,
        }}
      />
      <Tabs.Screen
        name="strengths"
        options={{
          title: content.ui.tabs.strengths,
          tabBarAccessibilityLabel: content.ui.tabs.strengths,
          tabBarIcon: ({ color }) => <Text style={{ color }}>🌿</Text>,
        }}
      />
      {/* Kamkunji (v1, 22 Dec 2026): the wider community feed. The
          tab is always visible; without a pseudonym it shows the
          join screen, and nothing is sent anywhere until the user
          joins. */}
      <Tabs.Screen
        name="kamkunji"
        options={{
          title: content.ui.tabs.kamkunji,
          tabBarAccessibilityLabel: content.ui.tabs.kamkunji,
          tabBarIcon: ({ color }) => <Text style={{ color }}>🤝</Text>,
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: content.ui.tabs.settings,
          tabBarAccessibilityLabel: content.ui.tabs.settings,
          tabBarIcon: ({ color }) => <Text style={{ color }}>⚙️</Text>,
        }}
      />
    </Tabs>
  );
}
