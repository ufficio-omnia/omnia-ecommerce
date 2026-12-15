// Revisione A1 delle pagine del registro (AUT-2 BIS): parte server. Solo letture e job del motore esistente (seo_job_agenti): nessuna
// tabella nuova, nessuna migrazione, nessuna scrittura nel CMS o nel repository.
import fs from "node:fs";
import path from "node:path";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cartellaCms } from "./cms/archivio";
import { statoSearchConsole } from "./google/configurazione";
import { contestoGoogle } from "./google/contesto";
import { intervalloRapido, searchAnalytics } from "./google/search-console";
import { anonimizza, indicazioniDaEvidenze, vietatiDaEvidenze } from "./elaborazione/contesto";
import { numeriDi, normeDi } from "./motore/postprocesso";
import type { Brief, Fatto, UscitaQa } from "./motore/tipi";
import { entrataDaEvidenze, paginaAttuale, testiBlocco, tipoPerPrompt, type PropostaRevisione } from "./revisione-registro";

export type OppRevisione = { id: string; chiave: string; titolo: string; stato: string; priorita: string; url_proposto: string | null; keyword: string | null; keyword_secondarie: string[] | null; motivazione: string | null; evidenze: { fonte?: string; testo?: string; data?: string }[] | null };

const breve = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/** Fatti della pagina attuale: le frasi con numeri o norme che la pagina GIÀ dichiara (dato della console), così il motore può riusarle. */
export function fattiDellaPagina(id: string): Fatto[] {
  const pa = paginaAttuale(id);
  if (!pa) return [];
  const frasi = pa.contenuto.blocchi
    .flatMap(testiBlocco)
    .flatMap((t) => t.split(/(?<=[.!?])\s+/))
    .filter((f) => numeriDi(f).length || normeDi(f).length);
  return [...new Set(frasi)].slice(0, 20).map((testo, i) => ({ id: `P${i + 1}`, testo: breve(testo, 600), provenienza: "dato_console" as const, riferimento: `pagina attuale ${pa.scheda.url}` }));
}

/** Indicazioni per il motore dalle opportunità APPROVATE e da Search Console (righe della pagina). */
export function indicazioniDa(opps: OppRevisione[], gsc: { query: string; clic: number; impressioni: number; posizione: number }[], periodo: string | null): string[] {
  // AUT-2 BIS: le evidenze sui concorrenti arrivano ANONIME (mai nomi, siti o frasi da riprendere); le altre (Rank Tracker, Keyword
  // Master, Search Console) restano come sono
  const out: string[] = [];
  const tutte = opps.flatMap((o) => o.evidenze ?? []);
  const vietati = vietatiDaEvidenze(tutte);
  for (const o of opps) out.push(`Opportunità approvata «${anonimizza(o.titolo, vietati)}» (${o.priorita}): ${breve(anonimizza(o.motivazione ?? "", vietati), 700)}`);
  for (const e of tutte.filter((x) => x.testo && !/Concorrenti|Analisi (strategica|competitiva) AI|Raggruppamento|Abbinamento/.test(x.fonte ?? "")).slice(0, 16)) out.push(`Evidenza · ${e.fonte ?? "fonte"}${e.data ? ` · ${e.data}` : ""}: ${breve(e.testo ?? "", 320)}`);
  out.push(...indicazioniDaEvidenze(tutte));
  for (const r of gsc.slice(0, 15)) out.push(`Search Console${periodo ? ` (${periodo})` : ""}: «${r.query}» — ${r.impressioni} impressioni, ${r.clic} clic, posizione media ${r.posizione.toFixed(1)}`);
  return out.slice(0, 60);
}

