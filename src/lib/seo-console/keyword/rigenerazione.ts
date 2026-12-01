// Rigenerazione controllata del Keyword Master e confronto tra versioni (FASE 08 BIS). Solo server, nessuna rete, nessuna AI.
//
// - Il motore è lo stesso del comando keyword:elabora (costruisciMaster) con la lista strategica SEMPRE inclusa.
// - Ogni riga originale deve comparire una e una sola volta nel Master (tracciabilità): altrimenti la rigenerazione è rifiutata.
// - Il confronto con la versione attiva elenca aggiunte, rimozioni, volumi, priorità, varianti, conflitti di pagina e anomalie; le voci
//   STRATEGICHE che sparirebbero sono segnalate a parte e bloccano l'attivazione senza una conferma specifica.
// - Deterministico: stesse fonti e stessa lista → stesso Master (stesse impronte), quindi rigenerare due volte non cambia nulla.
import { createHash } from "node:crypto";
import { funzionalita } from "@/lib/seo/funzionalita";
import { leggiEsportazione, sha256 } from "@/lib/seo/keyword-intelligence/importatore";
import { costruisciMaster, type Statistiche } from "@/lib/seo/keyword-intelligence/motore";
import { chiaveOrtografica } from "@/lib/seo/keyword-intelligence/normalizza";
import { IMPRONTA_STRATEGICHE, LISTA_STRATEGICA } from "@/lib/seo/keyword-intelligence/strategiche";
import type { FonteKeyword, KeywordMaster, RigaKeyword, Volume } from "@/lib/seo/keyword-intelligence/tipi";

export const VERSIONE_MOTORE = "keyword-intelligence 1.1 (FASE 08 BIS)";

export type FonteConFile = { fonte: FonteKeyword; contenuto: Buffer };

export type Conteggi = {
  righeOriginali: number;
  keywordDistinte: number;
  gruppi: number;
  voci: number;
  varianti: number;
  variantiConDomandaPropria: number;
  soloListaStrategica: number;
  volumeNonDisponibile: number;
  fonti: number;
  duplicatiIdentici: number;
  coppieSimiliIntentoDiverso: number;
  /** Voci P1–P3 senza pagina associata (opportunità). */
  senzaPagina: number;
  /** Pagine con più voci assegnate (le prime 30): per «pagine da potenziare». */
  vociPerPagina: [string, number][];
  perPriorita: Record<string, number>;
  cluster: number;
};

/** Riepilogo calcolato UNA volta alla rigenerazione e salvato con la versione: aprire la pagina non rilegge il Master intero. */
export function conteggiDa(master: KeywordMaster[], statistiche: Statistiche, fonti: number): Conteggi {
  const varianti = master.flatMap((m) => m.varianti);
  const perPagina = new Map<string, number>();
  for (const k of master) if (k.paginaAssociata) perPagina.set(k.paginaAssociata, (perPagina.get(k.paginaAssociata) ?? 0) + 1);
  const perPriorita: Record<string, number> = {};
  for (const k of master) perPriorita[k.priorita] = (perPriorita[k.priorita] ?? 0) + 1;
  return {
    righeOriginali: statistiche.righeTotali,
    keywordDistinte: statistiche.keywordOriginaliDistinte,
    gruppi: statistiche.gruppi,
    voci: master.length,
    varianti: varianti.length,
    variantiConDomandaPropria: varianti.filter((v) => v.domandaDistinta).length,
    soloListaStrategica: statistiche.soloListaStrategica,
    volumeNonDisponibile: statistiche.volumeNonDisponibile,
    fonti,
    duplicatiIdentici: statistiche.duplicatiIdentici,
    coppieSimiliIntentoDiverso: statistiche.coppieSimiliIntentoDiverso,
    senzaPagina: master.filter((k) => !k.paginaAssociata && k.priorita !== "P4").length,
    vociPerPagina: [...perPagina].sort((a, b) => b[1] - a[1]).slice(0, 30),
    perPriorita,
    cluster: new Set(master.map((k) => k.cluster)).size,
  };
}

export type Rigenerazione = { master: KeywordMaster[]; statistiche: Statistiche; conteggi: Conteggi; improntaStrategiche: string; versioneMotore: string; impronta: string };

export class ErroreRigenerazione extends Error {}

export function rigenera(fonti: FonteConFile[]): Rigenerazione {
  if (!fonti.length) throw new ErroreRigenerazione("Nessuna fonte approvata: niente da elaborare.");
  const righe: RigaKeyword[] = [];
  for (const f of fonti) {
    if (sha256(f.contenuto) !== f.fonte.checksumSha256) throw new ErroreRigenerazione(`Il file di ${f.fonte.id} non corrisponde al suo checksum: originale modificato.`);
    righe.push(...leggiEsportazione(f.contenuto, f.fonte.id).righe);
  }
  const { master, statistiche } = costruisciMaster({ fonti: fonti.map((f) => f.fonte), righe, listaStrategica: LISTA_STRATEGICA, statoFunzionalita: (id) => funzionalita(id)?.commerciale });
  const tracciate = master.flatMap((m) => [...m.righeRappresentativa, ...m.varianti.flatMap((v) => v.righe)]);
  const attese = new Set(righe.map((r) => `${r.fonteId}:${r.riga}`));
  if (tracciate.length !== attese.size || new Set(tracciate).size !== attese.size || tracciate.some((t) => !attese.has(t))) {
    throw new ErroreRigenerazione(`Tracciabilità rotta: ${tracciate.length} righe tracciate su ${attese.size}. Rigenerazione rifiutata.`);
  }
  const conteggi = conteggiDa(master, statistiche, fonti.length);
  const impronta = createHash("sha256").update(JSON.stringify(master)).digest("hex");
  return { master, statistiche, conteggi, improntaStrategiche: IMPRONTA_STRATEGICHE, versioneMotore: VERSIONE_MOTORE, impronta };
}

