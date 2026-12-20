const linkGroups = [
  {
    title: "Da scoprire",
    note: "Pagine leggere per entrare nel progetto.",
    links: [
      { label: "Home", href: "#/" },
      { label: "Inizia", href: "#/welcome" },
      { label: "Funzioni", href: "#/funzioni" },
      { label: "Soluzioni", href: "#/soluzioni" },
      { label: "Clienti locali", href: "#/sito-clienti-locali" },
      { label: "Prenotazioni", href: "#/sito-prenotazioni" },
      { label: "Profili pubblici", href: "#/profili-pubblici" },
      { label: "Come funziona", href: "#/come-funziona" },
      { label: "Chi siamo", href: "#/chi-siamo" },
    ],
  },
  {
    title: "Per entrare",
    note: "Il percorso relazionale, senza deviazioni.",
    links: [
      { label: "Scopri persone", href: "#/scopri-profili" },
      { label: "Profilo", href: "#/profilo" },
      { label: "Match", href: "#/match" },
      { label: "Messaggi", href: "#/messaggi" },
      { label: "Premium", href: "#/premium" },
    ],
  },
  {
    title: "Risorse",
    note: "Contenuti che sostengono il percorso.",
    links: [
      { label: "Articoli e idee", href: "#/scopri" },
      { label: "YouTube News", href: "#/youtube-news" },
      { label: "Libro", href: "#/libro" },
      { label: "Metodo", href: "#/playbook" },
    ],
  },
  {
    title: "Dietro le quinte",
    note: "Uno spazio ordinato per far crescere il progetto.",
    links: [
      { label: "Regia", href: "#/admin" },
      { label: "Presenze", href: "#/visitatori" },
      { label: "Diario interno", href: "#/log-admin" },
      { label: "Statistiche", href: "#/log-stats" },
      { label: "Spazio speciale", href: "#/quantum" },
    ],
  },
  {
    title: "Fiducia",
    note: "Regole chiare, rispetto e trasparenza.",
    links: [
      { label: "Contatti", href: "#/contatti" },
      { label: "FAQ", href: "#/faq" },
      { label: "Sicurezza", href: "#/sicurezza" },
      { label: "Manifesto per la sicurezza digitale", href: "/manifesto-sicurezza" },
      { label: "Privacy", href: "#/privacy" },
      { label: "Cookie", href: "#/cookies" },
      { label: "Termini", href: "#/terms" },
      { label: "Uso accettabile (AUP)", href: "#/uso-accettabile" },
      { label: "Richieste delle autorità", href: "#/richieste-autorita" },
      { label: "Rimborsi", href: "#/refunds" },
      { label: "Termini IT", href: "#/termini" },
      { label: "Rimborsi IT", href: "#/rimborsi" },
    ],
  },
];

const statusItems = [
  "Sito vivo",
  "Crescita con calma",
  "Privacy rispettata",
  "Contatti puliti",
  "Nessun invio email dal browser",
];

const [discover, , resources, , trust] = linkGroups;
const publicGroups = [
  discover,
  {
    title: "Prova gratuita",
    note: "Puoi iniziare senza un account.",
    links: [
      { label: "La tua melodia", href: "#/melodia" },
      { label: "Dacci il tuo parere", href: "#/parere" },
      { label: "Membri", href: "#/membri" },
      { label: "Premium in pausa", href: "#/premium" },
    ],
  },
  {
    ...resources,
    links: [
      { label: "Messaggi da leggere", href: "#/messaggi" },
      ...resources.links,
      { label: "Dentro il libro", href: "#/libro/da-zero-a-lovematch360" },
      { label: "Come scegliamo i temi", href: "#/metrics" },
    ],
  },
  {
    ...trust,
    links: [
      ...trust.links.filter(({href})=>["#/contatti","#/faq","#/sicurezza","/manifesto-sicurezza","#/privacy","#/cookies"].includes(href)),
      { label: "Termini", href: "/legal/termini" },
      { label: "Uso accettabile", href: "/legal/uso-accettabile" },
      { label: "Richieste delle autorità", href: "/legal/richieste-autorita" },
      { label: "Rimborsi", href: "#/rimborsi" },
    ],
  },
];

export default function SiteFooter({ publicTrial = false }) {
  const groups = publicTrial ? publicGroups : linkGroups;
  const status = publicTrial ? ["18+", "Iscrizioni e chat in pausa", "Pagamenti sospesi"] : statusItems;
  return (
    <footer style={footerStyle} aria-label="Mappa finale del sito">
      <div style={innerStyle}>
        <section style={brandStyle} aria-labelledby="footer-brand-title">
          <p style={eyebrowStyle}>LoveMatch360</p>
          <h2 id="footer-brand-title" style={brandTitleStyle}>
            Resta, scopri, continua.
          </h2>
          <p style={brandTextStyle}>
            {publicTrial ? "La prova è gratuita e riservata ai maggiorenni. Puoi comporre la tua melodia, esplorare il progetto e raccontarci cosa miglioreresti." :
              "Una porta semplice per continuare il viaggio: pagine utili, messaggi, libro, profili e spazi di fiducia, senza fretta e senza confusione."}
          </p>

          <div style={contactBoxStyle}>
            <span style={contactLabelStyle}>Contatto umano</span>
            <a href="mailto:servizioclienti@lovematch360.com" style={contactLinkStyle}>
              servizioclienti@lovematch360.com
            </a>
          </div>
        </section>

        <nav style={groupsStyle} aria-label="Collegamenti footer">
          {groups.map((group) => (
            <section key={group.title} style={groupStyle} aria-labelledby={`footer-${slug(group.title)}`}>
              <h3 id={`footer-${slug(group.title)}`} style={groupTitleStyle}>
                {group.title}
              </h3>
              <p style={groupNoteStyle}>{group.note}</p>
              <div style={linksStyle}>
                {group.links.map((link) => (
                  <a key={link.href + link.label} href={link.href} style={linkStyle}>
                    {link.label}
                  </a>
                ))}
              </div>
            </section>
          ))}
        </nav>

        <section style={statusStyle} aria-label="Presenza del servizio">
          <div>
            <span style={statusLabelStyle}>Presenza</span>
            <strong style={statusTitleStyle}>Percorsi sereni, senza sorprese.</strong>
          </div>
          <div style={statusItemsStyle}>
            {status.map((item) => (
              <span key={item} style={statusItemStyle}>
                {item}
              </span>
            ))}
          </div>
        </section>

        <div style={bottomStyle}>
          <span>2026 LoveMatch360</span>
          <span>L’amore inizia dalla vera compatibilità.</span>
        </div>
      </div>
    </footer>
  );
}

