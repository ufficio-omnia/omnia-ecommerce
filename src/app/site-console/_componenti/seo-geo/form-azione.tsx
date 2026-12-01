"use client";

import { useActionState, type ReactNode } from "react";
import type { EsitoAzione } from "../../azioni/seo-geo";

// Modulo generico per le azioni della sezione SEO & GEO: invia, disattiva il pulsante durante l'invio, mostra l'esito. Nessuna logica:
// le regole (amministratore, conferme, controlli) stanno tutte nelle azioni del server.
export default function FormAzione({
  azione,
  etichetta,
  children,
  secondario = false,
  multipart = false,
}: {
  azione: (s: EsitoAzione | null, f: FormData) => Promise<EsitoAzione>;
  etichetta: string;
  children?: ReactNode;
  secondario?: boolean;
  multipart?: boolean;
}) {
  const [esito, invia, inCorso] = useActionState(azione, null);
  return (
    <form action={invia} className="cn-seo-modulo" encType={multipart ? "multipart/form-data" : undefined}>
      {children}
      <div>
        <button type="submit" className={`cn-btn${secondario ? "" : " primario"}`} disabled={inCorso}>
          {inCorso ? "Attendi…" : etichetta}
        </button>
      </div>
      {esito && (
        <p role="status" className={esito.ok ? "cn-seo-fonte" : "cn-seo-problemi"} style={esito.ok ? { color: "var(--cn-ok)" } : undefined}>
          {esito.messaggio}
        </p>
      )}
      {esito && "anteprima" in esito && esito.anteprima ? <AnteprimaCsv a={esito.anteprima as Record<string, unknown>} /> : null}
    </form>
  );
}

function AnteprimaCsv({ a }: { a: Record<string, unknown> }) {
  const errori = (a.errori as string[]) ?? [];
  const avvisi = (a.avvisi as string[]) ?? [];
  const campione = (a.campione as { keyword: string; volume: string; concorrenza: string }[]) ?? [];
  return (
    <div className="cn-seo-stato" style={{ display: "block" }}>
      <p>
        Anteprima: {String(a.righe ?? "—")} righe · codifica {String(a.codifica ?? "—")} · separatore {String(a.separatore ?? "—")} · SHA-256 <span className="cn-seo-codice">{String(a.sha256).slice(0, 16)}…</span>
      </p>
      {errori.length > 0 && (
        <ul className="cn-seo-problemi">
          {errori.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}
      {avvisi.length > 0 && (
        <ul className="cn-seo-elenco">
          {avvisi.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}
      {campione.length > 0 && (
        <table className="cn-tab" style={{ marginTop: 8 }}>
          <thead>
            <tr>
              <th>Keyword</th>
              <th className="num">Volume</th>
              <th>Concorrenza Ads</th>
            </tr>
          </thead>
          <tbody>
            {campione.map((r, i) => (
              <tr key={i}>
                <td>{r.keyword}</td>
                <td className="num">{r.volume}</td>
                <td>{r.concorrenza}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
