"use server";

// Azioni del SEO Rank Tracker (FASE 09 M2, AUT-SERP BIS). Una rilevazione parte SOLO se motiviBlocco() è vuoto (fornitore scelto e attivato
// da una persona, tetto mensile > 0, credenziali nell'ambiente) E dopo la riserva atomica nel database (migrazione 0152), che verifica di
// nuovo attivazione e tetto con il costo massimo riservato. Nessun cron: ogni rilevazione parte da un clic dell'amministratore.
// Il fornitore «simulato» funziona solo nel collaudo locale (SEO_RANK_SIMULATO=1, mai su Vercel) ed è marcato ovunque.
import { revalidatePath } from "next/cache";
import { richiediAdminAzione } from "@/lib/console/accesso";
import { createClient } from "@/lib/supabase/server";
import { generico } from "@/lib/seo-console/concorrenti/modello";
import { leggiConfigRank, MIGRAZIONE_ASSENTE } from "@/lib/seo-console/intelligence-db";
import { costoStimato, motiviBlocco, type ConfigRank, type IdFornitore } from "@/lib/seo-console/rank/fornitori";
import { keywordCommerciali } from "@/lib/seo-console/rank/keyword-commerciali";
import { attendibile, candidatiDaSerp, keywordValida, normalizzaKeyword, type RisultatoSerp } from "@/lib/seo-console/rank/modello";
import { ETICHETTE_QUALITA, QUALITA_USABILI, type QualitaSerp } from "@/lib/seo-console/rank/qualita";
import type { EsitoSingolo, RispostaServer } from "@/lib/seo-console/rank/gruppo";
import { interrogaFornitore, MAX_PER_INVIO, TIMEOUT_CHIAMATA_MS } from "@/lib/seo-console/rank/rete";
import type { EsitoAzione } from "./seo-geo";

const NON_AUTORIZZATO: EsitoAzione = { ok: false, messaggio: "Non autorizzato." };
const PAG = "/seo-geo/concorrenti/rank";
const erroreDb = (e: { code?: string; message?: string }) =>
  e.code === "PT409" ? "Modificato nel frattempo: ricarica la pagina." : MIGRAZIONE_ASSENTE(e.code) ? "Rank Tracker non disponibile: la migrazione della FASE 09 non è applicata." : e.code === "42501" ? "Serve un amministratore (persona)." : e.code === "P0001" || e.code === "P0002" ? (e.message ?? "Operazione rifiutata.").replace(/^seo:\s*/, "") : "Operazione non riuscita.";
const intero = (v: FormDataEntryValue | null) => (typeof v === "string" && /^\d{1,12}$/.test(v) ? Number(v) : null);
const PROF = [10, 20, 50, 100];

async function aggiungi(keyword: string[], origine: "manuale" | "keyword_master" | "commerciali", priorita: string, dispositivi: string[], profondita: number, localita: string | null) {
  const db = await createClient();
  let nuove = 0;
  const gia: string[] = [];
  for (const k of keyword)
    for (const d of dispositivi) {
      const { error } = await db.rpc("seo_rank_keyword_salva", { p_id: null, p_revisione: null, p_keyword: k, p_dispositivo: d, p_localita: localita, p_profondita: profondita, p_priorita: priorita, p_origine: origine, p_frequenza: "manuale", p_attiva: true });
      if (!error) nuove++;
      else if (/già monitorata/.test(error.message ?? "")) gia.push(`${k} (${d})`);
      else return { ok: false, messaggio: erroreDb(error) };
    }
  revalidatePath(PAG);
  return { ok: nuove > 0, messaggio: `${nuove} keyword aggiunte al monitoraggio${gia.length ? `; ${gia.length} già presenti` : ""}. Nessuna rilevazione avviata.` };
}

