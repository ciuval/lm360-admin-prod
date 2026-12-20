// Private Stanza 360. Explicit mapping keeps a quality's note stable if the UI is reordered.
const pitches = Object.freeze({
  affettuoso: 69, affidabile: 60, altruista: 64, calmo: 55, coerente: 48,
  coraggioso: 79, curioso: 67, determinato: 72, empatico: 76, indipendente: 81,
  ironico: 83, leale: 62, paziente: 50, premuroso: 57, responsabile: 52,
  rispettoso: 59, romantico: 84, sincero: 74, spontaneo: 86, socievole: 71,
});

export function qualityTone(group, value) {
  if (typeof value !== "string" || !Object.hasOwn(pitches, value)) return null;
  if (group === "qualities_offered") return pitches[value];
  if (group === "qualities_sought") return pitches[value] + 128;
  return null;
}

export function melodyNotes(room) {
  const tones = [];
  for (const key of ["qualities_offered", "qualities_sought"]) {
    const values = room?.[key];
    if (!Array.isArray(values) || values.length !== 5 || new Set(values).size !== 5) return [];
    for (const value of values) {
      const tone = qualityTone(key, value);
      if (tone === null) return [];
      tones.push(tone);
    }
  }
  return tones;
}

// A soft struck string followed by a glassier reply. Fixed timing, no external samples.
const rate = 32000;
const starts = [0, 0.32, 0.64, 1.04, 1.36, 2.08, 2.4, 2.72, 3.12, 3.44];
const allowed = new Set(Object.values(pitches));

export function renderMelody(notes) {
  if (!Array.isArray(notes) || ![1, 10].includes(notes.length)) throw new TypeError("NOTES");
  const song = notes.length === 10;
  const pcm = new Float32Array(song ? 144000 : 22400);
  for (let j = 0; j < notes.length; j++) {
    const code = notes[j];
    const reply = code >= 128;
    const midi = code - (reply ? 128 : 0);
    if (!Number.isInteger(code) || !allowed.has(midi) || (song && reply !== (j >= 5))) {
      throw new TypeError("TONE");
    }
    const offset = Math.round(starts[j] * rate);
    const length = song && j % 5 === 4 ? 33600 : 22400;
    const step = 2 * Math.PI * 440 * Math.pow(2, (midi - 69) / 12) / rate;
    const level = (midi < 60 ? 0.228 : 0.185) * (song && j % 5 === 1 ? 0.82 : 1);
    for (let i = 0; i < length; i++) {
      const t = i / rate;
      const x = step * i;
      const envelope = Math.min(1, t / 0.009, (length - 1 - i) / 1800) *
        Math.exp(-t * (length > 22400 ? 3.7 : 5.3));
      const body = Math.sin(x) + 0.16 * Math.sin(x * 1.003);
      const color = reply
        ? 0.37 * Math.sin(2.003 * x) + 0.16 * Math.sin(4.005 * x)
        : 0.24 * Math.sin(2 * x) + 0.09 * Math.sin(3.003 * x);
      pcm[offset + i] += level * envelope * (body + Math.exp(-6 * t) * color);
    }
  }
  return pcm;
}

// Gain is private to this room. No device, account or browser preferences are written.
export const DEFAULT_MELODY_VOLUME = 140;
export const MAX_MELODY_VOLUME = 150;

export function createMelodyPlayer(report, audio = globalThis) {
  let enabled = false;
  let disposed = false;
  let context = null;
  let source = null;
  let output = null;
  let volume = DEFAULT_MELODY_VOLUME;
  let revision = 0;
  let deadline = null;
  let phase = "off";

  function publish(value) {
    if (disposed || value === phase) return;
    phase = value;
    try { report(value); } catch { /* Audio cannot block edits. */ }
  }

  function cancel() {
    revision++;
    clearTimeout(deadline);
    deadline = null;
    const old = source;
    source = null;
    if (old) {
      old.onended = null;
      try { old.stop(); } catch { /* Already ended. */ }
      try { old.disconnect(); } catch { /* Already detached. */ }
    }
  }

  function close() {
    cancel();
    try { output?.disconnect(); } catch { /* Already detached. */ }
    output = null;
    const old = context;
    context = null;
    try { Promise.resolve(old?.close()).catch(() => {}); } catch { /* Best effort. */ }
  }

  function fail() {
    close();
    enabled = false;
    publish("unavailable");
    return false;
  }

  function enable(value) {
    if (disposed) return;
    enabled = value === true;
    if (!enabled) close();
    publish(enabled ? "ready" : "off");
    return volume;
  }

  function setVolume(value) {
    if (disposed || !Number.isFinite(value)) return;
    const next = Math.max(0, Math.min(MAX_MELODY_VOLUME, Math.round(value)));
    if (next === 0) {
      // Silence immediately. Only an explicit switch action can restore playback.
      enable(false);
      return 0;
    }
    volume = next;
    if (output && context) {
      try {
        const gain = output.gain;
        const now = context.currentTime;
        if (typeof gain.cancelAndHoldAtTime === "function") {
          gain.cancelAndHoldAtTime(now);
        } else {
          const prior = gain.value;
          gain.cancelScheduledValues(now);
          gain.setValueAtTime(prior, now);
        }
        gain.linearRampToValueAtTime(volume / 100, now + 0.02);
      } catch {
        fail();
      }
    }
    return volume;
  }

  function stop() {
    if (!enabled || disposed) return;
    cancel();
    publish("ready");
  }

  async function play(notes) {
    if (disposed || !enabled || !notes.length) return false;
    cancel();
    const token = revision;
    const song = notes.length === 10;
    try {
      const Audio = audio.AudioContext || audio.webkitAudioContext;
      if (!context || context.state === "closed") {
        output = null;
        context = new Audio();
      }
      const ac = context;
      publish(song ? "playing" : "ready");
      if (ac.state !== "running") {
        deadline = setTimeout(() => { if (revision === token) fail(); }, 1800);
        await ac.resume();
        if (revision !== token) return false;
        clearTimeout(deadline);
        deadline = null;
        if (ac.state !== "running") return fail();
      }
      if (!output) {
        output = ac.createGain();
        output.gain.setValueAtTime(volume / 100, ac.currentTime);
        output.connect(ac.destination);
      }
      const samples = renderMelody(notes);
      const buffer = ac.createBuffer(1, samples.length, rate);
      buffer.getChannelData(0).set(samples);
      const voice = ac.createBufferSource();
      source = voice;
      voice.buffer = buffer;
      voice.connect(output);
      voice.onended = () => {
        if (revision !== token || voice !== source) return;
        source = null;
        try { voice.disconnect(); } catch { /* Already detached. */ }
        publish("ready");
      };
      voice.start();
      return true;
    } catch {
      return revision === token ? fail() : false;
    }
  }

  return {
    enable, stop, setVolume,
    selection(group, value, added) {
      const tone = qualityTone(group, value);
      if (tone === null || !added) { stop(); return; }
      return play([tone]);
    },
    listen(room) { return play(melodyNotes(room)); },
    dispose() {
      disposed = true;
      enabled = false;
      close();
    },
  };
}
