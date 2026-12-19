// JS bridge to the Android home-screen widget's native module.
//
// The module (LighthouseWidgetModule, registered by the
// with-lighthouse-widget config plugin) only exists in a prebuilt app —
// it is absent in Expo Go and on iOS. Every call here is guarded so a
// missing module is a silent no-op, never a crash. The widget must
// never break the app.

import { NativeModules, Platform } from 'react-native';

type LighthouseWidgetNativeModule = {
  setWidgetData: (json: string) => Promise<boolean>;
  refreshWidget: () => Promise<boolean>;
};

// NativeModules is untyped per-module; a missing module is undefined.
const NativeWidget = (NativeModules as Record<string, unknown>).LighthouseWidget as
  | LighthouseWidgetNativeModule
  | undefined;

export function isWidgetAvailable(): boolean {
  return Platform.OS === 'android' && NativeWidget != null;
}

/** Push a JSON payload to the widget (stored in private
 *  SharedPreferences; all widget instances re-render immediately).
 *  Returns false when the module is unavailable or the write fails. */
export async function setWidgetData(json: string): Promise<boolean> {
  if (!isWidgetAvailable() || !NativeWidget) return false;
  try {
    return await NativeWidget.setWidgetData(json);
  } catch (e) {
    console.error('Widget update failed:', e);
    return false;
  }
}

/** Re-render the widget from the stored payload. */
export async function refreshWidget(): Promise<boolean> {
  if (!isWidgetAvailable() || !NativeWidget) return false;
  try {
    return await NativeWidget.refreshWidget();
  } catch (e) {
    console.error('Widget refresh failed:', e);
    return false;
  }
}
