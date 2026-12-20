import React, { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { ArrowLeft, ArrowRight, LockKeyhole, Menu, X, MessageCircle, Music2, Play, RotateCcw, Square, Volume2, VolumeX } from "lucide-react";
import { createMelodyPlayer, DEFAULT_MELODY_VOLUME, MAX_MELODY_VOLUME } from "../../lib/stanza360Melody.js";
import { choices, groups, labels, changeChoice, emptyRoom } from "./trial.js";
import Feedback from "./Feedback.jsx";
import Sky, { Mark } from "./Sky.jsx";
import Home from "../../pages/Home.jsx";
import SiteFooter from "../../components/SiteFooter.jsx";
import "./musicTrial.css";
import "./publicSite.css";

const Pages = lazy(() => import("./PublicPages.jsx"));
const cues = [0,320,640,1040,1360,2080,2400,2720,3120,3440];

function useMelody(path) {
  const ref = useRef(null);
  const [phase,setPhase] = useState("off");
  const [volume,setVolume] = useState(DEFAULT_MELODY_VOLUME);
  const [active,setActive] = useState(-1);
  const playing = phase === "playing";
  const audible = playing || phase === "ready";
  useEffect(()=>{
    const player = createMelodyPlayer(setPhase);
    ref.current = player;
    const hide = () => { if(document.hidden) player.stop(); };
    const silence = () => player.enable(false);
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("pagehide",silence);
    return () => {
      player.dispose();
      ref.current = null;
      document.removeEventListener("visibilitychange",hide);
      window.removeEventListener("pagehide",silence);
    };
  },[]);
  useEffect(()=>{ ref.current?.stop(); },[path]);
  useEffect(()=>{
    if(!playing) { setActive(-1); return; }
    const ids = cues.map((delay,i)=>setTimeout(()=>setActive(i), delay));
    return ()=>ids.forEach(clearTimeout);
  },[playing]);
  return {
    active, playing, audible, unavailable:phase==="unavailable", volume,
    stop:()=>ref.current?.stop(),
    note:(key,id,add)=>ref.current?.selection(key,id,add),
    toggle:()=>ref.current?.enable(!audible),
    level:(value)=>{ if(value>0) setVolume(ref.current.setVolume(value)); else ref.current.enable(false); },
    listen:(room)=>{
      if(playing) { ref.current.stop(); return; }
      if(!audible) ref.current.enable(true);
      ref.current.listen(room);
    },
  };
}

function FeedbackLink() {
  return <Link className="mt-link mt-opinion" to="/parere"><MessageCircle size={18} aria-hidden="true"/>Dacci il tuo parere</Link>;
}

const sections = [
  ["/", "Home"], ["/welcome", "Inizia"], ["/messaggi", "Messaggi da leggere"],
  ["/scopri", "Risorse"], ["/libro", "Libro"], ["/youtube-news", "Video"],
  ["/soluzioni", "Servizi web"], ["/melodia", "Melodia"],
];

function Header({ feedback }) {
  const [open, setOpen] = useState(false);
  const trigger = useRef(null);
  function closeOnEscape(e) {
    if (e.key === "Escape" && open) {
      setOpen(false);
      trigger.current?.focus();
    }
  }
  return <header className="mt-nav" onKeyDown={closeOnEscape}>
    <Link to="/" className="mt-brand" aria-label="LoveMatch360, inizio" onClick={()=>setOpen(false)}>
      <Mark/><span>LoveMatch<b>360</b></span>
    </Link>
    <button type="button" className="mt-menu" ref={trigger} aria-controls="site-sections"
      aria-expanded={open} onClick={()=>setOpen(v=>!v)}>
      {open ? <X size={20} aria-hidden="true"/> : <Menu size={20} aria-hidden="true"/>}
      Menu
    </button>
    <nav id="site-sections" className="mt-sections" data-open={open} aria-label="Navigazione principale">
      {sections.map(([to,label])=><NavLink key={to} to={to} end onClick={()=>setOpen(false)}>
        {to==="/melodia" && <Music2 size={16} aria-hidden="true"/>}{label}
      </NavLink>)}
    </nav>
    {feedback ? <Link className="mt-link mt-opinion" to="/melodia"><Music2 size={17} aria-hidden="true"/>La melodia</Link> : <FeedbackLink/>}
  </header>;
}

function Studio({room,setRoom,step,onStep,sound}) {
  const key = groups[step];
  const selected = room[key];
  const full = selected?.length===5;
  const titleRef = useRef(null);
  const focusNext = useRef(false);
  const [notice,setNotice] = useState("");
  useEffect(()=>{
    if(!focusNext.current) return;
    focusNext.current = false;
    titleRef.current?.focus({preventScroll:true});
    titleRef.current?.closest("section")?.scrollIntoView({block:"nearest"});
  },[step]);
  function go(n) {
    focusNext.current = true;
    setNotice("");
    sound.stop();
    onStep(n);
  }
  function choose(id) {
    const next = changeChoice(room,key,id);
    if(next===room) return;
    const add = !selected.includes(id);
    setRoom(next);
    sound.note(key,id,add);
    setNotice(labels[id]+(add ? " aggiunta" : " rimossa")+". "+next[key].length+" di 5.");
  }
  return <section aria-labelledby="mt-choose" className="mt-panel">
    <div className="mt-row">
      <span className="mt-kicker">Passo {step+1} di 3</span>
      <button type="button" className="mt-sound" role="switch" aria-label="Suono delle note" aria-checked={sound.audible} onClick={sound.toggle}>
        {sound.audible?<Volume2 size={17} aria-hidden="true"/>:<VolumeX size={17} aria-hidden="true"/>}
        {sound.audible?"Suono attivo":"Attiva suono"}
      </button>
    </div>
    {sound.audible && <label className="mt-volume">Volume
      <input type="range" min="0" max={MAX_MELODY_VOLUME} step="5" value={sound.volume} onChange={e=>sound.level(e.target.valueAsNumber)}/>
      <span>{sound.volume}%</span></label>}
    {sound.unavailable && <p role="status" className="mt-notice">Audio non disponibile. Puoi scegliere le qualità e riprovare ad ascoltare.</p>}
    <h2 id="mt-choose" tabIndex="-1" ref={titleRef}>{["Cosa porti in una relazione?", "Cosa cerchi nell’altra persona?", "Ecco la tua melodia."][step]}</h2>
    {step<2 ? <>
      <div className="mt-row mt-instruction">
        <p id="mt-how" className="mt-sub">{full ? "Puoi cambiare idea toccando una qualità scelta." : "Scegli 5 qualità nell’ordine che preferisci."}</p>
        <span className="mt-count">{selected.length} / 5</span>
      </div>
      <span className="mt-sr" role="status" aria-atomic="true">{notice}</span>
      <div role="group" aria-labelledby="mt-choose" aria-describedby="mt-how" className="mt-grid">
        {choices.map(id=>{
          const idx=selected.indexOf(id);
          return <button type="button" key={id} aria-label={idx>=0 ? labels[id]+", scelta "+(idx+1) : labels[id]} aria-pressed={idx>=0} disabled={full && idx<0}
            onClick={()=>choose(id)}>
            {idx>=0 && <span className="mt-index">{idx+1}</span>}{labels[id]}
          </button>;
        })}
      </div>
      <div className="mt-actions">
        {step===1 && <button type="button" className="mt-link" onClick={()=>go(0)}><ArrowLeft size={17} aria-hidden="true"/> Indietro</button>}
        <button type="button" className="mt-primary" disabled={!full} onClick={()=>go(step+1)}>
          {step===0?"Continua":"Scopri la melodia"}<ArrowRight size={19} aria-hidden="true"/>
        </button>
      </div>
    </> : <>
      <p className="mt-sub">Le prime cinque note raccontano ciò che porti. Le altre cinque rispondono con ciò che cerchi.</p>
      {groups.map((group,i)=><div className="mt-summary" key={group}>
        <div className="mt-row"><h3>{i?"Ciò che cerchi":"Ciò che porti"}</h3>
        <button className="mt-link" type="button" onClick={()=>go(i)} aria-label={i?"Modifica ciò che cerchi":"Modifica ciò che porti"}>Modifica</button></div>
        <ol>{room[group].map((id,j)=><li className={sound.active===i*5+j?"mt-lit":""} key={id}>{labels[id]}</li>)}</ol>
      </div>)}
      <div className="mt-actions">
        <button type="button" className="mt-primary" onClick={()=>sound.listen(room)}>{sound.playing?<><Square size={16} aria-hidden="true"/> Ferma</>:<><Play size={17} aria-hidden="true"/> Ascolta la melodia</>}</button>
        <button type="button" className="mt-link" onClick={()=>{setRoom(emptyRoom());go(0);}}><RotateCcw size={15} aria-hidden="true"/>Ricomincia</button>
      </div>
      <div className="mt-ask"><p>Ti riconosci in queste note?</p><FeedbackLink/></div>
    </>}
  </section>;
}

export default function MusicTrial() {
  const { pathname } = useLocation();
  const path = pathname.toLowerCase().replace(/\/+$/, "") || "/";
  const [room,setRoom] = useState(emptyRoom);
  const [step,setStep] = useState(0);
  const [answers,setAnswers] = useState([]);
  const sound = useMelody(path);
  const feedback = path === "/parere";
  const home = path === "/";
  const melody = path === "/melodia";
  const title = useRef(null);
  const previous = useRef(path);
  useEffect(()=>{
    const changed = previous.current !== path;
    previous.current = path;
    const section = sections.find(([href])=>href===path)?.[1];
    const pageTitle = feedback ? "Dacci il tuo parere" : melody ? "La tua melodia" : section;
    document.title = home ? "LoveMatch360 · L’amore inizia dalla vera compatibilità" :
      pageTitle ? pageTitle+" · LoveMatch360" : "LoveMatch360";
    document.querySelector('meta[name="robots"]')?.setAttribute("content",home?"index,follow":"noindex,follow");
    if (changed) {
      window.scrollTo(0,0);
      title.current?.focus({preventScroll:true});
    }
  },[path,feedback,home,melody]);
  return <div className="mt">
    <Header key={path} feedback={feedback}/>
    {home ? <main ref={title} tabIndex="-1" className="mt-home">
      <Home artwork={<Sky room={room} active={-1}/>}/>
    </main> : (melody||feedback) ? <main className="mt-stage">
      <div className="mt-intro">
        <p className="mt-kicker"><span className="mt-spark" aria-hidden="true">✦</span> Stanza 360 <span aria-hidden="true">·</span> Prova gratuita</p>
        <h1 tabIndex="-1" ref={title}>{feedback?<>La tua voce <em>conta.</em></>:<>Come suona <em>l’amore?</em></>}</h1>
        <p className="mt-lead">{feedback ? "Aiutaci a migliorare LoveMatch360. Cosa ti è venuto naturale e dove hai avuto un dubbio?" :
          "Cinque qualità che porti, cinque che cerchi. Ogni scelta è una nota. L’ordine crea la tua melodia."}</p>
        <Sky room={room} active={sound.active}/>
        <p className="mt-promise">Per chi cerca una relazione che porti al matrimonio.</p>
      </div>
      <div className="mt-side">
        {feedback ? <Feedback answers={answers} setAnswers={setAnswers}/> :
          <Studio room={room} setRoom={setRoom} step={step} onStep={setStep} sound={sound}/>}
        {!feedback && <p className="mt-local"><LockKeyhole size={15} aria-hidden="true"/> Le scelte restano in questa pagina. Si cancellano alla ricarica.</p>}
      </div>
    </main> : <div className="mt-info" tabIndex="-1" ref={title}>
      <Link className="mt-link" to="/"><ArrowLeft size={17} aria-hidden="true"/> Torna alla home</Link>
      <Suspense fallback={<p role="status">Caricamento…</p>}><Pages/></Suspense>
    </div>}
    <SiteFooter publicTrial/>
  </div>;
}
