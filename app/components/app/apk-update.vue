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
    <!-- Two rows, so the text has the card's width: the news, with what
      it means, and under it the two answers, the main one last. -->
    <div
      v-if="available && route.name !== 'projector'"
      class="fixed inset-x-3 z-39 mx-auto flex max-w-md flex-col gap-3 rounded-panel bg-default p-4 shadow-card ring-1 ring-default"
      :style="{ bottom }"
      role="status"
      aria-live="polite"
      data-apk-update
    >
      <div class="flex items-start gap-3">
        <span class="grid size-10 shrink-0 place-items-center rounded-item bg-primary/10 text-primary">
          <UIcon name="i-tabler-download" class="size-5" />
        </span>
        <div class="flex min-w-0 flex-1 flex-col gap-1">
          <p class="flex flex-wrap items-center gap-x-2 gap-y-1 font-semibold text-highlighted">
            Hay una versión nueva de la app
            <UBadge
              color="primary"
              variant="soft"
              size="sm"
              :label="available.version"
              class="tabular-nums"
            />
          </p>
          <p class="text-sm text-muted text-pretty">
            Se instala encima de la que tienes: tus cultos y favoritos se quedan.
          </p>
        </div>
      </div>
      <div class="flex justify-end gap-2">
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
