import React, { useId, useState } from "react";
import { ArrowLeft, DoorOpen, HeartHandshake, Settings2 } from "lucide-react";

/**
 * Gate 2.1E - controllo DEV/LAB. Il componente non accede a Supabase:
 * la sola ChatBox gestisce sessione, RPC e revoca locale.
 */
export default function CloseMatchControl({ onConfirm, disabled = false }) {
  const [step, setStep] = useState("closed");
  const [understood, setUnderstood] = useState(false);
  const panelId = useId();
  const headingId = useId();

  const reset = () => {
    setStep("closed");
    setUnderstood(false);
  };

  const actionable = !disabled && understood && typeof onConfirm === "function";

  return (
    <section aria-label="Opzioni relazione" style={panelStyle}>
      <div style={headerStyle}>
        <HeartHandshake aria-hidden="true" size={24} color="#ffc2df" />
        <div style={{ flex: 1, minWidth: 0 }}>
          <strong>La vostra Stanza 360</strong>
          <div style={smallStyle}>Una chiusura va rispettata.</div>
        </div>
        <button
          type="button"
          className="lm360-close-button" style={buttonStyle}
          onClick={() => step === "closed" ? setStep("menu") : reset()}
          aria-expanded={step !== "closed"}
          aria-controls={panelId}
          disabled={disabled}
        >
          <Settings2 aria-hidden="true" size={18} />
          {step === "closed" ? "Opzioni relazione" : "Chiudi opzioni"}
        </button>
      </div>

      <div id={panelId}>
        {step === "menu" && (
          <div style={bodyStyle}>
            <button
              type="button"
              className="lm360-close-button" style={primaryStyle}
              onClick={() => { setUnderstood(false); setStep("confirm"); }}
              disabled={disabled}
            >
              <DoorOpen aria-hidden="true" size={22} />
              Chiudi il match
            </button>
          </div>
        )}
        {step === "confirm" && (
          <div style={bodyStyle} aria-labelledby={headingId}>
            <h3 id={headingId} style={{ margin: "0 0 10px", fontSize: 19 }}>
              Vuoi chiudere definitivamente questo match?
            </h3>
            <p style={{ ...smallStyle, margin: "0 0 14px" }}>
              Non devi dare spiegazioni. La conversazione verrà chiusa per entrambi.
              Un nuovo like non potrà riaprire questo match.
            </p>
            <label style={{ display: "flex", alignItems: "flex-start", gap: 10 }}>
              <input
                type="checkbox"
                checked={understood}
                onChange={(event) => setUnderstood(event.target.checked)}
                disabled={disabled}
                style={{ width: 22, height: 22, margin: 0, flexShrink: 0, accentColor: "#ee9fc8" }}
              />
              <span>Ho compreso che la chiusura è definitiva per questo match.</span>
            </label>
            <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginTop: 16 }}>
              <button type="button" className="lm360-close-button" style={buttonStyle} onClick={() => setStep("menu")} disabled={disabled}>
                <ArrowLeft aria-hidden="true" size={18} /> Torna indietro
              </button>
              <button
                type="button"
                className="lm360-close-button" style={{ ...primaryStyle, opacity: actionable ? 1 : 0.6 }}
                disabled={!actionable}
                onClick={() => { if (actionable) void onConfirm(); }}
              >
                Conferma chiusura
              </button>
            </div>
          </div>
        )}
      </div>
      <style>{`
        .lm360-close-button:focus-visible { outline: 3px solid #87dcff; outline-offset: 3px; }
      `}</style>
    </section>
  );
}

const panelStyle = {
  background: "#211b29", border: "1px solid #9b7395", borderRadius: 14,
  padding: 16, color: "#fff", marginBottom: 16, lineHeight: 1.5,
};
const headerStyle = { display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" };
const smallStyle = { fontSize: 14, color: "#f2ddeb", lineHeight: 1.6 };
const bodyStyle = { marginTop: 16, borderTop: "1px solid #72566e", paddingTop: 16 };
const buttonStyle = {
  display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 8,
  border: "1px solid #d4b5ce", borderRadius: 10, background: "#403347",
  color: "white", cursor: "pointer", minHeight: 44, padding: "9px 13px", font: "inherit",
};
const primaryStyle = { ...buttonStyle, border: "2px solid #f2acd2", background: "#6a3a5a", fontWeight: 700 };
