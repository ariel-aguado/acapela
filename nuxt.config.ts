import tailwindcss from "@tailwindcss/vite";
import { isDevelopment } from "std-env";

import { withAndroidMeta } from "./lib/android-page";
import env from "./lib/env";

/**
 * Mermaid's chunks (diagrams in Markdown slides, app/utils/culto/diagram.ts),
 * found while building: several MB that most churches never use, so they
 * are not precached (the service worker keeps them the first time).
 */
type ManifestChunk = { file: string; src?: string; isEntry?: boolean; isDynamicEntry?: boolean; imports?: string[]; dynamicImports?: string[] };
const diagramChunks = new Set<string>();
function findDiagramChunks(manifest: Record<string, ManifestChunk>) {
  const isRoot = (key: string) => /node_modules\/mermaid\//.test(manifest[key]?.src ?? key);
  const walk = (starts: string[], skip: (key: string) => boolean) => {
    const seen = new Set<string>();
    const stack = [...starts];
    while (stack.length) {
      const key = stack.pop()!;
      if (seen.has(key) || !manifest[key] || skip(key))
        continue;
      seen.add(key);
      stack.push(...manifest[key].imports ?? [], ...manifest[key].dynamicImports ?? []);
    }
    return seen;
  };
  const roots = Object.keys(manifest).filter(isRoot);
  const mermaid = walk(roots, () => false);
  // The app: its entry and its own lazy parts (pages, components), and what
  // they load, without going into Mermaid (whose chunks share helpers with it).
  const app = walk(Object.keys(manifest).filter(k => manifest[k]!.isEntry || (manifest[k]!.isDynamicEntry && !(manifest[k]!.src ?? k).includes("node_modules"))), isRoot);
  diagramChunks.clear();
  for (const key of mermaid) {
    if (!app.has(key))
      diagramChunks.add(manifest[key]!.file.split("/").pop()!);
  }
  return new Set([...mermaid].filter(k => !app.has(k)));
}

// https://nuxt.com/docs/api/configuration/nuxt-config
// What search engines, shared links and the install dialog say of Acapela:
// the home page's own words (pages/index.vue).
const DESCRIPTION = "Comparte la adoración en cada pantalla: cánticos espirituales, pasajes bíblicos y diapositivas de sermones. Gratis, sin cuentas y también sin conexión.";

