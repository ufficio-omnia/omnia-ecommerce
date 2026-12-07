"use server";

// Organic Growth Engine — LIVELLO 1 (regole deterministiche, FASE 09 M5 + 09 BIS). Una persona amministratrice:
//   - fa rilevare le opportunità su TUTTE le fonti della console (registro, CMS, Magazine, piano, funzionalità dichiarate, Rank Tracker
//     senza dati simulati, Keyword Master, concorrenti, GEO, Google AI, autorevolezza, Search Console e GA4 dall'integrazione esistente).
//     Ogni rilevazione registra quali fonti ha usato, quali mancano e perché. Nessun modello, nessun costo;
//   - scopre keyword fuori dal Master (con provenienza e data, mai volumi) e le approva o rifiuta;
//   - decide: pianifica, scarta (con motivo), rinvia a una data, rivaluta. Lo storico resta; un'opportunità scartata o rinviata torna
//     «da rivalutare» quando le evidenze cambiano in modo SOSTANZIALE (impronta) o quando arriva la data del rinvio.
// Nessun contenuto viene creato o pubblicato da qui: «Genera» e «Migliora» aprono il motore, che lascia tutto alla revisione umana.
// Il livello 2 (analisi strategica AI) è in seo-strategia.ts.
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { richiediAdminAzione } from "@/lib/console/accesso";
import { createClient } from "@/lib/supabase/server";
import { normalizzaKeyword, rilevaOpportunita, scopriKeyword } from "@/lib/seo-console/crescita";
import { raccogliIngresso } from "@/lib/seo-console/crescita-server";
import { arricchisciOpportunita } from "@/lib/seo-console/elaborazione/contesto";
import { MIGRAZIONE_ASSENTE } from "@/lib/seo-console/intelligence-db";
import type { EsitoAzione } from "./seo-geo";

const NON_AUTORIZZATO: EsitoAzione = { ok: false, messaggio: "Non autorizzato." };
const PAG = "/seo-geo/piano/opportunita";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const erroreDb = (e: { code?: string; message?: string }) =>
  MIGRAZIONE_ASSENTE(e.code) ? "Growth Engine non disponibile: la migrazione della FASE 09 non è applicata." : e.code === "42501" ? "Serve un amministratore (persona)." : e.code === "P0001" || e.code === "P0002" ? (e.message ?? "Operazione rifiutata.").replace(/^seo:\s*/, "") : "Operazione non riuscita.";
const aggiorna = (id?: string) => {
  revalidatePath(PAG);
  if (id) revalidatePath(`${PAG}/${id}`);
};

export async function rilevaOpportunitaAzione(): Promise<EsitoAzione> {
  if (!(await richiediAdminAzione())) return NON_AUTORIZZATO;
  const db = await createClient();
  const { ingresso, fonti, keywordMaster } = await raccogliIngresso();
  // AUT-6A BIS: ogni opportunità porta l'identificativo della rilevazione e il contesto strategico dal Keyword Master reale
  const rilevazione = `crescita:${randomUUID()}`;
  const opp = arricchisciOpportunita(rilevaOpportunita(ingresso), { rilevazione, master: keywordMaster });
  const scoperte = scopriKeyword(ingresso);
  let registrate = 0;
  if (opp.length) {
    const { data, error } = await db.rpc("seo_opportunita_registra", { p_righe: opp });
    if (error) return { ok: false, messaggio: erroreDb(error) };
    registrate = Number(data);
  }
  let nuoveKw = 0;
  if (scoperte.length) {
    const { data, error } = await db.rpc("seo_keyword_scoperte_registra", { p_righe: scoperte });
    if (error) return { ok: false, messaggio: erroreDb(error) };
    nuoveKw = Number(data);
  }
  // keyword approvate che il Master ora contiene → «integrata»
  const nelMaster = [...new Set(keywordMaster.map((k) => normalizzaKeyword(k.keyword)))].filter((k) => /^[a-z0-9 ]{3,120}$/.test(k));
  const integrate = nelMaster.length ? await db.rpc("seo_keyword_scoperte_integrate", { p_normalizzate: nelMaster.slice(0, 2000) }) : { data: 0, error: null };
  await db.rpc("seo_crescita_rilevazione_registra", { p_livello: "deterministico", p_fonti: fonti, p_conteggi: { rilevazione, opportunita: opp.length, registrate, keywordScoperte: scoperte.length, keywordRegistrate: nuoveKw, keywordIntegrate: Number(integrate.data ?? 0) } });
  aggiorna();
  revalidatePath(`${PAG}/keyword`);
  const usate = fonti.filter((f) => f.stato === "usata").map((f) => f.fonte);
  const mancanti = fonti.filter((f) => f.stato !== "usata").map((f) => f.fonte);
  return { ok: true, messaggio: `${opp.length} opportunità rilevate, ${registrate} registrate, aggiornate o riaperte; ${scoperte.length} keyword fuori dal Master (${nuoveKw} nuove o aggiornate). Fonti usate: ${usate.join(", ")}. Senza dati o non configurate: ${mancanti.join(", ") || "nessuna"}.` };
}

