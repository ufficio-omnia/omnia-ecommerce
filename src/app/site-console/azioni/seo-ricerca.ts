"use server";

// Specialist Research Agent (FASE 09 TER). Modalità A «contenuto» (su richiesta, per un contenuto) e B «notizie» (proposte di temi per il
// Magazine, SOLO su clic: nessun monitoraggio programmato). Regole:
// - ricerca e lettura web limitate alle fonti ufficiali configurate (allowed_domains lato modello, fonteAmmessa lato codice);
// - spesa: configurazione «ricerca» attiva («ATTIVA»), tetto per ricerca, chiave dedicata e tetti del motore; il database ricontrolla
//   tetti mensili e categoria «ricerca» in seo_job_crea; costo effettivo registrato;
// - «Una fonte citata non costituisce da sola una verifica»: ogni fatto viene VERIFICATO dal codice rileggendo la fonte (citazione
//   ritrovata, numeri, norme e date presenti nella citazione). Solo i fatti verificati possono essere approvati da una persona, e solo
//   quelli approvati entrano negli agenti.
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { richiediAdminAzione } from "@/lib/console/accesso";
import { createClient } from "@/lib/supabase/server";
import { trovaCannibalizzazione, type PaginaConfronto } from "@/lib/seo-console/cannibalizzazione";
import { raccogliIngresso } from "@/lib/seo-console/crescita-server";
import { leggiConfigMotore, leggiConfigurazione, leggiMotore, MIGRAZIONE_ASSENTE } from "@/lib/seo-console/intelligence-db";
import { motiviBloccoMotore, PREZZI } from "@/lib/seo-console/motore/fornitori";
import { eseguiRicercaAnthropic, promptRicerca, ricercaSimulata, stimaRicerca, TESTO_FONTE_SIMULATA, VERSIONE_RICERCA, type ModalitaRicerca } from "@/lib/seo-console/ricerca/agente";
import { configRicercaDa, fonteAmmessa, type ConfigRicerca } from "@/lib/seo-console/ricerca/fonti";
import { verificaFatto, type Lettore } from "@/lib/seo-console/ricerca/verifica";
import { scaricatoreSicuro } from "@/lib/seo-console/rete-sicura";
import type { EsitoAzione } from "./seo-geo";

const NON_AUTORIZZATO: EsitoAzione = { ok: false, messaggio: "Non autorizzato." };
const PAG = "/seo-geo/ricerca";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const AGENTE_LETTURA = "OMNIA-SEO-Console/1.1 (verifica delle fonti ufficiali)";
const erroreDb = (e: { code?: string; message?: string }) =>
  MIGRAZIONE_ASSENTE(e.code) ? "Ricerca non disponibile: la migrazione 0149 non è applicata." : e.code === "42501" ? "Serve un amministratore (persona)." : e.code === "PT409" ? "Configurazione modificata nel frattempo: ricarica." : e.code === "P0001" || e.code === "P0002" ? (e.message ?? "Operazione rifiutata.").replace(/^seo:\s*/, "") : "Operazione non riuscita.";

const leggiConfigRicerca = async () => {
  const r = await leggiConfigurazione<Partial<ConfigRicerca>>("ricerca", {});
  return { ...r, valore: configRicercaDa(r.valore) };
};
/** Collaudo locale: motore «simulato» ammesso (SEO_MOTORE_SIMULATO=1 fuori da Vercel e produzione). */
const simulataAmmessa = async () => {
  const { valore } = await leggiConfigMotore();
  return valore.fornitore === "simulato" && motiviBloccoMotore(valore, process.env, 0, 0).length === 0;
};

