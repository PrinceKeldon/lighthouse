// withLighthouseWidget — Lighthouse home-screen widget (Android).
//
// Sure-sell #1 (COMPETITIVE_RESEARCH_2026-12-19.md §S1): a widget that
// shows the user's OWN evidence — today's reminder plus one real entry
// from their own life — instead of a stranger's sentence. Free for all
// users (ADR-002 v1.2 reverses the tentative Plus-only placement).
//
// Why a config plugin: Expo SDK 54 has no first-class widget API, so the
// Android AppWidget is built natively and injected at prebuild time.
// The plugin writes the native files, registers the widget receiver in
// the manifest, and registers the JS→widget bridge module in
// MainApplication. Nothing here runs on iOS — WidgetKit is the
// documented next step (see WIDGET_2026-12-19.md).
//
// How the widget gets its data: it cannot call Supabase (no session in
// the widget process), so the app pushes a composed JSON payload into
// the app's private SharedPreferences via the LighthouseWidget native
// module (see app/src/lib/widgetData.ts). The provider re-renders from
// those prefs whenever the app pushes, on its 30-minute update tick,
// and on tap (which opens the app). If the app hasn't run yet, the
// widget shows a neutral placeholder — never a stranger's sentence,
// never a stale claim.
//
// Charter note: the widget is ambient and pull-based. No counts that
// behave like streaks, no badges, no urgency, no refresh pressure.
// Adding the widget to the home screen IS the opt-in — it shows the
// user's own words on their home screen, so that choice is theirs and
// removing the widget takes it away. Nothing leaves the device: the
// payload lives only in the app's private SharedPreferences.

const fs = require('fs');
const path = require('path');
const {
  withDangerousMod,
  withMainApplication,
  withAndroidManifest,
} = require('@expo/config-plugins');

const WIDGET_PACKAGE = 'tech.keldon.lighthouse.widget';
const WIDGET_PACKAGE_PATH = path.join('tech', 'keldon', 'lighthouse', 'widget');

// ---------------------------------------------------------------------------
// Native sources (written into android/ at prebuild time)
// ---------------------------------------------------------------------------

