import { Capacitor } from "@capacitor/core";
import { renderSVG } from "uqr";

import type { CultoItemKind, ScreenMessage } from "~~/lib/culto";

// The room relay (relay/server.mjs, at acapela.app/sala): the live console
// publishes the service's program and what is on air; the congregation's
// phones follow it. A room is a 6-letter code (in the link and the QR) and
// a token that only the console that made it knows.

export type Room = {
  code: string;
  token: string;
  /** The paired remote's key, if a phone was paired. */
  control?: string;
  /** SúperBiblia's lectern key, if one was paired (see «the lectern» below). */
  atril?: string;
};

/**
 * The message over the screen while it is projected (an alert, a notice, a
 * countdown…): the phones show it too. Only its look and words, not where
 * it is hung or its id.
 */
export type RelayMessage = Omit<ScreenMessage, "id" | "trigger"> & {
  /** A new key: a new showing (its entrance plays again). */
  key: string;
  /** Milliseconds since it went on air, when sent (a countdown counts from it). */
  elapsed: number;
};

/** What is on air, as the phones receive it. */
export type RelayNow = {
  itemId: string;
  /** The flat screen key ("itemId:screenKey"), as in the console. */
  key: string;
  index: number;
  black: boolean;
  /** The room's QR is on the screen (a TV following the room shows it too). */
  qr?: boolean;
  message?: RelayMessage;
  at?: number;
};

// No 0/O, 1/I: codes are read aloud and typed.
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function random(length: number, alphabet = ALPHABET): string {
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return [...bytes].map(b => alphabet[b % alphabet.length]).join("");
}

export function newRoom(): Room {
  return {
    code: random(6),
    token: random(32, `${ALPHABET}abcdefghijkmnpqrstuvwxyz`),
  };
}

/**
 * The site's address for links other people open (the QR, the program, the
 * remote). The Android app runs at https://localhost, which is nobody else's
 * Acapela: its links and its rooms are acapela.app's.
 */
export function siteOrigin(): string {
  return Capacitor.isNativePlatform()
    ? "https://acapela.app"
    : window.location.origin;
}

/** The relay of this site; staging (only on the private network) and the Android app use production's. */
export function relayBase(): string {
  return window.location.hostname === "staging.acapela.app"
    ? "https://acapela.app/sala"
    : `${siteOrigin()}/sala`;
}

/** The short link of a room's program (the QR's). */
export function roomUrl(code: string): string {
  return `${siteOrigin()}/programa?sala=${code}`;
}

export class RoomTakenError extends Error {}

async function call(path: string, room: Room, method: "PUT" | "POST", body: unknown): Promise<number> {
  return (await callJson(path, room, method, body)).listeners ?? 0;
}

async function callJson(path: string, room: Room, method: "PUT" | "POST", body: unknown): Promise<{ listeners?: number; fresh?: boolean }> {
  const res = await fetch(`${relayBase()}/${room.code}${path}`, {
    method,
    headers: {
      "authorization": `Bearer ${room.token}`,
      "content-type": "application/json",
    },
    body: JSON.stringify(body),
  });
  if (res.status === 403)
    throw new RoomTakenError("taken");
  if (!res.ok)
    throw new Error(`relay ${res.status}`);
  return await res.json() as { listeners?: number; fresh?: boolean };
}

/** Publishes the program; how many phones are listening. */
export function publishProgram(room: Room, program: string, rev: number): Promise<number> {
  return call("", room, "PUT", { program, rev });
}

/** Publishes what is on air; how many phones are listening. */
export function publishNow(room: Room, now: RelayNow): Promise<number> {
  return call("/ahora", room, "POST", now);
}

/** The service ended: the phones and the remote show it. */
export function endRoom(room: Room): Promise<number> {
  return call("/fin", room, "POST", {});
}

/** A room's program («v1.…»), or null if the room has none. */
export async function fetchRoomProgram(code: string): Promise<{ program: string; rev: number } | null> {
  const res = await fetch(`${relayBase()}/${code}`);
  return res.ok
    ? await res.json() as { program: string; rev: number }
    : null;
}

/**
 * The «fin» event: the service ended. `fresh` is false when it came with
 * the connection (it had already ended when this one connected), true when
 * it happened while connected.
 */
function listenEnd(source: EventSource, end: ((fresh: boolean) => void) | undefined) {
  let openedAt = Date.now();
  source.addEventListener("open", () => (openedAt = Date.now()));
  source.addEventListener("fin", () => end?.(Date.now() - openedAt > 1500));
}

/**
 * Listens to a room: a newer program, what is on air, the end of the
 * service, and whether it is connected. EventSource reconnects by itself.
 * Returns a stop function.
 */
