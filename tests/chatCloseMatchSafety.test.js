import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const chat = readFileSync(new URL("../src/pages/ChatBox.jsx", import.meta.url), "utf8");
const component = readFileSync(new URL("../src/components/CloseMatchControl.jsx", import.meta.url), "utf8");
const start = chat.indexOf("  const confermaChiusuraMatch = async () => {");
const end = chat.indexOf("\n  const messaggiPerData =", start);
assert.ok(start >= 0 && end > start, "CLOSE_MATCH_HANDLER_NOT_FOUND");
const handlerSource = chat.slice(start, end);

function deferred() {
  let resolve;
  const promise = new Promise((done) => { resolve = done; });
  return { promise, resolve };
}

function harness({ closeResult = { data: true, error: null }, authValid = true, sending = false } = {}) {
  const state = {
    closeState: "idle",
    chatAbilitata: true,
    authorizedPair: "A:B",
    messaggi: [{ id: 1, testo: "sintetico" }],
    calls: [],
    sentTo: null,
  };
  const context = {
    session: { user: { id: "A" } }, destinatarioId: "B", sending,
    chatAbilitata: true, authorizedPair: "A:B", closeState: "idle",
    closeInFlightRef: { current: false },
    closeOperationRef: { current: 0 },
    readGenerationRef: { current: 7 },
    supabase: {
      auth: { getSession: async () => ({
        data: { session: authValid ? { user: { id: "A" }, access_token: "TEST_ONLY" } : null },
        error: null,
      }) },
      rpc: async (name, args) => {
        assert.equal(name, "close_match_gate21e");
        assert.equal(args.target_user_id, "B");
        state.calls.push(name);
        return await closeResult;
      },
    },
  };
  const stateKeys = ["closeState", "chatAbilitata", "authorizedPair", "messaggi"];
  for (const key of stateKeys) {
    const setter = `set${key.charAt(0).toUpperCase()}${key.slice(1)}`;
    context[setter] = (next) => { state[key] = next; context[key] = next; };
  }
  for (const name of ["Input", "Sending", "DestinatarioNome", "MessagesLoadError", "VerificaAccesso", "AvailabilityError"]) {
    context[`set${name}`] = () => {};
  }
  const handler = runInNewContext(`(() => {${handlerSource}; return confermaChiusuraMatch;})()`, context, { timeout: 1000 });
  return { handler, context, state };
}

test("Gate 2.1E: chiusura confermata chiude e cancella localmente la chat", async () => {
  const h = harness();
  await h.handler();
  assert.equal(h.state.closeState, "closed");
  assert.equal(h.state.chatAbilitata, false);
  assert.equal(h.state.authorizedPair, null);
  assert.equal(h.state.messaggi.length, 0);
  assert.equal(h.state.calls.length, 1);
  assert.equal(h.context.readGenerationRef.current, 8);
});

test("Gate 2.1E: ACK negativo non produce una falsa conferma", async () => {
  const h = harness({ closeResult: { data: false, error: null } });
  await h.handler();
  assert.equal(h.state.closeState, "unconfirmed");
  assert.equal(h.state.chatAbilitata, false);
  assert.equal(h.state.messaggi.length, 0);
});

test("Gate 2.1E: errore RPC mantiene la chat chiusa senza successo", async () => {
  const h = harness({ closeResult: { data: null, error: { code: "TEST_DENIED" } } });
  await h.handler();
  assert.equal(h.state.closeState, "unconfirmed");
  assert.equal(h.state.chatAbilitata, false);
});

test("Gate 2.1E: sessione non valida non chiama la RPC", async () => {
  const h = harness({ authValid: false });
  await h.handler();
  assert.equal(h.state.closeState, "unconfirmed");
  assert.equal(h.state.calls.length, 0);
});

test("Gate 2.1E: doppio click non chiama la RPC due volte", async () => {
  const pending = deferred();
  const h = harness({ closeResult: pending.promise });
  const first = h.handler();
  const second = h.handler();
  await second;
  pending.resolve({ data: true, error: null });
  await first;
  assert.equal(h.state.calls.length, 1);
  assert.equal(h.state.closeState, "closed");
});

test("Gate 2.1E: nessuna chiusura durante invio in corso", async () => {
  const h = harness({ sending: true });
  await h.handler();
  assert.equal(h.state.calls.length, 0);
  assert.equal(h.state.closeState, "idle");
});

test("Gate 2.1E: risposta tardiva di stanza precedente ignorata", async () => {
  const pending = deferred();
  const h = harness({ closeResult: pending.promise });
  const action = h.handler();
  await Promise.resolve(); await Promise.resolve();
  h.context.closeOperationRef.current += 1;
  h.context.readGenerationRef.current += 1;
  h.context.closeState = "idle";
  h.state.closeState = "idle";
  pending.resolve({ data: true, error: null });
  await action;
  assert.equal(h.state.closeState, "idle");
  assert.equal(h.state.chatAbilitata, true);
  assert.equal(h.state.messaggi.length, 1);
});

test("Gate 2.1E: componente richiede consenso esplicito senza accesso a Supabase", () => {
  assert.match(component, /checked=\{understood\}/);
  assert.match(component, /disabled=\{!actionable\}/);
  assert.match(component, /aria-expanded/);
  assert.doesNotMatch(component, /supabase\.rpc\(|\.from\("/);
  assert.match(chat, /import\.meta\.env\.DEV && chatAbilitata/);
  assert.match(chat, /closeState === "unconfirmed"/);
  assert.match(chat, /closeInFlightRef\.current \|\| closeState !== "idle"/);
  // Preserve previously validated Gate 2.1B structural contracts.
  assert.match(chat, /const closeSignedOut = \(\) => \{\s*readGenerationRef\.current \+= 1;/);
  assert.match(chat, /useEffect\(\(\) => \{\s*readGenerationRef\.current \+= 1;/);
  assert.match(chat, /\{chatAbilitata && \(\s*<div ref=\{chatBoxRef\}/);
  assert.match(chat, /\|\| sending\) return;/);
  assert.match(chat, /disabled=\{!chatAbilitata \|\| sending\}/);
  assert.match(chat, /closeState === "idle" && Object\.entries\(messaggiPerData\)/);

});
