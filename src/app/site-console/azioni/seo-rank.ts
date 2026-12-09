"use server";

// Azioni del SEO Rank Tracker (FASE 09 M2). Una rilevazione parte SOLO se motiviBlocco() è vuoto: fornitore scelto e attivato da una
// persona, tetto mensile > 0, credenziali nell'ambiente, spesa del mese entro il tetto. Oggi: nessun fornitore → nessuna chiamata.
// Il fornitore «simulato» funziona solo nel collaudo locale (SEO_RANK_SIMULATO=1, mai su Vercel) ed è marcato ovunque.
import { revalidatePath } from "next/cache";
import { richiediAdminAzione } from "@/lib/console/accesso";
import { createClient } from "@/lib/supabase/server";
import { generico } from "@/lib/seo-console/concorrenti/modello";
import { leggiConfigRank, MIGRAZIONE_ASSENTE } from "@/lib/seo-console/intelligence-db";
import { costoStimato, motiviBlocco, type ConfigRank, type IdFornitore } from "@/lib/seo-console/rank/fornitori";
import { keywordCommerciali } from "@/lib/seo-console/rank/keyword-commerciali";
import { candidatiDaSerp, keywordValida, normalizzaKeyword } from "@/lib/seo-console/rank/modello";
import { interrogaFornitore } from "@/lib/seo-console/rank/rete";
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

/** Avvia le rilevazioni delle keyword selezionate (al massimo 20 per volta), solo con un fornitore che può partire. */
export async function avviaRilevazioni(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  if (!(await richiediAdminAzione())) return NON_AUTORIZZATO;
  const ids = form.getAll("id").map((v) => intero(v)).filter((x): x is number => x !== null);
  if (!ids.length || ids.length > 20) return { ok: false, messaggio: "Seleziona da 1 a 20 keyword." };
  const { valore: cfg } = await leggiConfigRank();
  const db = await createClient();
  const { data: kw, error } = await db.from("seo_rank_keyword").select("id, keyword, dispositivo, localita, profondita, attiva").in("id", ids);
  if (error) return { ok: false, messaggio: erroreDb(error) };
  const { data: conc } = await db.from("seo_concorrenti").select("domini").eq("stato", "attivo");
  const dominiNoti = ["omnia-ai.it", ...((conc ?? []) as { domini: string[] }[]).flatMap((c) => c.domini)];
  const inizio = new Date();
  inizio.setUTCDate(1);
  inizio.setUTCHours(0, 0, 0, 0);
  const { data: spesa } = await db.from("seo_rank_rilevazioni").select("costo_usd").neq("fornitore", "simulato").gte("rilevata_il", inizio.toISOString());
  let speso = ((spesa ?? []) as { costo_usd: number }[]).reduce((s, r) => s + Number(r.costo_usd), 0);
  const esiti: string[] = [];
  let fatte = 0;
  for (const k of (kw ?? []) as { id: number; keyword: string; dispositivo: "desktop" | "mobile"; localita: string | null; profondita: 10 | 20 | 50 | 100; attiva: boolean }[]) {
    if (!k.attiva) {
      esiti.push(`${k.keyword}: sospesa`);
      continue;
    }
    const costo = costoStimato(cfg.fornitore ?? "simulato", k.profondita);
    const blocco = motiviBlocco(cfg, process.env, speso, costo);
    if (blocco.length) return { ok: fatte > 0, messaggio: `${fatte ? `${fatte} rilevazioni registrate, poi ` : ""}rilevazione NON avviata: ${blocco.join("; ")}.` };
    const r = await interrogaFornitore(cfg.fornitore!, k, process.env, dominiNoti);
    const { error: e2 } = await db.rpc("seo_rank_rilevazione_registra", { p_keyword_id: k.id, p_fornitore: cfg.fornitore, p_stato: r.errore && !r.risultati.length ? "fallita" : "completata", p_profondita_richiesta: k.profondita, p_profondita_letta: r.profonditaLetta, p_costo: r.costoUsd, p_errore: r.errore, p_rilevata_il: new Date().toISOString(), p_risultati: r.risultati.slice(0, 220) });
    if (e2) return { ok: false, messaggio: erroreDb(e2) };
    speso += r.costoUsd;
    fatte++;
    esiti.push(`${k.keyword} (${k.dispositivo}): ${r.errore ?? "ok"}`);
  }
  // scoperta assistita: domini ricorrenti nelle prime 20 posizioni di più keyword → candidati (decide una persona). Mai dalle SERP simulate.
  const { data: ultime } = await db.from("seo_rank_rilevazioni").select("rilevata_il, seo_rank_keyword(keyword), seo_rank_risultati(tipo, posizione, dominio, url, titolo)").eq("stato", "completata").neq("fornitore", "simulato").order("rilevata_il", { ascending: false }).limit(200);
  const cand = candidatiDaSerp(((ultime ?? []) as unknown as { rilevata_il: string; seo_rank_keyword: { keyword: string }; seo_rank_risultati: { tipo: "organico" | "annuncio"; posizione: number; dominio: string; url: string; titolo: string | null }[] }[]).map((r) => ({ keyword: r.seo_rank_keyword.keyword, rilevataIl: r.rilevata_il, risultati: r.seo_rank_risultati })), dominiNoti, generico);
  for (const c of cand.slice(0, 20)) await db.rpc("seo_concorrente_candidato_proponi", { p_dominio: c.dominio, p_fonte: "serp", p_evidenza: { keyword: c.evidenze.map((e) => e.keyword).slice(0, 10), il: new Date().toISOString().slice(0, 10), fornitore: cfg.fornitore } });
  revalidatePath(PAG);
  revalidatePath("/seo-geo/concorrenti");
  return { ok: true, messaggio: `${fatte} rilevazioni registrate${cfg.fornitore === "simulato" ? " (SIMULATE: dati di collaudo, non reali)" : ""}. ${esiti.slice(0, 6).join(" · ")}${cand.length ? ` · ${cand.length} domini ricorrenti proposti come candidati concorrenti` : ""}` };
}
