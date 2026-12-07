// AUT-1 BIS — CSV delle pagine di un concorrente (puro, collaudato senza database). Celle neutralizzate contro le formule.
import { paginaDaRiga } from "./esplorazione";
import type { PaginaConcorrenteDb } from "../intelligence-db";

export const MAX_RIGHE = 20_000;
export const cella = (v: unknown) => {
  let s = v === null || v === undefined ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""').replace(/[\r\n]+/g, " ")}"`;
};
export function csvPagine(righe: PaginaConcorrenteDb[]): string {
  const intestazione = ["url", "sezione", "stato", "lastmod", "prima_vista_il", "letta_il", "title", "h1", "h2", "description", "canonical", "lingua", "dati_strutturati", "link_interni", "parole", "funzionalita_livelli", "testo_sospetto"];
  const linee = [intestazione.map(cella).join(";")];
  for (const r of righe) {
    const p = r.dati ? paginaDaRiga(r) : null;
    linee.push(
      [
        r.url,
        r.famiglia,
        !r.attiva ? "rimossa" : r.dati ? "letta" : "acquisita",
        r.lastmod,
        r.prima_vista_il,
        r.letta_il,
        p?.title,
        p?.h1.join(" | "),
        p?.h2.join(" | "),
        p?.description,
        p?.canonical,
        p?.lingua,
        p?.jsonLd.join(" | "),
        p?.linkInterni,
        p?.parole,
        p ? (p.evidenze ? p.evidenze.map((e) => `${e.nome}: ${e.livello}`).join(" | ") : "non classificate (lettura precedente ad AUT-1 BIS)") : "",
        r.iniezione.length ? "sì" : "",
      ]
        .map(cella)
        .join(";"),
    );
  }
  return "﻿" + linee.join("\r\n");
}

