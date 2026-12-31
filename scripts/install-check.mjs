// Installing Acapela from the browser, in a real Chrome: the site meets what
// the browser asks to be installable; on an Android phone the invitation
// shows from the first page, also when the browser's offer comes before the
// app is on screen, and its button installs the web app; the APK is offered
// apart, for the TV; a computer and an iPhone keep their own.
// The APK's page (/android) offers each device what it can use and fits the
// narrowest phone, and every icon the code names travels inside the app.
//
// Prereqs: pnpm generate, Google Chrome (CHROME=<path> for another one).
// SHOTS=<dir> also saves screenshots. Run: pnpm pwa:check:install

import { createReadStream, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { stat } from "node:fs/promises"
import { createServer } from "node:http"
import path from "node:path"
import process from "node:process"
import { setTimeout as sleep } from "node:timers/promises"
import { openChrome } from "./lib/check-env.mjs"

const PORT = 3295
// BIBLE_CHECK_ORIGIN=https://staging.acapela.app checks a deployed site instead.
const ORIGIN = process.env.BIBLE_CHECK_ORIGIN ?? `http://localhost:${PORT}`

function check(ok, msg) {
  console.log(`${ok ? "✓" : "✗"} ${msg}`)
  if (!ok)
    process.exitCode = 1
}

// The static site, as in production (Dockerfile: nuxt generate + nginx):
// files from .output/public, unknown paths fall back to the SPA shell.
const PUBLIC = path.resolve(".output/public")
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".wasm": "application/wasm", ".webmanifest": "application/manifest+json", ".svg": "image/svg+xml", ".png": "image/png", ".txt": "text/plain; charset=utf-8" }
const RELEASE = { version: "1.0.0", versionCode: 1, size: 40_000_000, date: "2026-01-15T12:00:00Z", certificate: Array.from({ length: 32 }).fill("AB").join(":"), sha256: "", url: "/descargas/acapela.apk", minAndroid: "7.0" }
let stalled = false
const server = createServer(async (req, res) => {
  // Connected, but nothing arrives.
  if (stalled)
    return
  const urlPath = decodeURIComponent(new URL(req.url, ORIGIN).pathname)
  // The published APK, which lives on the server only (scripts/android-publish.sh).
  if (urlPath === "/descargas/android.json")
    return res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify(RELEASE))
  let file = path.join(PUBLIC, urlPath)
  if (!file.startsWith(PUBLIC))
    return res.writeHead(403).end()
  if (urlPath.endsWith("/"))
    file = path.join(file, "index.html")
  const exists = await stat(file).then(s => s.isFile()).catch(() => false)
  if (!exists) {
    if (path.extname(urlPath))
      return res.writeHead(404).end()
    file = path.join(PUBLIC, "200.html")
    if (!await stat(file).catch(() => false))
      file = path.join(PUBLIC, "index.html")
  }
  res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] ?? "application/octet-stream", "Content-Length": (await stat(file)).size })
  createReadStream(file).pipe(res)
})
let serverReady = false
if (process.env.BIBLE_CHECK_ORIGIN)
  serverReady = true
else
  server.listen(PORT, () => {
    serverReady = true
  })

const PROFILE = "/tmp/pwa-chrome-validation-install"
rmSync(PROFILE, { recursive: true, force: true })
const chrome = openChrome([
  "--window-size=1280,900",
  "--disable-gpu",
  "--no-sandbox",
  "--disable-dev-shm-usage",
  `--user-data-dir=${PROFILE}`,
  `--remote-debugging-port=${PORT + 1}`,
  "--remote-allow-origins=*",
  "about:blank",
])

