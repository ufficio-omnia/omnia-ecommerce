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
import { conservaProvenienza, fondiConEsistenti } from "@/lib/seo-console/abbinamento";
import { leggiRegistrate } from "@/lib/seo-console/abbinamento-server";
import { catalogoOmnia } from "@/lib/seo-console/catalogo-pagine";
import type { EsplorazioneIngresso } from "@/lib/seo-console/concorrenti/ingresso-crescita";
import { evidenzeEsplorazioni, evidenzeFatti } from "@/lib/seo-console/evidenze-09ter";
import { leggiConfigMotore, leggiFattiApprovati, leggiMotore, leggiUltimeEsplorazioni, MIGRAZIONE_ASSENTE } from "@/lib/seo-console/intelligence-db";
import { chiudiJob, eseguiChiamataProtetta } from "@/lib/seo-console/motore/esecuzione-strategica";
import { modelloPer, motiviBloccoMotore, richiestaJson, stimaRichiesta, uscitaNelTetto } from "@/lib/seo-console/motore/fornitori";
import { portaJobDb } from "@/lib/seo-console/motore/porta-job-db";
import { costruisciDossier, MAX_USCITA_STRATEGIA, MIN_USCITA_STRATEGIA, promptStrategia, SCHEMA_STRATEGIA, uscitaSimulataStrategia, validaStrategia, VERSIONE_STRATEGIA } from "@/lib/seo-console/strategia";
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
  const { ingresso, fonti, keywordMaster, baseline } = await raccogliIngresso();
  const dossier = costruisciDossier({ oggi: ingresso.oggi, fonti, opportunita: rilevaOpportunita(ingresso), scoperte: scopriKeyword(ingresso), temiConcorrenti: ingresso.concorrenti ?? [], pagine: ingresso.pagine, piano: ingresso.vociPiano ?? [], funzionalita: ingresso.funzionalita ?? [], keywordMaster, baselineRank: baseline, ricerca: ricercaDi(ingresso), ...(await evidenze09Ter(ingresso.esplorazioni ?? [])) });
  const { sistema, utente } = promptStrategia(dossier);
  const modello = cfg.fornitore === "simulato" ? "simulato" : modelloPer(cfg, "strategia");
  const uscita = cfg.fornitore === "simulato" ? MAX_USCITA_STRATEGIA : uscitaNelTetto(modello, sistema.length + utente.length, cfg.tettoPerJobUsd, MAX_USCITA_STRATEGIA, MIN_USCITA_STRATEGIA);
  const stimaUsd = cfg.fornitore === "simulato" ? 0 : stimaRichiesta(modello, sistema.length + utente.length, uscita ?? MIN_USCITA_STRATEGIA);
  return { modello, stimaUsd, blocchi: motiviBloccoMotore(cfg, process.env, spesoMeseUsd, stimaUsd), evidenze: dossier.evidenze.length };
}

/** AUT-5 QUATER: dati diretti di Search Console e GA4 per il dossier (prima solo attraverso le evidenze del livello 1). */
const ricercaDi = (i: Awaited<ReturnType<typeof raccogliIngresso>>["ingresso"]) => ({ gsc: i.gsc ?? [], periodoGsc: i.periodoGsc, ga4: i.ga4 ?? [], periodoGa4: i.periodoGa4, marchio: i.marchio });

