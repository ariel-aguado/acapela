import { nanoid } from "nanoid";

import type { Culto, CultoItem, ProjectionTheme } from "~~/lib/culto";

import { partOfDay } from "~/stores/culto";

import { markdownMediaIds } from "./markdown";
import { getMedia, putMediaWithId } from "./media";

// A service as a file, to take it to another device (prepared on the phone,
// projected from the church's computer) or to share it: the service, the
// church's theme and every image it uses, in one JSON file. No server.

const FORMAT = "acapela-culto";

type MediaEntry = { name: string; type: string; data: string; library?: boolean };

export type CultoFile = {
  format: typeof FORMAT;
  version: 1;
  culto: Culto;
  theme?: ProjectionTheme;
  media: Record<string, MediaEntry>;
};

function mediaIdsOf(culto: Culto, theme?: ProjectionTheme): string[] {
  const ids = new Set<string>();
  const add = (id?: string) => id && ids.add(id);
  const bg = (b?: CultoItem["background"]) => b?.kind === "image" && add(b.mediaId);
  for (const item of culto.items) {
    bg(item.background);
    if (item.kind === "screen")
      add(item.mediaId);
    if (item.kind === "slides")
      item.pages.forEach(add);
    if (item.kind === "markdown")
      markdownMediaIds(item.markdown).forEach(add);
  }
  if (theme) {
    add(theme.logoId);
    bg(theme.background);
  }
  return [...ids];
}

function toDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export async function exportCulto(culto: Culto, theme: ProjectionTheme): Promise<File> {
  const media: Record<string, MediaEntry> = {};
  for (const id of mediaIdsOf(culto, theme)) {
    const record = await getMedia(id);
    if (record) {
      media[id] = {
        name: record.name,
        type: record.blob.type,
        data: await toDataUrl(record.blob),
        ...(record.library
          ? { library: true }
          : {}),
      };
    }
  }
  const file: CultoFile = {
    format: FORMAT,
    version: 1,
    culto,
    theme,
    media,
  };
  const part = partOfDay(culto.time);
  const name = `${culto.title} ${culto.date}${part
    ? ` ${part}`
    : ""}`.replace(/[^\p{L}\p{N} -]+/gu, "").trim().replace(/\s+/g, "-");
  return new File([
    JSON.stringify(file),
  ], `${name || "culto"}.acapela.json`, { type: "application/json" });
}

function renamedBackground<T extends CultoItem["background"]>(b: T, renamed: Map<string, string>): T {
  return b?.kind === "image" && renamed.has(b.mediaId)
    ? {
        ...b,
        mediaId: renamed.get(b.mediaId)!,
      }
    : b;
}

/** The service with its pictures' ids changed (old → new), wherever they are named. */
function renameMedia(culto: Culto, renamed: Map<string, string>): Culto {
  if (!renamed.size)
    return culto;
  const id = (v: string) => renamed.get(v) ?? v;
  return {
    ...culto,
    items: culto.items.map((item) => {
      const next = {
        ...item,
        background: renamedBackground(item.background, renamed),
      } as CultoItem;
      if (next.kind === "screen" && next.mediaId)
        next.mediaId = id(next.mediaId);
      if (next.kind === "slides")
        next.pages = next.pages.map(id);
      if (next.kind === "markdown") {
        next.markdown = next.markdown.replace(/media:([\w-]+)/g, (all, old: string) => renamed.has(old)
          ? `media:${renamed.get(old)}`
          : all);
      }
      return next;
    }),
  };
}

function renameThemeMedia(theme: ProjectionTheme, renamed: Map<string, string>): ProjectionTheme {
  return {
    ...theme,
    ...(theme.logoId
      ? { logoId: renamed.get(theme.logoId) ?? theme.logoId }
      : {}),
    background: renamedBackground(theme.background, renamed),
  };
}

/** Reads a service file: its images go to this device, the service gets a new id. */
export async function importCulto(file: Blob): Promise<{ culto: Culto; theme?: ProjectionTheme }> {
  let data: CultoFile;
  try {
    data = JSON.parse(await file.text());
  }
  catch {
    throw new Error("El archivo no es un culto de Acapela.");
  }
  if (data?.format !== FORMAT || !data.culto?.items)
    throw new Error("El archivo no es un culto de Acapela.");
  // A picture whose name this device already gives to another one comes
  // in under a new name, and the service is written with it.
  const renamed = new Map<string, string>();
  for (const [id, entry] of Object.entries(data.media ?? {})) {
    const blob = await (await fetch(entry.data)).blob();
    const own = await putMediaWithId(id, blob, entry.name, entry.library);
    if (own !== id)
      renamed.set(id, own);
  }
  const culto: Culto = {
    ...renameMedia(data.culto, renamed),
    id: nanoid(10),
    updatedAt: Date.now(),
  };
  return { culto, theme: data.theme && renameThemeMedia(data.theme, renamed) };
}

/**
 * Whether this browser can hand a file to the system's share sheet (phones,
 * Chrome on Windows, Safari on a Mac; not Chrome on Linux).
 */
export function canShareFiles(): boolean {
  try {
    return !!navigator.canShare?.({
      files: [
        new File([""], "culto.acapela.json", { type: "application/json" }),
      ],
    });
  }
  catch {
    return false;
  }
}

/** Opens the share sheet with the file (WhatsApp, email…); false if not shared. */
export async function shareFile(file: File): Promise<boolean> {
  try {
    await navigator.share({
      files: [file],
      title: file.name,
    });
    return true;
  }
  catch {
    return false;
  }
}

/** Saves the file in the device's downloads. */
export function downloadFile(file: File) {
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url;
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