export function followRoom(code: string, on: {
  program?: (rev: number) => void;
  now?: (now: RelayNow) => void;
  end?: (fresh: boolean) => void;
  status?: (connected: boolean) => void;
}): () => void {
  const source = new EventSource(`${relayBase()}/${code}/eventos`);
  listenEnd(source, on.end);
  source.addEventListener("open", () => on.status?.(true));
  source.addEventListener("error", () => on.status?.(false));
  source.addEventListener("program", (e) => {
    try {
      on.program?.(JSON.parse((e as MessageEvent).data).rev);
    }
    catch {}
  });
  source.addEventListener("now", (e) => {
    try {
      on.now?.(JSON.parse((e as MessageEvent).data));
    }
    catch {}
  });
  return () => source.close();
}

/** A QR code as SVG markup, dark on white. */
export function qrSvg(text: string): string {
  return renderSVG(text, { border: 2, ecc: "M" });
}

// ------------------------------------------------------------ the remote
// The presenter's phone as a remote control. The console pairs it with a
// key that travels only in the pairing link's «#» (shown as a QR in the
// console, never on the screen); the relay keeps its hash. The presenter's
// notes go to the phone encrypted with that key.

export type RemoteCommand = "next" | "prev" | "black" | "logo" | "content" | "goto" | "qr" | "hello";

/** What only the paired phone reads (encrypted). */
export type RemotePrivate = {
  itemId: string;
  notes: string;
  logo: boolean;
  qr: boolean;
  /** The passage just recognized by «Escuchar», to show it from the phone. */
  heard?: RemotePassage | null;
  /** When it was sent: two in a row can arrive the other way round. */
  at?: number;
};

export type RemotePassage = { id: string; label: string; text: string };

/**
 * The phone's answer to a recognized passage travels as a «goto» to a place
 * no element has: the relay only lets its known commands through, and this
 * way it does not have to change (nor drop its rooms to be updated).
 */
const PASSAGE_PLACE = /^cita-(mostrar|quitar):(.+)$/;
export function passagePlace(answer: "mostrar" | "quitar", id: string): string {
  return `cita-${answer}:${id}`;
}
export function readPassagePlace(place: string): { show: boolean; id: string } | null {
  const [, answer, id] = PASSAGE_PLACE.exec(place) ?? [];
  return id
    ? { show: answer === "mostrar", id }
    : null;
}

export function newKey(): string {
  return random(32, `${ALPHABET}abcdefghijkmnpqrstuvwxyz`);
}

/** The pairing link: the phone opens /mando with the room and, after «#», the key. */
export function remoteUrl(code: string, key: string): string {
  return `${siteOrigin()}/mando?sala=${code}#k=${key}`;
}

/** Pairs a remote with the room (a new key unpairs the previous phone). */
export async function pairRemote(room: Room, key: string): Promise<void> {
  await call("/mando", room, "PUT", { key });
}

export async function publishPrivate(room: Room, key: string, state: RemotePrivate): Promise<void> {
  await call("/mando/estado", room, "PUT", { sealed: await seal(key, state) });
}

export class NotPairedError extends Error {}

/** A command from the remote. */
/** Longer than this, whoever taps has already looked up: it is taken as lost. */
const COMMAND_TIMEOUT_MS = 5000;

