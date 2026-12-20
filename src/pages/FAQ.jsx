import InfoPageTemplate from "./InfoPageTemplate.jsx";

export default function FAQ() {
  return (
    <InfoPageTemplate
      eyebrow="FAQ"
      title="Domande frequenti."
      lead="Qui trovi le risposte sulla prova gratuita, sugli incontri e sulla tua privacy."
      cta={{ label: "Vai alle funzioni", href: "#/funzioni" }}
      secondaryCta={{ label: "Contatta supporto", href: "#/contatti" }}
      sections={[
        {
          label: "Account",
          title: "Come inizio a usare il sito?",
          text: "Scegli cinque qualità che offri e cinque che cerchi. Puoi cambiare le scelte, ascoltare la melodia e ricominciare. Ricaricando la pagina le scelte si cancellano.",
          actions: [{ label: "Crea la tua melodia", href: "#/melodia" }, { label: "Come funziona", href: "#/come-funziona" }],
        },
        {
          label: "Match",
          title: "Perché non vedo match?",
          text: "Iscrizioni e incontri sono in pausa. Un match richiede interesse reciproco. La melodia non crea un profilo né un match.",
          actions: [{ label: "Vai a Match", href: "#/match" }, { label: "Vai a Scopri", href: "#/scopri" }],
        },
        {
          label: "Premium",
          title: "La prova ha un costo?",
          text: "La prova è gratuita. Gli abbonamenti e i pagamenti sono sospesi.",
          actions: [{ label: "Premium", href: "#/premium" }, { label: "Sicurezza", href: "#/sicurezza" }],
        },
        {
          label: "Pareri",
          title: "Chi riceve le mie risposte?",
          text: "Puoi preparare una bozza email e decidere se inviarla all’assistenza. La bozza include le risposte che hai scelto e lascia fuori le tue qualità. Se invii l’email, vedremo il tuo indirizzo.",
          actions: [{ label: "Dacci il tuo parere", href: "#/parere" }],
        },
      ]}
      quickLinks={[
        { label: "Contatti", href: "#/contatti", text: "Canale supporto e richieste." },
        { label: "Sicurezza", href: "#/sicurezza", text: "Regole operative e protezione." },
        { label: "Funzioni", href: "#/funzioni", text: "Mappa delle aree vive." },
      ]}
    />
  );
}
