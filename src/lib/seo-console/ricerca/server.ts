// Nucleo SERVER della ricerca specialistica (FASE 09 TER), condiviso dalla pagina Ricerca e dall'elaborazione orchestrata (AUT-6A BIS).
// Stesse regole di prima: fonti ufficiali configurate, spesa solo con «ricerca» attiva e tetti, fornitore simulato solo nel collaudo
// locale, verifica DETERMINISTICA dei fatti (rilettura sicura della fonte). Nessuna approvazione qui: i fatti li approva una persona.
// AUT-2: protezioni economiche di AUT-5 — un job editoriale a pagamento dall'esito incerto blocca nuove ricerche; due avvii simultanei non
// producono mai due chiamate; un errore registra il costo NOTO oppure INCERTO (null, prenotazione mantenuta), mai zero per difetto;
// nessun nuovo tentativo automatico; scadenza assoluta sotto il limite della funzione (pagine Ricerca ed Elaborazioni: 800 s).
import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { leggiConfigMotore, leggiConfigurazione, leggiMotore, MIGRAZIONE_ASSENTE } from "../intelligence-db";
import { AGENTI_EDITORIALI, costoDaErrore } from "../motore/esecuzione-strategica";
import { motiviBloccoMotore } from "../motore/fornitori";
import { bloccoIncertiEditoriali } from "../motore/porta-job-db";
import { scaricatoreSicuro } from "../rete-sicura";
import { eseguiRicercaAnthropic, promptRicerca, ricercaSimulata, SCADENZA_RICERCA_MS, stimaRicerca, TESTO_FONTE_SIMULATA, VERSIONE_RICERCA, type ModalitaRicerca } from "./agente";
import { configRicercaDa, type ConfigRicerca } from "./fonti";
import { verificaFatto, type Lettore } from "./verifica";

const AGENTE_LETTURA = "OMNIA-SEO-Console/1.1 (verifica delle fonti ufficiali)";
export const erroreRicercaDb = (e: { code?: string; message?: string }) =>
  MIGRAZIONE_ASSENTE(e.code) ? "Ricerca non disponibile: la migrazione 0149 non è applicata." : e.code === "42501" ? "Serve un amministratore (persona)." : e.code === "PT409" ? "Configurazione modificata nel frattempo: ricarica." : e.code === "P0001" || e.code === "P0002" ? (e.message ?? "Operazione rifiutata.").replace(/^seo:\s*/, "") : "Operazione non riuscita.";

/** Lettura reale di una fonte: la STESSA per la ricerca e per la verifica (rete sicura, solo domini ammessi, nessun costo AI). */
const lettoreFonti: Lettore = async (url, domini) => {
  const x = await scaricatoreSicuro(domini, AGENTE_LETTURA, { maxByte: 4_000_000 })(url);
  return { stato: x.stato, testo: x.testo, blocco: x.blocco };
};

export const leggiConfigRicerca = async () => {
  const r = await leggiConfigurazione<Partial<ConfigRicerca>>("ricerca", {});
  return { ...r, valore: configRicercaDa(r.valore) };
};
/** Collaudo locale: motore «simulato» ammesso (SEO_MOTORE_SIMULATO=1 fuori da Vercel e produzione). */
export const ricercaSimulataAmmessa = async () => {
  const { valore } = await leggiConfigMotore();
  return valore.fornitore === "simulato" && motiviBloccoMotore(valore, process.env, 0, 0).length === 0;
};

/** Stima della ricerca (0 se simulata) e motivi di blocco, senza nessuna chiamata. */
export async function preventivoRicerca(modalita: ModalitaRicerca, domanda: string): Promise<{ stima: number; simulata: boolean; motivi: string[] }> {
  const { valore: cfg } = await leggiConfigRicerca();
  const { valore: motore } = await leggiConfigMotore();
  const { spesoMeseUsd } = await leggiMotore();
  const simulata = await ricercaSimulataAmmessa();
  const { sistema, utente } = promptRicerca(modalita, domanda, cfg, new Date().toISOString().slice(0, 10));
  const stima = simulata ? 0 : stimaRicerca(cfg, sistema.length + utente.length);
  const motivi = simulata
    ? []
    : [
        ...(!cfg.attivo ? ["ricerca a pagamento non autorizzata (configurazione «ricerca»)"] : []),
        ...(!(cfg.tettoPerRicercaUsd > 0) ? ["tetto per ricerca a zero"] : []),
        ...(stima > cfg.tettoPerRicercaUsd ? [`stima ${stima.toFixed(4)} USD oltre il tetto per ricerca (${cfg.tettoPerRicercaUsd} USD): riduci ricerche, letture o token per pagina`] : []),
        ...motiviBloccoMotore({ ...motore, fornitore: "anthropic", modello: cfg.modello }, process.env, spesoMeseUsd, stima),
      ];
  return { stima, simulata, motivi: [...new Set(motivi)] };
}