const PROVIDER_KT = `package ${WIDGET_PACKAGE}

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.view.View
import android.widget.RemoteViews
import org.json.JSONObject
import tech.keldon.lighthouse.R

/**
 * Home-screen widget: today's reminder + one real piece of the user's
 * own evidence. Renders only from the JSON payload the app pushes into
 * the app's private SharedPreferences (see LighthouseWidgetModule) —
 * the widget process never touches the network or Supabase.
 *
 * Quiet by design: no counts-as-streaks, no badges, no urgency. The
 * 30-minute update tick only re-renders the stored payload; fresh
 * evidence arrives when the app runs and pushes again.
 */
class LighthouseWidgetProvider : AppWidgetProvider() {

  companion object {
    const val PREFS_NAME = "lighthouse_widget"
    const val PREFS_KEY = "payload"

    fun updateAllWidgets(context: Context) {
      val manager = AppWidgetManager.getInstance(context)
      val ids = manager.getAppWidgetIds(
        ComponentName(context, LighthouseWidgetProvider::class.java)
      )
      for (id in ids) {
        updateWidget(context, manager, id)
      }
    }

    fun updateWidget(context: Context, manager: AppWidgetManager, widgetId: Int) {
      val views = RemoteViews(context.packageName, R.layout.lighthouse_widget)
      bindViews(context, views, readPayload(context))
      // Tap anywhere opens the app. The boot flow lands an onboarded
      // user on Today, so a plain deep link is enough — no forced route.
      val intent = Intent(Intent.ACTION_VIEW, Uri.parse("lighthouse://")).apply {
        flags = Intent.FLAG_ACTIVITY_NEW_TASK
      }
      val pending = PendingIntent.getActivity(
        context,
        0,
        intent,
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
      )
      views.setOnClickPendingIntent(R.id.widget_root, pending)
      manager.updateAppWidget(widgetId, views)
    }

    private fun readPayload(context: Context): JSONObject? {
      return try {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val raw = prefs.getString(PREFS_KEY, null) ?: return null
        JSONObject(raw)
      } catch (_: Exception) {
        // Corrupt or unexpected payload: fall back to the placeholder
        // rather than crashing the widget host.
        null
      }
    }

    private fun bindViews(context: Context, views: RemoteViews, payload: JSONObject?) {
      // Reminder line — always present once the app has pushed.
      val reminder = payload?.optString("reminder", "")?.takeIf { it.isNotBlank() }
        ?: context.getString(R.string.lighthouse_widget_empty)
      views.setTextViewText(R.id.widget_reminder, reminder)

      // S2: the shared reflection prompt, attached to the affirmation
      // wherever it appears — including the home screen. Hidden when
      // the field is absent (payloads composed before this was added),
      // so old payloads keep rendering exactly as before.
      val reflectionPrompt = payload?.optString("reflectionPrompt", "")?.takeIf { it.isNotBlank() }
      if (reflectionPrompt != null) {
        views.setViewVisibility(R.id.widget_reflection_prompt, View.VISIBLE)
        views.setTextViewText(R.id.widget_reflection_prompt, reflectionPrompt)
      } else {
        views.setViewVisibility(R.id.widget_reflection_prompt, View.GONE)
      }

      val rememberText = payload?.optString("rememberText", "")?.takeIf { it.isNotBlank() }
      val evidenceCount = payload?.optInt("evidenceCount", 0) ?: 0
      val lighthouseName = payload?.optString("lighthouseName", "") ?: ""

      if (rememberText != null) {
        // The Remember mechanic, on the home screen: one real thing
        // they wrote, with when they wrote it. No counts here — the
        // words are the point. The label comes from the payload
        // (S7, localised); payloads composed before S7 fall back to
        // the English label.
        views.setViewVisibility(R.id.widget_evidence_label, View.VISIBLE)
        views.setTextViewText(R.id.widget_evidence_label, payload?.optString("rememberLabel", "REMEMBER") ?: "REMEMBER")
        views.setViewVisibility(R.id.widget_evidence_text, View.VISIBLE)
        views.setTextViewText(R.id.widget_evidence_text, "“" + truncate(rememberText, 160) + "”")
        val rememberWhen = payload?.optString("rememberWhen", "")?.takeIf { it.isNotBlank() }
        if (rememberWhen != null) {
          views.setViewVisibility(R.id.widget_evidence_when, View.VISIBLE)
          views.setTextViewText(R.id.widget_evidence_when, rememberWhen)
        } else {
          views.setViewVisibility(R.id.widget_evidence_when, View.GONE)
        }
      } else if (evidenceCount > 0 && lighthouseName.isNotBlank()) {
        // No Remember entry to surface, but there is real evidence for
        // today's Lighthouse: say so in human language, never as a
        // score. ("Recognised 5 times" is evidence, not a streak.)
        // The label and the whole line come from the payload (S7,
        // localised) — the native side never assembles a sentence,
        // so it can never get the plural or the word order wrong.
        views.setViewVisibility(R.id.widget_evidence_label, View.VISIBLE)
        views.setTextViewText(R.id.widget_evidence_label, payload?.optString("evidenceLabel", "EVIDENCE") ?: "EVIDENCE")
        views.setViewVisibility(R.id.widget_evidence_text, View.VISIBLE)
        val evidenceLine = payload?.optString("evidenceLine", "")?.takeIf { it.isNotBlank() }
          ?: lighthouseName + " — recognised " + evidenceCount + " " + if (evidenceCount == 1) "time" else "times"
        views.setTextViewText(R.id.widget_evidence_text, evidenceLine)
        views.setViewVisibility(R.id.widget_evidence_when, View.GONE)
      } else {
        views.setViewVisibility(R.id.widget_evidence_label, View.GONE)
        views.setViewVisibility(R.id.widget_evidence_text, View.GONE)
        views.setViewVisibility(R.id.widget_evidence_when, View.GONE)
      }
    }

    private fun truncate(text: String, maxLength: Int): String {
      return if (text.length > maxLength) text.take(maxLength - 1) + "…" else text
    }
  }

  override fun onUpdate(
    context: Context,
    appWidgetManager: AppWidgetManager,
    appWidgetIds: IntArray
  ) {
    for (widgetId in appWidgetIds) {
      updateWidget(context, appWidgetManager, widgetId)
    }
  }
}
`;

const MODULE_KT = `package ${WIDGET_PACKAGE}

import android.content.Context
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

/**
 * JS bridge for the widget. The app pushes its composed payload here;
 * the module stores it in the app's private SharedPreferences and
 * re-renders every widget instance immediately. Runs through React
 * Native's legacy-module interop layer (RN 0.81, New Architecture) —
 * verify on a real device build that the module resolves.
 */
class LighthouseWidgetModule(reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext) {

  override fun getName(): String = "LighthouseWidget"

  @ReactMethod
  fun setWidgetData(json: String, promise: Promise) {
    try {
      val prefs = reactApplicationContext.getSharedPreferences(
        LighthouseWidgetProvider.PREFS_NAME, Context.MODE_PRIVATE
      )
      prefs.edit().putString(LighthouseWidgetProvider.PREFS_KEY, json).apply()
      LighthouseWidgetProvider.updateAllWidgets(reactApplicationContext)
      promise.resolve(true)
    } catch (e: Exception) {
      promise.reject("WIDGET_WRITE_FAILED", e.message, e)
    }
  }

  @ReactMethod
  fun refreshWidget(promise: Promise) {
    try {
      LighthouseWidgetProvider.updateAllWidgets(reactApplicationContext)
      promise.resolve(true)
    } catch (e: Exception) {
      promise.reject("WIDGET_REFRESH_FAILED", e.message, e)
    }
  }
}
`;

