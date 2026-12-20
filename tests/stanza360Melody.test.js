import test from "node:test";
import assert from "node:assert/strict";
import { QUALITY_OPTIONS, IMPERFECTION_OPTIONS, normalizeRoom } from "../src/lib/stanza360.js";
import {
  createMelodyPlayer, melodyNotes, qualityTone, renderMelody,
  DEFAULT_MELODY_VOLUME, MAX_MELODY_VOLUME,
} from "../src/lib/stanza360Melody.js";

const a = "qualities_offered";
const b = "qualities_sought";
const room = {
  [a]: ["sincero", "leale", "empatico", "calmo", "curioso"],
  [b]: ["affettuoso", "determinato", "coraggioso", "affidabile", "altruista"],
};
const sequence = [74, 62, 76, 55, 67, 197, 200, 207, 188, 192];
const rotate = key => ({ ...room, [key]: [...room[key].slice(1), room[key][0]] });

test("all 40 quality buttons have distinct stable tones", () => {
  const tones = [a, b].flatMap(group => QUALITY_OPTIONS.map(x => qualityTone(group, x)));
  assert.equal(new Set(tones).size, 40);
  assert.ok(tones.every(Number.isInteger));
  assert.deepEqual(melodyNotes(room), sequence);
});
test("reject unknown keys and values", () => {
  for (const x of [undefined, null, [], {}, "unknown", "__proto__", "constructor", "toString"]) {
    assert.equal(qualityTone(a, x), null);
    assert.equal(qualityTone(x, "sincero"), null);
  }
});
test("no tone for imperfections", () => {
  for (const value of IMPERFECTION_OPTIONS) {
    assert.equal(qualityTone("imperfections", value), null);
    assert.equal(qualityTone("imperfections_accepted", value), null);
  }
});
test("no incomplete, repeated, oversize or unknown phrase", () => {
  for (const key of [a, b]) {
    for (const values of [[], new Array(5), "abcde", undefined, room[key].slice(0, 4),
      [...room[key], "extra"], [...room[key].slice(0, 4), room[key][0]],
      ["unknown", ...room[key].slice(1)]]) {
      assert.deepEqual(melodyNotes({ ...room, [key]: values }), []);
    }
  }
});
test("one quality may appear in both parts with a different voice", () => {
  const same = melodyNotes({ ...room, [b]: room[a] });
  assert.deepEqual(same.slice(5), same.slice(0, 5).map(code => code + 128));
});
test("database normalization retains the two orders", () => {
  assert.deepEqual(melodyNotes(normalizeRoom(JSON.parse(JSON.stringify(room)))), sequence);
});
test("offered order changes only the first phrase", () => {
  const changed = melodyNotes(rotate(a));
  assert.deepEqual(changed.slice(0, 5), [62, 76, 55, 67, 74]);
  assert.deepEqual(changed.slice(5), sequence.slice(5));
});
test("sought order changes only the second phrase", () => {
  const changed = melodyNotes(rotate(b));
  assert.deepEqual(changed.slice(5), [200, 207, 188, 192, 197]);
  assert.deepEqual(changed.slice(0, 5), sequence.slice(0, 5));
});
test("no profile or imperfection field influences the tune", () => {
  const more = { ...room, extra: true, imperfections: ["timido"], imperfections_accepted: ["geloso"] };
  assert.deepEqual(melodyNotes(more), sequence);
  assert.equal(melodyNotes(null).length, 0);
});
test("all 40 taps produce distinct audible finite PCM without clipping", () => {
  const slopes = new Set();
  for (const key of [a, b]) for (const value of QUALITY_OPTIONS) {
    const data = renderMelody([qualityTone(key, value)]);
    assert.equal(data.length, 22400);
    assert.ok(data.every(x => Number.isFinite(x) && Math.abs(x) < 0.6));
    assert.ok(data.some(x => Math.abs(x) > 0.1));
    assert.ok(data[0] === 0 && data.at(-1) === 0);
    slopes.add(data[153]);
  }
  assert.equal(slopes.size, 40);
});
test("render is reproducible with 10 audible notes and silence at each endpoint", () => {
  const wave = renderMelody(sequence);
  assert.deepEqual(wave, renderMelody(melodyNotes(normalizeRoom(room))));
  assert.equal(wave.length, 144000);
  assert.ok(wave[0] === 0 && wave.at(-1) === 0);
  assert.ok(wave.every(x => Math.abs(x) < 0.75));
  for (const t of [0, 0.32, 0.64, 1.04, 1.36, 2.08, 2.4, 2.72, 3.12, 3.44]) {
    const i = Math.round(t * 32000);
    assert.ok(wave.subarray(i, i + 4000).some(x => Math.abs(x) > 0.08));
  }
});
test("reordering either group changes the sound without mutating input", () => {
  const frozen = structuredClone(room);
  const wave = renderMelody(melodyNotes(room));
  for (const key of [a, b]) assert.notDeepEqual(wave, renderMelody(melodyNotes(rotate(key))));
  assert.deepEqual(room, frozen);
});
test("invalid sequences cannot allocate a long voice", () => {
  for (const values of [null, [], [1], ["60"], [-68], sequence.slice(1), [...sequence, 1],
    [...sequence].reverse(), new Array(10)]) assert.throws(() => renderMelody(values), TypeError);
});