export async function decidiOpportunita(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  if (!(await richiediAdminAzione())) return NON_AUTORIZZATO;
  const id = String(form.get("id") ?? "");
  const azione = String(form.get("stato") ?? "");
  if (!UUID.test(id) || !["pianificata", "scartata", "rinviata", "rivaluta"].includes(azione)) return { ok: false, messaggio: "Richiesta non valida." };
  const motivo = String(form.get("motivo") ?? "").trim().slice(0, 300);
  const db = await createClient();
  let r;
  if (azione === "scartata" && motivo.length < 3) return { ok: false, messaggio: "Per scartare un'opportunità indica il motivo." };
  if (azione === "rivaluta" && motivo.length < 3) return { ok: false, messaggio: "Per rivalutare indica il motivo (per esempio: nuove evidenze)." };
  if (azione === "rinviata") {
    const al = String(form.get("al") ?? "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(al)) return { ok: false, messaggio: "Indica la data fino a cui rinviare." };
    r = await db.rpc("seo_opportunita_rinvia", { p_id: id, p_al: al, p_motivo: motivo || null });
  } else if (azione === "rivaluta") r = await db.rpc("seo_opportunita_rivaluta", { p_id: id, p_motivo: motivo });
  else r = await db.rpc("seo_opportunita_decidi", { p_id: id, p_stato: azione, p_motivo: motivo || null });
  if (r.error) return { ok: false, messaggio: erroreDb(r.error) };
  aggiorna(id);
  revalidatePath("/seo-geo/piano");
  const testi: Record<string, string> = {
    pianificata: "Opportunità pianificata: se propone un URL nuovo, la voce è nel piano editoriale (origine «growth»).",
    scartata: "Opportunità scartata con il motivo (resta nello storico).",
    rinviata: "Opportunità rinviata: tornerà da rivalutare alla prima rilevazione dopo la data.",
    rivaluta: "Opportunità di nuovo da rivalutare; la decisione precedente resta nello storico.",
  };
  return { ok: true, messaggio: testi[azione] };
}

export async function decidiKeywordScoperta(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  if (!(await richiediAdminAzione())) return NON_AUTORIZZATO;
  const id = String(form.get("id") ?? "");
  const stato = form.get("stato") === "approvata" ? "approvata" : form.get("stato") === "rifiutata" ? "rifiutata" : null;
  if (!/^\d{1,18}$/.test(id) || !stato) return { ok: false, messaggio: "Richiesta non valida." };
  const motivo = String(form.get("motivo") ?? "").trim().slice(0, 300);
  if (stato === "rifiutata" && motivo.length < 3) return { ok: false, messaggio: "Per rifiutare una keyword indica il motivo." };
  const { error } = await (await createClient()).rpc("seo_keyword_scoperta_decidi", { p_id: Number(id), p_stato: stato, p_motivo: motivo || null });
  if (error) return { ok: false, messaggio: erroreDb(error) };
  revalidatePath(`${PAG}/keyword`);
  return { ok: true, messaggio: stato === "approvata" ? "Keyword approvata: va misurata con Keyword Planner e caricata dalle fonti del Keyword Master; diventerà «integrata» quando il Master la conterrà." : "Keyword rifiutata con il motivo." };
}
