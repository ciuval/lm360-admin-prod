import React, { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Check, Copy, Mail } from "lucide-react";
import { address, makeReply, questions } from "./trial.js";

export default function Feedback({ answers, setAnswers }) {
  const [backup, setBackup] = useState(false);
  const [copied, setCopied] = useState(false);
  const draft = makeReply(answers);
  function choose(i, j) {
    setAnswers(questions.map((_, n) => n === i ? j : answers[n]));
    setCopied(false);
  }
  async function copyDraft() {
    setBackup(true);
    try {
      await navigator.clipboard.writeText(address + "\n" + draft.subject + "\n\n" + draft.body);
      setCopied(true);
    } catch { setCopied(false); }
  }
  return <section className="mt-panel mt-feedback" aria-labelledby="questions-title">
    <Link to="/melodia" className="mt-link" replace={typeof window !== "undefined" && window.location.protocol !== "file:"}><ArrowLeft size={17} aria-hidden="true"/> Torna alla melodia</Link>
    <h2 id="questions-title">Com’è andata?</h2>
    <p className="mt-sub">Basta anche una risposta. Puoi aggiungere un suggerimento nella tua email.</p>
    {questions.map(([question, options],i) =>
      <fieldset key={question}>
        <legend>{question}</legend>
        <div className="mt-options">{options.map((value,j)=>
          <label key={value}>
            <input type="radio" name={"answer-"+i} checked={answers[i]===j} onChange={()=>choose(i,j)}/>
            <span>{answers[i]===j&&<Check size={14} aria-hidden="true"/>}{value}</span>
          </label>)}
        </div>
      </fieldset>)}
    <p className="mt-notice">Apri la bozza e decidi se inviarla a {address}. Vedremo il tuo indirizzo email. Evita nomi e dettagli privati.</p>
    <div className="mt-actions">
      {draft
        ? <a href={draft.href} className="mt-primary" onClick={()=>setBackup(true)}><Mail size={18} aria-hidden="true"/> Apri la bozza email</a>
        : <button className="mt-primary" disabled><Mail size={18} aria-hidden="true"/> Apri la bozza email</button>}
      <button type="button" className="mt-link" disabled={!draft} onClick={copyDraft}><Copy size={16} aria-hidden="true"/> Copia il testo</button>
    </div>
    <div role="status" className="mt-sub">{copied && "Testo e indirizzo copiati."}</div>
    {draft && backup &&
      <div className="mt-fallback">
        <p>Se la posta non si apre, usa questi dati nella tua casella email.</p>
        <p><strong>A</strong> {address}</p><p><strong>Oggetto</strong> {draft.subject}</p>
        <textarea readOnly aria-label="Testo da copiare" onFocus={e=>e.target.select()} rows="6" value={draft.body}/>
      </div>}
  </section>;
}
