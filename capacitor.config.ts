import type { CapacitorConfig } from "@capacitor/cli";

/**
 * Experiment (branch exp/segunda-pantalla): Acapela as an Android app, so the
 * phone can drive a second screen (a TV over Miracast / Smart View, or an
 * HDMI cable on USB-C) with its own content: the projector on the TV, the
 * console on the phone. Screen mirroring cannot do that from a web page.
 *
 * Packs the static build (`pnpm android:web`, CAPACITOR=1 drops the PWA).
 * The WebView serves it from https://localhost (androidScheme "https": a
 * secure context for OPFS, workers and BroadcastChannel).
 * The second-screen bridge is android/app/src/main/java/app/acapela/SecondScreenPlugin.java.
 */
const config: CapacitorConfig = {
  appId: "app.acapela",
  appName: "Acapela",
  webDir: ".output/public",
  android: {
    // Debug the WebViews from chrome://inspect (debug builds only).
    webContentsDebuggingEnabled: true,
  },
  server: {
    androidScheme: "https",
  },
};

export default config;
