// EDITORIAL FACTORY (report 85, L3): porta Supabase dell'esecutore dei lotti. Gira SOLO nella rotta cron, col client del servizio
// (service_role): il database lo tratta come «servizio» (avanza i passi già autorizzati da una persona; non approva, non pubblica,
// non avvia né riprende). I passi usano la STESSA funzione del pulsante «Prosegui» (avanzaUnPasso) o della revisione A1, dentro
// conServizio(): tutto il motore legge e scrive col client del servizio.
import type { SupabaseClient } from "@supabase/supabase-js";
import { avanzaUnPasso, type RigaElaborazione } from "../elaborazione/server";
import { prossimoPasso } from "../elaborazione/contesto";
import { conServizio } from "../esecuzione-servizio";
import { PIPELINE_BOZZA } from "../motore/agenti";
import { AGENTI_EDITORIALI } from "../motore/esecuzione-strategica";
import type { Brief } from "../motore/tipi";
import { proseguiRevisioneDb } from "../revisione-esecuzione";
import type { EsitoPassoEsecutore, LottoInCorso, PortaEsecutore, StatoLavoro, VoceEsecutore } from "./esecutore";

const AGENTE = { tipo: "agente" as const, agente: "editorial-factory" };
const PASSO_MAX_MS = 16 * 60_000; // gettone dei passi 15 minuti + margine: oltre, un job ancora «in esecuzione» è incerto

type RigaVoce = { id: number; ordine: number; url: string; stato: string; revisione: number; elaborazione_id: string | null; pipeline: string | null; brief: Brief | null };
type RigaJob = { agente: string; stato: string; errore: string | null; creato_il: string; fornitore: string; costo_effettivo_usd: number | null };

function errore(e: { message?: string } | null, cosa: string): never {
  throw new Error(`${cosa}: ${(e?.message ?? "errore del database").replace(/^seo: /, "").slice(0, 200)}`);
}

/** Stato del lavoro di un'elaborazione 0149. */
export function lavoroDaElaborazione(e: Pick<RigaElaborazione, "stato" | "passi" | "in_esecuzione_fino" | "revisione" | "errore" | "passo">, revVoce: number, adesso: number): StatoLavoro {
  const s = e.stato;
  const stato: StatoLavoro["stato"] = s === "in_attesa_verifica_fonti" || s === "in_attesa_approvazione_visual" ? "attesa_persona" : s;
  const motivoPasso = e.passo ? (e.passi?.[e.passo] as { errore?: string } | undefined)?.errore : undefined;
  return {
    tipo: "elaborazione",
    stato,
    revisione: e.revisione * 1000 + (revVoce % 1000),
    passo: prossimoPasso(e.passi ?? {}),
    vivo: !!e.in_esecuzione_fino && Date.parse(e.in_esecuzione_fino) > adesso,
    motivo: e.errore ?? motivoPasso ?? null,
  };
}

/** Stato del lavoro di una revisione A1 (dai job della pipeline). */
export function lavoroDaRevisione(job: RigaJob[], revVoce: number, adesso: number): StatoLavoro {
  const conclusi = new Set(job.filter((j) => j.stato === "completato" || j.stato === "in_attesa_di_revisione").map((j) => j.agente));
  const prossimo = PIPELINE_BOZZA.find((a) => !conclusi.has(a)) ?? null;
  const base = { tipo: "revisione" as const, revisione: job.length * 1000 + (revVoce % 1000), passo: prossimo };
  if (job.some((j) => j.agente === "qa" && j.stato === "in_attesa_di_revisione")) return { ...base, stato: "completata", vivo: false };
  if (job.some((j) => j.stato === "annullato")) return { ...base, stato: "annullata", vivo: false, motivo: "revisione annullata da una persona" };
  const aperti = job.filter((j) => j.stato === "in_coda" || j.stato === "in_esecuzione");
  if (aperti.length) return { ...base, stato: "in_corso", vivo: aperti.some((j) => adesso - Date.parse(j.creato_il) < PASSO_MAX_MS) };
  const ultimo = job[job.length - 1];
  if (ultimo?.stato === "fallito") return { ...base, stato: "fallita", vivo: false, motivo: ultimo.errore ?? `agente «${ultimo.agente}» non riuscito` };
  return { ...base, stato: "in_corso", vivo: false };
}

