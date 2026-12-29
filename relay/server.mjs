// Acapela's room relay ("salas"): the live console tells the phones of the
// congregation which screen is on air, and hands them the service's program
// through a short code (acapela.app/programa?sala=K7M2QX, the QR on the
// screen). Nothing is written to disk: a room lives in memory, and goes 12
// hours after its last use. Only what the console publishes travels: the
// program (already public to whoever has the link) and the position.
//
// API, under /sala:
//   PUT  /sala/:code          Bearer token  {program, rev}   publish the program
//   POST /sala/:code/ahora    Bearer token  {itemId, key, index, black, qr, message?}
//   POST /sala/:code/fin      Bearer token                    the service ended
//   GET  /sala/:code                         → {program, rev}
//   GET  /sala/:code/eventos                 Server-Sent Events: program {rev}, now {...}, fin {at}
//   PUT  /sala/:code/mando          Bearer token  {key}        pairs a remote (a new key unpairs the old)
//   POST /sala/:code/mando          Bearer key    {cmd, itemId} a command from the presenter's phone
//   PUT  /sala/:code/mando/estado   Bearer token  {sealed}     the remote's private state, encrypted with its key
//   GET  /sala/:code/mando/eventos                 Server-Sent Events: cmd {...}, atril {...}, privado {sealed}, reset, fin {at}
//   PUT  /sala/:code/atril          Bearer token  {key, items}  pairs SúperBiblia's lectern, limited to those elements
//   POST /sala/:code/atril          Bearer key    {cmd, itemId, key} «show» a screen of the sermon, or «hello»
//   PUT  /sala/:code/atril/estado   Bearer token  {sealed}     the sermon's screens, encrypted with the lectern's key
//   GET  /sala/:code/atril/eventos                 Server-Sent Events: privado {sealed}, reset, fin {at}
//   GET  /sala/healthz
// The first PUT to a code claims it with its token; only that token
// publishes there afterwards. Codes and tokens are made by the console.
// The remote's key travels to the phone after the «#» of its pairing link:
// the relay only keeps its hash, and the notes it relays are encrypted.
// The lectern («atril») is SúperBiblia presenting the sermon: a second
// remote, beside the phone's, that may only show screens of the elements
// the console allowed (the «Sermón» section), by element and screen.
// When the console ends the service, the phones and the remote are told
// («fin»; also to those that connect afterwards) until it goes on air again.
//
// Run: node relay/server.mjs   (PORT, default 8090)

/* eslint-disable node/no-process-env, no-console -- a standalone server: its port comes from the environment and it logs its start. */
import { Buffer } from "node:buffer";
import { createHash, timingSafeEqual } from "node:crypto";
import { createServer } from "node:http";
import process from "node:process";

const PORT = Number(process.env.PORT) || 8090;
const ROOM_TTL_MS = 12 * 60 * 60 * 1000;
const MAX_ROOMS = 2000;
const MAX_CLIENTS = 10000;
const MAX_ROOM_CLIENTS = 1500;
const MAX_BODY = 512 * 1024;
/** The lectern's state carries small pictures of the sermon's slides. */
const MAX_ATRIL_BODY = 4 * 1024 * 1024;
const MAX_ATRIL_ITEMS = 200;
const CODE = /^[A-HJ-NP-Z2-9]{6}$/;
const ORIGINS = [
  /^https:\/\/(?:www\.|staging\.)?acapela\.app$/,
  // SúperBiblia's lectern.
  /^https:\/\/(?:www\.|staging\.)?superbiblia\.app$/,
  /^http:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/,
  /^https:\/\/localhost$/,
];

/** @type {Map<string, {hash: Buffer | null, control: Buffer | null, atril: Buffer | null, atrilItems: Set<string>, atrilSealed: string | null, program: string | null, rev: number, now: object | null, sealed: string | null, ended: number | null, clients: Set<import("node:http").ServerResponse>, mando: Set<import("node:http").ServerResponse>, atrilClients: Set<import("node:http").ServerResponse>, touched: number}>} */
const rooms = new Map();
let clients = 0;

const sha = text => createHash("sha256").update(text).digest();