export async function analisiStrategicaAzione(): Promise<EsitoAzione> {
  // AUT-5 BIS: la scadenza complessiva conta da QUI (autorizzazione, dossier, prenotazione, chiamata, streaming, validazione, registrazione)
  const inizioAzione = Date.now();
  if (!(await richiediAdminAzione())) return NON_AUTORIZZATO;
  const { valore: cfg } = await leggiConfigMotore();
  const { disponibile, spesoMeseUsd } = await leggiMotore();
  if (!disponibile) return { ok: false, messaggio: "Analisi non disponibile: la migrazione della FASE 09 non è applicata." };
  const { ingresso, fonti, keywordMaster, baseline } = await raccogliIngresso();
  const livello1 = rilevaOpportunita(ingresso);
  const dossier = costruisciDossier({ oggi: ingresso.oggi, fonti, opportunita: livello1, scoperte: scopriKeyword(ingresso), temiConcorrenti: ingresso.concorrenti ?? [], pagine: ingresso.pagine, piano: ingresso.vociPiano ?? [], funzionalita: ingresso.funzionalita ?? [], keywordMaster, baselineRank: baseline, ricerca: ricercaDi(ingresso), ...(await evidenze09Ter(ingresso.esplorazioni ?? [])) });
  if (!dossier.evidenze.length) return { ok: false, messaggio: "Nessuna evidenza disponibile: l'analisi strategica ha bisogno di dati reali (fonti tutte vuote o non configurate). Nessun costo." };
  const { sistema, utente } = promptStrategia(dossier);
  const simulato = cfg.fornitore === "simulato";
  const modello = simulato ? "simulato" : modelloPer(cfg, "strategia");
  // AUT-5 TER: token di uscita = quanti ne stanno nel tetto per job (fino a 28.000); sotto i 16.000 l'analisi non parte
  const maxUscita = simulato ? MAX_USCITA_STRATEGIA : uscitaNelTetto(modello, sistema.length + utente.length, cfg.tettoPerJobUsd, MAX_USCITA_STRATEGIA, MIN_USCITA_STRATEGIA);
  if (maxUscita === null) return { ok: false, messaggio: `Analisi ferma: con il tetto per job di ${cfg.tettoPerJobUsd} USD e un dossier di ${sistema.length + utente.length} caratteri non restano almeno ${MIN_USCITA_STRATEGIA} token di uscita. Nessuna chiamata, nessun costo.` };
  const stima = simulato ? 0 : stimaRichiesta(modello, sistema.length + utente.length, maxUscita);
  const motivi = motiviBloccoMotore(cfg, process.env, spesoMeseUsd, stima);
  if (motivi.length) return { ok: false, messaggio: `Analisi ferma: ${motivi.join("; ")}. Nessuna chiamata, nessun costo.` };

  const db = await createClient();
  const ingressoJob = { dossier: { evidenze: dossier.evidenze.length, caratteri: sistema.length + utente.length, distribuzione: dossier.distribuzione ?? null, compressioni: (dossier.compressioni ?? []).slice(0, 20), fonti: fonti.map((f) => `${f.fonte}: ${f.stato}`) }, modello, maxUscita, oggi: dossier.oggi };
  const porta = portaJobDb(db, { pipeline: randomUUID(), agente: "strategia", ingresso: ingressoJob, fornitore: simulato ? "simulato" : "anthropic", stima, versione: VERSIONE_STRATEGIA }, erroreDb);
  const chiamata = await eseguiChiamataProtetta(porta, {
    simulato,
    inizioAzioneMs: inizioAzione,
    simulata: () => uscitaSimulataStrategia(dossier, ingresso.esistenti),
    chiama: (scadenza) => richiestaJson(modello, process.env.SEO_MOTORE_ANTHROPIC_KEY ?? "", sistema, utente, SCHEMA_STRATEGIA, maxUscita, { effort: "high", ragionamento: true, scadenza }),
  });
  revalidatePath(PAG);
  if (!chiamata.ok) return { ok: false, messaggio: chiamata.messaggio };
  const { id, uscita: grezza, costoUsd: costo, dettaglio } = chiamata;

  const nelMaster = new Set(keywordMaster.map((k) => normalizzaKeyword(k.keyword)));
  // AUT-5 QUATER: catalogo delle pagine (pubblicate e pianificate distinte) e fusione con le opportunità equivalenti già registrate
  const catalogo = catalogoOmnia({ pagine: ingresso.pagine, vociPiano: ingresso.vociPiano ?? [] });
  const esito = validaStrategia(grezza, dossier, ingresso.esistenti, nelMaster, undefined, catalogo);
  const fusione = fondiConEsistenti(esito.opportunita, await leggiRegistrate(db), catalogo);
  let registrate = 0;
  let kw = 0;
  const chiusura = await chiudiJob(porta, id, { accettate: esito.opportunita.map((o) => o.chiave), unite: fusione.unite, coperte: fusione.coperte, scarti: esito.scarti, limiti: esito.limiti, modifiche: esito.modifiche, keyword: esito.keyword.map((k) => k.keyword), _motore: { dettaglio, simulata: simulato } }, simulato ? 0 : costo, async () => {
    if (fusione.righe.length) {
      const r = await db.rpc("seo_opportunita_registra", { p_righe: conservaProvenienza(arricchisciOpportunita(fusione.righe, { rilevazione: `strategia:${id}`, master: keywordMaster }), fusione) });
      if (r.error) return erroreDb(r.error);
      registrate = Number(r.data);
    }
    if (esito.keyword.length) {
      const r = await db.rpc("seo_keyword_scoperte_registra", { p_righe: esito.keyword });
      if (r.error) return erroreDb(r.error);
      kw = Number(r.data);
    }
    return null;
  });
  if (!chiusura.ok) {
    revalidatePath(PAG);
    return { ok: false, messaggio: chiusura.messaggio ?? "Esito non registrato." };
  }
  await db.rpc("seo_crescita_rilevazione_registra", { p_livello: "ai", p_fonti: fonti, p_conteggi: { evidenze: dossier.evidenze.length, accettate: esito.opportunita.length, scartate: esito.scarti.length, registrate, keywordNuove: kw } });
  revalidatePath(PAG);
  revalidatePath(`${PAG}/keyword`);
  return {
    ok: true,
    messaggio: `Analisi strategica ${simulato ? "SIMULATA (collaudo locale)" : `con ${modello}`}: ${esito.opportunita.length} proposte accettate (${fusione.unite.length} unite a opportunità equivalenti, ${fusione.coperte.length} già coperte da opportunità decise o deterministiche), ${esito.scarti.length} scartate dal controllo deterministico (${esito.scarti.slice(0, 3).map((s) => s.motivo).join("; ") || "nessuna"}), ${esito.keyword.length} keyword nuove da validare.${costo ? ` Costo: ${costo.toFixed(4)} USD.` : ""}`,
  };
}