/** Brief della revisione: pagina attuale + opportunità approvate (stesso URL) + Search Console. Nessuna scrittura. */
export async function briefRevisione(db: SupabaseClient, id: string, opportunita: string[]): Promise<{ ok: true; brief: Brief; avvisi: string[] } | { ok: false; errori: string[] }> {
  const pa = paginaAttuale(id);
  if (!pa) return { ok: false, errori: ["pagina del registro inesistente o non revisionabile (strumenti e indici restano nel codice)"] };
  const { scheda } = pa;
  if (!opportunita.length) return { ok: false, errori: ["scegli almeno un'opportunità approvata su questa pagina"] };
  const { data, error } = await db.from("seo_opportunita").select("id, chiave, titolo, stato, priorita, url_proposto, keyword, keyword_secondarie, motivazione, evidenze").in("id", opportunita);
  if (error) return { ok: false, errori: ["opportunità non leggibili"] };
  const opps = (data ?? []) as OppRevisione[];
  const errori: string[] = [];
  if (opps.length !== opportunita.length) errori.push("opportunità inesistente");
  for (const o of opps) {
    if (o.stato !== "pianificata") errori.push(`«${breve(o.titolo, 60)}» non è approvata («pianificata»)`);
    if (o.url_proposto !== scheda.url) errori.push(`«${breve(o.titolo, 60)}» riguarda ${o.url_proposto ?? "nessun URL"}, non ${scheda.url}`);
  }
  if (errori.length) return { ok: false, errori };
  const avvisi: string[] = [];
  let gsc: { query: string; clic: number; impressioni: number; posizione: number }[] = [];
  let periodo: string | null = null;
  const sc = statoSearchConsole(process.env);
  if (sc.stato === "configurata") {
    const intervallo = intervalloRapido(90, new Date());
    const e = await searchAnalytics(await contestoGoogle(sc), intervallo, ["query", "page"]);
    if (e.ok) {
      periodo = `${intervallo.da}/${intervallo.a}`;
      gsc = (e.dati.rows ?? [])
        .filter((r) => (r.keys?.[1] ?? "").replace(/\/$/, "").endsWith(scheda.url))
        .map((r) => ({ query: r.keys?.[0] ?? "", clic: r.clicks, impressioni: r.impressions, posizione: r.position }))
        .sort((a, b) => b.impressioni - a.impressioni);
    } else avvisi.push(`Search Console non letta: ${breve(e.errore, 120)}`);
  } else avvisi.push("Search Console non configurata in questo ambiente: indicazioni solo dalle opportunità");
  const secondarie = [...new Set([...opps.flatMap((o) => o.keyword_secondarie ?? []), ...scheda.keywordSecondarie])].slice(0, 10);
  const brief: Brief = {
    tipo: tipoPerPrompt(scheda),
    argomento: scheda.h1,
    slug: scheda.url.split("/").pop() || scheda.id,
    keywordPrincipale: opps.find((o) => o.keyword)?.keyword ?? scheda.keywordPrincipale,
    keywordSecondarie: secondarie,
    intento: scheda.intento,
    cluster: scheda.cluster,
    pubblico: "uffici gare di imprese che partecipano ad appalti pubblici",
    fatti: fattiDellaPagina(id),
    fonti: scheda.fonti,
    origine: { tipo: "miglioramento", riferimento: scheda.url, opportunita: opps[0].id },
    revisione: { id, attuale: pa.attuale, indicazioni: indicazioniDa(opps, gsc, periodo), entrata: entrataDaEvidenze(id, opps.flatMap((o) => o.evidenze ?? [])) },
    vietati: vietatiDaEvidenze(opps.flatMap((o) => o.evidenze ?? [])),
  };
  return { ok: true, brief, avvisi };
}

export type JobRevisione = { id: string; agente: string; stato: string; uscita: Record<string, unknown> | null; ingresso: { brief?: Brief } | null; costo_stimato_usd: number; costo_effettivo_usd: number | null; errore: string | null; creato_il: string; fornitore: string };
export type StatoRevisione = { pipeline: string; brief: Brief | null; job: JobRevisione[]; proposta: PropostaRevisione | null; locale: boolean };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/**
 * Stato di una revisione: job della pipeline e proposta (uscita del QA). Con l'archivio LOCALE del CMS (solo sviluppo e collaudo, mai su
 * Vercel) si legge dal file <cartella>/revisioni/<pipeline>.json scritto dal collaudo locale: nessun database.
 */