export async function aggiungiKeyword(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  if (!(await richiediAdminAzione())) return NON_AUTORIZZATO;
  const voci = [...String(form.get("keyword") ?? "").split(/\r?\n/), ...form.getAll("k").map(String)].map(normalizzaKeyword).filter(Boolean);
  if (!voci.length || voci.length > 50 || voci.some((k) => !keywordValida(k))) return { ok: false, messaggio: "Da 1 a 50 keyword, una per riga (2–120 caratteri, senza < > \")." };
  const priorita = String(form.get("priorita") ?? "P2");
  const prof = intero(form.get("profondita")) ?? 100;
  const disp = form.getAll("dispositivo").map(String).filter((d) => d === "desktop" || d === "mobile");
  if (!["P1", "P2", "P3"].includes(priorita) || !PROF.includes(prof) || !disp.length) return { ok: false, messaggio: "Priorità, profondità o dispositivo non validi." };
  const loc = String(form.get("localita") ?? "").trim().slice(0, 80) || null;
  const origine = form.get("origine") === "keyword_master" ? "keyword_master" : "manuale";
  return aggiungi([...new Set(voci)], origine, priorita, disp, prof, loc);
}

/** Aggiunge in blocco la lista delle keyword strategiche e di controllo del marchio (dispositivo e profondità scelti; Google Italia, italiano). */
export async function aggiungiCommerciali(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  if (!(await richiediAdminAzione())) return NON_AUTORIZZATO;
  const scelta = String(form.get("dispositivo") ?? "desktop");
  const dispositivi = scelta === "entrambi" ? ["desktop", "mobile"] : scelta === "mobile" ? ["mobile"] : ["desktop"];
  const profondita = intero(form.get("profondita")) ?? 100;
  if (!PROF.includes(profondita)) return { ok: false, messaggio: "Profondità non valida." };
  const lista = keywordCommerciali();
  const db = await createClient();
  let nuove = 0;
  for (const k of lista)
    for (const d of dispositivi) {
      const { error } = await db.rpc("seo_rank_keyword_salva", { p_id: null, p_revisione: null, p_keyword: k.keyword, p_dispositivo: d, p_localita: null, p_profondita: profondita, p_priorita: k.priorita, p_origine: "commerciali", p_frequenza: "manuale", p_attiva: true });
      if (!error) nuove++;
      else if (!/già monitorata/.test(error.message ?? "")) return { ok: false, messaggio: erroreDb(error) };
    }
  revalidatePath(PAG);
  return { ok: true, messaggio: `${nuove} monitoraggi configurati (${lista.length} keyword × ${dispositivi.join(" e ")}, profondità ${profondita}, Google Italia in italiano). Nessuna rilevazione avviata: serve un fornitore SERP autorizzato.` };
}

export async function modificaKeyword(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  if (!(await richiediAdminAzione())) return NON_AUTORIZZATO;
  const id = intero(form.get("id"));
  const rev = intero(form.get("revisione"));
  const prof = intero(form.get("profondita")) ?? 100;
  const priorita = String(form.get("priorita") ?? "P2");
  const frequenza = String(form.get("frequenza") ?? "manuale");
  if (id === null || rev === null || !PROF.includes(prof) || !["P1", "P2", "P3"].includes(priorita) || !["manuale", "settimanale", "giornaliera"].includes(frequenza)) return { ok: false, messaggio: "Richiesta non valida." };
  const { error } = await (await createClient()).rpc("seo_rank_keyword_salva", { p_id: id, p_revisione: rev, p_keyword: null, p_dispositivo: null, p_localita: String(form.get("localita") ?? ""), p_profondita: prof, p_priorita: priorita, p_origine: null, p_frequenza: frequenza, p_attiva: form.get("attiva") === "on" });
  if (error) return { ok: false, messaggio: erroreDb(error) };
  revalidatePath(PAG);
  return { ok: true, messaggio: `Monitoraggio aggiornato${frequenza !== "manuale" ? ` (frequenza «${frequenza}» registrata: nessun cron è attivo, le rilevazioni restano manuali finché non viene autorizzata la programmazione)` : ""}.` };
}

