// The console listening to the service, in a real Chrome: a passage said
// by name, or read without announcing it, is offered with its text and goes
// on the screen with one key; → comes back to where the service was; a
// passage the sermon has goes to its slide; and a passage on air follows
// its reader. What Chrome's recognizer writes is played by a stand-in
// (window.__say), so it needs neither microphone nor voice pack. Before
// that, the references as they are said, one by one.
//
// Prereqs: pnpm generate, Google Chrome (or CHROME=<path>).
// SHOTS=<dir> also saves screenshots. Run: pnpm pwa:check:listen

import { createReadStream, rmSync, writeFileSync } from "node:fs"
import { readFile, stat } from "node:fs/promises"
import { createServer } from "node:http"
import { stripTypeScriptTypes } from "node:module"
import path from "node:path"
import process from "node:process"
import { setTimeout as sleep } from "node:timers/promises"
import { openChrome, today } from "./lib/check-env.mjs"
import { FAKE_RECOGNIZER } from "./lib/fake-recognizer.mjs"

const PORT = 3320
// BIBLE_CHECK_ORIGIN=https://staging.acapela.app checks a deployed site instead.
const ORIGIN = process.env.BIBLE_CHECK_ORIGIN ?? `http://localhost:${PORT}`

function pass(msg) {
  console.log(`✓ ${msg}`)
}
function fail(msg) {
  console.log(`✗ ${msg}`)
  process.exitCode = 1
}

