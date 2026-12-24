/**
 * Speech to text in the browser (SpeechRecognition). The browser sends the voice to its own maker's service
 * (Google in Chrome, Apple in Safari) and gets text back; the voice itself never reaches this site's server.
 */
interface Heard { results: ArrayLike<ArrayLike<{ transcript: string }>> }
interface Recognizer {
  lang: string; continuous: boolean; interimResults: boolean;
  onresult: ((e: Heard) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  onspeechstart: (() => void) | null;
  onspeechend: (() => void) | null;
  start(): void; stop(): void; abort(): void;
}
type Maker = new () => Recognizer;
const maker = (): Maker | undefined => {
  if (typeof window === 'undefined') return undefined;
  const w = window as unknown as { SpeechRecognition?: Maker; webkitSpeechRecognition?: Maker };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
};
export const canListen = () => !!maker();

const ERRORS: Record<string, string> = {
  'not-allowed': 'אין אישור להשתמש במיקרופון. מאשרים אותו בהגדרות האתר בדפדפן, ומנסים שוב.',
  'service-not-allowed': 'הדפדפן הזה לא מאפשר הקלטה לטקסט. אפשר להכתיב עם המיקרופון שבמקלדת.',
  'audio-capture': 'לא נמצא מיקרופון במכשיר הזה.',
  'language-not-supported': 'הדפדפן הזה לא מזהה דיבור בעברית. אפשר להכתיב עם המיקרופון שבמקלדת.',
  network: 'אין חיבור לשירות שהופך דיבור לטקסט. בדקו את האינטרנט ונסו שוב.',
};

export const joinText = (a: string, b: string) => [a.trim(), b.trim()].filter(Boolean).join(' ');

export interface Listening {
  /** how loud it is now, 0 to 1, for the moving lines */
  level(): number;
  /** stops, and gives the text to `end` */
  stop(): void;
  /** stops and throws everything away */
  cancel(): void;
}

/** Starts listening. `text`: what was heard so far; `end`: once, with all of it, and an error to show (or null). */
export function listen(on: { text: (t: string) => void; end: (t: string, err: string | null) => void }): Listening | null {
  const Made = maker();
  if (!Made) return null;
  const rec = new Made();
  // Android's Chrome repeats itself in the continuous mode: there each sentence is a session of its own
  const android = /Android/.test(navigator.userAgent);
  rec.lang = 'he-IL';
  rec.continuous = !android;
  rec.interimResults = true;
  let done = '', part = '', want = true, over = false, err: string | null = null;
  let began = Date.now(), quick = 0, talking = false, heardAt = 0;
  let wait: ReturnType<typeof setTimeout> | undefined;

  // the real loudness on a computer; a phone gives the microphone to one user at a time, so there the lines follow
  // what the recognizer reports (someone is speaking, words arrived)
  let stream: MediaStream | null = null, ctx: AudioContext | null = null, meter: AnalyserNode | null = null;
  const buf = new Uint8Array(512);
  const phone = navigator.maxTouchPoints > 0 && matchMedia('(pointer:coarse)').matches;
  if (!phone) navigator.mediaDevices?.getUserMedia({ audio: true }).then((m) => {
    if (over) { m.getTracks().forEach((t) => t.stop()); return; }
    stream = m;
    ctx = new AudioContext();
    meter = ctx.createAnalyser();
    meter.fftSize = 512;
    ctx.createMediaStreamSource(m).connect(meter);
  }).catch(() => { /* the lines follow the words instead */ });

  const finish = (give: boolean) => {
    if (over) return;
    over = true;
    clearTimeout(wait);
    stream?.getTracks().forEach((t) => t.stop());
    void ctx?.close().catch(() => {});
    if (give) on.end(joinText(done, part), err);
  };
  rec.onresult = (e) => {
    if (over) return;
    heardAt = Date.now();
    part = Array.from(e.results).map((r) => r[0].transcript.trim()).filter(Boolean).join(' ');
    on.text(joinText(done, part));
  };
  rec.onspeechstart = () => { talking = true; };
  rec.onspeechend = () => { talking = false; };
  rec.onerror = (e) => {
    if (e.error === 'no-speech' || e.error === 'aborted') return;
    err = ERRORS[e.error] ?? 'ההקלטה נעצרה. נסו שוב.';
    want = false;
  };
  // the browser stops by itself after a silence: go on until the person stops
  rec.onend = () => {
    if (over) return;
    done = joinText(done, part);
    part = '';
    talking = false;
    if (!want) { finish(true); return; }
    quick = Date.now() - began < 500 ? quick + 1 : 0;
    if (quick > 3) { err = 'ההקלטה נעצרה. נסו שוב.'; finish(true); return; }
    began = Date.now();
    try { rec.start(); } catch { finish(true); }
  };
  try { rec.start(); } catch { err = 'ההקלטה לא התחילה. נסו שוב.'; want = false; setTimeout(() => finish(true)); }

  return {
    level() {
      if (meter) {
        meter.getByteTimeDomainData(buf);
        let sum = 0;
        for (const v of buf) sum += ((v - 128) / 128) ** 2;
        return Math.min(1, Math.sqrt(sum / buf.length) * 5);
      }
      return talking || Date.now() - heardAt < 500 ? 0.25 + Math.random() * 0.7 : 0.04;
    },
    stop() {
      if (over || !want) return;
      want = false;
      wait = setTimeout(() => { finish(true); rec.abort(); }, 2500);
      try { rec.stop(); } catch { finish(true); }
    },
    cancel() { finish(false); try { rec.abort(); } catch { /* it had not started */ } },
  };
}