/** Configurazione del monitoraggio: SOLO una persona. Attivare non avvia nulla: servono anche le credenziali e un tetto > 0. */
export async function salvaConfigRank(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  if (!(await richiediAdminAzione())) return NON_AUTORIZZATO;
  const f = String(form.get("fornitore") ?? "");
  const fornitore = (["dataforseo", "serpapi", "simulato"].includes(f) ? f : null) as IdFornitore | null;
  const tetto = Number(String(form.get("tetto") ?? "0").replace(",", "."));
  const soglia = intero(form.get("soglia")) ?? 5;
  if (!Number.isFinite(tetto) || tetto < 0 || tetto > 500 || soglia < 1 || soglia > 50) return { ok: false, messaggio: "Tetto (0–500 USD) o soglia (1–50) non validi." };
  const attivo = form.get("attivo") === "on";
  if (attivo && String(form.get("conferma") ?? "").trim() !== "ATTIVA") return { ok: false, messaggio: "Per attivare il monitoraggio a pagamento scrivi «ATTIVA»." };
  const valore: ConfigRank = { fornitore, attivo, tettoMensileUsd: tetto, sogliaAvviso: soglia };
  const { error } = await (await createClient()).rpc("seo_configurazione_salva", { p_chiave: "rank_tracker", p_revisione: intero(form.get("revisione")), p_valore: valore });
  if (error) return { ok: false, messaggio: erroreDb(error) };
  revalidatePath(PAG);
  return { ok: true, messaggio: "Configurazione salvata. Nessuna rilevazione è stata avviata." };
}

// AUT-SERP QUATER BIS: UNA keyword per richiesta (MAX_PER_INVIO = 1; i gruppi fino a 5 li invia il browser in sequenza, rank/gruppo.ts).
// maxDuration 300 s = 265 s di chiamata (lettura del corpo compresa) + 35 s per autorizzazione, letture, riserva, validazione, registrazione
// e chiusura. La chiamata parte solo se i passi preliminari sono durati meno di BUDGET_TEMPO_MS = 300 − 265 − 30 = 5 s.
const BUDGET_TEMPO_MS = 300_000 - TIMEOUT_CHIAMATA_MS - 30_000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const statoDaQualita = (q: QualitaSerp) => (QUALITA_USABILI.includes(q) ? "completata" : q === "errore" ? "fallita" : "non_attendibile");

/**
 * Avvia le rilevazioni delle keyword selezionate (da 1 a 5), una alla volta, SOLO dopo:
 *  1. controlli dell'ambiente (fornitore, attivazione, credenziali) — motiviBlocco;
 *  2. RISERVA ATOMICA nel database (seo_rank_operazione_riserva, migrazione 0152): diritto esclusivo sulla keyword, nessun doppione nello
 *     stesso ciclo o nelle ultime 20 ore (salvo invalidazione), costo MASSIMO riservato sul tetto con lucchetto transazionale (valido tra
 *     schede e istanze Vercel);
 *  3. passaggio a «inviata» subito prima della chiamata.
 * Dopo la risposta: controllo di attendibilità (qualita.ts) e registrazione in una transazione. Timeout o errore di rete → «incerta» e
 * invio INTERROTTO (mai un secondo tentativo a pagamento). Risposta non attendibile → registrata come tale e invio INTERROTTO.
 */
