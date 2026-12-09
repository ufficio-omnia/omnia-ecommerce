"use server";

// Growth Engine — LIVELLO 2: analisi strategica AI (FASE 09 BIS). Avviata SOLO da una persona amministratrice con un clic.
// Spesa: stessi blocchi del motore (attivazione «ATTIVA», tetti per job e mensile, chiave dedicata SEO_MOTORE_ANTHROPIC_KEY, modello del
// listino) e stesso controllo nel database (seo_job_crea, agente «strategia»). Il fornitore simulato funziona solo nel collaudo locale.
// Il risultato passa dalla validazione deterministica (strategia.ts): proposte senza evidenze, con numeri inventati, promesse o URL che
// cannibalizzano pagine esistenti vengono SCARTATE e mostrate come tali. Le opportunità accettate entrano «nuove» (livello «ai»), le
// keyword nuove «da validare» senza alcuna misura. Nessuna pubblicazione, nessun contenuto creato.
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { richiediAdminAzione } from "@/lib/console/accesso";
import { createClient } from "@/lib/supabase/server";
import { normalizzaKeyword, rilevaOpportunita, scopriKeyword } from "@/lib/seo-console/crescita";
import { raccogliIngresso } from "@/lib/seo-console/crescita-server";
import { arricchisciOpportunita } from "@/lib/seo-console/elaborazione/contesto";
import type { EsplorazioneIngresso } from "@/lib/seo-console/concorrenti/ingresso-crescita";
import { evidenzeEsplorazioni, evidenzeFatti } from "@/lib/seo-console/evidenze-09ter";
import { leggiConfigMotore, leggiFattiApprovati, leggiMotore, leggiUltimeEsplorazioni, MIGRAZIONE_ASSENTE } from "@/lib/seo-console/intelligence-db";
import { modelloPer, motiviBloccoMotore, richiestaJson, stimaRichiesta } from "@/lib/seo-console/motore/fornitori";
import { costruisciDossier, MAX_USCITA_STRATEGIA, promptStrategia, SCHEMA_STRATEGIA, uscitaSimulataStrategia, validaStrategia, VERSIONE_STRATEGIA } from "@/lib/seo-console/strategia";
import type { EsitoAzione } from "./seo-geo";

const NON_AUTORIZZATO: EsitoAzione = { ok: false, messaggio: "Non autorizzato." };
const PAG = "/seo-geo/piano/opportunita";
const erroreDb = (e: { code?: string; message?: string }) =>
  MIGRAZIONE_ASSENTE(e.code) ? "Analisi non disponibile: la migrazione della FASE 09 non è applicata." : e.code === "42501" ? "Serve un amministratore (persona)." : e.code === "P0001" || e.code === "P0002" ? (e.message ?? "Operazione rifiutata.").replace(/^seo:\s*/, "") : "Operazione non riuscita.";

/** 09 TER: esplorazioni dei concorrenti e fatti di ricerca verificati e approvati entrano nel dossier come evidenze.
 *  AUT-1 QUATER (C5): le funzionalità arrivano dalla STESSA classificazione del livello 1 (tipologia della pagina), mai dai riepiloghi grezzi. */
async function evidenze09Ter(esplorazioni: EsplorazioneIngresso[]) {
  const [e, f] = await Promise.all([leggiUltimeEsplorazioni(), leggiFattiApprovati()]);
  const classificate = new Map(esplorazioni.map((x) => [x.nome, x.funzionalita]));
  return { esplorazioni: evidenzeEsplorazioni(e, classificate), fattiRicerca: evidenzeFatti(f) };
}

/** Stima del costo dell'analisi con la configurazione attuale (per la pagina, prima del clic). Nessuna chiamata. */
export async function stimaAnalisiStrategica(): Promise<{ modello: string; stimaUsd: number; blocchi: string[]; evidenze: number }> {
  if (!(await richiediAdminAzione())) return { modello: "", stimaUsd: 0, blocchi: ["non autorizzato"], evidenze: 0 };
  const { valore: cfg } = await leggiConfigMotore();
  const { spesoMeseUsd } = await leggiMotore();
  const { ingresso, fonti, keywordMaster } = await raccogliIngresso();
  const dossier = costruisciDossier({ oggi: ingresso.oggi, fonti, opportunita: rilevaOpportunita(ingresso), scoperte: scopriKeyword(ingresso), temiConcorrenti: ingresso.concorrenti ?? [], pagine: ingresso.pagine, piano: ingresso.vociPiano ?? [], funzionalita: ingresso.funzionalita ?? [], keywordMaster, ...(await evidenze09Ter(ingresso.esplorazioni ?? [])) });
  const { sistema, utente } = promptStrategia(dossier);
  const modello = cfg.fornitore === "simulato" ? "simulato" : modelloPer(cfg, "strategia");
  const stimaUsd = cfg.fornitore === "simulato" ? 0 : stimaRichiesta(modello, sistema.length + utente.length, MAX_USCITA_STRATEGIA);
  return { modello, stimaUsd, blocchi: motiviBloccoMotore(cfg, process.env, spesoMeseUsd, stimaUsd), evidenze: dossier.evidenze.length };
}

