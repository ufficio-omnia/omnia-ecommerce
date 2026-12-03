// FASE 09 TER — sovrapposizione semantica degli 8 temi CANDIDATI del Magazine (allegato 57-B, §7) con le pagine già esistenti del sito
// (Master Registry). Deterministico, nessuna rete: stessa funzione usata dal Growth Engine (cannibalizzazione.ts).
// Uso: npx tsx scripts/magazine-sovrapposizioni-09ter.ts
import { sovrapposizione, SOGLIA_CANNIBALIZZAZIONE, type PaginaConfronto } from "../src/lib/seo-console/cannibalizzazione";
import { REGISTRO } from "../src/lib/seo/registro";

const TEMI: { n: number; tema: string; keyword: string }[] = [
  { n: 1, tema: "Come si legge un disciplinare: criteri, sub-criteri, punteggi e soglie", keyword: "come leggere un disciplinare di gara" },
  { n: 2, tema: "Offerta economicamente più vantaggiosa: che cosa dice il Codice e come pesa la parte tecnica", keyword: "offerta economicamente più vantaggiosa" },
  { n: 3, tema: "Relazione tecnica: struttura, limiti di pagine e coerenza con i criteri", keyword: "relazione tecnica gara struttura" },
  { n: 4, tema: "Criteri ambientali minimi (CAM) nelle gare di servizi: dove entrano nell'offerta tecnica", keyword: "criteri ambientali minimi offerta tecnica" },
  { n: 5, tema: "Valutazione dell'offerta tecnica: orientamenti recenti della giustizia amministrativa", keyword: "valutazione offerta tecnica giurisprudenza" },
  { n: 6, tema: "Clausola sociale e cambio appalto: che cosa scrivere nella relazione", keyword: "clausola sociale cambio appalto" },
  { n: 7, tema: "Aggiornamenti del Codice dei contratti: che cosa cambia per chi prepara le offerte", keyword: "novità codice dei contratti" },
  { n: 8, tema: "Soccorso istruttorio e chiarimenti: errori dell'offerta tecnica che non si sanano", keyword: "soccorso istruttorio offerta tecnica" },
];

const pagine: PaginaConfronto[] = REGISTRO.filter((s) => s.stato === "pubblicata").map((s) => ({ url: s.url, titolo: `${s.h1} ${s.title}`, keyword: s.keywordPrincipale, cluster: s.cluster, intento: s.intento, fonte: "registro" }));
const righe: string[] = ["| # | Tema candidato | Pagina esistente più vicina | Punteggio | Esito |", "|---|---|---|---|---|"];
for (const t of TEMI) {
  const migliori = pagine.map((p) => ({ p, s: sovrapposizione({ titolo: t.tema, keyword: t.keyword }, p) })).sort((a, b) => b.s.punteggio - a.s.punteggio);
  const m = migliori[0];
  const esito = m.s.punteggio >= SOGLIA_CANNIBALIZZAZIONE ? "SOVRAPPOSTO: migliorare la pagina esistente o cambiare angolo" : m.s.punteggio >= 0.3 ? "vicino: angolo «notizia/caso» distinto e link alla guida" : "nessuna sovrapposizione rilevante";
  righe.push(`| ${t.n} | ${t.tema} | ${m.p.url} | ${m.s.punteggio.toFixed(2)} | ${esito} |`);
}
console.log(`Soglia di cannibalizzazione: ${SOGLIA_CANNIBALIZZAZIONE} · pagine pubblicate confrontate: ${pagine.length}\n`);
console.log(righe.join("\n"));