function slug(value) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}

const footerStyle = {
  borderTop: "1px solid rgba(255, 255, 255, 0.08)",
  background: "rgba(5, 7, 11, 0.96)",
  color: "#f8fafc",
};

const innerStyle = {
  maxWidth: 1280,
  margin: "0 auto",
  padding: "clamp(2rem, 4vw, 3rem) 1rem 1rem",
};

const brandStyle = {
  maxWidth: 780,
  marginBottom: "1.5rem",
};

const eyebrowStyle = {
  margin: "0 0 0.45rem",
  color: "#f08fc0",
  fontSize: "0.8rem",
  fontWeight: 900,
  letterSpacing: "0.12em",
  textTransform: "uppercase",
};

const brandTitleStyle = {
  margin: 0,
  fontSize: "clamp(1.8rem, 4vw, 2.8rem)",
  letterSpacing: "-0.045em",
};

const brandTextStyle = {
  maxWidth: 820,
  margin: "0.75rem 0 0",
  color: "rgba(248, 250, 252, 0.72)",
  fontSize: "1rem",
  lineHeight: 1.7,
};

const contactBoxStyle = {
  display: "inline-grid",
  maxWidth: "100%",
  overflowWrap: "anywhere",
  gap: "0.35rem",
  marginTop: "1rem",
  padding: "0.85rem 1rem",
  borderRadius: "18px",
  border: "1px solid rgba(255, 255, 255, 0.1)",
  background: "rgba(255, 255, 255, 0.05)",
};

const contactLabelStyle = {
  color: "rgba(248, 250, 252, 0.62)",
  fontSize: "0.78rem",
  fontWeight: 900,
  letterSpacing: "0.08em",
  textTransform: "uppercase",
};

const contactLinkStyle = {
  color: "#ffd7ea",
  fontWeight: 900,
  textDecoration: "none",
};

const groupsStyle = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))",
  gap: "1rem",
};

const groupStyle = {
  minHeight: 210,
  padding: "1rem",
  borderRadius: "22px",
  border: "1px solid rgba(255, 255, 255, 0.08)",
  background: "rgba(255, 255, 255, 0.045)",
};

const groupTitleStyle = {
  margin: 0,
  fontSize: "1rem",
};

const groupNoteStyle = {
  margin: "0.45rem 0 0.8rem",
  color: "rgba(248, 250, 252, 0.58)",
  fontSize: "0.88rem",
  lineHeight: 1.5,
};

const linksStyle = {
  display: "flex",
  flexWrap: "wrap",
  gap: "0.45rem",
};

const linkStyle = {
  display: "inline-flex",
  padding: "0.48rem 0.62rem",
  borderRadius: "999px",
  border: "1px solid rgba(255, 255, 255, 0.1)",
  background: "rgba(255, 255, 255, 0.06)",
  color: "#f8fafc",
  fontSize: "0.86rem",
  fontWeight: 800,
  textDecoration: "none",
};

const statusStyle = {
  display: "flex",
  flexWrap: "wrap",
  alignItems: "center",
  justifyContent: "space-between",
  gap: "1rem",
  marginTop: "1rem",
  padding: "1rem",
  borderRadius: "22px",
  border: "1px solid rgba(255, 255, 255, 0.08)",
  background: "rgba(255, 255, 255, 0.04)",
};

const statusLabelStyle = {
  display: "block",
  color: "#f08fc0",
  fontSize: "0.76rem",
  fontWeight: 900,
  letterSpacing: "0.1em",
  textTransform: "uppercase",
};

const statusTitleStyle = {
  display: "block",
  marginTop: "0.2rem",
};

const statusItemsStyle = {
  display: "flex",
  flexWrap: "wrap",
  gap: "0.45rem",
};

const statusItemStyle = {
  padding: "0.48rem 0.62rem",
  borderRadius: "999px",
  color: "rgba(248, 250, 252, 0.78)",
  background: "rgba(255, 255, 255, 0.055)",
  border: "1px solid rgba(255, 255, 255, 0.09)",
  fontSize: "0.84rem",
};

const bottomStyle = {
  display: "flex",
  flexWrap: "wrap",
  justifyContent: "space-between",
  gap: "0.75rem",
  padding: "1rem 0 0",
  color: "rgba(248, 250, 252, 0.5)",
  fontSize: "0.9rem",
};
