import type { ProjectorMessage } from "~/composables/use-projector-channel";
import type { RelayNow } from "~/utils/culto/relay";
import type { ProjectionTheme } from "~~/lib/culto";

import { PROJECTION_FONTS } from "~~/lib/culto";

/**
 * The message over the screen that the console is projecting, as a phone
 * (following the service, or the remote) draws it over its own copy of the
 * screen. Its clock is this phone's: the time it had been on air when it
 * was sent counts from when it arrived, so a countdown reads the same.
 */
export function useRelayMessage(
  onAir: Ref<RelayNow | null>,
  theme: () => ProjectionTheme | undefined,
) {
  /** When the current showing first arrived, by its key. */
  const arrived = ref<{ key: string; startedAt: number } | null>(null);
  watch(() => onAir.value?.message, (m) => {
    if (!m)
      arrived.value = null;
    else if (arrived.value?.key !== m.key)
      arrived.value = { key: m.key, startedAt: Date.now() - m.elapsed };
  }, { immediate: true });

  return computed<ProjectorMessage | null>(() => {
    const now = onAir.value;
    const m = now?.message;
    if (!now || now.black || !m || !arrived.value)
      return null;
    const font = theme()?.font;
    return {
      message: {
        id: m.key,
        kind: m.kind,
        title: m.title,
        text: m.text,
        position: m.position,
        size: m.size,
        font: m.font,
        animation: m.animation,
        duration: m.duration,
      },
      key: m.key,
      startedAt: arrived.value.startedAt,
      themeFont: PROJECTION_FONTS.find(f => f.id === font)?.css ?? "\"Inter\", sans-serif",
    };
  });
}