const vtesto = (v: Volume | null) => (v === null ? "n.d." : v.tipo === "esatto" ? String(v.valore) : `${v.min}–${v.max}`);

export type Confronto = {
  aggiunte: string[];
  rimosse: string[];
  volumi: { keyword: string; prima: string; dopo: string }[];
  priorita: { keyword: string; prima: string; dopo: string }[];
  varianti: { keyword: string; prima: number; dopo: number }[];
  conflitti: { keyword: string; prima: string | null; dopo: string | null }[];
  /** Voci strategiche che SPARIREBBERO davvero: nessuno dei loro testi (forma o varianti) resta nel nuovo Master. */
  strategicheRimosse: string[];
  /** Voci strategiche ancora presenti ma con un'altra forma rappresentativa (raggruppamento cambiato). */
  strategicheRistrutturate: string[];
  duplicatiNuovi: number;
  anomalie: string[];
  identico: boolean;
};

/** Confronto per keyword (forma normalizzata) tra la versione attiva e la nuova. Elenchi troncati a 200 voci (il totale è nei numeri). */
export function confronta(prima: KeywordMaster[] | null, dopo: Rigenerazione): Confronto {
  const p = new Map((prima ?? []).map((k) => [k.keywordNormalizzata, k]));
  const d = new Map(dopo.master.map((k) => [k.keywordNormalizzata, k]));
  const aggiunte = [...d.keys()].filter((k) => !p.has(k));
  const rimosse = [...p.keys()].filter((k) => !d.has(k));
  const comuni = [...d.keys()].filter((k) => p.has(k));
  const volumi = comuni.filter((k) => vtesto(p.get(k)!.volumeMedioMensile) !== vtesto(d.get(k)!.volumeMedioMensile)).map((k) => ({ keyword: d.get(k)!.keyword, prima: vtesto(p.get(k)!.volumeMedioMensile), dopo: vtesto(d.get(k)!.volumeMedioMensile) }));
  const priorita = comuni.filter((k) => p.get(k)!.priorita !== d.get(k)!.priorita).map((k) => ({ keyword: d.get(k)!.keyword, prima: p.get(k)!.priorita, dopo: d.get(k)!.priorita }));
  const varianti = comuni.filter((k) => p.get(k)!.varianti.length !== d.get(k)!.varianti.length).map((k) => ({ keyword: d.get(k)!.keyword, prima: p.get(k)!.varianti.length, dopo: d.get(k)!.varianti.length }));
  const conflitti = comuni.filter((k) => p.get(k)!.paginaAssociata !== d.get(k)!.paginaAssociata).map((k) => ({ keyword: d.get(k)!.keyword, prima: p.get(k)!.paginaAssociata, dopo: d.get(k)!.paginaAssociata }));
  // copertura della lista strategica con la chiave ortografica del motore («d'appalto» = «appalto»): una voce è PERSA se era rappresentata
  // prima (forma o variante) e non lo è più; RISTRUTTURATA se la sua scheda è cambiata ma la voce è ancora nel Master
  const chiavi = (master: KeywordMaster[]) => new Set(master.flatMap((m) => [m.keyword, ...m.varianti.map((v) => v.keyword)].map(chiaveOrtografica)));
  const cPrima = chiavi(prima ?? []);
  const cDopo = chiavi(dopo.master);
  const strategicheRimosse = LISTA_STRATEGICA.map((v) => v.keyword).filter((k) => cPrima.has(chiaveOrtografica(k)) && !cDopo.has(chiaveOrtografica(k)));
  const strategicheRistrutturate = rimosse.map((k) => p.get(k)!).filter((k) => k.dallaListaStrategica && cDopo.has(chiaveOrtografica(k.keyword))).map((k) => k.keyword);
  const anomalie = [...dopo.statistiche.anomalieMetriche];
  if (prima && dopo.conteggi.voci < prima.length * 0.9) anomalie.push(`Il Master scende da ${prima.length} a ${dopo.conteggi.voci} voci (oltre il 10% in meno): controllare le fonti.`);
  const taglia = <T>(x: T[]) => x.slice(0, 200);
  return {
    aggiunte: taglia(aggiunte.map((k) => d.get(k)!.keyword)),
    rimosse: taglia(rimosse.map((k) => p.get(k)!.keyword)),
    volumi: taglia(volumi),
    priorita: taglia(priorita),
    varianti: taglia(varianti),
    conflitti: taglia(conflitti),
    strategicheRimosse,
    strategicheRistrutturate,
    duplicatiNuovi: dopo.statistiche.duplicatiIdentici,
    anomalie,
    identico: aggiunte.length === 0 && rimosse.length === 0 && volumi.length === 0 && priorita.length === 0 && varianti.length === 0 && conflitti.length === 0,
  };
}

export const numeriConfronto = (c: Confronto) => ({ aggiunte: c.aggiunte.length, rimosse: c.rimosse.length, volumi: c.volumi.length, priorita: c.priorita.length, varianti: c.varianti.length, conflitti: c.conflitti.length, strategicheRimosse: c.strategicheRimosse.length });

/** Testo di ricerca della voce (keyword + varianti, minuscolo): colonna «ricerca» del database. */
export const testoRicerca = (k: KeywordMaster) => [k.keyword, ...k.varianti.map((v) => v.keyword)].join(" | ").toLowerCase().slice(0, 2000);
export const volumeOrdinabile = (v: Volume | null) => (v === null ? null : v.tipo === "esatto" ? v.valore : v.min);