export async function avviaRilevazioni(_: EsitoAzione | null, form: FormData): Promise<RispostaServer> {
  if (!(await richiediAdminAzione())) return NON_AUTORIZZATO;
  const inizio = Date.now();
  const ids = [...new Set(form.getAll("id").map((v) => intero(v)).filter((x): x is number => x !== null))];
  if (!ids.length || ids.length > MAX_PER_INVIO) return { ok: false, messaggio: `Una sola keyword per richiesta (al massimo ${MAX_PER_INVIO}): i gruppi si inviano dalla pagina, una keyword alla volta.` };
  const cicloForm = String(form.get("ciclo") ?? "");
  const ciclo = UUID.test(cicloForm) ? cicloForm : crypto.randomUUID();
  const { valore: cfg } = await leggiConfigRank();
  const pre = motiviBlocco(cfg, process.env, 0, 0);
  if (pre.length) return { ok: false, messaggio: `Rilevazione NON avviata: ${pre.join("; ")}.` };
  const fornitore = cfg.fornitore!;
  const db = await createClient();
  const { data: kw, error } = await db.from("seo_rank_keyword").select("id, keyword, dispositivo, localita, profondita, attiva").in("id", ids);
  if (error) return { ok: false, messaggio: erroreDb(error) };
  const { data: conc } = await db.from("seo_concorrenti").select("domini").eq("stato", "attivo");
  const dominiNoti = ["omnia-ai.it", ...((conc ?? []) as { domini: string[] }[]).flatMap((c) => c.domini)];
  const esiti: string[] = [];
  let fatte = 0;
  let valide = 0;
  let interrotto: string | null = null;
  // esito strutturato dell'ultima keyword trattata: il browser prosegue con la successiva SOLO se continua = true
  let ultimo: EsitoSingolo | undefined;
  const esito = (k: { id: number; keyword: string }, stato: EsitoSingolo["stato"], motivo: string, x: Partial<EsitoSingolo> = {}) => (ultimo = { keywordId: k.id, keyword: k.keyword, stato, qualita: null, costoUsd: stato === "non_avviata" ? 0 : null, riservatoUsd: null, continua: false, motivo, ...x });
  const ordinate = ((kw ?? []) as { id: number; keyword: string; dispositivo: "desktop" | "mobile"; localita: string | null; profondita: 10 | 20 | 50 | 100; attiva: boolean }[]).sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
  for (const k of ordinate) {
    if (Date.now() - inizio > BUDGET_TEMPO_MS) {
      interrotto = "tempo dell'invio quasi esaurito: le keyword restanti non sono partite (riprenderle con un nuovo invio)";
      esito(k, "non_avviata", interrotto);
      break;
    }
    const op = crypto.randomUUID();
    const { data: riservato, error: eR } = await db.rpc("seo_rank_operazione_riserva", { p_id: op, p_ciclo: ciclo, p_keyword_id: k.id, p_fornitore: fornitore, p_costo: costoStimato(fornitore, k.profondita) });
    if (eR) {
      if (MIGRAZIONE_ASSENTE(eR.code)) return { ok: false, messaggio: "Rilevazioni ferme: la migrazione 0152 (affidabilità del Rank Tracker) non è applicata." };
      const m = erroreDb(eR);
      esiti.push(`${k.keyword}: non avviata — ${m}`);
      esito(k, "non_avviata", m);
      if (/tetto/.test(m)) {
        interrotto = "tetto mensile";
        break;
      }
      continue;
    }
    const { data: statoInvio, error: eI } = await db.rpc("seo_rank_operazione_invia", { p_id: op });
    if (eI || statoInvio !== "inviata") {
      // monitoraggio spento o fornitore cambiato dopo la riserva: la riserva è annullata e nessuna chiamata parte
      esiti.push(`${k.keyword}: non avviata — ${eI ? erroreDb(eI) : "monitoraggio spento o fornitore cambiato: riserva annullata"}`);
      esito(k, "non_avviata", eI ? erroreDb(eI) : "monitoraggio spento o fornitore cambiato: riserva annullata");
      if (!eI) {
        interrotto = "monitoraggio spento durante l'invio";
        break;
      }
      continue;
    }
    const r = await interrogaFornitore(fornitore, k, process.env, dominiNoti);
    if (r.tipo === "incerta") {
      await db.rpc("seo_rank_operazione_incerta", { p_id: op, p_nota: `${r.motivo} dopo l'invio: verificare il task nel pannello del fornitore e riconciliare` });
      esiti.push(`${k.keyword}: ESITO INCERTO (${r.motivo}) — nessun nuovo tentativo; riconciliare dal pannello del fornitore`);
      esito(k, "incerta", `esito economico incerto (${r.motivo}): riserva mantenuta, riconciliare dal pannello del fornitore`, { riservatoUsd: Number(riservato ?? 0) });
      interrotto = "esito incerto";
      break;
    }
    const e = r.esito;
    // errore del fornitore senza costo comunicato: non si presume 0 → stato incerto, riserva mantenuta, riconciliazione manuale
    if (r.tipo === "risposta" && e.qualita === "errore" && !e.meta.costoComunicato) {
      await db.rpc("seo_rank_operazione_incerta", { p_id: op, p_nota: `errore del fornitore senza costo comunicato (${(e.errore ?? "").slice(0, 120)}): verificare il task e riconciliare` });
      esiti.push(`${k.keyword}: errore del fornitore con esito economico INCERTO — nessun nuovo tentativo; riconciliare dal pannello del fornitore`);
      esito(k, "incerta", "errore del fornitore senza costo comunicato: riserva mantenuta, riconciliare", { qualita: e.qualita, riservatoUsd: Number(riservato ?? 0) });
      interrotto = "esito economico incerto";
      break;
    }
    const stato = statoDaQualita(e.qualita);
    const organici = e.risultati.filter((x) => x.tipo === "organico");
    // profondità letta: organici consecutivi (rilevazione valida); per le non attendibili la più alta posizione restituita (solo archivio)
    const letta = stato === "fallita" ? 0 : stato === "completata" ? e.profonditaLetta : Math.min(k.profondita, Math.max(0, ...organici.map((x) => x.posizione)));
    const risultati = stato === "fallita" ? [] : e.risultati.filter((x) => x.tipo === "annuncio" || x.posizione <= letta).slice(0, 220);
    const { error: eG } = await db.rpc("seo_rank_operazione_registra", { p_id: op, p_stato: stato, p_qualita: e.qualita, p_motivi: e.motivi, p_meta: e.meta, p_profondita_letta: letta, p_costo: e.costoUsd, p_errore: e.errore, p_rilevata_il: new Date().toISOString(), p_risultati: risultati });
    if (eG) {
      await db.rpc("seo_rank_operazione_incerta", { p_id: op, p_nota: "risposta ricevuta ma non registrata: verificare il task e riconciliare" });
      esiti.push(`${k.keyword}: risposta ricevuta ma NON registrata (${erroreDb(eG)}) — operazione da riconciliare`);
      esito(k, "incerta", "risposta ricevuta ma non registrata: operazione da riconciliare", { qualita: e.qualita, riservatoUsd: Number(riservato ?? 0) });
      interrotto = "registrazione non riuscita";
      break;
    }
    fatte++;
    if (stato === "completata") valide++;
    esito(k, stato, stato === "completata" ? ETICHETTE_QUALITA[e.qualita] : `${ETICHETTE_QUALITA[e.qualita]}${e.motivi.length ? ` — ${e.motivi[0]}` : ""}`, { qualita: e.qualita, costoUsd: e.costoUsd, riservatoUsd: Number(riservato ?? 0), continua: stato === "completata" });
    // costo effettivo oltre il riservato: registrato com'è (mai ridotto), invio interrotto e anomalia segnalata
    if (e.costoUsd > Number(riservato ?? 0) + 1e-9) {
      esiti.push(`${k.keyword}: ANOMALIA — costo effettivo ${e.costoUsd} USD oltre il riservato ${Number(riservato ?? 0)} USD (registrato il costo reale)`);
      esito(k, stato, `anomalia di costo: ${e.costoUsd} USD oltre il riservato ${Number(riservato ?? 0)} USD`, { qualita: e.qualita, costoUsd: e.costoUsd, riservatoUsd: Number(riservato ?? 0) });
      interrotto = "costo effettivo oltre il riservato";
      break;
    }
    esiti.push(`${k.keyword} (${k.dispositivo}): ${ETICHETTE_QUALITA[e.qualita]}${e.motivi.length && stato !== "completata" ? ` — ${e.motivi[0]}` : ""} · ${e.costoUsd.toLocaleString("it-IT", { maximumFractionDigits: 4 })} USD`);
    if (stato === "non_attendibile") {
      interrotto = "risposta non attendibile: controllare prima di proseguire";
      break;
    }
  }
  // scoperta assistita: SOLO da rilevazioni reali e attendibili (mai simulate, degradate, parziali o invalidate)
  let cand: ReturnType<typeof candidatiDaSerp> = [];
  if (valide) {
    const { data: ultime } = await db.from("seo_rank_rilevazioni").select("stato, qualita, motivi, invalidata_il, rilevata_il, seo_rank_keyword(keyword), seo_rank_risultati(tipo, posizione, dominio, url, titolo)").eq("stato", "completata").is("invalidata_il", null).neq("fornitore", "simulato").order("rilevata_il", { ascending: false }).limit(200);
    const righe = ((ultime ?? []) as unknown as { stato: "completata"; qualita: QualitaSerp | null; motivi: string[] | null; invalidata_il: string | null; rilevata_il: string; seo_rank_keyword: { keyword: string }; seo_rank_risultati: RisultatoSerp[] }[]).filter((r) => attendibile({ stato: r.stato, risultati: r.seo_rank_risultati, qualita: r.qualita, motivi: r.motivi ?? [], invalidataIl: r.invalidata_il }));
    cand = candidatiDaSerp(righe.map((r) => ({ keyword: r.seo_rank_keyword.keyword, rilevataIl: r.rilevata_il, risultati: r.seo_rank_risultati })), dominiNoti, generico);
    for (const c of cand.slice(0, 20)) await db.rpc("seo_concorrente_candidato_proponi", { p_dominio: c.dominio, p_fonte: "serp", p_evidenza: { keyword: c.evidenze.map((e) => e.keyword).slice(0, 10), il: new Date().toISOString().slice(0, 10), fornitore } });
  }
  revalidatePath(PAG);
  revalidatePath("/seo-geo/concorrenti");
  if (ultimo && interrotto) ultimo = { ...ultimo, continua: false };
  if (ultimo && ultimo.stato === "fallita") ultimo = { ...ultimo, continua: false };
  return { ok: fatte > 0 && !interrotto, rilevazione: ultimo, messaggio: `${fatte} rilevazioni registrate (${valide} attendibili)${fornitore === "simulato" ? " (SIMULATE: dati di collaudo, non reali)" : ""}${interrotto ? ` · INVIO INTERROTTO: ${interrotto}` : ""}. ${esiti.slice(0, 6).join(" · ")}${cand.length ? ` · ${cand.length} domini ricorrenti proposti come candidati concorrenti` : ""}` };
}

