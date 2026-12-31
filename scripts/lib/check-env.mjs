// What the check scripts share about the machine they run on.
import { spawn } from "node:child_process"
import { existsSync } from "node:fs"
import process from "node:process"

/** Chrome on this machine; CHROME=<path> picks another one. */
export const CHROME = process.env.CHROME
  ?? ["/usr/bin/google-chrome", "/usr/bin/google-chrome-stable", "/usr/bin/chromium"].find(p => existsSync(p))
  ?? "google-chrome"

/** Today as YYYY-MM-DD, local. Test services use it because the app deletes shared programs 14 days after their date. */
export function today() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
}

/**
 * Chrome without the extensions this machine adds to every new profile: one
 * that opens its own tab hides the page under test, and a hidden page runs no
 * animations (dialogs never finish closing).
 */
export const CHROME_FLAGS = ["--disable-extensions", "--no-first-run", "--no-default-browser-check"]

/**
 * Headless Chrome for a check, closed with it however it ends: one left
 * behind keeps its port, and the next run would talk to it.
 */
export function openChrome(args) {
  const chrome = spawn(CHROME, ["--headless=new", ...CHROME_FLAGS, ...args], { stdio: "ignore" })
  process.on("exit", () => chrome.kill())
  for (const signal of ["SIGINT", "SIGTERM"])
    process.once(signal, () => process.exit(1))
  return chrome
}

/** The list of messages, where it is: «Insertar» → «Mensaje» → «Editar o eliminar». */
export async function openMessages(page) {
  const tile = "[...document.querySelectorAll('[data-add-tile]')].find(t => t.innerText.trim() === 'Editar o eliminar')"
  await page.evaluate("document.querySelector('[data-guia=vivo-insertar]').click()")
  await page.waitFor("document.querySelector('[data-insert-kind=message]')", 5000)
  await page.evaluate("document.querySelector('[data-insert-kind=message]').click()")
  await page.waitFor(`!!${tile}`, 5000)
  await page.evaluate(`${tile}.click()`)
  await page.waitFor("document.querySelector('[data-messages-list]')", 5000)
}

/** Picks an entry of the live console's «Opciones» menu, by its selector. */
export async function pickOption(page, selector) {
  await page.waitFor("document.querySelector('[data-options-button]')", 20000)
  await page.evaluate("document.querySelector('[data-options-button]').click()")
  await page.waitFor(`document.querySelector('[role=menuitem]${selector}')`, 5000)
  await page.evaluate(`document.querySelector('[role=menuitem]${selector}').click()`)
}
