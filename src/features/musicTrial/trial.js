import { QUALITY_OPTIONS } from "../../lib/stanza360.js";

// The existing dating application remains in place for the later connected release.
export const MUSIC_TRIAL = true;
export const groups = ["qualities_offered", "qualities_sought"];
export const emptyRoom = () => ({ qualities_offered: [], qualities_sought: [] });
export const labels = {
  affettuoso: "Affetto", affidabile: "Affidabilità", altruista: "Altruismo", calmo: "Calma",
  coerente: "Coerenza", coraggioso: "Coraggio", curioso: "Curiosità", determinato: "Decisione",
  empatico: "Empatia", indipendente: "Autonomia", ironico: "Ironia", leale: "Lealtà",
  paziente: "Pazienza", premuroso: "Premura", responsabile: "Responsabilità", rispettoso: "Rispetto",
  romantico: "Romanticismo", sincero: "Sincerità", spontaneo: "Spontaneità", socievole: "Socievolezza",
};
export const choices = [...QUALITY_OPTIONS].sort((a,b) => labels[a].localeCompare(labels[b], "it"));

export function changeChoice(room, group, id) {
  if (!groups.includes(group) || !QUALITY_OPTIONS.includes(id)) return room;
  const list = room[group];
  if (list.includes(id)) return { ...room, [group]: list.filter(x => x !== id) };
  if (list.length >= 5) return room;
  return { ...room, [group]: [...list, id] };
}

export const address = "servizioclienti@lovematch360.com";
export const questions = [
  ["Quanto è stato facile scegliere le qualità?", ["Facile", "Così così", "Difficile", "Non ho provato"]],
  ["La melodia ti rappresenta?", ["Sì", "In parte", "No", "Non l’ho sentita"]],
  ["Cosa miglioreresti per primo?", ["Le qualità", "Il suono", "La grafica", "Le istruzioni", "Altro"]],
  ["Hai trovato facilmente le sezioni che cercavi?", ["Subito", "Con qualche difficoltà", "Non le ho trovate", "Ho provato solo la melodia"]],
];

// Only fixed responses enter the draft. No URL, profile, melody or free-form input.
export function makeReply(answers) {
  if (!Array.isArray(answers)) return null;
  const lines = questions.map(([q, values], i) => {
    const n = answers[i];
    return Number.isInteger(n) && n >= 0 && n < values.length ? q + " " + values[n] : "";
  }).filter(Boolean);
  if (!lines.length) return null;
  const subject = "LoveMatch360 · Parere sul sito e sulla melodia";
  const body = ["Ciao LoveMatch360,", "", ...lines, "", "Un suggerimento (facoltativo)"].join("\r\n");
  return { subject, body, href: "mailto:" + address + "?subject=" + encodeURIComponent(subject) +
    "&body=" + encodeURIComponent(body) };
}
