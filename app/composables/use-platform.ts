import { Capacitor, CapacitorHttp } from "@capacitor/core";

/**
 * Where Acapela is running, for what to offer. The web app is the install
 * for everyone, straight from the browser. In a browser on Android the APK is
 * offered besides, for whoever leads and projects on the TV (it adds the
 * second screen); on an iPhone, an iPad or a computer, never. Inside the
 * Android app, nothing.
 */
export function usePlatform() {
  const native = Capacitor.isNativePlatform();
  const ua = import.meta.client
    ? navigator.userAgent
    : "";
  const android = !native && /Android/i.test(ua);
  // iPadOS presents itself as a Mac with touch.
  const ios = !native && (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && import.meta.client && navigator.maxTouchPoints > 1));
  /** Opened as an installed web app (from the home screen), not in a browser tab. */
  const standalone = import.meta.client && (window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true);
  return { native, android, ios, standalone };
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

/** Where the published APK is described, on the site. */
export const ANDROID_RELEASE_URL = "https://acapela.app/descargas/android.json";

/**
 * The release on offer (null: none yet, or offline). On the site, from its
 * own /descargas; inside the app the page comes from the phone itself, so it
 * asks acapela.app, by the phone's own HTTP (no CORS in the way).
 */
export async function fetchAndroidRelease(): Promise<AndroidRelease | null> {
  try {
    if (Capacitor.isNativePlatform()) {
      const res = await CapacitorHttp.get({
        url: ANDROID_RELEASE_URL,
        headers: { "Cache-Control": "no-cache" },
      });
      if (res.status !== 200)
        return null;
      return (typeof res.data === "string"
        ? JSON.parse(res.data)
        : res.data) as AndroidRelease;
    }
    const res = await fetch("/descargas/android.json", { cache: "no-cache" });
    return res.ok
      ? await res.json() as AndroidRelease
      : null;
  }
  catch {
    return null;
  }
}

/**
 * The release on offer, read when the page opens (null: none yet, or
 * offline). `enabled` false: not asked at all (where it is never offered).
 */
export function useAndroidRelease(enabled = true) {
  const release = ref<AndroidRelease | null>(null);
  const loaded = ref(false);
  onMounted(async () => {
    if (!enabled) {
      loaded.value = true;
      return;
    }
    release.value = await fetchAndroidRelease();
    loaded.value = true;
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
