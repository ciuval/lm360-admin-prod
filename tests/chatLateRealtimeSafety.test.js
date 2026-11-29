import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const chat = readFileSync(
  new URL("../src/pages/ChatBox.jsx", import.meta.url),
  "utf8"
);

const anchor =
  '.on("postgres_changes", { event: "INSERT", schema: "public", table: "messaggi" }';

const start = chat.indexOf(anchor);
const end = chat.indexOf(".subscribe((status)", start);

assert.ok(start >= 0 && end > start, "REALTIME_CALLBACK_NOT_FOUND");

const callbackSource = chat.slice(start, end).trim();

const event = {
  new: {
    id: 2101,
    mittente_id: "A",
    destinatario_id: "B"
  }
};

const validMessage = {
  ...event.new,
  testo: "Messaggio sintetico",
  letto: false,
  inviato_il: "2026-11-23T00:00:00"
};

function harness(lookup) {
  const state = {
    messages: [],
    reads: 0,
    errors: [],
    notifications: 0
  };

  const context = {
    active: true,
    readGenerationRef: { current: 7 },
    channelGeneration: 7,
    myId: "A",
    destinatarioId: "B",

    supabase: {
      from(table) {
        assert.equal(table, "messaggi");

        return {
          select() {
            return {
              eq(column, id) {
                assert.equal(column, "id");
                assert.equal(id, event.new.id);

                return {
                  maybeSingle() {
                    state.reads++;
                    return lookup();
                  }
                };
              }
            };
          },

          update() {
            return {
              eq() {
                return Promise.resolve({ error: null });
              }
            };
          }
        };
      }
    },

    setMessaggi(updater) {
      state.messages = updater(state.messages);
    },

    setMessagesLoadError(value) {
      state.errors.push(value);
    },

    Audio: class {
      play() {
        return Promise.resolve();
      }
    },

    toast() {
      state.notifications++;
    }
  };

  const callback = runInNewContext(
    "({ on: (_event, _filter, callback) => callback })" +
      callbackSource,
    context,
    { timeout: 1000 }
  );

  assert.equal(typeof callback, "function");

  return { callback, context, state };
}

test("Gate 2.1E: evento tardivo negato dalla RLS", async () => {
  const h = harness(async () => ({
    data: null,
    error: null
  }));

  await h.callback(event);

  assert.equal(h.state.reads, 1);
  assert.equal(h.state.messages.length, 0);
  assert.equal(h.state.notifications, 0);
});

test("Gate 2.1E: evento autorizzato senza duplicati", async () => {
  const h = harness(async () => ({
    data: validMessage,
    error: null
  }));

  await h.callback(event);
  await h.callback(event);

  assert.equal(h.state.reads, 2);
  assert.equal(h.state.messages.length, 1);
  assert.equal(h.state.messages[0].id, validMessage.id);
});

test("Gate 2.1E: risposta relativa ad altra coppia scartata", async () => {
  const h = harness(async () => ({
    data: { ...validMessage, destinatario_id: "C" },
    error: null
  }));

  await h.callback(event);

  assert.equal(h.state.messages.length, 0);
});

test("Gate 2.1E: errore RLS non mostra il payload", async () => {
  const h = harness(async () => ({
    data: null,
    error: { code: "TEST_DENIED" }
  }));

  await h.callback(event);

  assert.equal(h.state.messages.length, 0);
  assert.equal(h.state.errors[0], true);
});

test("Gate 2.1E: generazione cambiata durante la lettura", async () => {
  let finish;

  const pending = new Promise((resolve) => {
    finish = resolve;
  });

  const h = harness(() => pending);

  const processing = h.callback(event);

  h.context.readGenerationRef.current++;

  finish({
    data: validMessage,
    error: null
  });

  await processing;

  assert.equal(h.state.messages.length, 0);
});

test("Gate 2.1E: callback smontato non legge messaggi", async () => {
  const h = harness(async () => ({
    data: validMessage,
    error: null
  }));

  h.context.active = false;

  await h.callback(event);

  assert.equal(h.state.reads, 0);
  assert.equal(h.state.messages.length, 0);
});