export async function salvaConfigRicerca(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  if (!(await richiediAdminAzione())) return NON_AUTORIZZATO;
  const attivo = form.get("attivo") === "on";
  if (attivo && String(form.get("conferma") ?? "").trim() !== "ATTIVA") return { ok: false, messaggio: "Per autorizzare ricerche a pagamento e letture reali delle fonti scrivi «ATTIVA»." };
  const modello = String(form.get("modello") ?? "");
  if (!PREZZI[modello]) return { ok: false, messaggio: "Modello non previsto." };
  // fonti: una per riga «dominio | nome | priorità 1-3 | ambito»
  const fonti = String(form.get("fonti") ?? "")
    .split(/\r?\n/)
    .map((r) => r.split("|").map((x) => x.trim()))
    .filter((p) => p[0])
    .map(([dominio, nome, priorita, ambito]) => ({ dominio: dominio.replace(/^https?:\/\//, "").replace(/\/.*$/, "").replace(/^www\./, ""), nome: nome || dominio, priorita: Number(priorita) as 1 | 2 | 3, ambito: ambito ?? "" }));
  const valore = configRicercaDa({ attivo, fonti, modello, maxRicerche: Number(form.get("maxRicerche")), maxLetture: Number(form.get("maxLetture")), maxTokenPagina: Number(form.get("maxTokenPagina")), tettoPerRicercaUsd: Number(String(form.get("tetto") ?? "0").replace(",", ".")) });
  if (!valore.fonti.length) return { ok: false, messaggio: "Serve almeno una fonte ufficiale valida." };
  const rev = String(form.get("revisione") ?? "");
  const { error } = await (await createClient()).rpc("seo_configurazione_salva", { p_chiave: "ricerca", p_revisione: /^\d+$/.test(rev) ? Number(rev) : null, p_valore: valore });
  if (error) return { ok: false, messaggio: erroreDb(error) };
  revalidatePath(PAG);
  return { ok: true, messaggio: `Configurazione salvata: ${valore.fonti.length} fonti, fino a ${valore.maxRicerche} ricerche e ${valore.maxLetture} letture per ricerca, tetto ${valore.tettoPerRicercaUsd} USD. Ricerche reali ${attivo ? "AUTORIZZATE" : "non autorizzate"}.` };
}

export async function avviaRicerca(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  if (!(await richiediAdminAzione())) return NON_AUTORIZZATO;
  const modalita: ModalitaRicerca = form.get("modalita") === "notizie" ? "notizie" : "contenuto";
  const domanda = String(form.get("domanda") ?? "").trim().slice(0, 600);
  if (domanda.length < 8) return { ok: false, messaggio: "Scrivi la domanda o il tema (almeno 8 caratteri)." };
  const { valore: cfg } = await leggiConfigRicerca();
  const { valore: motore } = await leggiConfigMotore();
  const { spesoMeseUsd } = await leggiMotore();
  const simulata = await simulataAmmessa();
  const oggi = new Date().toISOString().slice(0, 10);
  const { sistema, utente } = promptRicerca(modalita, domanda, cfg, oggi);
  const stima = simulata ? 0 : stimaRicerca(cfg, sistema.length + utente.length);
  if (!simulata) {
    const motivi = [
      ...(!cfg.attivo ? ["ricerca a pagamento non autorizzata (configurazione «ricerca»)"] : []),
      ...(!(cfg.tettoPerRicercaUsd > 0) ? ["tetto per ricerca a zero"] : []),
      ...(stima > cfg.tettoPerRicercaUsd ? [`stima ${stima.toFixed(4)} USD oltre il tetto per ricerca (${cfg.tettoPerRicercaUsd} USD): riduci ricerche, letture o token per pagina`] : []),
      ...motiviBloccoMotore({ ...motore, fornitore: "anthropic", modello: cfg.modello }, process.env, spesoMeseUsd, stima),
    ];
    if (motivi.length) return { ok: false, messaggio: `Ricerca ferma: ${[...new Set(motivi)].join("; ")}. Nessuna chiamata, nessun costo.` };
  }
  const db = await createClient();
  const job = await db.rpc("seo_job_crea", { p_pipeline: randomUUID(), p_agente: modalita === "notizie" ? "ricerca-notizie" : "ricerca", p_opportunita: null, p_contenuto: null, p_ingresso: { modalita, domanda, fonti: cfg.fonti.map((f) => f.dominio), maxRicerche: cfg.maxRicerche, maxLetture: cfg.maxLetture }, p_fornitore: simulata ? "simulato" : "anthropic", p_costo_stimato: stima, p_versione: VERSIONE_RICERCA });
  if (job.error) return { ok: false, messaggio: `Ricerca rifiutata dal database: ${erroreDb(job.error)}. Nessuna chiamata.` };
  let esito;
  try {
    esito = simulata ? ricercaSimulata(modalita, domanda, cfg) : await eseguiRicercaAnthropic(process.env.SEO_MOTORE_ANTHROPIC_KEY ?? "", modalita, domanda, cfg, oggi);
  } catch (e) {
    await db.rpc("seo_job_esito", { p_id: job.data, p_stato: "fallito", p_uscita: null, p_errore: String((e as Error).message ?? e).slice(0, 300), p_costo: 0 });
    return { ok: false, messaggio: `Ricerca non riuscita: ${String((e as Error).message ?? e).slice(0, 200)}.` };
  }
  const reg = await db.rpc("seo_ricerca_registra", { p_modalita: modalita, p_domanda: domanda, p_fornitore: simulata ? "simulato" : "anthropic", p_job: job.data, p_fonti: esito.fontiConsultate, p_proposte: esito.proposte, p_ricerche: esito.ricercheWeb, p_letture: esito.lettureWeb, p_costo: esito.costoUsd, p_simulata: simulata, p_fatti: esito.fatti });
  await db.rpc("seo_job_esito", { p_id: job.data, p_stato: reg.error ? "fallito" : "completato", p_uscita: { fatti: esito.fatti.length, proposte: esito.proposte.length, scarti: esito.scarti, dettaglio: esito.dettaglio, simulata }, p_errore: reg.error ? "registrazione non riuscita" : null, p_costo: esito.costoUsd });
  if (reg.error) return { ok: false, messaggio: erroreDb(reg.error) };
  revalidatePath(PAG);
  return { ok: true, messaggio: `Ricerca ${simulata ? "SIMULATA" : "completata"}: ${esito.fatti.length} fatti da verificare, ${esito.proposte.length} proposte, ${esito.scarti.length} scarti (${esito.scarti.slice(0, 2).join("; ") || "nessuno"}). ${esito.ricercheWeb} ricerche, ${esito.lettureWeb} letture, costo ${esito.costoUsd.toFixed(4)} USD. Ora avvia la verifica.` };
}

/** Verifica DETERMINISTICA di tutti i fatti «da verificare» di una ricerca: rilettura sicura della fonte e confronto. */
export async function verificaRicerca(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  if (!(await richiediAdminAzione())) return NON_AUTORIZZATO;
  const id = String(form.get("ricerca") ?? "");
  if (!UUID.test(id)) return { ok: false, messaggio: "Ricerca non valida." };
  const db = await createClient();
  const { data: r } = await db.from("seo_ricerche").select("id, simulata").eq("id", id).maybeSingle();
  if (!r) return { ok: false, messaggio: "Ricerca inesistente." };
  const { valore: cfg } = await leggiConfigRicerca();
  let leggi: Lettore;
  if (r.simulata) leggi = async () => ({ stato: 200, testo: TESTO_FONTE_SIMULATA });
  else if (!cfg.attivo) return { ok: false, messaggio: "Letture reali delle fonti non autorizzate (configurazione «ricerca»): nessuna richiesta." };
  else
    leggi = async (url, domini) => {
      const x = await scaricatoreSicuro(domini, AGENTE_LETTURA, { maxByte: 4_000_000 })(url);
      return { stato: x.stato, testo: x.testo, blocco: x.blocco };
    };
  const { data: fatti, error } = await db.from("seo_ricerca_fatti").select("id, testo, citazione, url").eq("ricerca_id", id).eq("verifica", "da_verificare").limit(80);
  if (error) return { ok: false, messaggio: erroreDb(error) };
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
    if (s.error) return { ok: false, messaggio: erroreDb(s.error) };
  }
  revalidatePath(PAG);
  return { ok: true, messaggio: `Verifica completata (${cachePagine.size} pagine lette${r.simulata ? ", SIMULATE" : ""}): ${Object.entries(conteggi).map(([k, n]) => `${n} ${k.replace(/_/g, " ")}`).join(", ") || "nessun fatto da verificare"}. Solo i verificati possono essere approvati.` };
}

export async function rivediFatto(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  if (!(await richiediAdminAzione())) return NON_AUTORIZZATO;
  const id = Number(form.get("fatto"));
  const esito = String(form.get("esito") ?? "");
  if (!Number.isInteger(id) || !["approvato", "respinto"].includes(esito)) return { ok: false, messaggio: "Richiesta non valida." };
  const { error } = await (await createClient()).rpc("seo_ricerca_fatto_rivedi", { p_fatto: id, p_esito: esito });
  if (error) return { ok: false, messaggio: erroreDb(error) };
  revalidatePath(PAG);
  return { ok: true, messaggio: esito === "approvato" ? "Fatto approvato: ora gli agenti possono usarlo." : "Fatto respinto." };
}

/** Modalità B: una proposta di tema diventa un'opportunità «magazine» del Growth Engine (decide poi una persona). Mai pubblicazione. */
export async function proponiTemaMagazine(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  if (!(await richiediAdminAzione())) return NON_AUTORIZZATO;
  const id = String(form.get("ricerca") ?? "");
  const i = Number(form.get("indice"));
  if (!UUID.test(id) || !Number.isInteger(i) || i < 0 || i > 40) return { ok: false, messaggio: "Richiesta non valida." };
  const db = await createClient();
  const { data: r } = await db.from("seo_ricerche").select("id, modalita, proposte, simulata, creata_il").eq("id", id).maybeSingle();
  const p = (r?.proposte as { tema: string; perche: string; fonti: string[] }[] | undefined)?.[i];
  if (!r || r.modalita !== "notizie" || !p) return { ok: false, messaggio: "Proposta inesistente." };
  const { valore: cfg } = await leggiConfigRicerca();
  const fonti = p.fonti.filter((u) => fonteAmmessa(u, cfg.fonti));
  if (!fonti.length) return { ok: false, messaggio: "La proposta non ha fonti ufficiali ammesse: non entra nel Growth Engine." };
  const { ingresso } = await raccogliIngresso();
  const confronto: PaginaConfronto[] = [...ingresso.pagine.map((x) => ({ url: x.url, titolo: x.titolo, fonte: (x.magazine ? "magazine" : "registro") as PaginaConfronto["fonte"] })), ...(ingresso.vociPiano ?? []).map((v) => ({ url: v.url, titolo: v.keyword ?? v.url, keyword: v.keyword, fonte: "piano" as const }))];
  const doppio = trovaCannibalizzazione({ titolo: p.tema }, confronto);
  const data = String(r.creata_il).slice(0, 10);
  const riga = {
    chiave: `ai:ricerca:${id}:${i}`,
    origine: "magazine",
    tipo: doppio && doppio.fonte !== "piano" ? "aggiornamento" : "magazine",
    titolo: `${r.simulata ? "[SIMULATA] " : ""}${p.tema}`.slice(0, 200),
    urlProposto: doppio && doppio.fonte !== "piano" ? doppio.url : null,
    keyword: null,
    evidenze: [...fonti.slice(0, 4).map((u) => ({ fonte: "Ricerca specialistica (fonte ufficiale)", testo: `${p.perche.slice(0, 200)} (${u})`, data })), ...(doppio ? [{ fonte: "Cannibalizzazione semantica", testo: `sovrapposizione ${doppio.punteggio.toFixed(2)} con ${doppio.url}: ${doppio.motivi.join(", ")}`, data }] : [])],
    priorita: "P3",
    livello: "ai",
    motivazione: `Tema proposto dalla ricerca (modalità notizie). Autore «A cura di OMNIA AI»; serve approvazione umana prima di ogni bozza.${doppio && doppio.fonte === "piano" ? ` Attenzione: simile a una voce del piano (${doppio.url}).` : ""}`,
  };
  const { data: n, error } = await db.rpc("seo_opportunita_registra", { p_righe: [riga] });
  if (error) return { ok: false, messaggio: erroreDb(error) };
  revalidatePath("/seo-geo/piano/opportunita");
  return { ok: true, messaggio: Number(n) ? `Tema registrato nel Growth Engine come ${riga.tipo === "aggiornamento" ? `aggiornamento di ${riga.urlProposto}` : "proposta per il Magazine"}.` : "Tema già presente nel Growth Engine." };
}