export type EsitoRicerca = { ok: true; ricerca: string; fatti: number; proposte: number; scarti: string[]; ricercheWeb: number; lettureWeb: number; costoUsd: number; simulata: boolean } | { ok: false; messaggio: string };

/** Esegue UNA ricerca. «pipeline» e «opportunita» legano il job all'elaborazione (il database ricontrolla spesa e approvazione). */
export async function eseguiRicerca(db: SupabaseClient, modalita: ModalitaRicerca, domanda: string, legami: { pipeline?: string; opportunita?: string | null } = {}): Promise<EsitoRicerca> {
  const { valore: cfg } = await leggiConfigRicerca();
  const inizio = Date.now();
  const { stima, simulata, motivi } = await preventivoRicerca(modalita, domanda);
  if (motivi.length) return { ok: false, messaggio: `Ricerca ferma: ${motivi.join("; ")}. Nessuna chiamata, nessun costo.` };
  if (!simulata) {
    const blocco = await bloccoIncertiEditoriali(db);
    if (blocco) return { ok: false, messaggio: blocco };
  }
  const oggi = new Date().toISOString().slice(0, 10);
  const job = await db.rpc("seo_job_crea", { p_pipeline: legami.pipeline ?? randomUUID(), p_agente: modalita === "notizie" ? "ricerca-notizie" : "ricerca", p_opportunita: legami.opportunita ?? null, p_contenuto: null, p_ingresso: { modalita, domanda, fonti: cfg.fonti.map((f) => f.dominio), maxRicerche: cfg.maxRicerche, maxLetture: cfg.maxLetture }, p_fornitore: simulata ? "simulato" : "anthropic", p_costo_stimato: stima, p_versione: VERSIONE_RICERCA });
  if (job.error) return { ok: false, messaggio: `Ricerca rifiutata dal database: ${erroreRicercaDb(job.error)}. Nessuna chiamata.` };
  if (!simulata) {
    // due avvii quasi simultanei superano entrambi il primo controllo: dopo la prenotazione, se esiste un ALTRO job editoriale aperto, questo
    // si chiude a costo zero certo PRIMA della chiamata (nessuna richiesta partita). Nel caso peggiore si fermano entrambi: mai due chiamate.
    const altri = await db.from("seo_job_agenti").select("id").in("stato", ["in_coda", "in_esecuzione"]).in("agente", [...AGENTI_EDITORIALI]).not("fornitore", "in", "(simulato,deterministico)").neq("id", job.data).limit(1);
    const ostacolo = altri.error ? "impossibile verificare le richieste in corso" : altri.data?.length ? "un'altra richiesta editoriale a pagamento è in corso" : null;
    if (ostacolo || (await db.rpc("seo_job_esito", { p_id: job.data, p_stato: "in_esecuzione", p_uscita: null, p_errore: null, p_costo: null })).error) {
      await db.rpc("seo_job_esito", { p_id: job.data, p_stato: "fallito", p_uscita: null, p_errore: `non avviata: ${ostacolo ?? "stato non registrato"} (nessuna richiesta partita)`, p_costo: 0 });
      return { ok: false, messaggio: `Ricerca non avviata: ${ostacolo ?? "impossibile segnare il job «in esecuzione»"}. Nessuna richiesta partita, nessun costo.` };
    }
  }
  let esito;
  try {
    esito = simulata ? ricercaSimulata(modalita, domanda, cfg) : await eseguiRicercaAnthropic(process.env.SEO_MOTORE_ANTHROPIC_KEY ?? "", modalita, domanda, cfg, oggi, { leggi: lettoreFonti, tettoUsd: stima, scadenzaMs: inizio + SCADENZA_RICERCA_MS });
  } catch (e) {
    const costo = simulata ? 0 : costoDaErrore(e);
    const testo = String((e as Error)?.message ?? e).slice(0, 300);
    const reg = await db.rpc("seo_job_esito", { p_id: job.data, p_stato: "fallito", p_uscita: null, p_errore: testo, p_costo: costo });
    const quanto = costo === null ? " Costo INCERTO: la prenotazione resta conteggiata e blocca nuove richieste editoriali a pagamento fino alla riconciliazione del titolare." : costo > 0 ? ` Costo: ${costo.toFixed(4)} USD.` : " Nessun costo.";
    return { ok: false, messaggio: `Ricerca non riuscita: ${testo.slice(0, 200)}.${quanto}${reg.error ? " Esito NON registrato: il job resta aperto con la prenotazione." : ""} Nessun nuovo tentativo automatico.` };
  }
  const reg = await db.rpc("seo_ricerca_registra", { p_modalita: modalita, p_domanda: domanda, p_fornitore: simulata ? "simulato" : "anthropic", p_job: job.data, p_fonti: esito.fontiConsultate, p_proposte: esito.proposte, p_ricerche: esito.ricercheWeb, p_letture: esito.lettureWeb, p_costo: esito.costoUsd, p_simulata: simulata, p_fatti: esito.fatti });
  await db.rpc("seo_job_esito", { p_id: job.data, p_stato: reg.error ? "fallito" : "completato", p_uscita: { fatti: esito.fatti.length, proposte: esito.proposte.length, scarti: esito.scarti, dettaglio: esito.dettaglio, simulata }, p_errore: reg.error ? "registrazione non riuscita" : null, p_costo: esito.costoUsd });
  if (reg.error) return { ok: false, messaggio: erroreRicercaDb(reg.error) };
  return { ok: true, ricerca: String(reg.data), fatti: esito.fatti.length, proposte: esito.proposte.length, scarti: esito.scarti, ricercheWeb: esito.ricercheWeb, lettureWeb: esito.lettureWeb, costoUsd: esito.costoUsd, simulata };
}

