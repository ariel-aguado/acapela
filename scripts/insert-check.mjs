// Inserting during the service, in a real Chrome: besides the quick field,
// a hymn, a reading, a screen or slides open in the same editor as the
// service's right panel (the passage picker, the version, how a reading is
// split, a screen's design…), with the screens it will give; a quick
// suggestion can be adjusted there first; and it goes where chosen.
//
// Prereqs: pnpm generate, Google Chrome (or CHROME=<path>).
// SHOTS=<dir> also saves screenshots. Run: pnpm pwa:check:insert

import { createReadStream, rmSync, writeFileSync } from "node:fs"
import { stat } from "node:fs/promises"
import { createServer } from "node:http"
import path from "node:path"
import process from "node:process"
import { setTimeout as sleep } from "node:timers/promises"
import { openChrome, today } from "./lib/check-env.mjs"

const PORT = 3270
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

const PROFILE = "/tmp/pwa-chrome-validation-insert"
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

try {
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
  await page.send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })
  const culto = {
    id: "check",
    title: "Culto de prueba",
    date: today(),
    updatedAt: Date.now(),
    items: [
      { id: "a", kind: "screen", layout: "title", eyebrow: "Bienvenidos", title: "Nos alegra verte hoy", body: "", reference: "" },
      { id: "b", kind: "hymn", songbookId: sb.id, songId: 12 },
    ],
  }
  await page.evaluate(`localStorage.setItem('songbookId', ${JSON.stringify(sb.id)}); localStorage.setItem('cultos', ${JSON.stringify(JSON.stringify([culto]))}); localStorage.setItem('cultoId', 'check')`)
  const items = () => page.evaluate("JSON.parse(localStorage.getItem('cultos'))[0].items")
  const live = () => page.evaluate("document.querySelector('#v-live')?.innerText.replace(/\\s+/g, ' ') ?? ''")
  const type = text => page.send("Input.insertText", { text })
  const enter = () => key(page, "Enter", "Enter", 13)
  const openInsert = async () => {
    await page.waitFor("!document.querySelector('[role=dialog]')", 5000)
    await key(page, "i", "KeyI")
    await page.waitFor("document.querySelector('[role=dialog] textarea')", 5000)
  }
  const insertNow = () => page.evaluate("[...document.querySelectorAll('[role=dialog] button')].find(b => b.innerText.trim() === 'Insertar').click()")
  const pickWhere = label => page.evaluate(`[...document.querySelectorAll('[role=dialog] [role=radio], [role=dialog] label')].find(e => e.innerText.trim().startsWith(${JSON.stringify(label)}))?.click()`)

  await page.goto(`${ORIGIN}/culto/vivo`)
  await page.waitFor("document.querySelector('#v-live')?.innerText.toUpperCase().includes('NOS ALEGRA')", 20000)

  // On a phone: no key hints, and the strip follows the screen on air.
  {
    await page.send("Emulation.setDeviceMetricsOverride", { width: 360, height: 800, deviceScaleFactor: 1, mobile: true })
    await sleep(500)
    check(await page.evaluate("[...document.querySelectorAll('kbd')].every(k => !k.offsetParent)"), "en el teléfono no se muestran los atajos de teclado")
    const seen = []
    const step = async (name) => {
      await page.evaluate(`document.dispatchEvent(new KeyboardEvent('keydown', { key: '${name}', code: '${name}', bubbles: true }))`)
      await sleep(150)
      seen.push(await page.evaluate(`(() => {
        const box = document.querySelector('[data-guia=vivo-pantallas]').getBoundingClientRect()
        const on = document.querySelector('[data-live-strip=on]')
        const r = on.getBoundingClientRect()
        return on.innerText.trim() + (r.left >= box.left - 1 && r.right <= box.right + 1 ? '' : ' fuera')
      })()`))
    }
    for (let i = 0; i < 3; i++) await step("ArrowRight")
    for (let i = 0; i < 3; i++) await step("ArrowLeft")
    check(new Set(seen).size > 1 && seen.every(s => !s.includes("fuera")), `la fila de pantallas siempre deja ver la que está al aire (${seen.join(", ")})`)
    // As on a computer: the one on air stands where the preview starts.
    const from = "Math.round(document.querySelector('[data-live-strip=on]').getBoundingClientRect().left - document.querySelector('.live-wrap').getBoundingClientRect().left)"
    const starts = []
    for (const name of ["ArrowRight", "ArrowRight", "ArrowRight", "ArrowLeft", "ArrowLeft", "ArrowLeft"]) {
      await page.evaluate(`document.dispatchEvent(new KeyboardEvent('keydown', { key: '${name}', code: '${name}', bubbles: true }))`)
      await sleep(150)
      await page.waitFor(`Math.abs(${from}) <= 1`, 5000).catch(() => {})
      starts.push(await page.evaluate(from))
    }
    check(starts.every(n => Math.abs(n) <= 1), `en el teléfono, la que está al aire queda en la fila justo donde empieza la vista previa (${starts})`)
    for (const [width, height] of [[768, 1024], [1024, 768], [1280, 640], [1280, 800], [1920, 1080]]) {
      await page.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false })
      await sleep(500)
      const foot = await page.evaluate(`(() => {
        const next = document.querySelector('[data-guia=vivo-siguiente]'), back = document.querySelector('[data-live-prev]')
        const box = e => e.getBoundingClientRect(), area = box(next.closest('footer')), text = next.querySelector('span')
        return { next: Math.round(box(next).width), back: Math.round(box(back).width), edge: Math.round(area.right - box(next).right), gap: Math.round(box(next).left - box(back).right), tall: Math.abs(box(next).height - box(back).height) <= 1, fits: text.scrollHeight <= text.clientHeight + 1 && text.scrollWidth <= text.clientWidth + 1, title: Math.abs(box(document.querySelector('[data-on-air-title]')).left - box(document.querySelector('.live-wrap')).left) <= 1 }
      })()`)
      check(Math.abs(foot.next - foot.back) <= 1 && foot.tall && foot.edge === 16 && foot.gap === 12 && foot.fits, `a ${width} px, «Anterior» y «Siguiente» son iguales y llenan la línea (${JSON.stringify(foot)})`)
      const lines = await page.evaluate("[...document.querySelectorAll('[data-live-prev] [title], [data-guia=vivo-siguiente] [title]')].filter(e => e.offsetParent).map(e => Math.round(e.offsetHeight / Number.parseFloat(getComputedStyle(e).lineHeight)))")
      check(lines.length > 0 && lines.every(n => n === 1), `y sus títulos van en una sola línea (${lines})`)
      const size = await page.evaluate(`(() => {
        const column = document.querySelector('[data-air-column]'), box = e => e.getBoundingClientRect(), live = document.querySelector('.live-wrap')
        const width = Math.round(box(live).width), room = Math.round(box(live.parentElement).width)
        const nextShows = box(document.querySelector('[data-guia=vivo-siguiente]')).bottom <= innerHeight
        column.scrollTop = 1e5
        const all = box(document.querySelector('[data-guia=vivo-congregacion]')).bottom <= innerHeight
        column.scrollTop = 0
        return { width, room, nextShows, all, page: document.documentElement.scrollHeight <= innerHeight }
      })()`)
      check(size.width >= Math.min(size.room, 640) && size.all && size.page, `la vista previa no se achica con la altura y lo demás se alcanza desplazando (${JSON.stringify(size)})`)
      const timer = await page.evaluate(`(() => {
        const e = document.querySelector('aside [role=timer]'), was = e.textContent, panel = e.closest('.culto-panel'), before = panel.style.width
        e.textContent = '10:02:03'
        const fits = [null, '260px'].map((w) => {
          panel.style.width = w ?? ''
          const range = document.createRange()
          range.selectNodeContents(e)
          return Math.round(panel.getBoundingClientRect().right - range.getBoundingClientRect().right)
        })
        panel.style.width = before
        e.textContent = was
        return fits
      })()`)
      check(await page.evaluate("(() => { const box = q => document.querySelector(q).getBoundingClientRect(), under = box('[data-guia=vivo-congregacion]'); return under.top >= box('[data-guia=vivo-siguiente]').bottom && under.top >= box('[data-live-prev]').bottom && Math.abs(under.left - box('[data-live-prev]').left) <= 1 })()"), `a ${width} px, «En pantalla» va debajo de las dos tarjetas`)
      check(await page.evaluate("(() => { const a = document.querySelector('[data-guia=vivo-orden]').getBoundingClientRect(), b = document.querySelector('[data-air-column]').getBoundingClientRect(); return a.left >= b.right && a.top < b.bottom && document.documentElement.scrollWidth <= innerWidth })()"), `a ${width} px, el orden del culto va al lado de «Al aire»`)
      const cut = await page.evaluate("[...document.querySelectorAll('[data-prev-card] .tabular-nums, [data-next-count]')].filter(e => e.offsetParent && e.scrollWidth > e.clientWidth).map(e => e.textContent.trim())")
      const names = await page.evaluate("[...document.querySelectorAll('[data-on-air-title] .truncate, [data-prev-card] [title], [data-guia=vivo-siguiente] [title]')].map(e => e.textContent.trim())")
      check(names.length >= 2 && names.every(n => n && n !== n.toUpperCase()), `y los nombres no van en mayúsculas (${names.join(" | ")})`)
      check(!cut.length, `a ${width} px, se lee entero qué pantalla es la anterior y la siguiente (${cut})`)
      check(timer.every(room => room >= 12), `el tiempo transcurrido cabe con horas, también en el panel más estrecho (sobran ${timer} px)`)
      const tag = await page.evaluate(`(() => {
        const box = e => e.getBoundingClientRect(), name = document.querySelector('header h1'), state = name.previousElementSibling, a = box(name), b = box(state)
        return { text: state.textContent.trim(), over: b.bottom <= a.top + 2 && b.left - a.left <= 1 && state.firstElementChild.getBoundingClientRect().left === a.left, tall: Math.round(box(name.closest('header')).height) }
      })()`)
      const edit = await page.evaluate(`(() => {
        const box = e => e.getBoundingClientRect(), button = document.querySelector('header [data-edit-service]'), all = [...button.closest('header').querySelectorAll('a, button')].filter(e => e.offsetParent)
        return { first: Math.round(box(document.querySelector('header h1')).left - box(document.querySelector('[data-air-column]')).left), line: all.every(e => Math.abs(box(e).top - box(button).top) <= 2), last: Math.round(innerWidth - box(all.at(-1)).right) }
      })()`)
      check(edit.first === 0 && edit.line && edit.last >= 0, `el nombre del culto parte del borde de los paneles y «Editar» está a la derecha, en la misma línea (${JSON.stringify(edit)})`)
      check(/EN VIVO/.test(tag.text) && tag.over, `«EN VIVO» va encima del nombre del culto, desde su inicio (${JSON.stringify(tag)})`)
      check(foot.title, "y el nombre de lo que está al aire va encima de la vista previa, desde su inicio")
      const off = "(document.querySelector('[data-live-strip=on]').getBoundingClientRect().left - document.querySelector('.live-wrap').getBoundingClientRect().left)"
      const gaps = []
      for (const name of [null, "ArrowRight", "ArrowRight", "ArrowLeft", "ArrowLeft"]) {
        if (name)
          await page.evaluate(`document.dispatchEvent(new KeyboardEvent('keydown', { key: '${name}', code: '${name}', bubbles: true }))`)
        await page.waitFor(`Math.abs(${off}) <= 1`, 5000).catch(() => {})
        gaps.push(Math.round(await page.evaluate(off)))
        if (gaps.length === 2) {
          const back = await page.evaluate(`(() => {
            const button = document.querySelector('[data-live-prev]'), card = button.querySelector('[data-prev-card]')
            return { off: button.disabled, label: button.ariaLabel, wide: button.offsetWidth, card: !!card?.offsetParent, picture: !!card?.lastElementChild.offsetParent, inside: button.scrollWidth <= button.clientWidth }
          })()`)
          check(back.inside && !back.off && back.card && back.picture && /^Anterior: ./.test(back.label), `y «Anterior» dice a qué vuelve, con su miniatura (${JSON.stringify(back)})`)
        }
      }
      check(gaps.every(gap => Math.abs(gap) <= 1), `a ${width} px, la pantalla al aire queda en la fila justo donde empieza la vista previa (${gaps})`)
      const cards = `(() => {
  const next = document.querySelector('[data-guia=vivo-siguiente]'), back = document.querySelector('[data-live-prev]')
  const box = e => { const r = e.getBoundingClientRect(); return [r.width, r.height].map(Math.round) }
  return { next: box(next), back: box(back), footer: box(next.closest('footer')), text: next.innerText.replace(/\\s+/g, ' '), tile: box(next.querySelector('.moment-tile, .size-10')), picture: box(next.lastElementChild), cut: [...document.querySelectorAll('[data-prev-card] .tabular-nums, [data-next-count]')].filter(e => e.offsetParent && e.scrollWidth > e.clientWidth).map(e => e.textContent.trim()) }
})()`
      const press = name => page.evaluate(`document.dispatchEvent(new KeyboardEvent('keydown', { key: '${name}', code: '${name}', bubbles: true }))`)
      await press("End")
      await page.waitFor("/última diapositiva/i.test(document.querySelector('[data-guia=vivo-siguiente]').innerText)", 5000)
      await sleep(400)
      const last = await page.evaluate(cards)
      await press("ArrowLeft")
      await page.waitFor("!/última diapositiva/i.test(document.querySelector('[data-guia=vivo-siguiente]').innerText)", 5000)
      await sleep(400)
      const before = await page.evaluate(cards)
      await press("Home")
      await sleep(400)
      const first = await page.evaluate(cards)
      const same = ["next", "back", "footer", "tile", "picture"].every(p => [last, first].every(at => at[p].every((n, i) => Math.abs(n - before[p][i]) <= 1)))
      check([first, before, last].every(at => !at.cut.length) && /10 de 10/.test(before.text), `y tampoco se corta con dos cifras ni en los extremos (${[first, before, last].map(at => at.cut)})`)
      check(same, `y las tarjetas no cambian de tamaño en la primera ni en la última pantalla (${JSON.stringify([first, before, last])})`)
    }
    await page.send("Emulation.clearDeviceMetricsOverride")
    await sleep(500)
  }

  // A reading with the editor's passage picker, at the end.
  await openInsert()
  check(await page.evaluate("!!document.querySelector('[data-insert-kind=reading]')"), "«Insertar» ofrece himno, lectura, pantalla y diapositivas")
  await page.evaluate("document.querySelector('[data-insert-kind=reading]').click()")
  await page.waitFor("document.querySelector('[data-insert-editor]')", 5000)
  check(await page.evaluate("document.querySelector('[role=dialog]').innerText.includes('Cómo repartir') && document.querySelector('[role=dialog]').innerText.includes('Versión')"), "la lectura se prepara con las herramientas del editor: cita, versión y cómo repartir")
  await sleep(300)
  await type("sal 23:1-3")
  await sleep(600)
  await enter()
  await sleep(400)
  await enter()
  await page.waitFor("document.querySelectorAll('[data-insert-preview] li').length > 0", 20000)
  check(await page.evaluate("document.querySelector('[data-insert-preview]').innerText.toUpperCase().includes('SALMOS 23')"), "se ve cómo quedará antes de insertarla")
  await shot(page, "insertar-lectura")
  await pickWhere("Al final")
  await insertNow()
  await page.waitFor("JSON.parse(localStorage.getItem('cultos'))[0].items.length === 3", 5000)
  const reading = (await items()).at(-1)
  check(reading.kind === "reading" && /Salmos 23:1-3/.test(reading.reference) && reading.inserted === true, `queda al final del culto: ${reading.kind} «${reading.reference}»`)
  check((await live()).toUpperCase().includes("NOS ALEGRA"), "«Al final»: la pantalla al aire no cambia")

  // A quick suggestion, adjusted first: hymn 12 becomes 15, shown now.
  await openInsert()
  await type("12")
  await page.waitFor("[...document.querySelectorAll('[role=option]')].some(o => o.innerText.includes('Himno'))", 10000)
  await page.evaluate("document.querySelector('[data-insert-adjust]').click()")
  await page.waitFor("document.querySelector('[data-insert-editor] input')", 5000)
  check(await page.evaluate("document.querySelector('[role=dialog]').innerText.includes('Himnario')"), "«Ajustar» abre la sugerencia en el editor (número e himnario)")
  await sleep(300)
  await type("15")
  await enter()
  await page.waitFor("document.querySelectorAll('[data-insert-preview] li').length > 0", 10000)
  await sleep(300)
  await insertNow()
  await page.waitFor("document.querySelector('#v-live')?.innerText.includes('15')", 10000)
  const rows = await page.evaluate(`[...document.querySelectorAll('[data-order-item]')].filter(e => e.offsetParent).map((e) => {
    const box = x => x.getBoundingClientRect(), title = e.querySelector('[data-order-title]'), count = e.querySelector('[data-order-count]'), tile = box(e.querySelector('.moment-tile')), badge = e.querySelector('[data-order-added]')
    return {
      text: title.textContent, count: count.textContent.trim(), top: Math.abs(box(title).top - tile.top) <= 1,
      tall: box(title).height <= 21 && Math.abs(box(count).bottom - tile.bottom) <= 2,
      badge: badge ? box(badge).top >= box(title).bottom - 1 : null,
    }
  })`)
  check(rows.length > 0 && rows.every(r => r.top && r.tall && /^(\d+ diapositivas?|No disponible)$/.test(r.count)), `en el orden, el título y sus diapositivas van en una línea cada uno y miden lo que el icono (${JSON.stringify(rows)})`)
  check(rows.every(r => r.text !== r.text.toUpperCase()), "y ningún título va en mayúsculas")
  check(rows.some(r => r.badge) && rows.every(r => r.badge !== false), "y «Agregado» va debajo del título")
  const hymn = (await items()).find(i => i.kind === "hymn" && i.inserted)
  check(hymn?.songId === 15, `insertado ahora, con el número cambiado: himno ${hymn?.songId}`)

  // A ready-made screen from the menu, after this element.
  await openInsert()
  await page.evaluate("document.querySelector('[data-insert-kind=screen]').click()")
  await page.waitFor("[...document.querySelectorAll('[data-add-tile]')].some(m => m.innerText.includes('Oración'))", 5000)
  await page.evaluate("[...document.querySelectorAll('[data-add-tile]')].find(m => m.innerText.includes('Oración')).click()")
  await page.waitFor("document.querySelector('[data-insert-editor]') && document.querySelector('[role=dialog]').innerText.includes('Diseño')", 5000)
  pass("una pantalla preparada se abre con su diseño, textos y fondo")
  await page.waitFor("document.querySelectorAll('[data-insert-preview] li').length > 0", 10000)
  await pickWhere("Después de este elemento")
  await insertNow()
  await page.waitFor("JSON.parse(localStorage.getItem('cultos'))[0].items.length === 5", 5000)
  const list = await items()
  const at = list.findIndex(i => i.kind === "hymn" && i.inserted)
  check(list[at + 1]?.kind === "screen" && list[at + 1]?.moment === "prayer", "«Después de este elemento»: la oración va justo después")

  // A hymn found by a phrase of its lyric, or a word of its title.
  await openInsert()
  await page.evaluate("document.querySelector('[data-insert-kind=hymn]').click()")
  await page.waitFor("document.querySelector('[data-insert-editor] [data-hymn-search-input] input, [data-insert-editor] input[data-hymn-search-input]')", 5000)
  check(!(await page.evaluate("!!document.querySelector('[data-insert-editor] input[type=number], [data-insert-editor] [role=spinbutton]')")), "el himno se busca con un campo de texto, no con un número")
  await sleep(300)
  await type("abre al sol")
  await page.waitFor("document.querySelector('[data-hymn-hit]')", 10000)
  const byLyric = await page.evaluate("document.querySelector('[data-hymn-hit]').innerText.replace(/\\s+/g, ' ')")
  check(/^\d+ /.test(byLyric) && /Estrofa \d+ · .*abre al sol/i.test(byLyric), `por una frase de la letra, con su estrofa: «${byLyric}»`)
  await page.evaluate("(() => { const i = document.querySelector('[data-hymn-search-input] input') ?? document.querySelector('input[data-hymn-search-input]'); i.select() })()")
  await type("jubilosos")
  await page.waitFor("document.querySelector('[data-hymn-hit]')?.innerText.includes('JUBILOSOS')", 10000)
  pass("por una palabra del título")
  await shot(page, "insertar-himno-buscar")
  await enter()
  await page.waitFor("document.querySelector('[data-hymn-chosen]')?.innerText.includes('JUBILOSOS') && document.querySelectorAll('[data-insert-preview] li').length > 0", 10000)
  pass("Enter lo elige y se ven sus pantallas")
  await page.evaluate("[...document.querySelectorAll('[role=dialog] button')].find(b => b.innerText.trim() === 'Volver').click()")
  await page.waitFor("!document.querySelector('[data-insert-editor]')", 5000)
  await page.evaluate("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))")

  // Back to the quick way.
  await openInsert()
  await page.evaluate("document.querySelector('[data-insert-kind=hymn]').click()")
  await page.waitFor("document.querySelector('[data-insert-editor]')", 5000)
  await page.evaluate("[...document.querySelectorAll('[role=dialog] button')].find(b => b.innerText.trim() === 'Volver').click()")
  await page.waitFor("!document.querySelector('[data-insert-editor]') && document.querySelector('[role=dialog] textarea')", 5000)
  pass("«Volver» regresa a escribir rápido")
}
catch (err) {
  fail(err.stack)
}
finally {
  chrome.kill()
  server.close()
}
