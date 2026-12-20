import { test, after } from "node:test";
import assert from "node:assert/strict";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { createServer } from "vite";
import react from "@vitejs/plugin-react";

const vite = await createServer({
  plugins:[react()], configFile:false, logLevel:"error", appType:"custom",
  server:{ middlewareMode:true, watch:null, hmr:false },
  optimizeDeps:{noDiscovery:true, include:[]},
});
after(async()=>vite.close());
const app = (await vite.ssrLoadModule("/src/features/musicTrial/MusicTrial.jsx")).default;
const pages = (await vite.ssrLoadModule("/src/features/musicTrial/PublicPages.jsx")).default;
function visit(path, component=app) {
  return renderToStaticMarkup(h(MemoryRouter,{initialEntries:[path]},h(component)));
}

test("home shows the original project, journey, public directory and manifesto without loading an account",()=>{
  const html=visit("/");
  for (const id of ["home-title","journey-title","discover-site-title","resources-title"]) {
    assert.ok(html.includes('id="'+id+'"'),id);
  }
  assert.match(html,/vera compatibilità/);
  assert.match(html,/href="\/manifesto-sicurezza"/);
  for(const path of ["welcome","scopri","messaggi","libro","youtube-news","soluzioni","melodia","parere"]) {
    assert.ok(html.includes('href="/'+path+'"'),path);
  }
  assert.doesNotMatch(html,/Attendi…|id="mt-choose"|href="#?\/(?:admin|register|login|checkout)"/);
});

test("music and feedback are independently reachable and always have a route back",()=>{
  const music=visit("/melodia"),feedback=visit("/parere");
  assert.match(music,/id="mt-choose"/);
  assert.match(music,/href="\/parere"/);
  assert.equal((music.match(/aria-pressed="false"/g)||[]).length,20);
  assert.match(feedback,/Hai trovato facilmente le sezioni/);
  assert.match(feedback,/href="\/melodia"/);
  for (const page of [music,feedback]) assert.match(page,/href="\/"[^>]+aria-label="LoveMatch360, inizio"|aria-label="LoveMatch360, inizio"[^>]+href="\/"/);
});

test("public reading and guides never mount account forms or sales",()=>{
  for (const route of ["welcome","messaggi","membri","profili-pubblici","premium","premium/libretti","scopri","libro","come-funziona","faq","funzioni","sicurezza","soluzioni","contatti"]) {
    const html=visit("/"+route,pages);
    assert.match(html,/<h1/,route);
    assert.doesNotMatch(html,/mt-rest|type="(?:password|email)"|href="#?\/(?:register|admin|login|checkout|match|profilo)"|Sono interessato/,route);
  }
});

test("private, purchase and unknown routes are still distinct",()=>{
  for (const route of ["register","login","login-mfa","profilo","profilo/example","chat/example","scopri-profili","match","admin","billing","checkout","checkout/success","quantum"]) {
    const html=visit("/"+route,pages);
    assert.match(html,/Gli incontri sono in pausa/,route);
    assert.doesNotMatch(html,/<form|<input|<textarea/,route);
    assert.match(html,/href="\/melodia"/);
  }
  assert.match(visit("/inesistente",pages),/Pagina non trovata/);
});
