/** The recognizer's stand-in: `__say(text)` as it grows, `__say(text, true)` once said. */
export const FAKE_RECOGNIZER = `
  class FakeRecognition extends EventTarget {
    static available() { return Promise.resolve("available") }
    static install() { return Promise.resolve(true) }
    start() { window.__recognizer = this; this.results = []; setTimeout(() => this.dispatchEvent(new Event("start")), 20) }
    abort() {}
  }
  window.SpeechRecognition = window.webkitSpeechRecognition = FakeRecognition
  navigator.mediaDevices.getUserMedia = async () => new AudioContext().createMediaStreamDestination().stream
  window.__say = (transcript, isFinal = false) => {
    const r = window.__recognizer
    const open = r.results.length && !r.results.at(-1).isFinal
    r.results = [...(open ? r.results.slice(0, -1) : r.results), { isFinal, 0: { transcript } }]
    r.dispatchEvent(Object.assign(new Event("result"), { resultIndex: r.results.length - 1, results: r.results }))
  }
`
