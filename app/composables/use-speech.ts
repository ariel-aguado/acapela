// Speech to text in Spanish, on this computer: Chrome's own recognizer
// with `processLocally`, so the audio never leaves the machine and no
// connection is needed once its Spanish pack is here (Chrome downloads it
// the first time). Never the remote recognizer: if the local one is not
// available, it says so instead.

type SpeechResult = { isFinal: boolean; 0: { transcript: string } };
type SpeechResultEvent = Event & { resultIndex: number; results: ArrayLike<SpeechResult> };
type Recognizer = EventTarget & {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  processLocally: boolean;
  start: (track?: MediaStreamTrack) => void;
  abort: () => void;
};
type RecognizerOptions = { langs: string[]; processLocally: true };
type RecognizerClass = {
  new(): Recognizer;
  available?: (options: RecognizerOptions) => Promise<"available" | "downloadable" | "downloading" | "unavailable">;
  install?: (options: RecognizerOptions) => Promise<boolean>;
};

export type SpeechStatus = "off" | "starting" | "downloading" | "on" | "error";

function recognizerClass(): RecognizerClass | undefined {
  if (!import.meta.client)
    return undefined;
  const w = window as unknown as { SpeechRecognition?: RecognizerClass; webkitSpeechRecognition?: RecognizerClass };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
}

const NO_LOCAL = "Este navegador no puede reconocer el español en la propia computadora. Usa Chrome actualizado.";
/** Ends without a word in between, one after another: something is wrong. */
const MAX_FAILURES = 5;

export function useSpeech(o: {
  /** The microphone or line input to hear; empty: the computer's own. */
  deviceId: () => string;
  /** What is being said, as it grows; `segment` changes with each phrase. */
  onText: (text: string, segment: number, final: boolean) => void;
}) {
  const platform = usePlatform();
  const status = ref<SpeechStatus>("off");
  const error = ref("");
  const devices = ref<{ id: string; label: string }[]>([]);
  /** Only computers: a phone's recognizer depends on its maker. */
  const supported = !platform.native && !platform.android && !platform.ios && !!recognizerClass()?.available;

  let recognizer: Recognizer | null = null;
  let stream: MediaStream | null = null;
  let segment = 0;
  let failures = 0;
  /** Each start; a newer one, or stopping, leaves the older without effect. */
  let run = 0;

  function release() {
    recognizer?.abort();
    recognizer = null;
    stream?.getTracks().forEach(t => t.stop());
    stream = null;
  }
  function stop() {
    run++;
    release();
    status.value = "off";
    error.value = "";
  }
  function failed(message: string) {
    run++;
    release();
    status.value = "error";
    error.value = message;
  }

  /**
   * «es-US» first, also in Spain: it is the Spanish pack Chrome (159)
   * downloads, and it serves «es-ES» too; asking to install «es-ES» on a
   * computer without it did not finish.
   */
  async function language(Class: RecognizerClass): Promise<{ lang: string; ready: boolean } | null> {
    for (const lang of ["es-US", "es-ES"]) {
      const state = await Class.available!({
        langs: [lang],
        processLocally: true,
      }).catch(() => "unavailable");
      if (state !== "unavailable")
        return { lang, ready: state === "available" };
    }
    return null;
  }

  async function openInput(): Promise<MediaStream> {
    // As it sounds: the clean-up for calls takes a preacher at a distance,
    // or a line from the sound desk, for noise.
    const audio = {
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: true,
    };
    const id = o.deviceId();
    try {
      return await navigator.mediaDevices.getUserMedia({
        audio: id
          ? {
              ...audio,
              deviceId: { exact: id },
            }
          : audio,
      });
    }
    catch (err) {
      // The input chosen before is not connected today.
      if (id && (err as DOMException).name !== "NotAllowedError")
        return navigator.mediaDevices.getUserMedia({ audio });
      throw err;
    }
  }

  async function listDevices() {
    const all = await navigator.mediaDevices.enumerateDevices().catch(() => []);
    devices.value = all.filter(d => d.kind === "audioinput" && d.deviceId && d.deviceId !== "default" && d.deviceId !== "communications").map(d => ({
      id: d.deviceId,
      label: d.label || "Micrófono",
    }));
  }

  async function start() {
    const Class = recognizerClass();
    const mine = ++run;
    release();
    failures = 0;
    error.value = "";
    status.value = "starting";
    if (!Class?.available || !Class.install)
      return failed(NO_LOCAL);
    try {
      // The microphone first: without it, Chrome does not say which
      // languages it has.
      const opened = await openInput();
      if (mine !== run)
        return opened.getTracks().forEach(t => t.stop());
      stream = opened;
    }
    catch (err) {
      if (mine === run) {
        failed((err as DOMException).name === "NotAllowedError"
          ? "Permite el micrófono para este sitio, en el candado de la barra de direcciones, y vuelve a intentarlo."
          : "No se encontró un micrófono ni una entrada de sonido.");
      }
      return;
    }
    listDevices();
    const track = stream.getAudioTracks()[0]!;
    track.addEventListener("ended", () => {
      if (mine === run)
        failed("Se desconectó el micrófono.");
    });
    const spanish = await language(Class);
    if (mine !== run)
      return;
    if (!spanish)
      return failed(NO_LOCAL);
    if (!spanish.ready) {
      status.value = "downloading";
      const installed = await Class.install({
        langs: [spanish.lang],
        processLocally: true,
      }).catch(() => false);
      if (mine !== run)
        return;
      if (!installed)
        return failed("No se pudo descargar el reconocimiento de voz. Revisa la conexión y vuelve a intentarlo.");
    }
    listen(Class, spanish.lang, track, mine);
  }

  function listen(Class: RecognizerClass, lang: string, track: MediaStreamTrack, mine: number) {
    const r = new Class();
    recognizer = r;
    r.lang = lang;
    r.processLocally = true;
    r.continuous = true;
    r.interimResults = true;
    r.addEventListener("start", () => {
      if (mine === run)
        status.value = "on";
    });
    r.addEventListener("result", (event) => {
      if (mine !== run)
        return;
      failures = 0;
      const { resultIndex, results } = event as SpeechResultEvent;
      for (let i = resultIndex; i < results.length; i++) {
        const result = results[i]!;
        o.onText(result[0].transcript.trim(), segment, result.isFinal);
        if (result.isFinal)
          segment++;
      }
    });
    r.addEventListener("error", (event) => {
      const code = (event as Event & { error: string }).error;
      if (mine !== run)
        return;
      if (code === "language-not-supported" || code === "service-not-allowed" || code === "not-allowed")
        failed(NO_LOCAL);
      // Silence is normal (a prayer, a hymn): it ends and starts again.
      else if (code !== "no-speech" && code !== "aborted")
        failures++;
    });
    r.addEventListener("end", () => {
      if (mine !== run)
        return;
      segment++;
      if (failures >= MAX_FAILURES)
        return failed("El reconocimiento de voz se detuvo. Vuelve a intentarlo.");
      setTimeout(begin, failures
        ? 1000
        : 100);
    });
    function begin() {
      if (mine !== run)
        return;
      try {
        r.start(track);
      }
      catch {
        failed(NO_LOCAL);
      }
    }
    begin();
  }

  onScopeDispose(stop);

  return {
    supported,
    status: readonly(status),
    error: readonly(error),
    devices: readonly(devices),
    start,
    stop,
  };
}