/** Invalida una rilevazione (resta nello storico con costo e task; esce da posizioni, metriche, avvisi e Growth Engine). Solo una persona. */
export async function invalidaRilevazione(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  if (!(await richiediAdminAzione())) return NON_AUTORIZZATO;
  const id = String(form.get("id") ?? "");
  const motivo = String(form.get("motivo") ?? "").trim();
  if (!UUID.test(id)) return { ok: false, messaggio: "Rilevazione non valida." };
  if (motivo.length < 10 || motivo.length > 300) return { ok: false, messaggio: "Indica il motivo dell'invalidazione (10–300 caratteri)." };
  if (String(form.get("conferma") ?? "").trim() !== "INVALIDA") return { ok: false, messaggio: "Per invalidare scrivi «INVALIDA»." };
  const { error } = await (await createClient()).rpc("seo_rank_rilevazione_invalida", { p_id: id, p_motivo: motivo });
  if (error) return { ok: false, messaggio: MIGRAZIONE_ASSENTE(error.code) ? "Invalidazione non disponibile: la migrazione 0152 non è applicata." : erroreDb(error) };
  revalidatePath(PAG);
  return { ok: true, messaggio: "Rilevazione invalidata: resta nello storico (costo e task invariati) ed è esclusa da posizioni, variazioni, avvisi, metriche e Growth Engine." };
}

