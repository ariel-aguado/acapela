import { App } from "@capacitor/app";

import type { AndroidRelease } from "./use-platform";

/**
 * Inside the Android app: a newer APK published on acapela.app. The app
 * carries its pages inside, so what goes up to the site does not reach it;
 * it asks when it opens and when it comes back to the front, and compares
 * versionCode (android/version.properties). «Ahora no» stays quiet until an
 * even newer one.
 */
const DISMISSED = "apkUpdateDismissed";

export function useApkUpdate() {
  const available = useState<AndroidRelease | null>("apk-update", () => null);
  const dismissed = useLocalStorage<number>(DISMISSED, 0);

  async function check() {
    const [info, release] = await Promise.all([
      App.getInfo().catch(() => null),
      fetchAndroidRelease(),
    ]);
    const installed = Number(info?.build ?? 0);
    available.value = release && installed && release.versionCode > installed && release.versionCode > dismissed.value
      ? release
      : null;
  }

  function dismiss() {
    if (available.value)
      dismissed.value = available.value.versionCode;
    available.value = null;
  }

  /** acapela.app/android in the phone's browser, which downloads it (the app's data stays: same key, higher version). */
  function update() {
    window.location.assign("https://acapela.app/android");
  }

  return { available, check, dismiss, update };
}
