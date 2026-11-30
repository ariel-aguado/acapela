import type { PluginListenerHandle } from "@capacitor/core";

import { Capacitor, registerPlugin } from "@capacitor/core";

/**
 * The TV as a second screen with its own content, in the Android app only
 * (android/app/src/main/java/app/acapela/SecondScreenPlugin.java). When the
 * phone is linked to a TV (Miracast / Smart View, or HDMI on USB-C), the
 * /projector page goes there and the phone keeps the console; the live state
 * reaches it over the same BroadcastChannel as a projector window.
 *
 * In a browser `native` is false and nothing changes.
 */
export type SecondScreenStatus = {
  available: boolean;
  showing: boolean;
  name?: string;
  width?: number;
  height?: number;
};

type SecondScreenPlugin = {
  getStatus: () => Promise<SecondScreenStatus>;
  show: (options?: { path?: string }) => Promise<SecondScreenStatus>;
  hide: () => Promise<SecondScreenStatus>;
  addListener: (event: "change", listener: (status: SecondScreenStatus) => void) => Promise<PluginListenerHandle>;
};

const SecondScreen = registerPlugin<SecondScreenPlugin>("SecondScreen");

export function useSecondScreen() {
  const native = Capacitor.isNativePlatform();
  const status = ref<SecondScreenStatus>({ available: false, showing: false });
  let handle: PluginListenerHandle | null = null;

  onMounted(async () => {
    if (!native)
      return;
    handle = await SecondScreen.addListener("change", (s) => {
      status.value = s;
    });
    status.value = await SecondScreen.getStatus();
  });

  onBeforeUnmount(() => {
    void handle?.remove();
  });

  async function show() {
    status.value = await SecondScreen.show({ path: "/projector" });
  }

  async function hide() {
    status.value = await SecondScreen.hide();
  }

  return { native, status, show, hide };
}
