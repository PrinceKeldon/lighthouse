import { Link, Stack } from 'expo-router';
import { StyleSheet } from 'react-native';

import { Text, View } from '@/src/components/Themed';
import { useContent } from '@/src/lib/locale';

export default function NotFoundScreen() {
  // Localised (S7): the one dead-end screen in the app follows the
  // active locale like everything else.
  const content = useContent();
  return (
    <>
      <Stack.Screen options={{ title: content.ui.notFound.title }} />
      <View style={styles.container}>
        <Text style={styles.title}>{content.ui.notFound.body}</Text>

        <Link href="/" style={styles.link}>
          <Text style={styles.linkText}>{content.ui.notFound.homeLink}</Text>
        </Link>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  title: {
    fontSize: 20,
    fontWeight: 'bold',
  },
  link: {
    marginTop: 15,
    paddingVertical: 15,
  },
  linkText: {
    fontSize: 14,
    color: '#2e78b7',
  },
});