export async function leggiRevisione(db: SupabaseClient | null, pipeline: string): Promise<StatoRevisione | null> {
  if (!UUID.test(pipeline)) return null;
  const dir = cartellaCms(process.env);
  if (dir) {
    const f = path.join(dir, "revisioni", `${pipeline}.json`);
    if (!fs.existsSync(f)) return null;
    const x = JSON.parse(fs.readFileSync(f, "utf8")) as { job: JobRevisione[] };
    return statoDaJob(pipeline, x.job, true);
  }
  if (!db) return null;
  const { data } = await db.from("seo_job_agenti").select("id, agente, stato, uscita, ingresso, costo_stimato_usd, costo_effettivo_usd, errore, creato_il, fornitore").eq("pipeline", pipeline).order("creato_il");
  const job = ((data ?? []) as JobRevisione[]).map((j) => ({ ...j, costo_stimato_usd: Number(j.costo_stimato_usd), costo_effettivo_usd: j.costo_effettivo_usd === null ? null : Number(j.costo_effettivo_usd) }));
  if (!job.length) return null;
  return statoDaJob(pipeline, job, false);
}

function statoDaJob(pipeline: string, job: JobRevisione[], locale: boolean): StatoRevisione | null {
  const brief = job.find((j) => j.ingresso?.brief)?.ingresso?.brief ?? null;
  if (!brief?.revisione) return null; // non è una revisione A1
  const qa = job.find((j) => j.agente === "qa" && j.stato === "in_attesa_di_revisione");
  const proposta = ((qa?.uscita as UscitaQa | null)?.revisione ?? null) as PropostaRevisione | null;
  return { pipeline, brief, job, proposta, locale };
}

/** Revisioni recenti (pipeline con brief di revisione), per la pagina della console. */
export async function elencoRevisioni(db: SupabaseClient | null): Promise<{ pipeline: string; id: string; url: string; creata: string; stato: string; costo: number }[]> {
  const dir = cartellaCms(process.env);
  let righe: { pipeline: string; agente: string; stato: string; ingresso: { brief?: Brief } | null; creato_il: string; costo_stimato_usd: number; costo_effettivo_usd: number | null }[] = [];
  if (dir) {
    const d = path.join(dir, "revisioni");
    for (const f of fs.existsSync(d) ? fs.readdirSync(d).filter((x) => x.endsWith(".json")) : []) {
      const x = JSON.parse(fs.readFileSync(path.join(d, f), "utf8")) as { job: JobRevisione[] };
      righe.push(...x.job.map((j) => ({ ...j, pipeline: f.replace(/\.json$/, "") })));
    }
  } else if (db) {
    const { data } = await db
      .from("seo_job_agenti")
      .select("pipeline, agente, stato, ingresso, creato_il, costo_stimato_usd, costo_effettivo_usd")
      .not("ingresso->brief->revisione->>id", "is", null)
      .order("creato_il", { ascending: false })
      .limit(200);
    righe = (data ?? []) as typeof righe;
  }
  const mappa = new Map<string, { pipeline: string; id: string; url: string; creata: string; stato: string; costo: number }>();
  for (const r of righe) {
    const b = r.ingresso?.brief;
    if (!b?.revisione) continue;
    const m = mappa.get(r.pipeline) ?? { pipeline: r.pipeline, id: b.revisione.id, url: b.revisione.attuale.url, creata: r.creato_il, stato: "in corso", costo: 0 };
    if (r.creato_il < m.creata) m.creata = r.creato_il;
    m.costo += Number(r.costo_effettivo_usd ?? r.costo_stimato_usd ?? 0);
    if (r.agente === "qa" && r.stato === "in_attesa_di_revisione") m.stato = "proposta pronta";
    else if (r.stato === "fallito" && m.stato !== "proposta pronta") m.stato = "fermata";
    else if (r.stato === "annullato" && m.stato !== "proposta pronta") m.stato = "annullata";
    mappa.set(r.pipeline, m);
  }
  return [...mappa.values()].sort((a, b) => b.creata.localeCompare(a.creata)).slice(0, 25);
}