/** Verifica DETERMINISTICA dei fatti «da verificare» di una ricerca (rilettura sicura della fonte, una volta per pagina). */
export async function verificaFattiRicerca(db: SupabaseClient, id: string): Promise<{ ok: true; conteggi: Record<string, number>; pagine: number; simulata: boolean } | { ok: false; messaggio: string }> {
  const { data: r } = await db.from("seo_ricerche").select("id, simulata").eq("id", id).maybeSingle();
  if (!r) return { ok: false, messaggio: "Ricerca inesistente." };
  const { valore: cfg } = await leggiConfigRicerca();
  let leggi: Lettore;
  if (r.simulata) leggi = async () => ({ stato: 200, testo: TESTO_FONTE_SIMULATA });
  else if (!cfg.attivo) return { ok: false, messaggio: "Letture reali delle fonti non autorizzate (configurazione «ricerca»): nessuna richiesta." };
  else leggi = lettoreFonti;
  const { data: fatti, error } = await db.from("seo_ricerca_fatti").select("id, testo, citazione, url").eq("ricerca_id", id).eq("verifica", "da_verificare").limit(80);
  if (error) return { ok: false, messaggio: erroreRicercaDb(error) };
  const conteggi: Record<string, number> = {};
  const cachePagine = new Map<string, Awaited<ReturnType<Lettore>>>();
  const leggiUnaVolta: Lettore = async (url, d) => {
    if (!cachePagine.has(url)) cachePagine.set(url, await leggi(url, d));
    return cachePagine.get(url)!;
  };
  for (const f of (fatti ?? []) as { id: number; testo: string; citazione: string; url: string }[]) {
    const v = await verificaFatto(f, cfg.fonti, leggiUnaVolta);
    conteggi[v.esito] = (conteggi[v.esito] ?? 0) + 1;
    const s = await db.rpc("seo_ricerca_verifica", { p_fatto: f.id, p_esito: v.esito, p_dettaglio: v.dettaglio.slice(0, 300) });
    if (s.error) return { ok: false, messaggio: erroreRicercaDb(s.error) };
  }
  return { ok: true, conteggi, pagine: cachePagine.size, simulata: !!r.simulata };
}