// The static site, as in production (Dockerfile: nuxt generate + nginx):
// files from .output/public, unknown paths fall back to the SPA shell.
const PUBLIC = path.resolve(".output/public")
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".wasm": "application/wasm", ".webmanifest": "application/manifest+json", ".svg": "image/svg+xml", ".png": "image/png", ".txt": "text/plain; charset=utf-8" }
const server = createServer(async (req, res) => {
  const urlPath = decodeURIComponent(new URL(req.url, ORIGIN).pathname)
  // Slow, as on a first visit: what is said meanwhile must not be lost.
  if (urlPath.endsWith(".books.json"))
    await sleep(4000)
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

const PROFILE = "/tmp/pwa-chrome-validation-listen"
rmSync(PROFILE, { recursive: true, force: true })
const chrome = openChrome([
  // Desktop width: Bibles and Culto are only shown on large screens.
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
async function key(page, k, code = k, vk = k.toUpperCase().charCodeAt(0)) {
  await page.send("Input.dispatchKeyEvent", { type: "keyDown", key: k, code, windowsVirtualKeyCode: vk, text: k.length === 1 ? k : undefined })
  await page.send("Input.dispatchKeyEvent", { type: "keyUp", key: k, code, windowsVirtualKeyCode: vk })
  await sleep(400)
}
const right = page => key(page, "ArrowRight", "ArrowRight", 39)
function check(ok, msg) {
  ok ? pass(msg) : fail(msg)
}

const cmsg = page => page.evaluate(`document.querySelector('.cmsg')?.innerText.replace(/\\s+/g, ' ').trim() ?? ''`)
const clickText = (page, text, scope = "") => page.evaluate(`(() => { const b = [...document.querySelectorAll('${scope} button')].find(b => b.innerText.replace(/\\s+/g, ' ').trim().startsWith(${JSON.stringify(text)})); b?.click(); return !!b })()`)

/** What is said (or how the recognizer writes it) → the references in it. */
const SAID = [
  ["hermanos abramos la biblia en juan capítulo tres versículo dieciséis", "Juan 3:16"],
  ["Juan 3:16", "Juan 3:16"],
  ["Juan 3 16", "Juan 3:16"],
  ["Juan 316", "Juan 3:16"],
  ["dice romanos ocho veintiocho que todas", "Romanos 8:28"],
  ["primera de corintios trece versículos del cuatro al siete", "1 Corintios 13:4-7"],
  ["1 Corintios 13:4-7", "1 Corintios 13:4-7"],
  ["1 Corintios 13 del 4 al 7", "1 Corintios 13:4-7"],
  ["segunda carta a los corintios capítulo cinco verso diecisiete", "2 Corintios 5:17"],
  ["segunda de timoteo dos quince", "2 Timoteo 2:15"],
  ["vamos al salmo ciento diecinueve versículo ciento cinco", "Salmos 119:105"],
  ["el salmo ciento diecinueve ciento cinco", "Salmos 119:105"],
  ["salmo 23", "Salmos 23"],
  ["leamos el salmo cien", "Salmos 100"],
  ["efesios cinco diez y nueve", "Efesios 5:19"],
  ["efesios cinco diecinueve", "Efesios 5:19"],
  ["mateo capítulo veintiocho versículos diecinueve y veinte", "Mateo 28:19-20"],
  ["Isaías cincuenta y tres cinco", "Isaías 53:5"],
  ["judas versículo tres", "Judas 1:3"],
  ["judas 24", "Judas 1:24"],
  ["hechos de los apóstoles capítulo dos versículo cuarenta y dos", "Hechos 2:42"],
  ["el evangelio según san juan capítulo uno del uno al tres", "Juan 1:1-3"],
  ["juan me llamó tres veces ayer", ""],
  ["éramos marcos y tres amigos", ""],
  ["los hechos ocurrieron dos días", ""],
  ["números dos", ""],
  ["judas uno de los doce", ""],
  ["tres dieciséis", ""],
  ["lucas tiene ocho años", ""],
  ["Juan 25 40", ""],
  ["Juan 3 de cada 16 personas", ""],
  ["corintios trece cuatro", "1 Corintios 13:4|2 Corintios 13:4"],
  ["primera de juan cuatro ocho", "1 Juan 4:8"],
  ["juan tres dieciséis y luego el versículo dieciocho", "Juan 3:16|Juan 3:18"],
  ["juan 3 16 hasta el 18", "Juan 3:16-18"],
  ["romanos 16:16 y primera de pedro 3:21", "Romanos 16:16|1 Pedro 3:21"],
  ["capítulo cuatro versículo tres", ""],
  ["Filipenses 4:13.", "Filipenses 4:13"],
  ["Génesis 1, 1", "Génesis 1:1"],
  // The verses or the chapter first, as the passage field understands them.
  ["vamos a leer los cinco primeros versículos del capítulo 3 del libro de los Hechos", "Hechos 3:1-5"],
  ["los cinco primeros versículos del capítulo 3 del libro de los Hechos", "Hechos 3:1-5"],
  ["leamos los primeros cinco versículos de Hechos tres", "Hechos 3:1-5"],
  ["los primeros cinco versículos de Hechos capítulo tres", "Hechos 3:1-5"],
  ["hechos capítulo tres los cinco primeros versículos", "Hechos 3:1-5"],
  ["hechos 3 los primeros 5 versículos", "Hechos 3:1-5"],
  ["en el libro de los hechos los cinco primeros versículos del capítulo tres", "Hechos 3:1-5"],
  ["los últimos tres versículos del capítulo diez de Juan", "Juan 10:40-42"],
  ["los dos últimos versículos de Mateo 28", "Mateo 28:19-20"],
  ["el último versículo del salmo 150", "Salmos 150:6"],
  ["el primer versículo del salmo 23", "Salmos 23:1"],
  ["el versículo dieciséis del capítulo tres de Juan", "Juan 3:16"],
  ["versículo 16 capítulo 3 de Juan", "Juan 3:16"],
  ["capítulo tres de Juan versículo dieciséis", "Juan 3:16"],
  ["en el capítulo 3 del evangelio según San Juan versículo 16", "Juan 3:16"],
  ["del versículo cuatro al siete del capítulo trece de primera de Corintios", "1 Corintios 13:4-7"],
  ["los versículos del cuatro al siete del capítulo trece de la primera carta a los Corintios", "1 Corintios 13:4-7"],
  ["el versículo ocho de romanos cinco", "Romanos 5:8"],
  ["el capítulo cuarenta de Isaías", "Isaías 40"],
  ["el tercer capítulo de Filipenses versículo siete", "Filipenses 3:7"],
  ["el capítulo cinco de Mateo del uno al doce", "Mateo 5:1-12"],
  ["versículo tres de judas", "Judas 1:3"],
  ["vimos el versículo 16 y en Juan 4 8 dice otra cosa", "Juan 4:8"],
  ["los primeros versículos del capítulo tres de Juan", "Juan 3"],
  ["los cinco primeros de la fila", ""],
  ["los tres primeros versículos que aprendí", ""],
  ["en el capítulo tres Juan cuenta otra cosa", ""],
  ["los doscientos primeros versículos de Juan 3", ""],
  ["primer capítulo de mi libro", ""],
  ["los últimos tres días Marcos estuvo aquí", ""],
  ["romanos 8 28 y luego los tres últimos versículos", "Romanos 8:28|Romanos 8:37-39"],
  // As the recognizers wrote a real sermon.
  ["Santiago 4 dice de dónde vienen las guerras", "Santiago 4"],
  ["santiago cuatro nos dice que", "Santiago 4"],
  ["santiago 4 y su familia", ""],
  ["marcos uno dice que viene", ""],
  ["Santiago IV dice, ¿de dónde viene la guerra?", "Santiago 4"],
  ["II Timoteo III, 16", "2 Timoteo 3:16"],
  ["Salmo XC versículo XII", "Salmos 90:12"],
  ["Juan vi tres luces", ""],
  ["en el siglo XVI Juan vivía aquí", ""],
  ["y el libro de la lamentación, el capítulo 3, verso 27, dice", "Lamentaciones 3:27"],
  ["el profeta bakuk capítulo 2 versículo 4", "Habacuc 2:4"],
  ["El profeta Avacuc, capítulo 2, versículo 4", "Habacuc 2:4"],
  ["el proceso ocurrió en 3 años y 16 días", ""],
]

/** After talking about 2 Corintios 12: what is said without its book. */
const SAID_AFTER = [
  ["los corintios capítulo 12 versículo nueve y diez", "2 Corintios 12:9-10"],
  ["primera de corintios 13 4", "1 Corintios 13:4"],
  ["en el verso 7 pablo dice", "2 Corintios 12:7"],
  ["léete el capítulo 11 para que tú veas", "2 Corintios 11"],
  ["leamos el capítulo 11 de juan", "Juan 11"],
  ["en el capítulo 11 pasan muchas cosas", ""],
  ["el profeta racuque capítulo 2 versículo 4 dice", ""],
  ["la carta de pablo capítulo 4 versículo 2", "2 Corintios 4:2"],
]

try {
  // The app's own reader of references, its types and its imports taken off.
  const code = (await Promise.all(["normalize-text", "spoken-reference", "spoken-context", "spoken-version", "spoken-correction", "spoken-follow", "reading-pace"].map(f => readFile(`app/utils/bible/${f}.ts`, "utf8"))))
    .map(ts => stripTypeScriptTypes(ts).replace(/^import .*$/gm, "")).join("\n")
  const { followContext, findSpokenReferences, findSpokenVersions, versionsFor, spokenWords, findSpokenCorrection, movePassage, followReading, readingPace } = await import(`data:text/javascript;base64,${Buffer.from(code).toString("base64")}`)
  const bible = JSON.parse(await readFile("public/bibles/rvr1960.books.json", "utf8"))
  const wrong = SAID.map(([said, expected]) => [said, expected, findSpokenReferences(said, bible).map(r => r.label).join("|")]).filter(([, expected, got]) => got !== expected)
  check(!wrong.length, `${SAID.length} frases dichas de viva voz se entienden${wrong.map(([s, e, g]) => `\n    «${s}» → ${g || "nada"}, se esperaba ${e || "nada"}`).join("")}`)

  const corinthians = findSpokenReferences("2 Corintios 12:9", bible)[0]
  const lost = SAID_AFTER.map(([said, expected]) => [said, expected, findSpokenReferences(said, bible, corinthians).map(r => r.label).join("|")]).filter(([, expected, got]) => got !== expected)
  check(!lost.length, `${SAID_AFTER.length} frases sin su libro se entienden por el pasaje del que se habla${lost.map(([x, e, g]) => `\n    «${x}» → ${g || "nada"}, se esperaba ${e || "nada"}`).join("")}`)
  {
    // A quote in passing, and back to the text of the day without naming it.
    const talk = followContext(), refs = t => findSpokenReferences(t, bible)
    talk.said(refs("2 Corintios 12:9"), 0)
    talk.said(refs("2 Corintios 12:10"), 15000)
    talk.said(refs("Lamentaciones 3:1"), 98000)
    talk.said(refs("Lamentaciones 3:27"), 100000)
    const soon = talk.at(110000), later = talk.at(135000), shown = talk.at(135000, refs("Romanos 8:1")[0])
    check(soon.bookName === "Lamentaciones" && later.label === "2 Corintios 12:10" && shown.bookName === "Romanos", "tras una cita de paso, «el verso 7» vuelve al pasaje principal, o al que está en pantalla")
  }

  const VERSIONS = [
    ["juan 3 16 en la nueva versión internacional", "Juan 3:16 nvi1999"],
    ["en la NVI juan 3 16", "Juan 3:16 nvi1999"],
    ["juan 3 16 en la reina valera 1960 y romanos 8 28", "Juan 3:16 rvr1960|Romanos 8:28"],
    ["juan 3 16 dios habla hoy", "Juan 3:16 dhh"],
    ["juan 3 16 en dios habla hoy", "Juan 3:16 dhh"],
    ["los cinco primeros versículos del capítulo 3 de los hechos en la biblia de las américas", "Hechos 3:1-5 lbla"],
    ["en la versión dios habla hoy", "sola dhh"],
    ["y cómo dice la ene uve i", "sola nvi1999"],
    ["hermanos dios habla hoy a su pueblo", ""],
    ["juan 3 16 nos enseña que dios habla hoy", "Juan 3:16"],
    ["en todas las américas se predica", ""],
  ]
  const astray = VERSIONS.map(([said, expected]) => {
    const refs = findSpokenReferences(said, bible)
    const { of, alone } = versionsFor(refs, findSpokenVersions(spokenWords(said), ["rvr1960", "nvi1999", "lbla", "dhh"], refs))
    return [said, expected, [...refs.map(r => [r.label, of.get(r)?.id].filter(Boolean).join(" ")), ...alone.map(v => `sola ${v.id}`)].join("|")]
  }).filter(([, expected, got]) => got !== expected)
  check(!astray.length, `${VERSIONS.length} frases con la versión se entienden${astray.map(([x, e, g]) => `\n    «${x}» → ${g || "nada"}, se esperaba ${e || "nada"}`).join("")}`)

  // Orders to correct the passage on air (here, Hechos 2:38), and what is only talk.
  const ORDERS = [
    ["dos versículos atrás", "Hechos 2:36"],
    ["cinco versículos antes", "Hechos 2:33"],
    ["hermanos dos versículos más atrás por favor", "Hechos 2:36"],
    ["retrocede 2 versículos", "Hechos 2:36"],
    ["vuelve atrás tres versículos", "Hechos 2:35"],
    ["el versículo anterior", "Hechos 2:37"],
    ["versículo siguiente", "Hechos 2:39"],
    ["avanza diez versículos", "Hechos 3:1"],
    ["cuarenta versículos atrás", "Hechos 1:24"],
    ["un capítulo antes", "Hechos 1:26"],
    ["el capítulo siguiente", "Hechos 3:26"],
    ["corrige la cita dos versículos atrás", "Hechos 2:36"],
    ["corrige la cita", "espera"],
    ["cambia la cita a romanos 8 28", "espera"],
    ["perdón me equivoqué es el versículo 36", "espera"],
    ["como vimos dos versículos antes el apóstol pedro les habla de cristo", ""],
    ["dos versículos antes de la promesa", ""],
    ["para enseñar para redargüir para corregir para instruir en justicia", ""],
    ["corrige a tu hijo y te dará descanso", ""],
    ["leamos el versículo 40", ""],
    ["arrepentíos y bautícese cada uno para perdón de los pecados", ""],
    ["cinco capítulos atrás", "no se puede"],
  ]
  const [hechos] = findSpokenReferences("Hechos 2:38", bible)
  const missed = ORDERS.map(([said, expected]) => {
    const order = findSpokenCorrection(spokenWords(said))
    return [said, expected, order?.move ? movePassage(hechos, order.move, bible) ?? "no se puede" : order ? "espera" : ""]
  }).filter(([, expected, got]) => got !== expected)
  check(!missed.length, `${ORDERS.length} órdenes de corregir la cita, o que no lo son, se entienden${missed.map(([x, e, g]) => `\n    «${x}» → ${g || "nada"}, se esperaba ${e || "nada"}`).join("")}`)
  const [several] = findSpokenReferences("Hechos 2:38-40", bible)
  check(movePassage(several, { unit: "verse", by: -2 }, bible) === "Hechos 2:36-38", "una cita de varios versículos se mueve entera")

  // What the real recognizer of Chrome 159 wrote, and when, of a reading whose
  // words are known to the hundredth: the colour goes with the voice.
  const { words: voice, heard: written } = JSON.parse(await readFile("scripts/lib/reading-heard.json", "utf8"))
  const passage = "Porque de tal manera amó Dios al mundo, que ha dado a su Hijo unigénito, para que todo aquel que en él cree, no se pierda, mas tenga vida eterna. | Porque no envió Dios a su Hijo al mundo para condenar al mundo, sino para que el mundo sea salvo por él. | El que en él cree, no es condenado; pero el que no cree, ya ha sido condenado, porque no ha creído en el nombre del unigénito Hijo de Dios.".split(" | ")
  const follower = followReading(passage)
  const pace = readingPace(passage.join(" "))
  const lit = []
  let phrase = ""
  let next = 0
  for (let ms = 0; ms < 27000; ms += 10) {
    for (; next < written.length && written[next][0] * 1000 <= ms; next++) {
      const said = spokenWords(`${phrase} ${written[next][1]}`)
      follower.moveTo(follower.heard(said.join(" ")))
      pace.heard(follower.position(), ms)
      if (written[next][2])
        phrase = said.slice(-8).join(" ")
    }
    while (lit.length < pace.at(ms)) lit.push(ms / 1000)
  }
  const late = lit.map((at, i) => at - voice[i][1]).sort((a, b) => a - b)
  const nth = part => Number(late[Math.floor(part * (late.length - 1))].toFixed(2))
  check(lit.length === voice.length && nth(0.5) <= 0.2 && nth(0.9) <= 0.45 && nth(0.1) >= -0.25 && nth(0) >= -0.6, `lo leído se colorea con la voz: cada palabra, a ${nth(0.5)} s de empezar a decirse (entre ${nth(0.1)} y ${nth(0.9)})`)

  for (let i = 0; i < 40 && !serverReady; i++) await sleep(250)
  for (let i = 0; i < 40; i++) {
    if (await fetch(`http://localhost:${PORT + 1}/json/version`).then(r => r.ok).catch(() => false))
      break
    await sleep(250)
  }
  const songs = await fetch(`${ORIGIN}/songs/manifest.json`).then(r => r.json())
  const books = songs.songbooks ?? songs
  const sb = books.find(s => s.id.includes("nogales")) ?? books[0]
  const page = await newPage(`${ORIGIN}/`)
  await page.send("Page.addScriptToEvaluateOnNewDocument", { source: FAKE_RECOGNIZER })
  await page.send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })
  const culto = {
    id: "check",
    title: "Culto de prueba",
    date: today(),
    updatedAt: Date.now(),
    sections: [{ id: "s", title: "Sermón", moment: "sermon" }],
    items: [
      { id: "a", kind: "screen", layout: "title", eyebrow: "Bienvenidos", title: "Nos alegra verte hoy", body: "", reference: "" },
      { id: "b", kind: "hymn", songbookId: sb.id, songId: 12 },
      { id: "c", kind: "reading", reference: "Juan 3:16-18", versionId: "rvr1960", mode: "verse" },
      { id: "d", kind: "markdown", title: "Sermón", sectionId: "s", markdown: "# El amor de Dios\n\n---\n\n## Primer punto\n\nTexto del punto\n\n---\n\n> Saludaos los unos a los otros con ósculo santo.\n> — Romanos 16:16" },
      { id: "e", kind: "screen", layout: "title", eyebrow: "", title: "Hasta el domingo", body: "", reference: "" },
    ],
  }
  await page.evaluate(`localStorage.setItem('songbookId', ${JSON.stringify(sb.id)}); localStorage.setItem('cultos', ${JSON.stringify(JSON.stringify([culto]))}); localStorage.setItem('cultoId', 'check')`)
  const items = () => page.evaluate("JSON.parse(localStorage.getItem('cultos'))[0].items")
  const air = () => page.evaluate("document.querySelector('[data-guia=vivo-al-aire]')?.innerText.replace(/\\s+/g, ' ') ?? ''")
  const onAir = (text, ms = 8000) => page.waitFor(`document.querySelector('[data-guia=vivo-al-aire]')?.innerText.replace(/\\s+/g, ' ').toUpperCase().includes(${JSON.stringify(text.toUpperCase())})`, ms)
  const say = async (text, final = false) => {
    await page.evaluate(`__say(${JSON.stringify(text)}, ${final})`)
    await sleep(120)
  }
  const offers = () => page.evaluate("[...document.querySelectorAll('[data-listen-offer]')].map(o => o.innerText.replace(/\\s+/g, ' ')).join(' | ')")
  const offered = (label, ms = 15000) => page.waitFor(`document.querySelector('[data-listen-offer]')?.innerText.includes(${JSON.stringify(label)})`, ms)

  await page.goto(`${ORIGIN}/culto/vivo`)
  await onAir("Nos alegra", 20000)
  await page.waitFor("document.querySelector('[data-listen-status=on]')", 10000)
  pass("la consola escucha desde que se lanza el culto")

  await say("Juan me llamó tres veces ayer", true)
  await sleep(600)
  check(!(await offers()), "«Juan me llamó tres veces» no es una cita")

  await say("hermanos abramos la biblia en hebreos")
  await say("hermanos abramos la biblia en hebreos trece")
  await say("hermanos abramos la biblia en hebreos trece quince")
  await offered("Hebreos 13:15", 40000)
  pass("dicha antes de que lleguen los libros de la Biblia, no se pierde")
  // On a first visit, the whole Bible downloads now.
  await page.waitFor("document.querySelector('[data-listen-offer]')?.innerText.includes('ofrezcamos')", 60000)
  check((await offers()).includes("ofrezcamos"), `la cita anunciada aparece con su texto (${await offers()})`)
  check((await air()).includes("Nos alegra"), "sin tocar lo que está al aire")
  await shot(page, "escuchar-cita")
  const t0 = Date.now()
  await key(page, "v", "KeyV")
  await onAir("ofrezcamos")
  pass(`V: la cita sale en la pantalla (${Date.now() - t0} ms, con 400 de espera de la prueba)`)
  await say("hermanos abramos la biblia en hebreos trece quince", true)
  await sleep(500)
  check(!(await offers()), "y no se vuelve a ofrecer")

  // Two passages one after the other: → goes back to where the service was.
  await say("y también en romanos", true)
  await say("ocho veintiocho", true)
  await offered("Romanos 8:28")
  pass("una cita partida en dos frases también se entiende")
  await key(page, "v", "KeyV")
  await onAir("ayudan a bien")
  await right(page)
  await onAir("torre fuerte")
  pass("→ vuelve a donde iba el culto, aun después de dos citas")

  // The verses first, growing word by word.
  const words = "vamos a leer los cinco primeros versículos del capítulo 3 del libro de los Hechos".split(" ")
  const seen = new Set()
  for (let n = 5; n <= words.length; n++) {
    await say(words.slice(0, n).join(" "))
    seen.add(await offers())
  }
  await offered("Hechos 3:1-5")
  check([...seen].every(o => !o || o.includes("Hechos 3:1-5")), `«los cinco primeros versículos del capítulo 3 del libro de los Hechos» se ofrece, y antes ninguna equivocada (${[...seen].join(" / ")})`)
  await say(words.join(" "), true)
  await page.evaluate("document.querySelector('[data-listen-close]').click()")

  // Read without announcing it.
  await say("jehová es mi pastor nada me faltará")
  await offered("Salmos 23:1")
  pass("un pasaje leído sin anunciar se reconoce por sus palabras")
  await page.evaluate("document.querySelector('[data-listen-close]').click()")
  await say("jehová es mi pastor nada me faltará", true)
  await sleep(600)
  check(!(await offers()), "descartado, no vuelve")

  // The reading on air goes on with its reader.
  await page.evaluate("document.querySelector('[data-order-item=c]').click()")
  await onAir("de tal manera")
  const verse = "porque de tal manera amó dios al mundo que ha dado a su hijo unigénito para que todo aquel que en él cree no se pierda más tenga vida eterna".split(" ")
  // As the recognizer writes: word by word, and each one more than once.
  // «En él cree, no» is also in verse 18.
  for (let n = 1; n <= 23; n++) {
    await page.evaluate(`__say(${JSON.stringify(verse.slice(0, n).join(" "))}); __say(${JSON.stringify(verse.slice(0, n).join(" "))})`)
    await sleep(30)
  }
  await sleep(300)
  check((await air()).includes("de tal manera"), "a mitad del versículo, la pantalla espera")
  const painted = p => p.evaluate("[...(CSS.highlights.get('culto-read') ?? [])].map(r => r.toString()).join(' | ').replace(/\\s+/g, ' ')")
  const soFar = await painted(page)
  check(/^Porque de tal manera/.test(soFar) && /en él cree(, no( se)?)?$/.test(soFar), `y lo leído va en otro color (${soFar})`)
  const projector = await newPage(`${ORIGIN}/projector`)
  await projector.waitFor("CSS.highlights.get('culto-read')?.size === 1", 10000)
  check(await painted(projector) === soFar, "también en el proyector")
  await page.send("Page.bringToFront")
  await shot(page, "escuchar-leido")
  await say(verse.join(" "))
  await onAir("no envió Dios")
  pass("al terminar de leer el versículo, pasa al siguiente")
  check(await painted(page) === "", "que empieza sin nada marcado")
  await say(`${verse.join(" ")} porque no envió`)
  check(/^Porque no envió/.test(await painted(page)), `y se marca desde sus primeras palabras (${await painted(page)})`)
  await say(verse.join(" "))
  check(!(await offers()), "y lo que ya está al aire no se ofrece")
  await key(page, "ArrowLeft", "ArrowLeft", 37)
  await sleep(300)
  await say(verse.join(" "), true)
  await sleep(300)
  check((await air()).includes("de tal manera"), "si quien dirige vuelve atrás, no se le lleva la contraria")
  await page.evaluate("document.querySelector('[data-listen-options]').click()")
  await page.waitFor("document.querySelector('[data-listen-follow]')", 5000)
  await sleep(300)
  await shot(page, "escuchar-opciones")
  await key(page, "Escape", "Escape", 27)

  // Another version of the Bible: said with the passage, after it, by hand, and for the reading on air.
  const pressed = () => page.evaluate("document.querySelector('[data-listen-versions] [aria-pressed=true]')?.innerText.trim() ?? ''")
  await say("salmo veintitrés uno en la nueva versión internacional")
  await offered("El Señor es mi pastor", 40000)
  check(await pressed() === "NVI", "la versión dicha con la cita: su texto, y queda marcada entre las disponibles")
  await shot(page, "escuchar-version")
  // Closing it: one button, at the end of everything in the card, on a computer and on a phone.
  for (const [width, height] of [[1440, 900], [1024, 768], [390, 844]]) {
    await page.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 500 })
    await sleep(400)
    const end = await page.evaluate(`(() => { const c = document.querySelector('[data-listen-close]'), card = c.closest('section'), x = c.getBoundingClientRect(), box = card.getBoundingClientRect(); const rest = [...card.querySelectorAll('button')].filter(b => b !== c && b.offsetParent).map(b => b.getBoundingClientRect().right); return { last: rest.every(r => r <= x.left + 1), fits: box.left >= 0 && box.right <= innerWidth } })()`)
    check(end.last && end.fits, `a ${width}×${height}, cerrar está a la derecha de todo (${JSON.stringify(end)})`)
    await shot(page, `cita-${width}`)
  }
  await page.send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })
  await sleep(300)
  await say("salmo veintitrés uno en la nueva versión internacional", true)
  await say("en la reina valera", true)
  await offered("Jehová es mi pastor")
  check(await pressed() === "RVR", "y dicha después, cambia la cita que se ofrece")
  await page.evaluate("[...document.querySelectorAll('[data-listen-versions] button')].find(b => b.innerText.includes('NVI')).click()")
  await offered("El Señor es mi pastor")
  pass("o tocándola")
  await page.evaluate("document.querySelector('[data-listen-close]').click()")
  await say("romanos doce uno", true)
  await offered("Romanos 12:1")
  check(await pressed() === "RVR", "la cita siguiente vuelve a la versión de siempre")
  await page.evaluate("document.querySelector('[data-listen-close]').click()")
  const rows = (await items()).length
  await say("cómo lo dice la nvi", true)
  await offered("Juan 3:16-18")
  await key(page, "v", "KeyV")
  await onAir("Porque tanto amó Dios al mundo")
  check((await items()).length === rows && (await items()).find(i => i.id === "c").versionId === "nvi1999", "la lectura al aire cambia de versión en su lugar, sin otra fila en el orden")

  await say("juan tres uno en la biblia de las américas", true)
  await page.waitFor("document.querySelector('[data-listen-offer]')?.innerText.includes('fariseos')", 60000)
  await key(page, "v", "KeyV")
  await onAir("fariseos")
  const list = await items()
  check(list.length === rows + 1 && list.find(i => i.id === "c").versionId === "nvi1999" && list.some(i => i.reference === "Juan 3:1" && i.versionId === "lbla"), "y otra cita del mismo capítulo no toca la lectura que estaba")
  await right(page)

  // Correcting by voice the reading on air, in its place.
  await page.evaluate("document.querySelector('[data-order-item=c]').click()")
  await onAir("tanto amó")
  const place = (await items()).map(i => i.id).join()
  const onC = async () => (await items()).find(i => i.id === "c").reference
  await say("como vimos dos versículos antes jesús le habla a nicodemo de noche", true)
  await sleep(300)
  check(await onC() === "Juan 3:16-18", "«como vimos dos versículos antes…» no cambia la lectura")
  await say("dos versículos atrás")
  check(await onC() === "Juan 3:16-18", "la orden espera a que termine la frase")
  await say("dos versículos atrás", true)
  await onAir("Juan 3:14")
  check(await onC() === "Juan 3:14-16" && (await items()).map(i => i.id).join() === place, "«dos versículos atrás» corrige la lectura al aire en su lugar")
  await shot(page, "escuchar-corregir")
  await page.evaluate("[...document.querySelectorAll('[data-undo-toast] button')].find(b => b.innerText.includes('Deshacer')).click()")
  await onAir("tanto amó")
  check(await onC() === "Juan 3:16-18", "y «Deshacer» la devuelve")
  await say("corrige la cita", true)
  await say("romanos ocho veintiocho", true)
  await onAir("Romanos 8:28")
  check(await onC() === "Romanos 8:28" && !(await offers()), "«corrige la cita» y otra cita después: la cambia entera")
  await say("me equivoqué es juan tres del dieciséis al dieciocho", true)
  await onAir("tanto amó")
  check(await onC() === "Juan 3:16-18", "o todo en la misma frase")

  // The version by hand, correcting the reading: its list opens over the panel, as wide as its section.
  await page.evaluate("document.querySelector('[data-order-item=c]').click()")
  await onAir("tanto amó")
  await page.evaluate("document.querySelector('[data-air-edit]').click()")
  const picker = "[...document.querySelectorAll('[role=dialog] [role=combobox]')].find(b => b.innerText.includes('Internacional'))"
  await page.waitFor(`!!${picker}`, 10000)
  await page.evaluate(`${picker}.focus()`)
  await key(page, "Enter", "Enter", 13)
  await page.waitFor("document.querySelectorAll('[role=listbox] [role=option]').length === 4", 5000)
  const list4 = await page.evaluate(`(() => {
    const layer = e => { let z = 0; for (; e; e = e.parentElement) z = Math.max(z, Number(getComputedStyle(e).zIndex) || 0); return z }
    const button = ${picker}, field = button.closest('[role=dialog]').querySelector('[data-guia], input') && button.parentElement.closest('[data-slot=root]').parentElement
    return { over: layer(document.querySelector('[role=listbox]')) > layer(button), wide: Math.abs(button.offsetWidth - field.clientWidth) <= 2 }
  })()`)
  check(list4.over && list4.wide, `al corregir la cita, las versiones se despliegan encima del panel y a todo su ancho (${JSON.stringify(list4)})`)
  await key(page, "Escape", "Escape", 27)
  await key(page, "Escape", "Escape", 27)
  await page.waitFor("!document.querySelector('[role=dialog]')", 5000)

  // On a phone's width, with the page scrolled: opening the list moves nothing.
  await page.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: false })
  await page.evaluate("document.querySelector('[data-air-edit]').click()")
  await page.waitFor(`!!${picker}`, 10000)
  // The panel slides in only as frames are drawn.
  for (let n = 0; n < 12; n++) await page.send("Page.captureScreenshot", { format: "jpeg", quality: 10 })
  const places = () => page.evaluate("JSON.stringify([...document.querySelectorAll('[role=dialog], [role=dialog] label, [role=dialog] button')].map(e => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.width].map(Math.round) }))")
  await page.evaluate(`${picker}.focus({ preventScroll: true })`)
  const still = await places()
  await key(page, "Enter", "Enter", 13)
  await page.waitFor("document.querySelectorAll('[role=listbox] [role=option]').length === 4", 5000)
  check(await places() === still, "en el teléfono, al desplegarlas no se mueve nada del panel")
  await key(page, "Escape", "Escape", 27)
  await key(page, "Escape", "Escape", 27)
  await page.waitFor("!document.querySelector('[role=dialog]')", 5000)
  await page.send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })
  await sleep(300)

  // In the sermon, the slide that has the passage; nothing is inserted.
  const before = (await items()).length
  await page.evaluate("document.querySelector('[data-order-item=d]').click()")
  await onAir("El amor de Dios")
  await say("como dice romanos dieciséis dieciséis", true)
  await offered("Romanos 16:16")
  await key(page, "v", "KeyV")
  await onAir("ósculo santo")
  check((await items()).length === before, "si el sermón ya tiene la cita, va a su diapositiva")
  await shot(page, "escuchar-sermon")

  // Shown by itself, when it is chosen so.
  await page.evaluate("document.querySelector('[data-listen-options]').click()")
  await page.waitFor("document.querySelector('[data-listen-auto]')", 5000)
  await page.evaluate("(document.querySelector('[data-listen-auto] [role=switch]') ?? document.querySelector('[data-listen-auto]')).click()")
  await key(page, "Escape", "Escape", 27)
  await say("filipenses cuatro trece")
  await sleep(500)
  check(!(await air()).includes("fortalece"), "«Mostrar sin confirmar» espera a que termine la frase")
  await say("filipenses cuatro trece", true)
  await onAir("fortalece")
  pass("y entonces la cita sale sola")

  // The first time the Bible is still downloading: the passage is offered at once.
  await page.evaluate("(() => { const b = document.querySelector('#__nuxt').__vue_app__.config.globalProperties.$pinia._s.get('bible'); window.__passage = b.passage; b.passage = async (...a) => { await new Promise(r => setTimeout(r, 3000)); return window.__passage(...a) } })()")
  await say("santiago uno cinco")
  await offered("Santiago 1:5", 2000)
  check((await offers()).includes("Preparando la Biblia"), "con la Biblia aún descargándose, la cita aparece enseguida")
  await page.waitFor("document.querySelector('[data-listen-offer]')?.innerText.includes('sabidur')", 8000)
  pass("y su texto llega después")

  // Stopping it is asked first, with the key and with its button.
  const press = text => page.evaluate(`[...document.querySelectorAll('[role=dialog] button')].find(b => b.innerText.trim() === ${JSON.stringify(text)}).click()`)
  const asked = "document.querySelector('[role=dialog]')?.innerText.includes('¿Dejar de escuchar?')"
  await key(page, "e", "KeyE")
  await page.waitFor(asked, 5000)
  await sleep(400)
  await shot(page, "escuchar-detener")
  check(await page.evaluate("document.activeElement.innerText.trim() === 'Seguir escuchando'"), "E pregunta antes de dejar de escuchar, con «Seguir escuchando» a mano")
  await press("Seguir escuchando")
  await page.waitFor("!document.querySelector('[role=dialog]')", 5000)
  check(await page.evaluate("!!document.querySelector('[data-listen-status=on]')"), "y si no se confirma, sigue escuchando")
  await page.evaluate("document.querySelector('[data-listen-options]').click()")
  await page.waitFor("document.querySelector('[data-listen-off]')", 5000)
  await page.evaluate("document.querySelector('[data-listen-off]').click()")
  await page.waitFor(asked, 5000)
  await press("Dejar de escuchar")
  await page.waitFor("!document.querySelector('[data-listen-bar]') && !document.querySelector('[role=dialog]')", 5000)
  pass("su botón también pregunta, y confirmado deja de escuchar")
  await page.goto(`${ORIGIN}/culto/vivo`)
  await page.waitFor("document.querySelector('[data-options-button]')", 20000)
  await sleep(1500)
  check(!await page.evaluate("!!document.querySelector('[data-listen-bar]')"), "detenida, sigue así al volver a la consola en el mismo culto")
  await key(page, "e", "KeyE")
  await page.waitFor("document.querySelector('[data-listen-status=on]')", 10000)
  pass("y E la vuelve a activar")
}
catch (err) {
  fail(err.stack)
}
finally {
  chrome.kill()
  server.close()
}