export function portaSupabase(db: SupabaseClient, adesso: () => number = Date.now): PortaEsecutore {
  const lavoroDi = async (v: RigaVoce): Promise<StatoLavoro | null> => {
    if (v.elaborazione_id) {
      const { data, error } = await db.from("seo_elaborazioni").select("stato, passi, in_esecuzione_fino, revisione, errore, passo").eq("id", v.elaborazione_id).maybeSingle();
      if (error) errore(error, "lettura dell'elaborazione");
      return data ? lavoroDaElaborazione(data as RigaElaborazione, v.revisione, adesso()) : null;
    }
    if (v.pipeline) {
      const { data, error } = await db.from("seo_job_agenti").select("agente, stato, errore, creato_il, fornitore, costo_effettivo_usd").eq("pipeline", v.pipeline).order("creato_il");
      if (error) errore(error, "lettura della revisione");
      return lavoroDaRevisione((data ?? []) as RigaJob[], v.revisione, adesso());
    }
    return null;
  };
  const righe = new Map<number, RigaVoce>();
  return {
    adesso,
    async lottiInCorso() {
      const { data, error } = await db.from("seo_lotti").select("id, titolo, concorrenza, errori_consecutivi").eq("stato", "in_corso").order("autorizzato_il").limit(10);
      if (error) errore(error, "lettura dei lotti");
      return ((data ?? []) as { id: string; titolo: string; concorrenza: number; errori_consecutivi: number }[]).map((l): LottoInCorso => ({ id: l.id, titolo: l.titolo, concorrenza: l.concorrenza, errori: l.errori_consecutivi }));
    },
    async turno(lotto, secondi) {
      const { data, error } = await db.rpc("seo_lotto_turno", { p_id: lotto, p_secondi: secondi });
      if (error) errore(error, "turno del lotto");
      return (data as string | null) ?? null;
    },
    async incerti(lotto) {
      // job a pagamento del lotto: «fallito» senza costo = incerto; «in coda/in esecuzione» oltre la durata massima di un passo = incerto
      const { data, error } = await db.from("seo_job_agenti").select("id, agente, stato, creato_il, costo_effettivo_usd").eq("lotto_id", lotto).in("stato", ["in_coda", "in_esecuzione", "fallito"]).not("fornitore", "in", "(simulato,deterministico)").limit(200);
      if (error) errore(error, "controllo dei costi incerti");
      const t = adesso();
      const inc = ((data ?? []) as { id: string; agente: string; stato: string; creato_il: string; costo_effettivo_usd: number | null }[]).filter((j) =>
        j.stato === "fallito" ? j.costo_effettivo_usd === null : t - Date.parse(j.creato_il) > PASSO_MAX_MS,
      );
      return inc.length ? `${inc.length} job (${inc.slice(0, 3).map((j) => `${j.agente} ${j.id.slice(0, 8)} «${j.stato}»`).join("; ")}): la prenotazione resta conteggiata; riconcilia il costo prima di riprendere` : null;
    },
    async pagamentiAperti() {
      // stessa domanda della regola AUT-2 in ricerca/server.ts: job editoriali a pagamento in coda o in esecuzione, di chiunque
      const { data, error } = await db.from("seo_job_agenti").select("id").in("stato", ["in_coda", "in_esecuzione"]).in("agente", [...AGENTI_EDITORIALI]).not("fornitore", "in", "(simulato,deterministico)").limit(1);
      if (error) errore(error, "controllo delle richieste a pagamento in corso");
      return (data ?? []).length > 0;
    },
    async voci(lotto) {
      const { data, error } = await db.from("seo_lotti_voci").select("id, ordine, url, stato, revisione, elaborazione_id, pipeline, brief").eq("lotto_id", lotto).order("ordine");
      if (error) errore(error, "lettura delle voci");
      const out: VoceEsecutore[] = [];
      for (const r of (data ?? []) as RigaVoce[]) {
        righe.set(r.id, r);
        out.push({ id: r.id, ordine: r.ordine, url: r.url, stato: r.stato, revisione: r.revisione, lavoro: r.stato === "avviata" ? await lavoroDi(r) : null });
      }
      return out;
    },
    async lavoro(v) {
      const r = righe.get(v.id);
      return r ? lavoroDi(r) : null;
    },
    async passoRegistrato(voce, passo, revisione) {
      const { data, error } = await db.from("seo_lotti_passi").select("esito, il").eq("voce_id", voce).eq("passo", passo).eq("revisione", revisione).maybeSingle();
      if (error) errore(error, "lettura della chiave del passo");
      return data ? { esito: (data as { esito: string | null }).esito, ilMs: Date.parse((data as { il: string }).il) } : null;
    },
    async registraPasso(lotto, token, voce, passo, revisione) {
      const { data, error } = await db.rpc("seo_lotto_passo_registra", { p_lotto: lotto, p_token: token, p_voce: voce, p_passo: passo, p_revisione: revisione });
      if (error) errore(error, "chiave del passo");
      return data === true;
    },
    async esitoPasso(voce, passo, revisione, esito) {
      const { error } = await db.rpc("seo_lotto_passo_esito", { p_voce: voce, p_passo: passo, p_revisione: revisione, p_esito: esito });
      if (error) errore(error, "esito del passo");
    },
    async avanza(v): Promise<EsitoPassoEsecutore> {
      const r = righe.get(v.id);
      if (!r) return { ok: false, messaggio: "voce non trovata", continua: false };
      if (r.elaborazione_id) {
        const e = await conServizio(db, () => avanzaUnPasso(db, r.elaborazione_id!, AGENTE));
        return { ok: e.ok, messaggio: e.messaggio, continua: e.continua, conflitto: !!e.conflitto };
      }
      if (r.pipeline) {
        const e = await conServizio(db, () => proseguiRevisioneDb(db, r.pipeline!, r.brief));
        return { ok: e.ok, messaggio: e.messaggio, continua: e.stato === "in_corso" };
      }
      return { ok: false, messaggio: "voce senza lavoro collegato", continua: false };
    },
    async blocca(voce, token, motivo) {
      const { error } = await db.rpc("seo_lotto_voce_blocca", { p_voce: voce, p_token: token, p_motivo: motivo });
      if (error) errore(error, "sospensione della pagina");
    },
    async conclusa(voce, token) {
      const { error } = await db.rpc("seo_lotto_voce_conclusa", { p_voce: voce, p_token: token });
      if (error) errore(error, "pagina conclusa");
    },
    async rilascia(lotto, token, errori, ferma, concluso) {
      const { data, error } = await db.rpc("seo_lotto_rilascia", { p_id: lotto, p_token: token, p_errori: errori, p_ferma: ferma, p_concluso: concluso });
      if (error) errore(error, "rilascio del turno");
      return String(data ?? "");
    },
  };
}