function room(code, create = false) {
  let r = rooms.get(code);
  if (!r && create) {
    if (rooms.size >= MAX_ROOMS)
      sweep(true);
    if (rooms.size >= MAX_ROOMS)
      return null;
    r = {
      hash: null,
      control: null,
      atril: null,
      atrilItems: new Set(),
      atrilSealed: null,
      program: null,
      rev: 0,
      now: null,
      sealed: null,
      ended: null,
      clients: new Set(),
      mando: new Set(),
      atrilClients: new Set(),
      touched: Date.now(),
    };
    rooms.set(code, r);
  }
  if (r)
    r.touched = Date.now();
  return r ?? null;
}

/** Rooms nobody uses go; under pressure, the oldest empty ones too. */
function sweep(pressed = false) {
  const now = Date.now();
  const limit = pressed
    ? 60 * 60 * 1000
    : ROOM_TTL_MS;
  for (const [code, r] of rooms) {
    if (!r.clients.size && !r.mando.size && !r.atrilClients.size && now - r.touched > limit)
      rooms.delete(code);
  }
}
setInterval(sweep, 10 * 60 * 1000).unref();

function bearer(req) {
  return /^Bearer (\S{16,128})$/.exec(req.headers.authorization ?? "")?.[1] ?? null;
}

/** The paired remote's key. */
function remoteAuthorized(r, req) {
  const key = bearer(req);
  return !!key && !!r.control && timingSafeEqual(r.control, sha(key));
}

/** The paired lectern's key. */
function atrilAuthorized(r, req) {
  const key = bearer(req);
  return !!key && !!r.atril && timingSafeEqual(r.atril, sha(key));
}

const COMMANDS = new Set([
  "next",
  "prev",
  "black",
  "logo",
  "content",
  "goto",
  "qr",
  "hello",
]);

/** The console's token: the first one claims the room. */
function authorized(r, req) {
  const token = bearer(req);
  if (!token)
    return false;
  const hash = sha(token);
  if (!r.hash) {
    r.hash = hash;
    return true;
  }
  return timingSafeEqual(r.hash, hash);
}

function cors(req, res) {
  const origin = req.headers.origin;
  if (origin && ORIGINS.some(o => o.test(origin))) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Methods", "GET, PUT, POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "authorization, content-type");
    res.setHeader("Access-Control-Max-Age", "86400");
  }
}

function json(res, status, body) {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
  res.end(JSON.stringify(body));
}

function readBody(req, max = MAX_BODY) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (c) => {
      size += c.length;
      if (size > max) {
        reject(Object.assign(new Error("too large"), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on("end", () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}"));
      }
      catch {
        reject(Object.assign(new Error("bad json"), { status: 400 }));
      }
    });
    req.on("error", reject);
  });
}

function send(r, event, data, to = r.clients) {
  const line = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const res of to)
    res.write(line);
}

function listen(req, res, code, channel = "clients", isPhone = false) {
  const r = room(code, true);
  if (!r || clients >= MAX_CLIENTS || r[channel].size >= MAX_ROOM_CLIENTS)
    return json(res, 503, { error: "full" });
  res.writeHead(200, {
    "content-type": "text/event-stream; charset=utf-8",
    "cache-control": "no-store",
    "connection": "keep-alive",
    "x-accel-buffering": "no",
  });
  res.write("retry: 3000\n\n");
  if (channel === "mando") {
    if (r.sealed)
      res.write(`event: privado\ndata: ${JSON.stringify({ sealed: r.sealed })}\n\n`);
  }
  else if (channel === "atrilClients") {
    if (r.atrilSealed)
      res.write(`event: privado\ndata: ${JSON.stringify({ sealed: r.atrilSealed })}\n\n`);
  }
  else {
    if (r.program)
      res.write(`event: program\ndata: ${JSON.stringify({ rev: r.rev })}\n\n`);
    if (r.now)
      res.write(`event: now\ndata: ${JSON.stringify(r.now)}\n\n`);
  }
  if (r.ended)
    res.write(`event: fin\ndata: ${JSON.stringify({ at: r.ended })}\n\n`);
  // The remote's own phone listens on the same channel as the console.
  res.isPhone = isPhone;
  r[channel].add(res);
  clients++;
  const ping = setInterval(() => res.write(": ping\n\n"), 25000);
  req.on("close", () => {
    clearInterval(ping);
    if (r[channel].delete(res))
      clients--;
    r.touched = Date.now();
  });
}

function str(v, max) {
  return typeof v === "string"
    ? v.slice(0, max)
    : "";
}
function num(v, max) {
  return Number.isFinite(v)
    ? Math.min(Math.max(v, 0), max)
    : 0;
}