export default defineNuxtConfig({
  compatibilityDate: "2024-11-01",
  ssr: false,
  // The Android build (CAPACITOR=1, see capacitor.config.ts) has its own work
  // folder so it does not clash with a running `nuxt dev`.
  buildDir: env.CAPACITOR
    ? ".nuxt-android"
    : undefined,
  devtools: { enabled: true },
  app: {
    head: {
      viewport: "width=device-width,initial-scale=1,viewport-fit=cover",
      link: [
        { rel: "icon", href: "/favicon.ico", sizes: "any" },
        { rel: "icon", type: "image/svg+xml", href: "/logo.svg" },
        { rel: "apple-touch-icon", href: "/apple-touch-icon.v2.png" },
      ],
      script: [
        // The browser's install offer is given only once, and can come before
        // the app has started (it waits for the hymns): kept here for
        // app/composables/use-pwa-install.ts.
        { innerHTML: "addEventListener(\"beforeinstallprompt\",function(e){e.preventDefault();window.__installOffer=e})" },
      ],
      meta: [
        // Browser / status bar = page background of each theme (see
        // app/plugins/theme-color.client.ts for an explicit Claro / Oscuro).
        { name: "theme-color", media: "(prefers-color-scheme: light)", content: "#FAFAFA" },
        { name: "theme-color", media: "(prefers-color-scheme: dark)", content: "#141416" },
        { name: "apple-mobile-web-app-status-bar-style", content: "default" },
        { name: "mobile-web-app-capable", content: "yes" },
        { name: "apple-mobile-web-app-capable", content: "yes" },
        { name: "apple-mobile-web-app-title", content: "Acapela" },
        { name: "format-detection", content: "telephone=no" },
        // open graph social image
        { property: "og:url", content: "https://acapela.app" },
        { property: "og:title", content: "Acapela" },
        { name: "description", content: DESCRIPTION },
        { property: "og:description", content: DESCRIPTION },
        { property: "og:type", content: "website" },
        { property: "og:image", content: "https://acapela.app/og-image.jpg?v=5" },
        { property: "og:image:type", content: "image/jpeg" },
        { property: "og:image:width", content: "1200" },
        { property: "og:image:height", content: "630" },
        { property: "og:image:alt", content: "Acapela: comparte la adoración en cada pantalla. El culto del domingo abierto en la aplicación, con la bienvenida lista para proyectar." },
        { property: "og:site_name", content: "Acapela" },
        { property: "og:locale", content: "es_UY" },
        { name: "twitter:card", content: "summary_large_image" },
        { name: "twitter:title", content: "Acapela" },
        { name: "twitter:description", content: DESCRIPTION },
        { name: "twitter:image", content: "https://acapela.app/og-image.jpg?v=5" },
      ],
    },
    pageTransition: {
      name: "android",
      mode: "out-in",
    },
  },
  modules: [
    "@nuxt/eslint",
    // Nuxt UI brings @nuxt/icon and @nuxtjs/color-mode with it.
    "@nuxt/ui",
    "@pinia/nuxt",
    "@vueuse/nuxt",
    "@nuxt/fonts",
    "@vite-pwa/nuxt",
  ],
  css: [
    "~/assets/css/main.css",
  ],
  eslint: {
    config: {
      standalone: false,
    },
  },
  vite: {
    plugins: [
      tailwindcss(),
    ],
    // The Bible worker imports sqlite-wasm, which loads its own wasm and
    // worker with import.meta.url: module workers, and no esbuild
    // pre-bundle (it breaks those URLs).
    worker: { format: "es" },
    optimizeDeps: {
      exclude: ["@sqlite.org/sqlite-wasm"],
    },
  },
  hooks: {
    // The Bible worker (SQLite, a few hundred KB) runs in its own thread and
    // only once a Bible is used: not a modulepreload of every page.
    "build:manifest": (manifest) => {
      const diagrams = findDiagramChunks(manifest as Record<string, ManifestChunk>);
      for (const key of diagrams) {
        manifest[key]!.preload = false;
        manifest[key]!.prefetch = false;
      }
      for (const chunk of Object.values(manifest)) {
        if (/bible\.worker|sqlite3-worker1|sqlite3-opfs/.test(chunk.file)) {
          chunk.preload = false;
          chunk.prefetch = false;
        }
      }
    },
  },
  nitro: {
    hooks: {
      "prerender:generate": (route) => {
        if (route.route === "/android" && route.contents)
          route.contents = withAndroidMeta(route.contents);
      },
    },
    prerender: {
      // A client-only app prerenders the home twice, as "/" and as
      // "/index.html", and both write index.html at the same time: when the
      // shorter one lands over the longer, the tail of the longer stays after
      // </html> and shows as text on the home (production, 2026-11-30). Only
      // "/" writes it (it also preloads the home's code); 200.html and
      // 404.html are the plain shell.
      ignore: [/^\/index\.html$/],
    },
  },
  routeRules: {
    // The service list was removed; links shared before open the app.
    "/list": { redirect: "/" },
  },
  icon: {
    // Ship every icon the code uses inside the app bundle, so they show
    // offline from the very first launch (instead of being fetched).
    clientBundle: {
      // Also in .ts (app/utils/culto names the icons of slides and templates),
      // which the module's own list leaves out.
      scan: {
        globInclude: ["**/*.{vue,jsx,tsx,md,mdc,mdx,yml,yaml}", "{app,lib}/**/*.ts"],
      },
      sizeLimitKb: 256,
      // Named at run time (an announcement's icon, lib/culto.ts
      // NOTICE_EVENT_ICONS and PRAYER_REASONS), so the scan cannot see them.
      icons: [
        "calendar-event",
        "users-group",
        "woman",
        "man",
        "users",
        "mood-kid",
        "book",
        "pray",
        "moon-stars",
        "flame",
        "droplet",
        "tools-kitchen-2",
        "tent",
        "calendar-star",
        "bus",
        "heart-handshake",
        "music",
        "school",
        "building-church",
        "gift",
        "stethoscope",
        "home",
        "plane",
        "briefcase",
        "baby-carriage",
        "heart",
        "cake",
      ].map(name => `tabler:${name}`),
    },
  },
  // Downloaded at build time and served from our own origin (offline-first).
  // `global: true`: the active face comes from a CSS variable set by the
  // reading settings (see main.css), so the module's scan would not find
  // the others. Latin only (Spanish lyrics); the lyric faces with italic,
  // used by the choruses.
  fonts: {
    defaults: {
      subsets: ["latin"],
    },
    families: [
      // Interface (default) and lyrics (default).
      {
        name: "Inter",
        provider: "google",
        global: true,
        weights: [300, 400, 500, 700, 900],
        styles: ["normal", "italic"],
      },
      {
        name: "Literata",
        provider: "google",
        global: true,
        weights: [400, 600, 700],
        styles: ["normal", "italic"],
      },
      // Lyrics (Ajustes › Letra › Himnos).
      {
        name: "Roboto Serif",
        provider: "google",
        global: true,
        weights: [400, 600],
        styles: ["normal", "italic"],
      },
      {
        name: "Merriweather",
        provider: "google",
        global: true,
        weights: [400, 600],
        styles: ["normal", "italic"],
      },
      // Lyrics and interface.
      {
        name: "Roboto",
        provider: "google",
        global: true,
        weights: [400, 500, 600, 700],
        styles: ["normal", "italic"],
      },
      {
        name: "Open Sans",
        provider: "google",
        global: true,
        weights: [400, 500, 600, 700],
        styles: ["normal", "italic"],
      },
      {
        name: "Figtree",
        provider: "google",
        global: true,
        weights: [400, 500, 600, 700],
        styles: ["normal", "italic"],
      },
      // Interface only (made for low vision).
      {
        name: "Atkinson Hyperlegible",
        provider: "google",
        global: true,
        weights: [400, 700],
        styles: ["normal"],
      },
    ],
  },
  sourcemap: isDevelopment,

  pwa: {
    // The Android app carries its files inside the APK: no service worker.
    disable: env.CAPACITOR === "1",
    registerType: "autoUpdate",
    injectRegister: "auto",
    // @vite-pwa/nuxt 2: our own TypeScript worker is built with "buildSW"
    // (injectManifest is only for an existing, already-built worker).
    strategies: "buildSW",
    filename: "sw.js",
    manifest: {
      id: "/",
      name: "Acapela",
      short_name: "Acapela",
      description: DESCRIPTION,
      start_url: "/?source=pwa",
      scope: "/",
      display: "standalone",
      orientation: "portrait",
      lang: "es",
      dir: "ltr",
      // Launch screen: the brand colour with the white mark (also avoids a
      // white flash for people using the phone in dark mode).
      theme_color: "#715DE3",
      background_color: "#715DE3",
      categories: ["music", "lifestyle"],
      // Generated from the mark by scripts/brand-assets.mjs, the same colour
      // as background_color (one tone at launch). Versioned names (ICONS_V
      // there): a new colour reaches apps already installed.
      icons: [
        { src: "pwa-64x64.v2.png", sizes: "64x64", type: "image/png" },
        { src: "pwa-192x192.v2.png", sizes: "192x192", type: "image/png" },
        {
          src: "pwa-512x512.v2.png",
          sizes: "512x512",
          type: "image/png",
          purpose: "any",
        },
        {
          src: "maskable-icon-512x512.v2.png",
          sizes: "512x512",
          type: "image/png",
          purpose: "maskable",
        },
      ],
      // Made by scripts/brand-assets.mjs, from the app itself.
      screenshots: [
        {
          src: "screenshots/home.png",
          sizes: "1080x1920",
          type: "image/png",
          form_factor: "narrow",
          label: "Comparte la adoración en cada pantalla",
        },
        {
          src: "screenshots/reading.png",
          sizes: "1080x1920",
          type: "image/png",
          form_factor: "narrow",
          label: "Lee y canta cada himno con letra grande y clara",
        },
        {
          src: "screenshots/search.png",
          sizes: "1080x1920",
          type: "image/png",
          form_factor: "narrow",
          label: "Encuentra un himno por número, título o una frase",
        },
        {
          src: "screenshots/dark.png",
          sizes: "1080x1920",
          type: "image/png",
          form_factor: "narrow",
          label: "Tamaño, interlineado y letra a tu medida",
        },
        {
          src: "screenshots/culto.png",
          sizes: "1920x1080",
          type: "image/png",
          form_factor: "wide",
          label: "Prepara el culto entero, en una sola ventana",
        },
        {
          src: "screenshots/vivo.png",
          sizes: "1920x1080",
          type: "image/png",
          form_factor: "wide",
          label: "Dirígelo en vivo y siempre sabes qué sigue",
        },
      ],
      // The installed app opens the home page; "Cantar" goes straight back
      // to the last hymn (long-press the app icon).
      shortcuts: [
        {
          name: "Seguir cantando",
          short_name: "Cantar",
          description: "Abrir el último himno",
          url: "/cantar?source=shortcut",
          icons: [
            { src: "shortcut-sing.v2.png", sizes: "96x96", type: "image/png" },
          ],
        },
        {
          name: "Buscar himno",
          short_name: "Buscar",
          description: "Buscar por número, título o una frase de la letra",
          url: "/search?source=shortcut",
          icons: [
            { src: "shortcut-search.v2.png", sizes: "96x96", type: "image/png" },
          ],
        },
        {
          name: "Favoritos",
          short_name: "Favoritos",
          description: "Tus himnos guardados",
          url: "/favorites?source=shortcut",
          icons: [
            { src: "shortcut-favorites.v2.png", sizes: "96x96", type: "image/png" },
          ],
        },
      ],
    },
    buildSW: {
      swSrc: "app/sw.ts",
      globPatterns: ["**/*.{js,css,html,ico,png,svg,webp,woff,woff2}"],
      // Install-time images (store screenshots, link preview) are not
      // needed offline.
      globIgnores: ["**/screenshots/**", "**/img/android-og.jpg"],
      // Mermaid: kept by the service worker when first used, not on install.
      manifestTransforms: [
        async entries => ({
          manifest: entries.filter(e => !diagramChunks.has(e.url.split("/").pop()!)),
          warnings: [],
        }),
      ],
    },
    devOptions: {
      enabled: false,
    },
    client: {
      // We capture `beforeinstallprompt` ourselves in `use-pwa-install.ts`,
      // so disable the plugin's duplicate listener.
      installPrompt: false,
    },
  },
});
