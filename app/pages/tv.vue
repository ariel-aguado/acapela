<script lang="ts" setup>
import type { Program } from "~/utils/culto/program";
import type { RelayNow } from "~/utils/culto/relay";
import type { Screen } from "~/utils/culto/screens";
import type { ScreenTransition } from "~~/lib/culto";

import { resolveLook } from "~/utils/culto/look";
import { decodeProgram } from "~/utils/culto/program";
import { fetchRoomProgram, followRoom, qrSvg, roomUrl } from "~/utils/culto/relay";
import { DEFAULT_MOTION, DEFAULT_THEME, DEFAULT_TRANSITIONS } from "~~/lib/culto";

// A smart TV (or any screen with a browser) as the projector of a service
// led from another device, a phone or a computer: it follows the service's
// room, as the congregation's phones do, and draws what is on air full
// size, with its message and the room's QR. Typed on the TV's remote:
// acapela.app/tv and the room's six letters, shown in the console.
// What does not travel with the program (slides from a PDF, images) is not
// shown; slides written in Markdown do, as text.
definePageMeta({ bare: true });
useHead({ title: "Acapela en el televisor" });

const route = useRoute();
const router = useRouter();
const songStore = useSongStore();

const CODE = /^[A-HJ-NP-Z2-9]{6}$/;
const code = computed(() => {
  const sala = typeof route.query.sala === "string"
    ? route.query.sala.toUpperCase()
    : "";
  return CODE.test(sala)
    ? sala
    : "";
});

// ------------------------------------------------------------ the code
const typed = ref("");
const typedOk = computed(() => CODE.test(typed.value.trim().toUpperCase()));
function connect() {
  if (typedOk.value) {
    router.replace({
      path: "/tv",
      query: {
        sala: typed.value.trim().toUpperCase(),
      },
    });
  }
}

// ------------------------------------------------------------ the room
const program = ref<Program | null>(null);
const onAir = ref<RelayNow | null>(null);
const connected = ref(false);
const ended = ref(false);
const missing = ref(false);

async function loadProgram() {
  try {
    const found = await fetchRoomProgram(code.value);
    const decoded = found
      ? await decodeProgram(`#${found.program}`)
      : null;
    if (decoded)
      program.value = decoded;
    missing.value = !decoded && !program.value;
  }
  catch {
    missing.value = !program.value;
  }
}

let stop: (() => void) | null = null;
watch(code, async (sala) => {
  stop?.();
  stop = null;
  program.value = null;
  onAir.value = null;
  ended.value = false;
  if (!sala || !import.meta.client)
    return;
  await loadProgram();
  stop = followRoom(sala, {
    status: value => (connected.value = value),
    now: (now) => {
      onAir.value = now;
      ended.value = false;
    },
    end: () => {
      onAir.value = null;
      ended.value = true;
    },
    program: (rev) => {
      if (!program.value || rev > program.value.rev)
        loadProgram();
    },
  });
}, { immediate: true });
onBeforeUnmount(() => stop?.());

const items = computed(() => program.value?.items ?? []);
const theme = computed(() => program.value?.theme ?? DEFAULT_THEME);
const { flat } = useCultoScreens(items, {
  theme,
  passages: () => program.value?.passages ?? {},
});

const logoScreen = computed<Screen>(() => ({
  type: "page",
  layout: "logo",
  eyebrow: "",
  title: theme.value.churchName,
  reference: "",
  html: "",
  footer: "",
  counter: "",
  scale: 1,
  look: resolveLook(theme.value),
}));
const screen = computed<Screen | null>(() => {
  const now = onAir.value;
  if (!now)
    return null;
  if (now.key === "logo")
    return logoScreen.value;
  return flat.value.find(f => f.key === now.key)?.screen ?? null;
});
const showing = computed(() => !!onAir.value && (onAir.value.black || !!screen.value));

// The element's own transition, or the theme's (between its screens, or
// when another element begins).
const transition = ref<ScreenTransition>(DEFAULT_TRANSITIONS.screen);
let lastItem = "";
watch(() => onAir.value?.key, () => {
  const itemId = onAir.value?.itemId ?? "";
  const own = items.value.find(i => i.id === itemId)?.transition;
  const t = theme.value.transitions ?? DEFAULT_TRANSITIONS;
  transition.value = onAir.value?.key === "logo"
    ? { kind: "fade", speed: "fast" }
    : own ?? (itemId !== lastItem
      ? t.element
      : t.screen);
  lastItem = itemId;
}, { flush: "sync" });