/** The message over the screen, as projected: only these fields, short. */
function messageOf(m) {
  if (!m || typeof m !== "object")
    return null;
  return {
    key: str(m.key, 64),
    kind: str(m.kind, 24),
    title: str(m.title, 200),
    text: str(m.text, 1000),
    position: str(m.position, 24),
    size: str(m.size, 8),
    font: str(m.font, 32),
    animation: str(m.animation, 16),
    duration: num(m.duration, 24 * 3600),
    elapsed: num(m.elapsed, 24 * 3600 * 1000),
  };
}

/** The position (and the message over it): only these fields, short. */
function nowOf(body) {
  const message = messageOf(body.message);
  return {
    itemId: str(body.itemId, 64),
    key: str(body.key, 128),
    index: Number.isInteger(body.index)
      ? body.index
      : 0,
    black: body.black === true,
    qr: body.qr === true,
    ...(message
      ? { message }
      : {}),
    at: Date.now(),
  };
}

const server = createServer(async (req, res) => {
  cors(req, res);
  if (req.method === "OPTIONS")
    return res.writeHead(204).end();
  const url = new URL(req.url ?? "/", "http://relay");
  const parts = url.pathname.replace(/\/+$/, "").split("/").filter(Boolean);
  if (parts[0] !== "sala")
    return json(res, 404, { error: "not found" });
  if (parts[1] === "healthz" && parts.length === 2)
    return json(res, 200, { ok: true, rooms: rooms.size, clients });
  const code = parts[1] ?? "";
  if (!CODE.test(code))
    return json(res, 404, { error: "not found" });
  const action = parts.slice(2).join("/");
  try {
    if (req.method === "GET" && action === "eventos")
      return listen(req, res, code);
    if (req.method === "GET" && action === "mando/eventos")
      return listen(req, res, code, "mando", url.searchParams.get("de") === "telefono");
    if (req.method === "GET" && action === "atril/eventos")
      return listen(req, res, code, "atrilClients");
    if (req.method === "PUT" && action === "atril") {
      const body = await readBody(req);
      if (typeof body.key !== "string" || !/^\S{16,128}$/.test(body.key))
        return json(res, 400, { error: "bad key" });
      if (!Array.isArray(body.items) || body.items.length > MAX_ATRIL_ITEMS || !body.items.every(i => typeof i === "string" && i.length <= 64))
        return json(res, 400, { error: "bad items" });
      const r = room(code, true);
      if (!r)
        return json(res, 503, { error: "full" });
      if (!authorized(r, req))
        return json(res, 403, { error: "taken" });
      const fresh = sha(body.key);
      // A new key, or the relay restarted: the console publishes the screens again.
      const changed = !r.atril || !timingSafeEqual(r.atril, fresh);
      if (changed) {
        // Only another key unpairs the lectern; the first one (or the same
        // key again after the relay restarted) is not a reset.
        if (r.atril)
          send(r, "reset", {}, r.atrilClients);
        r.atril = fresh;
        r.atrilSealed = null;
      }
      r.atrilItems = new Set(body.items);
      return json(res, 200, { ok: true, fresh: changed || !r.atrilSealed });
    }
    if (req.method === "POST" && action === "atril") {
      const r = room(code);
      if (!r || !atrilAuthorized(r, req))
        return json(res, 403, { error: "not paired" });
      const body = await readBody(req);
      if (body.cmd !== "show" && body.cmd !== "hello")
        return json(res, 400, { error: "bad command" });
      const itemId = typeof body.itemId === "string"
        ? body.itemId.slice(0, 64)
        : "";
      // Only the sermon's elements: never another part of the service.
      if (body.cmd === "show" && !r.atrilItems.has(itemId))
        return json(res, 409, { error: "out of scope" });
      send(r, "atril", {
        cmd: body.cmd,
        itemId,
        key: typeof body.key === "string"
          ? body.key.slice(0, 128)
          : "",
        at: Date.now(),
      }, r.mando);
      return json(res, 200, { ok: true });
    }
    if (req.method === "PUT" && action === "atril/estado") {
      const body = await readBody(req, MAX_ATRIL_BODY);
      const r = room(code);
      if (!r || !authorized(r, req))
        return json(res, 403, { error: "taken" });
      if (typeof body.sealed !== "string" || body.sealed.length > MAX_ATRIL_BODY)
        return json(res, 400, { error: "bad state" });
      r.atrilSealed = body.sealed;
      send(r, "privado", { sealed: r.atrilSealed }, r.atrilClients);
      return json(res, 200, { ok: true });
    }
    if (req.method === "PUT" && action === "mando") {
      const body = await readBody(req);
      if (typeof body.key !== "string" || !/^\S{16,128}$/.test(body.key))
        return json(res, 400, { error: "bad key" });
      const r = room(code, true);
      if (!r)
        return json(res, 503, { error: "full" });
      if (!authorized(r, req))
        return json(res, 403, { error: "taken" });
      const fresh = sha(body.key);
      if (!r.control || !timingSafeEqual(r.control, fresh)) {
        r.control = fresh;
        r.sealed = null;
        send(r, "reset", {}, r.mando);
      }
      return json(res, 200, { ok: true });
    }
    if (req.method === "POST" && action === "mando") {
      const r = room(code);
      if (!r || !remoteAuthorized(r, req))
        return json(res, 403, { error: "not paired" });
      const body = await readBody(req);
      if (!COMMANDS.has(body.cmd))
        return json(res, 400, { error: "bad command" });
      send(r, "cmd", {
        cmd: body.cmd,
        itemId: typeof body.itemId === "string"
          ? body.itemId.slice(0, 64)
          : "",
        at: Date.now(),
      }, r.mando);
      // Whether a console was there to hear it, so the phone can say so.
      return json(res, 200, {
        ok: true,
        heard: [...r.mando].some(c => !c.isPhone),
      });
    }
    if (req.method === "PUT" && action === "mando/estado") {
      const body = await readBody(req);
      const r = room(code);
      if (!r || !authorized(r, req))
        return json(res, 403, { error: "taken" });
      if (typeof body.sealed !== "string" || body.sealed.length > 64 * 1024)
        return json(res, 400, { error: "bad state" });
      r.sealed = body.sealed;
      send(r, "privado", { sealed: r.sealed }, r.mando);
      return json(res, 200, { ok: true });
    }
    if (req.method === "GET" && !action) {
      const r = room(code);
      return r?.program
        ? json(res, 200, { program: r.program, rev: r.rev })
        : json(res, 404, { error: "no program" });
    }
    if (req.method === "PUT" && !action) {
      const body = await readBody(req);
      if (typeof body.program !== "string" || !body.program.startsWith("v1.") || !Number.isFinite(body.rev))
        return json(res, 400, { error: "bad program" });
      const r = room(code, true);
      if (!r)
        return json(res, 503, { error: "full" });
      if (!authorized(r, req))
        return json(res, 403, { error: "taken" });
      const changed = body.program !== r.program;
      r.program = body.program;
      r.rev = body.rev;
      if (changed)
        send(r, "program", { rev: r.rev });
      return json(res, 200, { listeners: r.clients.size });
    }
    if (req.method === "POST" && action === "ahora") {
      const body = await readBody(req);
      const r = room(code, true);
      if (!r)
        return json(res, 503, { error: "full" });
      if (!authorized(r, req))
        return json(res, 403, { error: "taken" });
      r.now = nowOf(body);
      // On air again: the service goes on.
      r.ended = null;
      send(r, "now", r.now);
      return json(res, 200, { listeners: r.clients.size });
    }
    if (req.method === "POST" && action === "fin") {
      const r = room(code);
      if (!r)
        return json(res, 404, { error: "not found" });
      if (!authorized(r, req))
        return json(res, 403, { error: "taken" });
      r.ended = Date.now();
      r.now = null;
      send(r, "fin", { at: r.ended });
      send(r, "fin", { at: r.ended }, r.mando);
      send(r, "fin", { at: r.ended }, r.atrilClients);
      return json(res, 200, { listeners: r.clients.size });
    }
    return json(res, 404, { error: "not found" });
  }
  catch (err) {
    return json(res, err.status ?? 500, { error: err.message });
  }
});

server.listen(PORT, () => console.log(`acapela relay on :${PORT}`));
for (const signal of ["SIGTERM", "SIGINT"]) {
  process.on(signal, () => {
    for (const r of rooms.values()) {
      for (const res of [
        ...r.clients,
        ...r.mando,
        ...r.atrilClients,
      ])
        res.end();
    }
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 2000).unref();
  });
}