function fixture(options = {}) {
  const events = [], sources = [], contexts = [];
  class Context {
    constructor() {
      contexts.push(this);
      this.currentTime = 3;
      this.destination = {};
      this.gains = [];
      this.state = options.resume ? "suspended" : "running";
    }
    async resume() { await options.resume(); this.state = "running"; }
    createBuffer(channels, size, rate) {
      assert.equal(channels, 1);
      assert.equal(rate, 32000);
      return { size, getChannelData: () => new Float32Array(size) };
    }
    createGain() {
      if (options.gainError) throw Error();
      const calls = [];
      const gain = {
        calls, value: 1,
        setValueAtTime(v,t) { this.value = v; calls.push(["set",v,t]); },
        cancelAndHoldAtTime(t) { calls.push(["hold",t]); },
        cancelScheduledValues(t) { calls.push(["cancel",t]); },
        linearRampToValueAtTime(v,t) {
          if (options.rampError) throw Error();
          this.value = v;
          calls.push(["ramp",v,t]);
        },
      };
      if (options.legacy) delete gain.cancelAndHoldAtTime;
      const node = {
        gain, connect(to) { node.to = to; },
        disconnect() { node.disconnected = true; },
      };
      this.gains.push(node);
      return node;
    }
    createBufferSource() {
      const node = {
        connect(to) { node.to = to; }, disconnect() { node.disconnected = true; },
        start() { if (options.broken) throw Error(); node.started = true; },
        stop() { node.stopped = true; },
      };
      sources.push(node);
      return node;
    }
    async close() { this.closed = true; }
  }
  const player = createMelodyPlayer(x => events.push(x), { AudioContext: Context });
  return { player, sources, contexts, events };
}

