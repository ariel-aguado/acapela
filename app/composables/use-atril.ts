import type { FlatScreen, ItemScreens } from "~/composables/use-culto-screens";
import type { AtrilItem, AtrilScreen, AtrilState } from "~/utils/culto/relay";
import type { Culto } from "~~/lib/culto";

import { parseDeck } from "~/utils/culto/markdown";
import { getMedia } from "~/utils/culto/media";
import { atrilUrl, followAtril, pairAtril, publishAtril } from "~/utils/culto/relay";

// SúperBiblia's lectern («el atril») in the live console: whoever preaches
// presents the sermon in SúperBiblia, and on reaching one of their ties it
// asks for a screen of the «Sermón» section, which goes on air. While the
// sermon is presented it takes precedence, even if the console is on
// another element; the operator can take control (the lectern's requests
// are then not followed) and give it back. Black and the logo stay the
// operator's. Paired with a key, as the phone's remote, by a QR or a link
// shown in a dialog, never on the projector.

const SEEN_MS = 45000;
const THUMB_WIDTH = 320;

/** Plain text of a screen's HTML, short. */
function plain(html: string, max = 160): string {
  const text = html.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, "\"").replace(/\s+/g, " ").trim();
  return text.length > max
    ? `${text.slice(0, max - 1)}…`
    : text;
}

/** A small picture of a slide (a data: URL), or nothing. */
async function thumbOf(mediaId: string): Promise<string | undefined> {
  try {
    const record = await getMedia(mediaId);
    if (!record?.blob)
      return undefined;
    const bitmap = await createImageBitmap(record.blob);
    const width = Math.min(THUMB_WIDTH, bitmap.width);
    const height = Math.round(bitmap.height * width / bitmap.width);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    canvas.getContext("2d")?.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();
    const url = canvas.toDataURL("image/webp", 0.6);
    return url.startsWith("data:image/webp")
      ? url
      : canvas.toDataURL("image/jpeg", 0.6);
  }
  catch {
    return undefined;
  }
}

