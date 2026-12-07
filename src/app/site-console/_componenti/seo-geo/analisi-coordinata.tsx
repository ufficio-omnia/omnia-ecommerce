"use client";

// Analisi coordinata dei concorrenti (AUT-6A BIS): esplorazione → analisi → proposte «nuove» nel Growth Engine, un passo alla volta,
// per un concorrente o per tutti quelli attivi in sequenza. Le regole (rete, robots.txt, spesa, interruttore) restano nel server e nel
// database; qui solo la concatenazione dei passi, fermabile in ogni momento.
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { passoAnalisiCoordinata } from "../../azioni/seo-esplorazione";

export default function AnalisiCoordinata({ concorrenti, etichetta }: { concorrenti: { id: string; nome: string }[]; etichetta: string }) {
  const router = useRouter();
  const [righe, setRighe] = useState<{ ok: boolean; testo: string }[]>([]);
  const [attivo, setAttivo] = useState(false);
  const fermato = useRef(false);

  async function avvia() {
    if (attivo || concorrenti.length === 0) return;
    setAttivo(true);
    fermato.current = false;
    setRighe([]);
    for (const c of concorrenti) {
      if (fermato.current) break;
      for (let i = 0; i < 40 && !fermato.current; i++) {
        const r = await passoAnalisiCoordinata(c.id, i === 0);
        setRighe((x) => [...x, { ok: r.ok, testo: r.messaggio }]);
        if (!r.continua) break;
      }
    }
    router.refresh();
    setAttivo(false);
  }

  return (
    <div className="cn-seo-modulo">
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button type="button" className="cn-btn primario" disabled={attivo || concorrenti.length === 0} onClick={() => void avvia()}>
          {attivo ? "Analisi coordinata in corso…" : etichetta}
        </button>
        {attivo && (
          <button type="button" className="cn-btn" onClick={() => (fermato.current = true)} title="Ferma dopo il passo in corso: checkpoint e risultati restano">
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