/** Sends a command; false when it arrived but no console was there to follow it. */
export async function sendCommand(code: string, key: string, cmd: RemoteCommand, itemId = ""): Promise<boolean> {
  const res = await fetch(`${relayBase()}/${code}/mando`, {
    method: "POST",
    headers: {
      "authorization": `Bearer ${key}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ cmd, itemId }),
    signal: AbortSignal.timeout(COMMAND_TIMEOUT_MS),
  });
  if (res.status === 403)
    throw new NotPairedError("not paired");
  if (!res.ok)
    throw new Error(`relay ${res.status}`);
  const { heard } = await res.json() as { heard?: boolean };
  return heard !== false;
}

/** The remote channel: commands (the console), the private state and a reset (the phone). */
export function followRemote(code: string, on: {
  cmd?: (cmd: RemoteCommand, itemId: string) => void;
  sealed?: (sealed: string) => void;
  reset?: () => void;
  end?: (fresh: boolean) => void;
  status?: (connected: boolean) => void;
  /** The remote itself, not the console it leads. */
  phone?: boolean;
}): () => void {
  const source = new EventSource(`${relayBase()}/${code}/mando/eventos${on.phone
    ? "?de=telefono"
    : ""}`);
  listenEnd(source, on.end);
  source.addEventListener("open", () => on.status?.(true));
  source.addEventListener("error", () => on.status?.(false));
  source.addEventListener("cmd", (e) => {
    try {
      const data = JSON.parse((e as MessageEvent).data) as { cmd: RemoteCommand; itemId: string };
      on.cmd?.(data.cmd, data.itemId);
    }
    catch {}
  });
  source.addEventListener("privado", (e) => {
    try {
      on.sealed?.(JSON.parse((e as MessageEvent).data).sealed);
    }
    catch {}
  });
  source.addEventListener("reset", () => on.reset?.());
  return () => source.close();
}

// ------------------------------------------------------------ the lectern
// SúperBiblia presenting the sermon («el atril»): a second remote, beside
// the phone's, that may only show screens of the «Sermón» section, by
// element and screen (never «next»: a lost or repeated tap would leave the
// two out of step). The console publishes the section's screens encrypted
// with the lectern's key, so the lectern can tie its own screens to them.

/** One screen of the sermon, as the lectern sees it. */
export type AtrilScreen = {
  /** The screen's key in its element (the console's `screenKey`). */
  key: string;
  title: string;
  /** Its text, short (none for a picture). */
  text: string;
  /** A small picture of a slide brought from a PDF or an image (a data: URL). */
  thumb?: string;
  /** The preacher's screen it goes with (`atril:` of its Markdown slide), on the slide's first screen. */
  anchor?: string;
};

export type AtrilItem = {
  itemId: string;
  label: string;
  kind: CultoItemKind;
  /** The SúperBiblia sermon it came from (`sermon:` of its Markdown). */
  sermon?: string;
  screens: AtrilScreen[];
};

/** What only the paired lectern reads (encrypted). */
export type AtrilState = {
  /** The service's id: the lectern's ties are for this service. */
  cultoId: string;
  title: string;
  items: AtrilItem[];
  /** The operator took control: the lectern's requests are not followed. */
  paused: boolean;
};

export type AtrilCommand = "show" | "hello";

/** SúperBiblia's address (its lectern page opens the link). */
export function superbibliaOrigin(): string {
  try {
    const own = localStorage.getItem("superbibliaOrigin");
    if (own && /^https?:\/\/\S+$/.test(own))
      return own.replace(/\/+$/, "");
  }
  catch {}
  // Acapela's staging pairs with SúperBiblia's staging (each one tries the other's new things).
  return window.location.hostname === "staging.acapela.app"
    ? "https://staging.superbiblia.app"
    : "https://superbiblia.app";
}

/**
 * The lectern's link: SúperBiblia's /atril with the room, the relay and,
 * after «#», the key (it never reaches a server).
 */
export function atrilUrl(code: string, key: string): string {
  return `${superbibliaOrigin()}/atril?sala=${code}&relay=${encodeURIComponent(relayBase())}#k=${key}`;
}

/**
 * Pairs the lectern with the room, limited to these elements (a new key
 * unpairs the previous one). True when the relay has no screens for it yet
 * (a new key, or the relay restarted): publish them.
 */
export async function pairAtril(room: Room, key: string, items: string[]): Promise<boolean> {
  return !!(await callJson("/atril", room, "PUT", { key, items })).fresh;
}

export async function publishAtril(room: Room, key: string, state: AtrilState): Promise<void> {
  await call("/atril/estado", room, "PUT", { sealed: await seal(key, state, "atril") });
}

/** The lectern's requests, on the console's channel. */
export function followAtril(code: string, on: {
  cmd?: (cmd: AtrilCommand, itemId: string, key: string) => void;
}): () => void {
  const source = new EventSource(`${relayBase()}/${code}/mando/eventos`);
  source.addEventListener("atril", (e) => {
    try {
      const data = JSON.parse((e as MessageEvent).data) as { cmd: AtrilCommand; itemId: string; key: string };
      on.cmd?.(data.cmd, data.itemId, data.key);
    }
    catch {}
  });
  return () => source.close();
}

// AES-GCM with a key derived from the remote's (or the lectern's) key (SHA-256).
async function aesKey(key: string, purpose: "mando" | "atril" = "mando"): Promise<CryptoKey> {
  const raw = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`acapela-${purpose}:${key}`));
  return crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
}

function b64(bytes: Uint8Array): string {
  let text = "";
  bytes.forEach(b => (text += String.fromCharCode(b)));
  return btoa(text);
}

export async function seal(key: string, value: unknown, purpose: "mando" | "atril" = "mando"): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await aesKey(key, purpose), new TextEncoder().encode(JSON.stringify(value))));
  const out = new Uint8Array(iv.length + data.length);
  out.set(iv);
  out.set(data, iv.length);
  return b64(out);
}

export async function unseal<T>(key: string, sealed: string): Promise<T | null> {
  try {
    const bytes = Uint8Array.from(atob(sealed), c => c.charCodeAt(0));
    const plain = await crypto.subtle.decrypt({
      name: "AES-GCM",
      iv: bytes.slice(0, 12),
    }, await aesKey(key), bytes.slice(12));
    return JSON.parse(new TextDecoder().decode(plain)) as T;
  }
  catch {
    return null;
  }
}
