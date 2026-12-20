import React from "react";
import { Link, Routes, Route, useLocation } from "react-router-dom";
import Privacy from "../../pages/legal/Privacy.jsx";
import Cookie from "../../pages/legal/Cookie.jsx";
import Terms from "../../pages/legal/Terms.jsx";
import Refunds from "../../pages/legal/Refunds.jsx";
import AcceptableUse from "../../pages/legal/AcceptableUse.jsx";
import Authorities from "../../pages/legal/Authorities.jsx";
import Sicurezza from "../../pages/Sicurezza.jsx";
import Contatti from "../../pages/Contatti.jsx";
import FAQ from "../../pages/FAQ.jsx";
import ChiSiamo from "../../pages/ChiSiamo.jsx";
import ComeFunziona from "../../pages/ComeFunziona.jsx";
import Soluzioni from "../../pages/Soluzioni.jsx";
import SitoClientiLocali from "../../pages/SitoClientiLocali.jsx";
import SitoPrenotazioni from "../../pages/SitoPrenotazioni.jsx";
import WelcomePage from "../../pages/WelcomePage.jsx";
import MessaggiPage from "../../pages/MessaggiPage.jsx";
import MembriPage from "../../pages/MembriPage.jsx";
import Premium from "../../pages/Premium.jsx";
import { Funzioni, ProfiliPubblici } from "../../pages/OperationalPages.jsx";
import Libro from "../../pages/LibroPage.jsx";
import Estratto from "../../pages/LibroDaZeroLoveMatch360.jsx";
import Editoriale, { MatematicaNuEsteOpiniePage } from "../../pages/ScopriEditoriale.jsx";
import YoutubeNewsPage from "../../pages/YoutubeNewsPage.jsx";
import { YouTubeMetricsPage, YouTubePlaybookPage } from "../../features/youtube-metrics/index.js";

// Only public reading material is mounted while account services are paused.
const pages = [
  ["welcome", WelcomePage], ["messaggi", MessaggiPage], ["membri", MembriPage],
  ["profili-pubblici", ProfiliPubblici], ["premium", Premium], ["premium/libretti", Premium],
  ["privacy", Privacy], ["cookie", Cookie], ["cookies", Cookie],
  ["termini", Terms], ["terms", Terms], ["uso-accettabile", AcceptableUse],
  ["richieste-autorita", Authorities], ["rimborsi", Refunds], ["refunds", Refunds],
  ["sicurezza", Sicurezza], ["contatti", Contatti], ["faq", FAQ], ["chi-siamo", ChiSiamo],
  ["come-funziona", ComeFunziona], ["soluzioni", Soluzioni], ["funzioni", Funzioni],
  ["sito-clienti-locali", SitoClientiLocali], ["sito-prenotazioni", SitoPrenotazioni],
  ["libro", Libro], ["libro/da-zero-a-lovematch360", Estratto],
  ["scopri", Editoriale], ["scopri/matematica-nu-este-o-opinie", MatematicaNuEsteOpiniePage],
  ["youtube-news", YoutubeNewsPage], ["metrics", YouTubeMetricsPage], ["playbook", YouTubePlaybookPage],
  ["metrics-preview", YouTubeMetricsPage], ["playbook-preview", YouTubePlaybookPage],
  ["metrics.html", YouTubeMetricsPage], ["playbook.html", YouTubePlaybookPage],
];

function Rest() {
  const { pathname } = useLocation();
  const known = /^\/(login|login-mfa|register|profilo|scopri-profili|stanza|chat|match|billing|attiva-premium|paywall|checkout|checkout-success|impostazioni|notifiche|visitatori|quantum|admin|log-admin|log-stats)(\/|$)/i.test(pathname);
  return <main className="mt-panel mt-rest">
    <h1>{known ? "Gli incontri sono in pausa." : "Pagina non trovata."}</h1>
    <p>Durante la prova puoi comporre la tua melodia gratuitamente, senza registrarti. Accesso, chat e pagamenti sono sospesi.</p>
    <Link className="mt-primary" to="/melodia">Crea la tua melodia</Link>
  </main>;
}

export default function PublicPages() {
  return <Routes>
    {pages.map(([slug, Page])=><Route key={slug} path={"/"+slug} element={<Page/>}/>)}
    <Route path="*" element={<Rest/>}/>
  </Routes>;
}
