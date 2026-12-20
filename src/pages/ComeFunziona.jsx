import InfoPageTemplate from "./InfoPageTemplate.jsx";

export default function ComeFunziona() {
  return (
    <InfoPageTemplate
      eyebrow="Come funziona"
      title="Dal profilo al match."
      lead="Durante la prova puoi comporre la tua melodia. Qui ti raccontiamo come funzioneranno gli incontri quando riapriranno le iscrizioni."
      cta={{ label: "Inizia dal profilo", href: "#/profilo" }}
      secondaryCta={{ label: "Vedi funzioni", href: "#/funzioni" }}
      sections={[
        {
          label: "1",
          title: "Completa il profilo",
          text: "Con una breve presentazione, interessi e foto puoi raccontare ciò che conta per te.",
          actions: [{ label: "Profilo", href: "#/profilo" }],
        },
        {
          label: "2",
          title: "Vai su Scopri",
          text: "Leggi la presentazione, scopri gli interessi in comune e scegli a chi lasciare un like.",
          actions: [{ label: "Scopri", href: "#/scopri" }, { label: "Visibilità dei profili", href: "#/profili-pubblici" }],
        },
        {
          label: "3",
          title: "Aspetta il match reciproco",
          text: "Il match nasce quando entrambi lasciate un like. Solo allora potete iniziare a parlare.",
          actions: [{ label: "Match", href: "#/match" }],
        },
        {
          label: "4",
          title: "Cresci senza forzare",
          text: "Premium e funzioni avanzate arriveranno solo quando daranno valore reale e non confusione.",
          actions: [{ label: "FAQ", href: "#/faq" }, { label: "Sicurezza", href: "#/sicurezza" }],
        },
      ]}
      quickLinks={[
        { label: "Funzioni", href: "#/funzioni", text: "Mappa aree del sito." },
        { label: "FAQ", href: "#/faq", text: "Domande frequenti." },
        { label: "Contatti", href: "#/contatti", text: "Supporto e informazioni." },
      ]}
    />
  );
}
