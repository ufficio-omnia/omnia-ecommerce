"use server";

// GEO Intelligence e Google Generative AI Performance (FASE 09 M3). Solo una persona registra osservazioni manuali e importa
// esportazioni; nessuna chiamata a modelli (adattatore API spento), nessuna API Google non documentata.
import { createHash } from "node:crypto";
import JSZip from "jszip";
import { revalidatePath } from "next/cache";
import { richiediAdminAzione } from "@/lib/console/accesso";
import { createClient } from "@/lib/supabase/server";
import { DOMANDE_INIZIALI, MOTORI_GEO, rilevaCitazioni } from "@/lib/seo-console/geo";
import { analizzaEsportazione, quotaSuWeb, type FileEsportato } from "@/lib/seo-console/gsc-ai";
import { MIGRAZIONE_ASSENTE } from "@/lib/seo-console/intelligence-db";
import type { EsitoAzione } from "./seo-geo";

const NON_AUTORIZZATO: EsitoAzione = { ok: false, messaggio: "Non autorizzato." };
const PAG = "/seo-geo/geo";
const erroreDb = (e: { code?: string; message?: string }) =>
  MIGRAZIONE_ASSENTE(e.code) ? "GEO non disponibile: la migrazione della FASE 09 non è applicata." : e.code === "42501" ? "Serve un amministratore (persona)." : e.code === "P0001" || e.code === "P0002" ? (e.message ?? "Operazione rifiutata.").replace(/^seo:\s*/, "") : "Operazione non riuscita.";
const t = (f: FormData, k: string, max: number) => String(f.get(k) ?? "").trim().slice(0, max);

export async function salvaDomandaGeo(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  if (!(await richiediAdminAzione())) return NON_AUTORIZZATO;
  const domanda = t(form, "domanda", 300);
  const priorita = String(form.get("priorita") ?? "P2");
  if (domanda.length < 5 || !["P1", "P2", "P3"].includes(priorita)) return { ok: false, messaggio: "Domanda (5–300 caratteri) o priorità non valide." };
  const { error } = await (await createClient()).rpc("seo_geo_domanda_salva", { p_domanda: domanda, p_cluster: t(form, "cluster", 80), p_priorita: priorita, p_attiva: form.get("sospendi") !== "on" });
  if (error) return { ok: false, messaggio: erroreDb(error) };
  revalidatePath(PAG);
  return { ok: true, messaggio: "Domanda salvata." };
}

export async function aggiungiDomandeIniziali(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  if (!(await richiediAdminAzione())) return NON_AUTORIZZATO;
  void form;
  const db = await createClient();
  const { data: gia } = await db.from("seo_geo_domande").select("domanda");
  const esistenti = new Set(((gia ?? []) as { domanda: string }[]).map((d) => d.domanda));
  let n = 0;
  for (const d of DOMANDE_INIZIALI) {
    if (esistenti.has(d.domanda)) continue;
    const { error } = await db.rpc("seo_geo_domanda_salva", { p_domanda: d.domanda, p_cluster: d.cluster, p_priorita: d.priorita, p_attiva: true });
    if (error) return { ok: false, messaggio: erroreDb(error) };
    n++;
  }
  revalidatePath(PAG);
  return { ok: true, messaggio: `${n} domande aggiunte (${DOMANDE_INIZIALI.length - n} già presenti).` };
}

/** Osservazione MANUALE di un'applicazione pubblica: testo della risposta incollato, data e motore. Citazioni ricavate dal server. */
export async function registraOsservazioneManuale(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  if (!(await richiediAdminAzione())) return NON_AUTORIZZATO;
  const id = Number(form.get("domanda_id"));
  const motore = String(form.get("motore") ?? "");
  const testo = String(form.get("testo") ?? "").trim().slice(0, 20000);
  const quando = String(form.get("osservata_il") ?? "");
  if (!Number.isInteger(id) || id <= 0) return { ok: false, messaggio: "Scegli la domanda." };
  if (!(MOTORI_GEO as readonly string[]).includes(motore)) return { ok: false, messaggio: "Motore non valido." };
  if (testo.length < 20) return { ok: false, messaggio: "Incolla il testo della risposta (almeno 20 caratteri)." };
  const d = new Date(quando);
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(quando) || Number.isNaN(d.getTime()) || d.getTime() > Date.now() + 5 * 60_000) return { ok: false, messaggio: "Data e ora dell'osservazione non valide (non future)." };
  const url = [...new Set(String(form.get("url") ?? "").split(/[\s,;]+/).filter((u) => /^https?:\/\/\S+$/.test(u)))].slice(0, 50);
  const db = await createClient();
  const { data: dom } = await db.from("seo_geo_domande").select("domanda").eq("id", id).maybeSingle();
  if (!dom) return { ok: false, messaggio: "Domanda inesistente." };
  const { data: conc } = await db.from("seo_concorrenti").select("nome, domini");
  const c = rilevaCitazioni(testo, url, (conc ?? []) as { nome: string; domini: string[] }[]);
  const { error } = await db.rpc("seo_geo_osservazione_registra", {
    p_domanda_id: id,
    p_domanda: dom.domanda,
    p_canale: "app_manuale",
    p_motore: motore,
    p_modello: t(form, "modello", 80),
    p_osservata_il: d.toISOString(),
    p_testo: testo,
    p_cita_omnia: c.citaOmnia,
    p_url_citati: url,
    p_concorrenti: c.concorrentiCitati,
    p_contesto: t(form, "contesto", 300),
  });
  if (error) return { ok: false, messaggio: erroreDb(error) };
  revalidatePath(PAG);
  return { ok: true, messaggio: `Osservazione registrata: OMNIA AI ${c.citaOmnia ? "CITATA" : "non citata"}${c.concorrentiCitati.length ? `; concorrenti citati: ${c.concorrentiCitati.join(", ")}` : ""}.` };
}