export function useAtril(o: {
  culto: () => Culto | null;
  /** The free projection has no room: no lectern. */
  enabled: () => boolean;
  entries: Ref<ItemScreens[]>;
  flat: Ref<FlatScreen[]>;
  roomCode: Ref<string | null>;
  /** Makes the service's room if it has none, and publishes its program. */
  ensureRoom: () => Promise<void>;
  /** Puts this screen of the service on air. */
  show: (index: number) => void;
}) {
  const share = useProgramShare();
  const open = ref(false);
  const key = ref<string | null>(null);
  const failed = ref(false);
  const paused = ref(false);
  const seenAt = ref(0);
  const clock = useNow({
    scheduler: cb => useIntervalFn(cb, 5000),
  });
  const connected = computed(() => clock.value.getTime() - seenAt.value < SEEN_MS);

  /** The «Sermón» section's elements: the only ones the lectern may show. */
  const scope = computed(() => {
    const c = o.culto();
    const ids = new Set((c?.sections ?? []).filter(s => s.moment === "sermon").map(s => s.id));
    return o.entries.value.filter(e => e.item.sectionId && ids.has(e.item.sectionId));
  });
  const scopeIds = computed(() => scope.value.map(e => e.item.id));
  const screenCount = computed(() => scope.value.reduce((n, e) => n + e.screens.length, 0));

  const link = computed(() => o.roomCode.value && key.value
    ? atrilUrl(o.roomCode.value, key.value)
    : "");

  // ---------------------------------------------------------- its screens
  const thumbs = new Map<string, Promise<string | undefined>>();
  function thumb(mediaId: string) {
    let found = thumbs.get(mediaId);
    if (!found) {
      found = thumbOf(mediaId);
      thumbs.set(mediaId, found);
    }
    return found;
  }

  /**
   * Slides written in SúperBiblia: the sermon they come from and, for the
   * first projected screen of each slide, the preacher's screen it goes
   * with (`atril:`), so the lectern ties them with no one choosing.
   */
  function anchorsOf(entry: ItemScreens): { sermon?: string; anchors: (string | undefined)[] } {
    if (entry.item.kind !== "markdown")
      return { anchors: [] };
    const deck = parseDeck(entry.item.markdown);
    const bySlide = new Map(deck.slides.map(s => [
      s.index,
      typeof s.meta.atril === "string"
        ? s.meta.atril
        : undefined,
    ]));
    const id = entry.item.id;
    const seen = new Set<number>();
    const anchors = entry.keys.map((k) => {
      // «s3», or a page of it: «p:<item>:s3:…» (and «…@2» for its clicks).
      // Ids are nanoid (letters, digits, «_» and «-»): nothing to escape.
      const n = Number((/^s(\d+)(?:@|$)/.exec(k) ?? new RegExp(`(?:^|:)${id}:s(\\d+):`).exec(k))?.[1] ?? Number.NaN);
      if (Number.isNaN(n) || seen.has(n))
        return undefined;
      seen.add(n);
      return bySlide.get(n);
    });
    const sermon = deck.head.sermon;
    return {
      ...(typeof sermon === "string" && sermon
        ? { sermon }
        : {}),
      anchors,
    };
  }

  async function stateOf(): Promise<AtrilState> {
    const c = o.culto();
    const items: AtrilItem[] = await Promise.all(scope.value.map(async (entry): Promise<AtrilItem> => {
      const { sermon, anchors } = anchorsOf(entry);
      return {
        itemId: entry.item.id,
        label: entry.label,
        kind: entry.item.kind,
        ...(sermon
          ? { sermon }
          : {}),
        screens: await Promise.all(entry.screens.map(async (screen, i): Promise<AtrilScreen> => {
          const k = entry.keys[i]!;
          const anchor = anchors[i]
            ? { anchor: anchors[i] }
            : {};
          if (screen.type === "image") {
            return {
              key: k,
              title: "",
              text: "",
              thumb: await thumb(screen.mediaId),
              ...anchor,
            };
          }
          if (screen.type === "lyric") {
            return {
              key: k,
              title: screen.slide.label,
              text: plain(screen.slide.html),
            };
          }
          return {
            key: k,
            title: screen.title || screen.eyebrow,
            text: plain(screen.html),
            ...anchor,
          };
        })),
      };
    }));
    return {
      cultoId: c?.id ?? "",
      title: c?.title ?? "",
      items,
      paused: paused.value,
    };
  }

  /** What the lectern last received (it is published again only when it changes). */
  let published = "";
  async function publishState(force = false) {
    const c = o.culto();
    if (!c || !o.roomCode.value || !key.value)
      return;
    // Until the sermon's screens are measured: a half state would tie the
    // lectern's screens to the wrong slides (published once they are).
    if (scope.value.some(e => e.status === "loading"))
      return;
    const state = await stateOf();
    const text = JSON.stringify(state);
    if (!force && text === published)
      return;
    try {
      await publishAtril(share.roomFor(c.id), key.value, state);
      published = text;
    }
    catch {}
  }

  async function pair() {
    const c = o.culto();
    if (!c || !key.value || !o.enabled())
      return;
    try {
      const fresh = await pairAtril(share.roomFor(c.id), key.value, scopeIds.value);
      failed.value = false;
      listen();
      if (fresh)
        published = "";
      await publishState();
    }
    catch {
      failed.value = true;
    }
  }

  // ---------------------------------------------------------- its requests
  let stop: (() => void) | null = null;
  function listen() {
    if (stop || !o.roomCode.value)
      return;
    stop = followAtril(o.roomCode.value, {
      cmd: (cmd, itemId, screenKey) => {
        seenAt.value = Date.now();
        if (cmd !== "show" || paused.value || !scopeIds.value.includes(itemId))
          return;
        const list = o.flat.value;
        let index = list.findIndex(s => s.itemId === itemId && s.screenKey === screenKey);
        // A screen that is no longer there (the text re-flowed): its element's start.
        if (index < 0)
          index = list.findIndex(s => s.itemId === itemId);
        if (index >= 0)
          o.show(index);
      },
    });
  }
  onBeforeUnmount(() => stop?.());

  /** «Conectar con SúperBiblia»: the dialog, with a key (a new one unpairs the previous lectern). */
  async function openAtril(fresh = false) {
    const c = o.culto();
    if (!c || !o.enabled())
      return;
    open.value = true;
    await o.ensureRoom();
    if (fresh || !share.roomFor(c.id).atril) {
      share.newAtril(c.id);
      seenAt.value = 0;
      paused.value = false;
    }
    key.value = share.roomFor(c.id).atril ?? null;
    await pair();
  }

  function togglePaused() {
    paused.value = !paused.value;
    publishState();
  }

  /** A lectern paired before (this service, this computer) keeps working. */
  function resume() {
    const c = o.culto();
    if (!c || !o.enabled() || !share.hasRoom(c.id))
      return;
    key.value = share.roomFor(c.id).atril ?? null;
    if (key.value)
      pair();
  }

  // The section's screens change (edited, re-flowed, an element added): again.
  watchDebounced(() => JSON.stringify(scope.value.map(e => [
    e.item.id,
    e.keys,
    e.label,
    e.status,
    e.item.kind === "markdown"
      ? e.item.markdown
      : "",
  ])), () => {
    if (key.value)
      pair();
  }, { debounce: 800 });
  // A relay that restarted forgets the lectern: paired again now and then.
  useIntervalFn(() => {
    if (key.value)
      pair();
  }, 30000);

  return {
    open,
    link,
    connected,
    failed,
    paused,
    scopeItems: computed(() => scope.value.map(e => e.label)),
    screenCount,
    openAtril,
    togglePaused,
    resume,
  };
}