const PACKAGE_KT = `package ${WIDGET_PACKAGE}

import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.uimanager.ViewManager

class LighthouseWidgetPackage : ReactPackage {
  override fun createNativeModules(reactContext: ReactApplicationContext): List<NativeModule> =
    listOf(LighthouseWidgetModule(reactContext))

  override fun createViewManagers(reactContext: ReactApplicationContext): List<ViewManager<*, *>> =
    emptyList()
}
`;

const LAYOUT_XML = `<?xml version="1.0" encoding="utf-8"?>
<!-- Lighthouse home-screen widget. Warm Ivory background, Deep Slate
     text, ocean accent — the app's light palette (LighthousePaper).
     RemoteViews only: no custom views, no custom fonts. -->
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:id="@+id/widget_root"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:orientation="vertical"
    android:padding="16dp"
    android:background="#FAF8F4">

    <TextView
        android:id="@+id/widget_eyebrow"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:text="LIGHTHOUSE"
        android:textSize="11sp"
        android:textColor="#46667A"
        android:letterSpacing="0.2" />

    <TextView
        android:id="@+id/widget_reminder"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:layout_marginTop="8dp"
        android:textSize="18sp"
        android:textColor="#2F3A45"
        android:fontFamily="serif"
        android:maxLines="3"
        android:ellipsize="end" />

    <TextView
        android:id="@+id/widget_reflection_prompt"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:layout_marginTop="8dp"
        android:textSize="13sp"
        android:textColor="#7D7D7D"
        android:textStyle="italic"
        android:maxLines="2"
        android:ellipsize="end" />

    <TextView
        android:id="@+id/widget_evidence_label"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:layout_marginTop="12dp"
        android:textSize="11sp"
        android:textColor="#7D7D7D"
        android:letterSpacing="0.15" />

    <TextView
        android:id="@+id/widget_evidence_text"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:layout_marginTop="4dp"
        android:textSize="15sp"
        android:textColor="#2F3A45"
        android:fontFamily="serif"
        android:maxLines="3"
        android:ellipsize="end" />

    <TextView
        android:id="@+id/widget_evidence_when"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:layout_marginTop="4dp"
        android:textSize="12sp"
        android:textColor="#7D7D7D" />

    <TextView
        android:id="@+id/widget_footer"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:layout_marginTop="12dp"
        android:textSize="12sp"
        android:textColor="#46667A"
        android:text="@string/lighthouse_widget_open" />
</LinearLayout>
`;

const INFO_XML = `<?xml version="1.0" encoding="utf-8"?>
<!-- AppWidgetProviderInfo. updatePeriodMillis is 30 minutes (the
     Android minimum) and only re-renders the stored payload — fresh
     evidence arrives when the app runs and pushes again. -->
<appwidget-provider xmlns:android="http://schemas.android.com/apk/res/android"
    android:minWidth="180dp"
    android:minHeight="110dp"
    android:targetCellWidth="4"
    android:targetCellHeight="2"
    android:maxResizeWidth="320dp"
    android:maxResizeHeight="240dp"
    android:updatePeriodMillis="1800000"
    android:description="@string/lighthouse_widget_description"
    android:previewLayout="@layout/lighthouse_widget"
    android:initialLayout="@layout/lighthouse_widget"
    android:resizeMode="horizontal|vertical"
    android:widgetCategory="home_screen" />
`;

const STRINGS_XML = `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <string name="lighthouse_widget_description">Your daily reminder and a moment from your own life, on your home screen.</string>
    <string name="lighthouse_widget_empty">Your daily reminder lives here — tap to open Lighthouse.</string>
    <string name="lighthouse_widget_open">Tap to open</string>
</resources>
`;

// ---------------------------------------------------------------------------
// Plugin
// ---------------------------------------------------------------------------

function writeFileIfChanged(filePath, contents) {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  let existing = null;
  try {
    existing = fs.readFileSync(filePath, 'utf8');
  } catch (_e) {
    // File does not exist yet — write it.
  }
  if (existing !== contents) {
    fs.writeFileSync(filePath, contents, 'utf8');
  }
}