/** Minimal CDP session on one page target. */
async function connect(wsUrl) {
  const ws = new WebSocket(wsUrl)
  let id = 0
  const pending = new Map()
  ws.addEventListener("message", (e) => {
    const msg = JSON.parse(e.data)
    if (process.env.DEBUG && (msg.method === "Runtime.exceptionThrown" || (msg.method === "Runtime.consoleAPICalled" && ["error", "warning"].includes(msg.params.type))))
      console.log("  [page]", JSON.stringify(msg.params.exceptionDetails?.exception?.description ?? msg.params.args?.map(a => a.value ?? a.description)).slice(0, 400))
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id)
      pending.delete(msg.id)
      msg.error
        ? reject(new Error(msg.error.message))
        : resolve(msg.result)
    }
  })
  await new Promise(r => ws.addEventListener("open", r, { once: true }))
  // A page that stops answering fails the check instead of hanging it.
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const msgId = ++id
    const timer = setTimeout(() => {
      pending.delete(msgId)
      reject(new Error(`${method}: la página no respondió en 30 s`))
    }, 30000)
    pending.set(msgId, { resolve: (v) => { clearTimeout(timer); resolve(v) }, reject: (e) => { clearTimeout(timer); reject(e) } })
    ws.send(JSON.stringify({ id: msgId, method, params }))
  })
  const evaluate = async (expression) => {
    const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true })
    if (r.exceptionDetails)
      throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text)
    return r.result.value
  }
  const waitFor = async (expression, timeoutMs = 60000) => {
    const end = Date.now() + timeoutMs
    while (Date.now() < end) {
      const value = await evaluate(expression).catch(() => null)
      if (value)
        return value
      await sleep(250)
    }
    throw new Error(`timeout esperando: ${expression}`)
  }
  const goto = async (url) => {
    // In front, as for the person using it: a hidden tab gets no animation
    // frames (dragging, pdf.js, screenshots wait on them).
    await send("Page.bringToFront")
    await send("Page.navigate", { url })
    await sleep(500)
    await waitFor("document.readyState === 'complete'")
  }
  await send("Page.enable")
  await send("Runtime.enable")
  await send("Network.enable")
  await send("DOM.enable")
  return { send, evaluate, waitFor, goto, close: () => ws.close() }
}

async function newPage(url) {
  const res = await fetch(`http://localhost:${PORT + 1}/json/new?about:blank`, { method: "PUT" })
  const target = await res.json()
  const page = await connect(target.webSocketDebuggerUrl)
  await page.goto(url)
  return page
}

const SHOTS = process.env.SHOTS
async function shot(page, name) {
  if (!SHOTS)
    return
  const s = await page.send("Page.captureScreenshot", { format: "png" })
  writeFileSync(`${SHOTS}/${name}.png`, Buffer.from(s.data, "base64"))
}

const ANDROID = "Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36"
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1"
// The browser's offer, given as soon as the page loads (the earliest it can
// come) while the hymns are still on their way, as on a slow phone. Chrome's
// own offer is left out: its dialog cannot be answered here.
const OFFER = `const realFetch = window.fetch;
window.fetch = async (...args) => {
  if (String(args[0]?.url ?? args[0]).includes("/songs/"))
    await new Promise(r => setTimeout(r, 1500));
  return realFetch(...args);
};
window.addEventListener("beforeinstallprompt", (e) => {
  if (e.isTrusted) {
    e.preventDefault();
    e.stopImmediatePropagation();
  }
}, true);
window.addEventListener("load", () => {
  window.__mountedAtOffer = !!document.querySelector("#home-title, #s-app");
  const e = new Event("beforeinstallprompt", { cancelable: true });
  e.prompt = async () => { window.__prompted = (window.__prompted ?? 0) + 1 };
  e.userChoice = Promise.resolve({ outcome: "accepted" });
  window.dispatchEvent(e);
  window.__offerTaken = e.defaultPrevented;
})`

const INSIDE_APK = `window.androidBridge = { postMessage() {} };
const method = name => ({ name, rtype: "promise" });
window.Capacitor = {
  PluginHeaders: [
    { name: "App", methods: ["addListener", "removeListener", "getInfo", "exitApp"].map(method) },
    { name: "CapacitorHttp", methods: ["request", "get"].map(method) },
    { name: "SystemBars", methods: ["setStyle"].map(method) },
    { name: "SecondScreen", methods: ["addListener", "removeListener", "status"].map(method) },
  ],
  nativeCallback: () => "1",
  nativePromise: async (plugin, name) => plugin === "CapacitorHttp" ? { status: 200, data: ${JSON.stringify(RELEASE)} } : name === "getInfo" ? { version: "1.0.0", build: "1" } : {},
}`