test("initial silence, no context on load or enable", async () => {
  const f = fixture();
  await f.player.listen(room);
  await f.player.selection(a, "sincero", true);
  f.player.enable(true);
  assert.equal(f.contexts.length, 0);
  assert.deepEqual(f.events, ["ready"]);
});
test("no note on removal, unknown input, imperfection or incomplete playback", async () => {
  const f = fixture();
  f.player.enable(true);
  await f.player.selection(a, "sincero", false);
  await f.player.selection(b, "xyz", true);
  await f.player.selection("imperfections", "timido", true);
  await f.player.listen({ ...room, [b]: room[b].slice(1) });
  assert.equal(f.contexts.length, 0);
});
test("rapid taps interrupt instead of stacking", async () => {
  const f = fixture();
  f.player.enable(true);
  for (const key of [a, b]) for (const v of room[key]) await f.player.selection(key, v, true);
  assert.equal(f.contexts.length, 1);
  assert.equal(f.sources.length, 10);
  assert.ok(f.sources.slice(0, 9).every(x => x.stopped && x.disconnected && x.buffer.size === 22400));
  f.player.dispose();
});
test("playback ends without a second start", async () => {
  const f = fixture();
  f.player.enable(true);
  assert.equal(await f.player.listen(room), true);
  assert.equal(f.sources[0].buffer.size, 144000);
  f.sources[0].onended();
  assert.deepEqual(f.events, ["ready", "playing", "ready"]);
  assert.equal(f.sources.length, 1);
});
test("manual stop is immediate and reusable", async () => {
  const f = fixture();
  f.player.enable(true);
  await f.player.listen(room);
  f.player.stop();
  assert.ok(f.sources[0].stopped && f.sources[0].disconnected);
  assert.equal(await f.player.listen(room), true);
  assert.equal(f.sources.length, 2);
  f.player.dispose();
});
test("a stale ended event cannot stop the next melody", async () => {
  const f = fixture();
  f.player.enable(true);
  await f.player.listen(room);
  const stale = f.sources[0].onended;
  await f.player.listen(room);
  stale();
  assert.equal(f.events.at(-1), "playing");
  assert.ok(!f.sources[1].stopped);
  f.player.dispose();
});
test("mute closes the context and silences later edits", async () => {
  const f = fixture();
  f.player.enable(true);
  await f.player.listen(room);
  f.player.enable(false);
  await f.player.selection(b, "affettuoso", true);
  assert.equal(f.sources.length, 1);
  assert.ok(f.contexts[0].closed && f.sources[0].stopped);
  assert.equal(f.events.at(-1), "off");
});
test("dispose resists replay after logout", async () => {
  const f = fixture();
  f.player.enable(true);
  await f.player.listen(room);
  f.player.dispose();
  f.player.enable(true);
  assert.equal(await f.player.listen(room), false);
  assert.equal(f.contexts.length, 1);
  assert.ok(f.contexts[0].closed && f.sources[0].stopped);
});
for (const cancel of ["stop", "mute", "dispose"]) {
  test("pending audio resume cannot survive " + cancel, async () => {
    let finish;
    const f = fixture({ resume: () => new Promise(resolve => { finish = resolve; }) });
    f.player.enable(true);
    const pending = f.player.listen(room);
    if (cancel === "mute") f.player.enable(false);
    else f.player[cancel]();
    finish();
    assert.equal(await pending, false);
    assert.equal(f.sources.length, 0);
  });
}
test("a late resume cannot override a newer tap", async () => {
  const resolvers = [];
  const f = fixture({ resume: () => new Promise(resolve => resolvers.push(resolve)) });
  f.player.enable(true);
  const first = f.player.selection(a, "sincero", true);
  const second = f.player.selection(a, "calmo", true);
  resolvers[1]();
  assert.equal(await second, true);
  resolvers[0]();
  assert.equal(await first, false);
  assert.equal(f.sources.length, 1);
  f.player.dispose();
});
test("unsupported audio, denied resume and device errors are contained", async () => {
  const players = [createMelodyPlayer(() => {}, {}), fixture({ broken: true }).player,
    fixture({ resume: () => Promise.reject(Error()) }).player];
  for (const player of players) {
    player.enable(true);
    assert.equal(await player.listen(room), false);
    player.dispose();
  }
});
test("a failed sound leaves the unsaved trial selections intact", async () => {
  const { emptyRoom, changeChoice } = await import("../src/features/musicTrial/trial.js");
  const f = fixture({ broken: true });
  let input = emptyRoom();
  for (const group of [a, b]) for (const id of room[group]) input = changeChoice(input, group, id);
  f.player.enable(true);
  assert.equal(await f.player.selection(a, "sincero", true), false);
  assert.deepEqual(melodyNotes(input), sequence);
  assert.deepEqual(input, room);
  f.player.dispose();
});

test("default 140 percent and 150 percent ceiling", () => {
  assert.equal(DEFAULT_MELODY_VOLUME, 140);
  assert.equal(MAX_MELODY_VOLUME, 150);
  const f = fixture();
  assert.equal(f.player.enable(true), 140);
  assert.equal(f.contexts.length, 0);
});

test("notes and full tune use the same gain without a parallel dry output", async () => {
  const f = fixture();
  f.player.enable(true);
  await f.player.selection(a, "sincero", true);
  await f.player.listen(room);
  const ac = f.contexts[0];
  assert.equal(ac.gains.length, 1);
  assert.equal(ac.gains[0].to, ac.destination);
  assert.deepEqual(ac.gains[0].gain.calls, [["set", 1.4, 3]]);
  assert.ok(f.sources.every(s => s.to === ac.gains[0]));
  f.player.dispose();
});

test("silent adjustment is remembered without creating an audio context", async () => {
  const f = fixture();
  assert.equal(f.player.setVolume(85), 85);
  assert.equal(await f.player.listen(room), false);
  assert.equal(f.contexts.length, 0);
  assert.equal(f.player.enable(true), 85);
  await f.player.listen(room);
  assert.equal(f.contexts[0].gains[0].gain.value, 0.85);
  f.player.dispose();
});

test("live gain ramps within 20 ms and keeps the playing source", async () => {
  const f = fixture();
  f.player.enable(true);
  await f.player.listen(room);
  const voice = f.sources[0];
  const gain = f.contexts[0].gains[0].gain;
  for (const v of [100, 145, 150, 5, 65, 140]) {
    assert.equal(f.player.setVolume(v), v);
    assert.deepEqual(gain.calls.slice(-2), [["hold", 3], ["ramp", v / 100, 3.02]]);
  }
  assert.equal(f.sources.length, 1);
  assert.ok(!voice.stopped);
  assert.equal(f.events.at(-1), "playing");
  f.player.dispose();
});