/** Importa UN'esportazione del report «Funzionalità di AI generativa» (zip o CSV), con periodo, ambito e proprietà dichiarati. */
export async function importaGenAi(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  if (!(await richiediAdminAzione())) return NON_AUTORIZZATO;
  const caricati = form.getAll("file").filter((f): f is File => f instanceof File && f.size > 0);
  if (!caricati.length || caricati.length > 8 || caricati.some((f) => f.size > 5_000_000)) return { ok: false, messaggio: "Carica lo zip dell'esportazione o i suoi CSV (al massimo 8 file, 5 MB ciascuno)." };
  const meta = { proprieta: t(form, "proprieta", 200), periodoDa: t(form, "da", 10), periodoA: t(form, "a", 10), ambito: t(form, "ambito", 300) || "intera proprietà" };
  if (meta.proprieta.length < 3) return { ok: false, messaggio: "Indica la proprietà di Search Console (es. sc-domain:omnia-ai.it)." };
  const file: FileEsportato[] = [];
  const hash = createHash("sha256");
  for (const f of caricati.sort((a, b) => a.name.localeCompare(b.name))) {
    const buf = Buffer.from(await f.arrayBuffer());
    hash.update(buf);
    if (/\.zip$/i.test(f.name)) {
      const zip = await JSZip.loadAsync(buf).catch(() => null);
      if (!zip) return { ok: false, messaggio: `«${f.name}» non è uno zip leggibile.` };
      const voci = Object.values(zip.files).filter((x) => !x.dir);
      if (voci.length > 20) return { ok: false, messaggio: "Zip con troppi file: non sembra un'esportazione di Search Console." };
      for (const v of voci) file.push({ nome: v.name.split("/").pop() ?? v.name, testo: await v.async("string") });
    } else file.push({ nome: f.name, testo: buf.toString("utf8") });
  }
  const a = analizzaEsportazione(file, meta);
  if (a.errori.length) return { ok: false, messaggio: `Esportazione rifiutata, nulla importato: ${a.errori.slice(0, 3).join("; ")}.` };
  const web = Number(t(form, "web_impressioni", 12));
  const webImpressioni = t(form, "web_impressioni", 12) && Number.isInteger(web) && web >= 0 ? web : null;
  const q = quotaSuWeb(a.totali.impressioni, webImpressioni);
  if (webImpressioni !== null && q.quota === null && a.totali.impressioni !== null && a.totali.impressioni > webImpressioni) return { ok: false, messaggio: `Incoerente: ${a.totali.impressioni} impressioni AI contro ${webImpressioni} Web nello stesso periodo. Periodo o ambito diversi? Nulla importato.` };
  const { data: id, error } = await (await createClient()).rpc("seo_gsc_ai_importa", {
    p_meta: { ...meta, impronta: hash.digest("hex"), nomeFile: caricati.map((f) => f.name).join(" + ").slice(0, 200), filtri: a.filtri, totali: { ...a.totali, webImpressioni }, avvisi: a.avvisi },
    p_righe: a.righe,
  });
  if (error) return { ok: false, messaggio: erroreDb(error) };
  revalidatePath(PAG);
  void id;
  return { ok: true, messaggio: `Importate ${a.righe.length} righe (${a.tabelle.map((x) => `${x.tipo} ${x.righe}`).join(", ")}). Totale periodo: ${a.totali.impressioni ?? "n.d."} impressioni, ${a.totali.clic ?? "n.d."} clic${q.quota !== null ? `, ${(q.quota * 100).toFixed(1)}% delle impressioni Web` : ""}.${a.avvisi.length ? ` Avvisi: ${a.avvisi.slice(0, 3).join("; ")}.` : ""}` };
}