function withWidgetFiles(config) {
  return withDangerousMod(config, [
    'android',
    async (config) => {
      const projectRoot = config.modRequest.projectRoot;
      const main = path.join(projectRoot, 'android', 'app', 'src', 'main');
      const ktDir = path.join(main, 'java', WIDGET_PACKAGE_PATH);
      writeFileIfChanged(path.join(ktDir, 'LighthouseWidgetProvider.kt'), PROVIDER_KT);
      writeFileIfChanged(path.join(ktDir, 'LighthouseWidgetModule.kt'), MODULE_KT);
      writeFileIfChanged(path.join(ktDir, 'LighthouseWidgetPackage.kt'), PACKAGE_KT);
      writeFileIfChanged(path.join(main, 'res', 'layout', 'lighthouse_widget.xml'), LAYOUT_XML);
      writeFileIfChanged(path.join(main, 'res', 'xml', 'lighthouse_widget_info.xml'), INFO_XML);
      writeFileIfChanged(
        path.join(main, 'res', 'values', 'lighthouse_widget_strings.xml'),
        STRINGS_XML
      );
      return config;
    },
  ]);
}

function withWidgetPackage(config) {
  return withMainApplication(config, async (config) => {
    const file = config.modResults;
    if (file.language !== 'kt') {
      throw new Error(
        'withLighthouseWidget: MainApplication is not Kotlin — manual registration of LighthouseWidgetPackage is needed.'
      );
    }
    let contents = file.contents;
    const importLine = 'import tech.keldon.lighthouse.widget.LighthouseWidgetPackage';

    if (!contents.includes(importLine)) {
      const lines = contents.split('\n');
      let lastImport = -1;
      lines.forEach((line, i) => {
        if (/^import\s/.test(line)) lastImport = i;
      });
      if (lastImport < 0) {
        throw new Error(
          'withLighthouseWidget: no import lines found in MainApplication — cannot register the widget package.'
        );
      }
      lines.splice(lastImport + 1, 0, importLine);
      contents = lines.join('\n');
    }

    // Registration call — bare `add(...)` inside the apply block
    // (SDK 54 shape) or `packages.add(...)` in the older shapes.
    // Either way the substring `add(LighthouseWidgetPackage())` is
    // the idempotence marker.
    const addCall = 'add(LighthouseWidgetPackage())';
    if (!contents.includes(addCall)) {
      if (contents.includes('PackageList(this).packages.apply {')) {
        // SDK 54 template shape: PackageList(this).packages.apply {
        //   // add(MyReactNativePackage())
        // }
        contents = contents.replace('// add(MyReactNativePackage())', addCall);
      } else if (contents.includes('val packages = PackageList(this).packages')) {
        // Older template shape: val packages = ...; return packages.
        contents = contents.replace(
          '    return packages',
          '    packages.add(LighthouseWidgetPackage())\n    return packages'
        );
      } else if (contents.includes('return PackageList(this).packages')) {
        contents = contents.replace(
          '    return PackageList(this).packages',
          '    val packages = PackageList(this).packages\n' +
            '    packages.add(LighthouseWidgetPackage())\n' +
            '    return packages'
        );
      }
      if (!contents.includes(addCall)) {
        throw new Error(
          'withLighthouseWidget: could not find the getPackages() anchor in MainApplication — manual registration of LighthouseWidgetPackage is needed.'
        );
      }
    }

    file.contents = contents;
    return config;
  });
}

function withWidgetReceiver(config) {
  return withAndroidManifest(config, async (config) => {
    const manifest = config.modResults.manifest;
    const application = manifest.application && manifest.application[0];
    if (!application) {
      throw new Error('withLighthouseWidget: no <application> tag in AndroidManifest.');
    }
    application.receiver = application.receiver || [];
    const receiverName = '.widget.LighthouseWidgetProvider';
    const exists = application.receiver.some(
      (r) => r.$ && r.$['android:name'] === receiverName
    );
    if (!exists) {
      application.receiver.push({
        $: { 'android:name': receiverName, 'android:exported': 'false' },
        'intent-filter': [
          {
            action: [{ $: { 'android:name': 'android.appwidget.action.APPWIDGET_UPDATE' } }],
          },
        ],
        // Note: ManifestReceiver's shipped type omits 'meta-data', but
        // the manifest writer serialises it — this is the standard
        // community-plugin shape for a widget receiver.
        'meta-data': [
          {
            $: {
              'android:name': 'android.appwidget.provider',
              'android:resource': '@xml/lighthouse_widget_info',
            },
          },
        ],
      });
    }
    return config;
  });
}

const withLighthouseWidget = (config) => {
  config = withWidgetFiles(config);
  config = withWidgetPackage(config);
  config = withWidgetReceiver(config);
  return config;
};

module.exports = withLighthouseWidget;
