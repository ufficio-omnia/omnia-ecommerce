"use client";

// Avanzamento di un'elaborazione «in corso» (AUT-6A BIS): richiama un passo alla volta finché l'elaborazione resta in corso. Si ferma da
// sola alle sospensioni (verifica delle fonti, approvazione del Visual), agli errori, al blocco amministrativo e al termine. Nessuna
// regola qui: gettone, spesa autorizzata e interruttore li controlla il database a ogni passo (doppia scheda = conflitto, non doppio lavoro).
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { avanzaElaborazione } from "../../azioni/seo-elaborazione";

export default function AvanzamentoElaborazione({ id, automatico }: { id: string; automatico: boolean }) {
  const router = useRouter();
  const [righe, setRighe] = useState<{ ok: boolean; testo: string }[]>([]);
  const [attivo, setAttivo] = useState(false);
  const fermato = useRef(false);
  const partito = useRef(false);

  async function prosegui() {
    if (attivo) return;
    setAttivo(true);
    fermato.current = false;
    for (let i = 0; i < 20 && !fermato.current; i++) {
      const r = await avanzaElaborazione(id);
      setRighe((x) => [...x, { ok: r.ok, testo: r.messaggio }]);
      router.refresh();
      if (!r.continua) break;
    }
    setAttivo(false);
  }

  useEffect(() => {
    if (automatico && !partito.current) {
      partito.current = true;
      void prosegui();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [automatico]);

  return (
    <div className="cn-seo-modulo">
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button type="button" className="cn-btn primario" disabled={attivo} onClick={() => void prosegui()}>
          {attivo ? "Passi in esecuzione…" : "Prosegui con i passi"}
        </button>
        {attivo && (
          <button type="button" className="cn-btn" onClick={() => (fermato.current = true)} title="Ferma dopo il passo in corso (il passo in corso si conclude e resta registrato)">
            Ferma dopo questo passo
          </button>
        )}
      </div>
      {righe.length > 0 && (
        <ol className="cn-seo-elenco" role="status">
          {righe.map((r, i) => (
            <li key={i} className={r.ok ? undefined : "cn-seo-problemi"}>
              {r.testo}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
