<script setup lang="ts">
import { App } from "@capacitor/app";

// «Hay una versión nueva de la app», only inside the Android app.
const { native } = usePlatform();
const { available, check, dismiss, update } = useApkUpdate();
const route = useRoute();

let resume: { remove: () => Promise<void> } | undefined;
onMounted(async () => {
  if (!native)
    return;
  check();
  resume = await App.addListener("resume", check);
});
onBeforeUnmount(() => resume?.remove());
const bottom = computed(() => route.meta.bare === true
  ? "0.75rem"
  : "var(--bar-bottom)");
</script>

<template>
  <Transition name="toast-slide">
    <div
      v-if="available && route.name !== 'projector'"
      class="fixed inset-x-3 z-39 mx-auto flex max-w-lg flex-wrap items-center gap-3 rounded-panel bg-default px-4 py-3 shadow-card ring-1 ring-default"
      :style="{ bottom }"
      role="status"
      aria-live="polite"
      data-apk-update
    >
      <UIcon name="i-tabler-download" class="size-6 shrink-0 text-primary" />
      <div class="min-w-0 flex-1">
        <p class="text-sm font-semibold text-highlighted">
          Hay una versión nueva de la app: {{ available.version }}
        </p>
        <p class="text-xs text-muted">
          Se instala encima; tus cultos y favoritos se quedan.
        </p>
      </div>
      <div class="flex gap-2">
        <UButton
          color="neutral"
          variant="ghost"
          label="Ahora no"
          @click="dismiss"
        />
        <UButton label="Actualizar" icon="i-tabler-download" @click="update" />
      </div>
    </div>
  </Transition>
</template>