test("live gain fallback preserves the current level", async () => {
  const f = fixture({ legacy: true });
  f.player.enable(true);
  await f.player.listen(room);
  f.player.setVolume(100);
  assert.deepEqual(f.contexts[0].gains[0].gain.calls.slice(-3),
    [["cancel", 3], ["set", 1.4, 3], ["ramp", 1, 3.02]]);
  f.player.dispose();
});

test("out of range input cannot exceed the ceiling and invalid input is ignored", async () => {
  const f = fixture();
  assert.equal(f.player.setVolume(300), 150);
  for (const v of [undefined, null, NaN, Infinity, -Infinity, "140", {}]) {
    assert.equal(f.player.setVolume(v), undefined);
  }
  assert.equal(f.player.enable(true), 150);
  await f.player.listen(room);
  assert.equal(f.contexts[0].gains[0].gain.value, 1.5);
  assert.equal(f.player.setVolume(-1), 0);
  assert.equal(f.events.at(-1), "off");
  f.player.dispose();
});

test("zero closes the audio path and restores the last positive level only on enable", async () => {
  const f = fixture();
  f.player.enable(true);
  await f.player.listen(room);
  f.player.setVolume(115);
  assert.equal(f.player.setVolume(0), 0);
  assert.equal(f.events.at(-1), "off");
  assert.ok(f.sources[0].stopped && f.contexts[0].closed && f.contexts[0].gains[0].disconnected);
  assert.equal(await f.player.listen(room), false);
  assert.equal(f.player.enable(true), 115);
  assert.equal(f.sources.length, 1);
  await f.player.listen(room);
  assert.equal(f.contexts[1].gains[0].gain.value, 1.15);
  f.player.dispose();
});

test("raising the slider from zero does not unmute the room", async () => {
  const f = fixture();
  f.player.enable(true);
  f.player.setVolume(0);
  f.player.setVolume(150);
  assert.equal(await f.player.selection(b, "affettuoso", true), false);
  assert.equal(f.contexts.length, 0);
  assert.equal(f.player.enable(true), 150);
  f.player.dispose();
});

test("muting and reenabling never autoplays or resets the level", async () => {
  const f = fixture();
  f.player.enable(true);
  await f.player.listen(room);
  f.player.setVolume(125);
  f.player.enable(false);
  assert.equal(f.player.enable(true), 125);
  assert.equal(f.sources.length, 1);
  assert.equal(f.events.at(-1), "ready");
  f.player.dispose();
});

test("volume chosen while resuming is applied to the first sample", async () => {
  let resume;
  const f = fixture({ resume: () => new Promise(resolve => { resume = resolve; }) });
  f.player.enable(true);
  const pending = f.player.listen(room);
  f.player.setVolume(65);
  resume();
  assert.equal(await pending, true);
  assert.deepEqual(f.contexts[0].gains[0].gain.calls, [["set", 0.65, 3]]);
  f.player.dispose();
});

test("zero while resuming cancels the voice", async () => {
  let resume;
  const f = fixture({ resume: () => new Promise(resolve => { resume = resolve; }) });
  f.player.enable(true);
  const pending = f.player.listen(room);
  f.player.setVolume(0);
  resume();
  assert.equal(await pending, false);
  assert.equal(f.contexts[0].gains.length, 0);
  assert.equal(f.sources.length, 0);
  f.player.dispose();
});

test("gain faults preserve silence and do not escape into the form", async () => {
  const f = fixture({ gainError: true });
  f.player.enable(true);
  assert.equal(await f.player.listen(room), false);
  assert.equal(f.events.at(-1), "unavailable");
  assert.equal(f.sources.length, 0);
  const g = fixture({ rampError: true });
  g.player.enable(true);
  await g.player.listen(room);
  g.player.setVolume(135);
  assert.equal(g.events.at(-1), "unavailable");
  assert.ok(g.contexts[0].closed && g.sources[0].stopped);
});

test("levels do not transfer to a new owner or a new mount", async () => {
  const f = fixture();
  f.player.setVolume(75);
  f.player.enable(true);
  await f.player.listen(room);
  f.player.dispose();
  assert.equal(f.player.setVolume(140), undefined);
  assert.ok(f.contexts[0].gains[0].disconnected);
  const g = fixture();
  assert.equal(await g.player.listen(room), false);
  assert.equal(g.player.enable(true), 140);
  g.player.dispose();
});

test("the maximum level leaves headroom for every quality and reference phrase", () => {
  const waves = [sequence, melodyNotes(rotate(a)), melodyNotes(rotate(b))];
  for (const key of [a, b]) for (const x of QUALITY_OPTIONS) waves.push([qualityTone(key, x)]);
  for (const tones of waves) {
    const samples = renderMelody(tones);
    assert.ok(samples.every(x => Math.abs(x * MAX_MELODY_VOLUME / 100) < 1));
  }
});