const message = useRelayMessage(onAir, () => program.value?.theme);
const qr = computed(() => onAir.value?.qr && code.value
  ? {
      svg: qrSvg(roomUrl(code.value)),
      url: roomUrl(code.value).replace(/^https?:\/\//, ""),
    }
  : null);

// ------------------------------------------------------------ the screen
const rootRef = shallowRef<HTMLElement | null>(null);
const { isFullscreen, toggle } = useFullscreen(rootRef);
const { isSupported: canWake, request: wake } = useWakeLock();
watch(code, (sala) => {
  if (sala && canWake.value)
    wake("screen").catch(() => {});
}, { immediate: true });

onMounted(() => songStore.getSongs());
</script>

<template>
  <div
    ref="rootRef"
    class="tv fixed inset-0 flex items-center justify-center bg-black text-white"
    data-tv
    @dblclick="code && toggle()"
  >
    <!-- The room's code, typed with the TV's remote. -->
    <form
      v-if="!code"
      class="flex w-full max-w-xl flex-col items-center gap-6 px-8 text-center"
      @submit.prevent="connect"
    >
      <AppBrandMark class="size-20 text-[#b9aeff]" />
      <h1 class="text-4xl font-bold">
        Acapela en el televisor
      </h1>
      <p class="text-xl text-white/75">
        Escribe el código de la sala que aparece en la consola del culto, en «En un televisor».
      </p>
      <input
        v-model="typed"
        class="tv-code w-full rounded-item bg-white/10 px-6 py-4 text-center font-mono text-5xl font-bold tracking-[0.3em] uppercase ring-2 ring-white/20 outline-none focus:ring-[#b9aeff]"
        maxlength="6"
        autocomplete="off"
        autocapitalize="characters"
        spellcheck="false"
        autofocus
        aria-label="Código de la sala"
        placeholder="K7M2QX"
        data-tv-code
      >
      <button
        type="submit"
        class="rounded-full bg-[#715de3] px-10 py-4 text-2xl font-semibold disabled:opacity-40 focus:outline-4 focus:outline-white"
        :disabled="!typedOk"
        data-tv-connect
      >
        Conectar
      </button>
    </form>

    <template v-else>
      <div v-if="showing" class="tv__frame">
        <CultoLiveScreen
          :screen="screen"
          :black="onAir!.black"
          :screen-key="onAir!.key"
          :transition="transition"
          :motion="theme.motion ?? DEFAULT_MOTION"
          :message="message"
          :qr="qr"
        />
      </div>
      <!-- Waiting, or the end. -->
      <div v-else class="flex max-w-2xl flex-col items-center gap-4 px-8 text-center" data-tv-waiting>
        <AppBrandMark class="size-20 text-[#b9aeff]" />
        <p v-if="program?.theme.churchName" class="text-2xl font-semibold text-[#f4b740]">
          {{ program.theme.churchName }}
        </p>
        <p class="text-4xl font-bold">
          {{ ended ? "El culto terminó" : program?.title ?? "Acapela" }}
        </p>
        <p class="text-xl text-white/70">
          <template v-if="missing">
            No hay un culto con el código {{ code }}. Revísalo en la consola.
          </template>
          <template v-else-if="ended">
            Gracias por acompañarnos.
          </template>
          <template v-else-if="connected">
            Conectado a la sala {{ code }}. Lo que se proyecte en la consola aparecerá aquí.
          </template>
          <template v-else>
            Conectando con la sala {{ code }}…
          </template>
        </p>
        <button
          v-if="!isFullscreen"
          type="button"
          class="mt-4 rounded-full bg-white/15 px-8 py-3 text-xl font-semibold focus:outline-4 focus:outline-white"
          @click="toggle()"
        >
          Pantalla completa
        </button>
        <NuxtLink
          v-if="missing"
          to="/tv"
          class="rounded-full px-6 py-2 text-lg text-white/80 underline"
        >
          Escribir otro código
        </NuxtLink>
      </div>
    </template>
  </div>
</template>

<style scoped>
.tv__frame {
  width: min(100vw, calc(100vh * 16 / 9));
}
</style>
