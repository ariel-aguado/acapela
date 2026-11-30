import { Capacitor } from "@capacitor/core";

/**
 * Where Acapela is running, for what to offer: inside the Android app
 * (native), or in a browser on an Android phone (the app can be downloaded),
 * an iPhone (it cannot) or anything else.
 */
export function usePlatform() {
  const native = Capacitor.isNativePlatform();
  const ua = import.meta.client
    ? navigator.userAgent
    : "";
  const android = !native && /Android/i.test(ua);
  // iPadOS presents itself as a Mac with touch.
  const ios = !native && (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && import.meta.client && navigator.maxTouchPoints > 1));
  return { native, android, ios };
}

/** The published APK, described by /descargas/android.json (scripts/android-publish.sh). */
export type AndroidRelease = {
  version: string;
  versionCode: number;
  /** Bytes. */
  size: number;
  /** ISO date of the build. */
  date: string;
  /** SHA-256 of the signing certificate, as Android shows it (AA:BB:…). */
  certificate: string;
  /** SHA-256 of the file itself. */
  sha256: string;
  /** Path of the file, from the site's root. */
  url: string;
  minAndroid: string;
};

/** The release on offer, read when the page opens (null: none yet, or offline). */
export function useAndroidRelease() {
  const release = ref<AndroidRelease | null>(null);
  const loaded = ref(false);
  onMounted(async () => {
    try {
      const res = await fetch("/descargas/android.json", { cache: "no-cache" });
      if (res.ok)
        release.value = await res.json() as AndroidRelease;
    }
    catch {}
    finally {
      loaded.value = true;
    }
  });
  const sizeLabel = computed(() => release.value
    ? `${Math.round(release.value.size / 1_000_000)} MB`
    : "");
  const dateLabel = computed(() => release.value
    ? new Date(release.value.date).toLocaleDateString("es", { day: "numeric", month: "long", year: "numeric" })
    : "");
  return {
    release,
    loaded,
    sizeLabel,
    dateLabel,
  };
}
