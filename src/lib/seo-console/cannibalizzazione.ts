// Cannibalizzazione SEMANTICA (FASE 09 TER): non basta confrontare gli URL. Due pagine si fanno concorrenza quando rispondono alla stessa
// ricerca: stessa keyword principale, oppure forte sovrapposizione di parole significative tra titolo e keyword, con lo stesso cluster o
// intento. Deterministico, senza modelli: lo stesso ingresso dà sempre lo stesso esito. Se c'è sovrapposizione si preferisce MIGLIORARE
// la pagina esistente invece di crearne una nuova.
import { normalizzaKeyword, paroleDi } from "./crescita";

export type PaginaConfronto = { url: string; titolo: string; keyword?: string | null; cluster?: string | null; intento?: string | null; fonte: "registro" | "cms" | "piano" | "magazine" };
export type Candidato = { titolo: string; keyword?: string | null; cluster?: string | null; intento?: string | null };
export type Sovrapposizione = { url: string; fonte: PaginaConfronto["fonte"]; punteggio: number; motivi: string[] };

export const SOGLIA_CANNIBALIZZAZIONE = 0.5;

/** Radice grezza (prime 6 lettere): «disciplinare»/«disciplinari», «offerta»/«offerte» coincidono. */
const radici = (s: string) => new Set([...paroleDi(s)].map((p) => p.slice(0, 6)));
const jaccard = (a: Set<string>, b: Set<string>) => {
  if (!a.size || !b.size) return 0;
  let n = 0;
  for (const x of a) if (b.has(x)) n++;
  return n / (a.size + b.size - n);
};
/** Quota delle radici del candidato presenti nella pagina (asimmetrica: un titolo breve contenuto in uno lungo è sovrapposto). */
const copertura = (a: Set<string>, b: Set<string>) => {
  if (!a.size) return 0;
  let n = 0;
  for (const x of a) if (b.has(x)) n++;
  return n / a.size;
};

export function sovrapposizione(c: Candidato, p: PaginaConfronto): Sovrapposizione {
  const motivi: string[] = [];
  const kc = c.keyword ? normalizzaKeyword(c.keyword) : "";
  const kp = p.keyword ? normalizzaKeyword(p.keyword) : "";
  let punteggio = 0;
  if (kc && kp && kc === kp) {
    punteggio = 1;
    motivi.push(`stessa keyword principale «${kp}»`);
  } else {
    const a = radici(`${c.titolo} ${c.keyword ?? ""}`);
    const b = radici(`${p.titolo} ${p.keyword ?? ""}`);
    const j = jaccard(a, b);
    const cop = kc ? copertura(radici(kc), b) : 0;
    punteggio = Math.max(j, cop * 0.9);
    if (j >= 0.3) motivi.push(`parole significative in comune (${Math.round(j * 100)}%)`);
    if (cop >= 0.75) motivi.push("la keyword proposta è già coperta dal titolo o dalla keyword della pagina");
    if (c.cluster && p.cluster && normalizzaKeyword(c.cluster) === normalizzaKeyword(p.cluster) && punteggio >= 0.3) {
      punteggio += 0.1;
      motivi.push(`stesso cluster «${p.cluster}»`);
    }
    if (c.intento && p.intento && c.intento === p.intento && punteggio >= 0.3) {
      punteggio += 0.05;
      motivi.push(`stesso intento «${p.intento}»`);
    }
  }
  return { url: p.url, fonte: p.fonte, punteggio: Math.min(1, Math.round(punteggio * 100) / 100), motivi };
}

/** La pagina esistente più sovrapposta, se oltre la soglia (null = nessuna cannibalizzazione). */
export function trovaCannibalizzazione(c: Candidato, pagine: PaginaConfronto[], soglia = SOGLIA_CANNIBALIZZAZIONE): Sovrapposizione | null {
  let migliore: Sovrapposizione | null = null;
  for (const p of pagine) {
    const s = sovrapposizione(c, p);
    if (s.punteggio >= soglia && (!migliore || s.punteggio > migliore.punteggio || (s.punteggio === migliore.punteggio && s.url < migliore.url))) migliore = s;
  }
  return migliore;
}