export async function analisiStrategicaAzione(): Promise<EsitoAzione> {
  if (!(await richiediAdminAzione())) return NON_AUTORIZZATO;
  const { valore: cfg } = await leggiConfigMotore();
  const { disponibile, spesoMeseUsd } = await leggiMotore();
  if (!disponibile) return { ok: false, messaggio: "Analisi non disponibile: la migrazione della FASE 09 non è applicata." };
  const { ingresso, fonti, keywordMaster } = await raccogliIngresso();
  const livello1 = rilevaOpportunita(ingresso);
  const dossier = costruisciDossier({ oggi: ingresso.oggi, fonti, opportunita: livello1, scoperte: scopriKeyword(ingresso), temiConcorrenti: ingresso.concorrenti ?? [], pagine: ingresso.pagine, piano: ingresso.vociPiano ?? [], funzionalita: ingresso.funzionalita ?? [], keywordMaster, ...(await evidenze09Ter(ingresso.esplorazioni ?? [])) });
  if (!dossier.evidenze.length) return { ok: false, messaggio: "Nessuna evidenza disponibile: l'analisi strategica ha bisogno di dati reali (fonti tutte vuote o non configurate). Nessun costo." };
  const { sistema, utente } = promptStrategia(dossier);
  const simulato = cfg.fornitore === "simulato";
  const modello = simulato ? "simulato" : modelloPer(cfg, "strategia");
  const stima = simulato ? 0 : stimaRichiesta(modello, sistema.length + utente.length, MAX_USCITA_STRATEGIA);
  const motivi = motiviBloccoMotore(cfg, process.env, spesoMeseUsd, stima);
  if (motivi.length) return { ok: false, messaggio: `Analisi ferma: ${motivi.join("; ")}. Nessuna chiamata, nessun costo.` };

  const db = await createClient();
  const pipeline = randomUUID();
  const ingressoJob = { dossier: { evidenze: dossier.evidenze.length, fonti: fonti.map((f) => `${f.fonte}: ${f.stato}`) }, modello, oggi: dossier.oggi };
  const job = await db.rpc("seo_job_crea", { p_pipeline: pipeline, p_agente: "strategia", p_opportunita: null, p_contenuto: null, p_ingresso: ingressoJob, p_fornitore: simulato ? "simulato" : "anthropic", p_costo_stimato: stima, p_versione: VERSIONE_STRATEGIA });
  if (job.error) return { ok: false, messaggio: `Analisi rifiutata dal database: ${erroreDb(job.error)}. Nessuna chiamata.` };
  const id = job.data as string;

  let grezza: unknown;
  let costo = 0;
  let dettaglio = "uscita simulata deterministica";
  try {
    if (simulato) grezza = uscitaSimulataStrategia(dossier, ingresso.esistenti);
    else {
      const r = await richiestaJson(modello, process.env.SEO_MOTORE_ANTHROPIC_KEY ?? "", sistema, utente, SCHEMA_STRATEGIA, MAX_USCITA_STRATEGIA);
      grezza = r.uscita;
      costo = r.costoUsd;
      dettaglio = r.dettaglio;
    }
  } catch (e) {
    const speso = Number((e as { costoUsd?: number }).costoUsd ?? 0);
    await db.rpc("seo_job_esito", { p_id: id, p_stato: "fallito", p_uscita: null, p_errore: String((e as Error).message ?? e).slice(0, 300), p_costo: simulato ? 0 : speso });
    revalidatePath(PAG);
    return { ok: false, messaggio: `Analisi non riuscita: ${String((e as Error).message ?? e).slice(0, 200)}.${speso ? ` Costo: ${speso.toFixed(4)} USD.` : ""}` };
  }

  const nelMaster = new Set(keywordMaster.map((k) => normalizzaKeyword(k.keyword)));
  const esito = validaStrategia(grezza, dossier, ingresso.esistenti, nelMaster);
  let registrate = 0;
  let kw = 0;
  if (esito.opportunita.length) {
    const r = await db.rpc("seo_opportunita_registra", { p_righe: arricchisciOpportunita(esito.opportunita, { rilevazione: `strategia:${id}`, master: keywordMaster }) });
    if (r.error) return { ok: false, messaggio: erroreDb(r.error) };
    registrate = Number(r.data);
  }
  if (esito.keyword.length) {
    const r = await db.rpc("seo_keyword_scoperte_registra", { p_righe: esito.keyword });
    if (r.error) return { ok: false, messaggio: erroreDb(r.error) };
    kw = Number(r.data);
  }
  await db.rpc("seo_job_esito", { p_id: id, p_stato: "completato", p_uscita: { accettate: esito.opportunita.map((o) => o.chiave), scarti: esito.scarti, limiti: esito.limiti, modifiche: esito.modifiche, keyword: esito.keyword.map((k) => k.keyword), _motore: { dettaglio, simulata: simulato } }, p_errore: null, p_costo: simulato ? 0 : costo });
  await db.rpc("seo_crescita_rilevazione_registra", { p_livello: "ai", p_fonti: fonti, p_conteggi: { evidenze: dossier.evidenze.length, accettate: esito.opportunita.length, scartate: esito.scarti.length, registrate, keywordNuove: kw } });
  revalidatePath(PAG);
  revalidatePath(`${PAG}/keyword`);
  return {
    ok: true,
    messaggio: `Analisi strategica ${simulato ? "SIMULATA (collaudo locale)" : `con ${modello}`}: ${esito.opportunita.length} proposte accettate, ${esito.scarti.length} scartate dal controllo deterministico (${esito.scarti.slice(0, 3).map((s) => s.motivo).join("; ") || "nessuna"}), ${esito.keyword.length} keyword nuove da validare.${costo ? ` Costo: ${costo.toFixed(4)} USD.` : ""}`,
  };
}
