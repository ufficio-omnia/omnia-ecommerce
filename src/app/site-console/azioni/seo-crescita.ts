"use server";

// Organic Growth Engine (FASE 09 M5). Una persona amministratrice:
//   - fa rilevare le opportunità (regole deterministiche sui dati REALI della console: Rank Tracker senza rilevazioni simulate, Keyword
//     Master, GEO, contenuti pubblicati, Magazine). Nessun modello, nessuna rete, nessun costo. Le opportunità già decise non si riaprono;
//   - decide: «pianificata» (la voce entra nel piano editoriale con origine «growth» nella stessa transazione) o «scartata» con il motivo.
// Nessun contenuto viene creato o pubblicato da qui.
import { revalidatePath } from "next/cache";
import { richiediAdminAzione } from "@/lib/console/accesso";
import { createClient } from "@/lib/supabase/server";
import { rankDaRilevazioni, rilevaOpportunita, type DomandaGeo, type KeywordIngresso, type PaginaPubblicata } from "@/lib/seo-console/crescita";
import { leggiGeo, leggiRank, MIGRAZIONE_ASSENTE } from "@/lib/seo-console/intelligence-db";
import { archivioKeyword, attivaSicura } from "@/lib/seo-console/keyword/contesto";
import { caricaPiano } from "@/lib/seo-console/piano-server";
import { CATEGORIE_MAGAZINE } from "@/lib/seo/magazine";
import { REGISTRO } from "@/lib/seo/registro";
import type { EsitoAzione } from "./seo-geo";

const NON_AUTORIZZATO: EsitoAzione = { ok: false, messaggio: "Non autorizzato." };
const PAG = "/seo-geo/piano/opportunita";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const DOMINI_OMNIA = ["omnia-ai.it"];
const erroreDb = (e: { code?: string; message?: string }) =>
  MIGRAZIONE_ASSENTE(e.code) ? "Growth Engine non disponibile: la migrazione della FASE 09 non è applicata." : e.code === "42501" ? "Serve un amministratore (persona)." : e.code === "P0001" || e.code === "P0002" ? (e.message ?? "Operazione rifiutata.").replace(/^seo:\s*/, "") : "Operazione non riuscita.";

type RigaPubblicata = { url: string; tipo: string; stato: string; aggiornato_il: string; meta: { title?: string; h1?: string; categoria?: string } | null };

export async function rilevaOpportunitaAzione(): Promise<EsitoAzione> {
  if (!(await richiediAdminAzione())) return NON_AUTORIZZATO;
  const db = await createClient();
  const fonti: string[] = [];
  const mancanti: string[] = [];

  // contenuti pubblicati: registro + CMS (indice pubblico, la stessa lettura del sito)
  const pagine: PaginaPubblicata[] = REGISTRO.filter((s) => s.stato === "pubblicata").map((s) => ({ url: s.url, titolo: s.etichetta, aggiornataIl: s.aggiornataIl, magazine: false }));
  const cms = await db.rpc("seo_cms_elenco_pubblicati");
  if (!cms.error) {
    for (const r of (cms.data ?? []) as RigaPubblicata[]) {
      if (r.stato !== "pubblicato" || r.tipo === "pagina_registro" || !r.meta) continue;
      pagine.push({ url: r.url, titolo: r.meta.h1 || r.meta.title || r.url, aggiornataIl: r.aggiornato_il, magazine: r.tipo === "magazine", categoria: r.meta.categoria ?? null });
    }
  }
  fonti.push(`contenuti pubblicati (${pagine.length})`);

  const { voci } = await caricaPiano();
  const esistenti = [...new Set([...REGISTRO.map((s) => s.url), ...voci.map((v) => v.url), ...pagine.map((p) => p.url)])];

  const rank = await leggiRank();
  const righeRank = rank.disponibile ? rankDaRilevazioni(rank.keyword, rank.rilevazioni, DOMINI_OMNIA) : [];
  if (righeRank.length) fonti.push(`Rank Tracker (${righeRank.length} keyword con rilevazioni reali)`);
  else mancanti.push("Rank Tracker (nessuna rilevazione reale)");

  let keyword: KeywordIngresso[] = [];
  let vociPerPagina: [string, number][] = [];
  const archivio = await archivioKeyword();
  const { attiva } = await attivaSicura(archivio);
  if (attiva) {
    try {
      keyword = (await archivio.master(attiva.id)).map((k) => ({ keyword: k.keyword, priorita: k.priorita, intento: k.intento, cluster: k.cluster, opportunitaEditoriale: k.opportunitaEditoriale, paginaAssociata: k.paginaAssociata, punteggio: k.punteggio }));
      vociPerPagina = attiva.conteggi.vociPerPagina;
      fonti.push(`Keyword Master (${keyword.length} keyword)`);
    } catch {
      mancanti.push("Keyword Master (lettura non riuscita)");
    }
  } else mancanti.push("Keyword Master (nessuna versione attiva)");

  const geo = await leggiGeo();
  const domande: DomandaGeo[] = geo.domande
    .filter((d) => d.attiva)
    .map((d) => ({ domanda: d.domanda, priorita: d.priorita, osservazioni: geo.osservazioni.filter((o) => o.domanda_id === d.id).map((o) => ({ citaOmnia: o.cita_omnia, concorrenti: o.concorrenti_citati, data: o.osservata_il, motore: o.motore })) }))
    .filter((d) => d.osservazioni.length);
  if (domande.length) fonti.push(`GEO (${domande.length} domande osservate)`);
  else mancanti.push("GEO (nessuna osservazione)");
  mancanti.push("Search Console (non configurata)");

  const opp = rilevaOpportunita({ oggi: new Date().toISOString(), esistenti, pagine, rank: righeRank, keyword, vociPerPagina, geo: domande, categorieMagazine: CATEGORIE_MAGAZINE });
  if (!opp.length) return { ok: true, messaggio: `Nessuna opportunità dai dati disponibili. Fonti lette: ${fonti.join(", ")}. Senza dati: ${mancanti.join(", ")}.` };
  const { data, error } = await db.rpc("seo_opportunita_registra", { p_righe: opp });
  if (error) return { ok: false, messaggio: erroreDb(error) };
  revalidatePath(PAG);
  return { ok: true, messaggio: `${opp.length} opportunità rilevate, ${Number(data)} registrate o aggiornate (quelle già decise non si riaprono). Fonti lette: ${fonti.join(", ")}. Senza dati: ${mancanti.join(", ")}.` };
}

export async function decidiOpportunita(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  if (!(await richiediAdminAzione())) return NON_AUTORIZZATO;
  const id = String(form.get("id") ?? "");
  const stato = form.get("stato") === "pianificata" ? "pianificata" : form.get("stato") === "scartata" ? "scartata" : null;
  if (!UUID.test(id) || !stato) return { ok: false, messaggio: "Richiesta non valida." };
  const motivo = String(form.get("motivo") ?? "").trim().slice(0, 300);
  if (stato === "scartata" && motivo.length < 3) return { ok: false, messaggio: "Per scartare un'opportunità indica il motivo." };
  const { error } = await (await createClient()).rpc("seo_opportunita_decidi", { p_id: id, p_stato: stato, p_motivo: motivo || null });
  if (error) return { ok: false, messaggio: erroreDb(error) };
  revalidatePath(PAG);
  revalidatePath("/seo-geo/piano");
  return { ok: true, messaggio: stato === "pianificata" ? "Opportunità pianificata: se propone un URL nuovo, la voce è nel piano editoriale (origine «growth»)." : "Opportunità scartata con il motivo." };
}