/** A page as seen on a device, with a songbook chosen and the tours seen. */
async function open(url, ua, songbookId, offer = true) {
  const page = await newPage(`${ORIGIN}/manifest.webmanifest`)
  if (ua) {
    await page.send("Emulation.setUserAgentOverride", { userAgent: ua })
    await page.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true })
  }
  await page.evaluate(`localStorage.setItem("songbookId", ${JSON.stringify(songbookId)}); localStorage.setItem("guideSeen", '["ajustes","cantar","inicio"]')`)
  if (offer)
    await page.send("Page.addScriptToEvaluateOnNewDocument", { source: OFFER })
  await page.goto(`${ORIGIN}${url}`)
  await page.waitFor("document.querySelector('#home-title, #s-app')", 20000)
  await sleep(1000)
  return page
}
const has = (page, selector) => page.evaluate(`!!document.querySelector(${JSON.stringify(selector)})`)

try {
  for (let i = 0; i < 40 && !serverReady; i++) await sleep(250)
  for (let i = 0; i < 40; i++) {
    if (await fetch(`http://localhost:${PORT + 1}/json/version`).then(r => r.ok).catch(() => false))
      break
    await sleep(250)
  }
  const songs = await fetch(`${ORIGIN}/songs/manifest.json`).then(r => r.json())
  const songbookId = (songs.songbooks ?? songs)[0].id

  const android = await open("/", ANDROID, songbookId)
  const { installabilityErrors } = await android.send("Page.getInstallabilityErrors")
  check(installabilityErrors.length === 0, `Chrome la considera instalable (${JSON.stringify(installabilityErrors)})`)
  check(await android.evaluate("window.__offerTaken && !window.__mountedAtOffer"), "la oferta del navegador se recoge aunque llegue antes que la primera pantalla")
  check(await has(android, "[data-install-banner]"), "Android: la invitación aparece en el inicio, en la primera visita")
  check(!await has(android, "[data-home-install]"), "Android: con el aviso a la vista, el inicio no la repite")
  await shot(android, "android-inicio")
  await android.evaluate("[...document.querySelectorAll('[data-install-banner] button')].find(b => b.innerText.includes('Instalar')).click()")
  await sleep(500)
  check(await android.evaluate("window.__prompted === 1"), "Android: «Instalar» abre la instalación del navegador")

  const closed = await open("/", ANDROID, songbookId)
  await closed.evaluate("document.querySelector('[data-install-banner] [aria-label=\"Más tarde\"]').click()")
  check(await closed.waitFor("!document.querySelector('[data-install-banner]') && !!document.querySelector('[data-home-install]')", 5000).catch(() => false), "Android: al cerrarla, queda la del inicio")

  const settings = await open("/settings", ANDROID, songbookId)
  check(await settings.evaluate("[...document.querySelectorAll('[data-settings-install] button')].some(b => b.innerText.includes('Instalar'))"), "Android: Ajustes instala desde el navegador")
  check(await has(settings, "[data-settings-android][href='/android']"), "Android: Ajustes ofrece aparte la app para el televisor")
  await settings.evaluate("document.querySelector('[data-settings-install]').scrollIntoView({ block: 'center' })")
  await sleep(1000)
  await shot(settings, "android-ajustes")

  const desktop = await open("/", null, songbookId)
  check(!await has(desktop, "[data-install-banner]") && await has(desktop, "[data-home-install]"), "computadora: en el inicio, solo su propia invitación")

  const iphone = await open("/", IPHONE, songbookId, false)
  check(await has(iphone, "[data-home-ios-install]") && !await has(iphone, "[data-install-banner]"), "iPhone: los dos pasos de Safari")

  // The APK's page, on each device.
  const APK = "a[download='acapela.apk']"
  // Texts and drawings past the edge of the screen, or of their own frame.
  const CUT = `[...document.querySelectorAll(".android :is(h1, h2, h3, p, a, dd), .shot--step > *, .shot--step > * *")].filter((e) => {
    const r = e.getBoundingClientRect(), f = e.closest(".shot")?.getBoundingClientRect() ?? { left: 0, right: innerWidth }
    return r.width && (r.left < f.left - 1 || r.right > f.right + 1)
  }).length`
  for (const width of [320, 390, 900]) {
    await settings.send("Emulation.setDeviceMetricsOverride", { width, height: 844, deviceScaleFactor: 2, mobile: true })
    await settings.goto(`${ORIGIN}/android`)
    check(await settings.waitFor("document.querySelector('[data-android-download]')", 10000).then(() => true).catch(() => false), `/android en Android, a ${width} px: el botón de descarga`)
    const cut = await settings.evaluate(CUT)
    check(cut === 0 && await settings.evaluate("document.documentElement.scrollWidth <= innerWidth"), `/android a ${width} px: nada se corta (${cut})`)
    await shot(settings, `android-pagina-${width}`)
  }
  await iphone.goto(`${ORIGIN}/android`)
  await iphone.waitFor("document.querySelector('[data-android-ios]')", 10000)
  check(!await has(iphone, APK), "/android en iPhone: los pasos de Safari y nunca el APK")
  const computer = await open("/", null, songbookId, false)
  await computer.goto(`${ORIGIN}/android`)
  check(await computer.waitFor("document.querySelector('.scan svg')", 10000).then(() => true).catch(() => false), "/android en la computadora: el QR para abrirla en el teléfono")
  computer.close()
  // Inside the APK: Capacitor finds its bridge and its plugins in the window.
  const inside = await open("/", ANDROID, songbookId, false)
  await inside.send("Page.addScriptToEvaluateOnNewDocument", { source: INSIDE_APK })
  await inside.goto(`${ORIGIN}/android`)
  await inside.waitFor("document.querySelector('.android .front__title')", 10000)
  check(await inside.evaluate("document.querySelector('.android').innerText.includes('Ya estás usando la app')") && !await has(inside, APK) && !await has(inside, "#instalacion, .scan"), "/android dentro de la app: lo dice, sin descarga ni instalación")
  await shot(inside, "android-dentro")
  inside.close()

  // Without its drawing in the bundle, an icon shows only with internet.
  if (!process.env.BIBLE_CHECK_ORIGIN) {
    const read = (dir, ext) => readdirSync(dir, { recursive: true }).filter(f => ext.test(f)).map(f => readFileSync(path.join(dir, f), "utf8")).join("\n")
    const bundle = read(path.join(PUBLIC, "_nuxt"), /\.js$/)
    const named = new Set([...(read("app", /\.(?:vue|ts)$/) + read("lib", /\.ts$/)).matchAll(/i-tabler[-:]([a-z0-9-]+)/g)].map(m => m[1]))
    const missing = [...named].filter(n => !new RegExp(`["'\`]?${n}["'\`]?:\\{`).test(bundle))
    check(named.size > 100 && missing.length === 0, `los ${named.size} íconos van dentro de la app${missing.length ? `; faltan: ${missing.join(", ")}` : ""}`)
  }

  // Installed and with no connection: as it starts from its icon, from its
  // shortcuts, and reloaded on any page. The server really stops answering.
  if (!process.env.BIBLE_CHECK_ORIGIN) {
    await desktop.evaluate("navigator.serviceWorker.ready.then(r => r.active.state === 'activated' || new Promise(done => r.active.addEventListener('statechange', done, { once: true })).then(() => true))")
    await desktop.goto(`${ORIGIN}/cantar`)
    await desktop.waitFor("navigator.serviceWorker.controller && document.querySelector('.reader-slide')", 20000)
    const opens = async (url, selector) => {
      await desktop.goto(`${ORIGIN}${url}`)
      return desktop.waitFor(`location.protocol === 'http:' && !!document.querySelector(${JSON.stringify(selector)})`, 15000).catch(() => false)
    }
    stalled = true
    server.closeAllConnections()
    check(await opens("/settings", "#s-app"), "red que no responde: a los 3 s abre la app guardada")
    await new Promise((resolve) => {
      server.close(resolve)
      server.closeAllConnections()
    })
    for (const [url, selector, name] of [
      ["/?source=pwa", "#home-title", "desde su ícono"],
      ["/cantar", ".reader-slide", "en el himno"],
      ["/search?source=shortcut", "input", "desde el atajo «Buscar»"],
      ["/settings", "#s-app", "en Ajustes"],
    ])
      check(await opens(url, selector), `sin conexión, abre ${name} (${url})`)
  }
}
catch (err) {
  check(false, String(err))
}
finally {
  chrome.kill()
  server.close()
  await sleep(300)
}
process.exit()
