import { Capacitor, SystemBars, SystemBarsStyle } from "@capacitor/core";

// Status bar / browser chrome colour = the page background of the theme in
// use. The two <meta name="theme-color" media=…> tags in nuxt.config cover
// "Sistema"; when the user picks Claro or Oscuro explicitly, both follow
// that choice instead of the phone's setting.
//
// In the Android app the WebView ignores theme-color: the page is drawn
// under a transparent status bar, and Capacitor colours its icons by the
// phone's mode, not the app's. An app set to Oscuro on a phone in light mode
// had dark icons over its dark page (and the other way round), so the
// icons follow the theme in use.
const BG = { light: "#FAFAFA", dark: "#141416" } as const;

export default defineNuxtPlugin(() => {
  const colorMode = useColorMode();
  const native = Capacitor.isNativePlatform();
  watch(
    () => [colorMode.preference, colorMode.value] as const,
    ([preference, value]) => {
      const metas = document.querySelectorAll<HTMLMetaElement>("meta[name=\"theme-color\"]");
      metas.forEach((meta) => {
        if (preference === "system") {
          const media = meta.getAttribute("media") ?? "";
          meta.content = media.includes("dark")
            ? BG.dark
            : BG.light;
        }
        else {
          meta.content = value === "dark"
            ? BG.dark
            : BG.light;
        }
      });
      if (native) {
        SystemBars.setStyle({
          style: value === "dark"
            ? SystemBarsStyle.Dark
            : SystemBarsStyle.Light,
        }).catch(() => {});
      }
    },
    { immediate: true },
  );
});
