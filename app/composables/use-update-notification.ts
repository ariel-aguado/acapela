/**
 * Wraps the SW update notification from `@vite-pwa/nuxt`'s `pwa` object.
 *
 * When the SW detects a new version, `needRefresh` becomes true.
 * Calling `applyUpdate()` invokes `updateServiceWorker(true)` which applies
 * the new SW and reloads the page.
 */
export function useUpdateNotification() {
  const nuxt = useNuxtApp();
  // A reactive object: its refs come already unwrapped (needRefresh is a
  // boolean). Missing in the Android app, which has no service worker.
  const pwa = nuxt.$pwa ?? null;

  const show = computed(() => Boolean(pwa?.needRefresh));

  async function applyUpdate() {
    if (!pwa?.updateServiceWorker)
      return;
    await pwa.updateServiceWorker(true);
  }

  return { show, applyUpdate };
}
