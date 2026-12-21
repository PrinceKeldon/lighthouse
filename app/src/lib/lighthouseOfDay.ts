// Lighthouse of the day — shared by the Today screen and the widget.
//
// Deterministic: an install seed stored in SecureStore plus the day
// index since 2026-01-01 picks one entry from CONTENT.lighthouses.
// Today, Remember, Evidence and the widget all speak about the same
// theme on the same day. No network, no server — computable offline.
//
// Moved here verbatim from app/(tabs)/index.tsx so the widget and the
// screen cannot drift apart. Behaviour unchanged.

import * as SecureStore from 'expo-secure-store';
import { CONTENT } from '@/src/constants/Content';

// Every affirmation string lives in CONTENT.lighthouses (Content.ts),
// one place, so German variants (S7) can be added as parallel fields
// without touching screens.
export type Lighthouse = { name: string; reminder: string; reflection: string; smaller: string };

export async function pickLighthouseOfDay(): Promise<Lighthouse> {
  let seed = await SecureStore.getItemAsync('install_seed');
  if (seed === null) {
    seed = Math.floor(Math.random() * 1000000).toString();
    await SecureStore.setItemAsync('install_seed', seed);
  }
  const installSeed = parseInt(seed, 10);

  const epoch = new Date('2026-01-01T00:00:00Z');
  const now = new Date();
  const dayIndex = Math.floor((now.getTime() - epoch.getTime()) / (1000 * 60 * 60 * 24));

  const lighthouses = CONTENT.lighthouses as Lighthouse[];
  const selectedIndex = (dayIndex + installSeed) % lighthouses.length;
  return lighthouses[selectedIndex];
}