/** Riconcilia a mano un'operazione in stato incerto, dopo averla verificata nel pannello del fornitore. Nessuna nuova chiamata. */
export async function riconciliaOperazione(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  if (!(await richiediAdminAzione())) return NON_AUTORIZZATO;
  const id = String(form.get("id") ?? "");
  const addebitata = form.get("esito") === "addebitata";
  const costo = addebitata ? Number(String(form.get("costo") ?? "").replace(",", ".")) : 0;
  const task = String(form.get("task") ?? "").trim() || null;
  const nota = String(form.get("nota") ?? "").trim();
  if (!UUID.test(id)) return { ok: false, messaggio: "Operazione non valida." };
  if (addebitata && !(costo > 0 && costo <= 1)) return { ok: false, messaggio: "Costo addebitato non valido (tra 0 e 1 USD)." };
  if (String(form.get("conferma") ?? "").trim() !== "RICONCILIA") return { ok: false, messaggio: "Per riconciliare scrivi «RICONCILIA»." };
  const { error } = await (await createClient()).rpc("seo_rank_operazione_riconcilia", { p_id: id, p_addebitata: addebitata, p_costo: addebitata ? costo : null, p_task_id: task, p_nota: nota });
  if (error) return { ok: false, messaggio: erroreDb(error) };
  revalidatePath(PAG);
  return { ok: true, messaggio: `Operazione riconciliata (${addebitata ? `addebitata ${costo} USD` : "non addebitata"}). La keyword può essere rilevata di nuovo con un invio esplicito.` };
}
