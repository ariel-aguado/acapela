<script lang="ts" setup>
// The screen width never decides the task: reading stays available on
// laptops and tablets, and presentation is opened on purpose from the
// header ("Proyectar") instead of by an automatic redirect.
const route = useRoute();
const router = useRouter();

// Guided tours (see use-guide.ts). On leaving a page its tour closes (or
// the one waiting for its elements is dropped): its steps were that page's.
// With the router's route, which changes as the navigation starts, not when
// the page transition ends (by then the new page asked for its own tour).
const guide = useGuide();
watch(() => router.currentRoute.value.path, () => guide.stop(), { flush: "sync" });
// ?guia=<id>: repeat a tour (from the Guía). Taken out of the address so a
// reload does not start it again.
watch(() => route.query.guia, (id) => {
  if (typeof id !== "string")
    return;
  guide.start(id);
  const { guia: _guia, ...query } = route.query;
  router.replace({ query, hash: route.hash });
}, { immediate: true });

// A new page starts with the capsules in sight.
watch(() => route.path, () => showChrome());

// Shared: the service editor's own bar opens it too.
const showFontSidebar = useState<boolean>("app-font-sidebar", () => false);
// Projection screens (console and projector window) have no app chrome.
const bare = computed(() => route.meta.bare === true);
// The home page has its own top bar, with its own title.
const isHome = computed(() => route.path === "/");
</script>

<template>
  <div class="relative" :class="bare ? 'min-h-dvh' : 'flex flex-col h-dvh overflow-hidden'">
    <AppOptionsBar v-if="!bare && !isHome" @update:open="showFontSidebar = !showFontSidebar" />
    <main class="flex-1 flex flex-col min-h-0">
      <slot />
    </main>
    <AppNavBar v-if="!bare" />
    <AppFontSidebar v-if="!bare" :open="showFontSidebar" @update:open="showFontSidebar = $event" />
  </div>
</template>
