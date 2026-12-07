"use server";

// Azioni del PIANO EDITORIALE OPERATIVO (FASE 09 M1). Ogni azione verifica per prima cosa l'amministratore; il database ricontrolla che sia
// una PERSONA (seo_richiedi_umano) e ricava l'autore dalla sessione (seo_attore). Regole:
//  - la pianificazione (priorità, data, tipologia, dipendenze, note) si salva in seo_piano_voci, con concorrenza ottimistica;
//  - «Crea bozza» trasforma una voce in contenuto del CMS SENZA duplicati: se esiste già un contenuto con quell'URL lo collega, altrimenti
//    lo crea con le informazioni strategiche della voce (keyword, cluster, intento) e lo collega; le pagine del Master Registry non si
//    duplicano mai (per quelle c'è il trasferimento controllato);
//  - i lotti fanno SOLO operazioni senza frase di conferma (pianificazione, bozze, invio in verifica); approvare e pubblicare restano nella
//    scheda del contenuto, dove si vede la versione esatta. Ogni voce ha il proprio esito.
import { revalidatePath } from "next/cache";
import { richiediAdminAzione } from "@/lib/console/accesso";
import { createClient } from "@/lib/supabase/server";
import { REGISTRO } from "@/lib/seo/registro";
import { archivioCms } from "@/lib/seo-console/cms/contesto";
import { ErroreCms } from "@/lib/seo-console/cms/archivio";
import { datiVuoti, type Attore, type DatiVersione, type TipoCms } from "@/lib/seo-console/cms/tipi";
import { bloccanti, confrontiDalRegistro, controlli, regola } from "@/lib/seo-console/cms/workflow";
import { tipoCmsDaUrl, type VocePiano } from "@/lib/seo-console/piano";
import { caricaPiano } from "@/lib/seo-console/piano-server";
import type { EsitoAzione } from "./seo-geo";
import { elaboraPaginaCompleta } from "./seo-elaborazione";

const NON_AUTORIZZATO: EsitoAzione = { ok: false, messaggio: "Non autorizzato." };
const PRIORITA = ["P1", "P2", "P3"] as const;
const INTENTI = ["commerciale", "transazionale", "informativo", "navigazionale", "comparativo"] as const;
const URL_PIANO = /^\/[a-z0-9]+(-[a-z0-9]+)*(\/[a-z0-9]+(-[a-z0-9]+)*)*$/;
const DATA = /^\d{4}-\d{2}-\d{2}$/;
const MAX_LOTTO = 50;

export type EsitoVoce = { url: string; ok: boolean; messaggio: string };
export type EsitoLotto = { ok: boolean; messaggio: string; voci: EsitoVoce[] };

const attoreDa = (a: { userId: string; email: string }): Attore => ({ tipo: "amministratore", id: a.userId, email: a.email });
const elenco = (v: FormDataEntryValue | null) =>
  String(v ?? "")
    .split(/[,\n]/)
    .map((x) => x.trim())
    .filter(Boolean)
    .slice(0, 30);
const erroreDb = (e: { code?: string; message?: string } | null) =>
  !e ? null : e.code === "PT409" ? "La voce è stata modificata nel frattempo: ricarica la pagina." : e.code === "42P01" || e.code === "PGRST202" || e.code === "PGRST205" ? "Pianificazione non ancora disponibile (migrazione della FASE 09 non applicata)." : e.code === "42501" ? "Serve un amministratore (persona)." : "Operazione non riuscita.";

/** Salva la pianificazione di UNA voce con i valori dati (la voce di partenza fornisce quelli non indicati). */
async function salvaVoce(v: VocePiano, modifiche: Partial<{ priorita: string; dataPrevista: string | null; tipo: string; cluster: string; intento: string | null; keywordPrincipale: string; keywordSecondarie: string[]; dipendenze: string[]; note: string | null; motivazione: string | null }>, origine = "console") {
  const x = { ...v, ...modifiche };
  return (await createClient()).rpc("seo_piano_salva", {
    p_url: v.url,
    p_revisione: v.revisionePiano,
    p_tipo: x.tipo,
    p_cluster: x.cluster,
    p_intento: x.intento,
    p_keyword: x.keywordPrincipale || null,
    p_keyword_secondarie: x.keywordSecondarie,
    p_priorita: x.priorita,
    p_data: x.dataPrevista,
    p_dipendenze: x.dipendenze,
    p_note: x.note,
    p_motivazione: x.motivazione,
    p_origine: v.revisionePiano === null ? (v.origineVoce === "piano" ? "piano" : origine) : v.origineVoce,
  });
}

export async function salvaPianificazione(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  if (!(await richiediAdminAzione())) return NON_AUTORIZZATO;
  const url = String(form.get("url") ?? "");
  const { voci } = await caricaPiano();
  const v = voci.find((x) => x.url === url);
  if (!v) return { ok: false, messaggio: "Voce inesistente." };
  const rev = String(form.get("revisione") ?? "");
  if ((rev === "" ? null : Number(rev)) !== v.revisionePiano) return { ok: false, messaggio: "La voce è stata modificata nel frattempo: ricarica la pagina." };
  const priorita = String(form.get("priorita") ?? v.priorita);
  const data = String(form.get("data") ?? "").trim();
  const intento = String(form.get("intento") ?? "").trim();
  if (!PRIORITA.includes(priorita as (typeof PRIORITA)[number])) return { ok: false, messaggio: "Priorità non valida." };
  if (data && !DATA.test(data)) return { ok: false, messaggio: "Data non valida." };
  if (intento && !INTENTI.includes(intento as (typeof INTENTI)[number])) return { ok: false, messaggio: "Intento non valido." };
  const { error } = await salvaVoce(v, {
    priorita,
    dataPrevista: data || null,
    tipo: String(form.get("tipo") ?? v.tipo).trim().slice(0, 40) || v.tipo,
    cluster: String(form.get("cluster") ?? v.cluster).trim().slice(0, 80) || v.cluster,
    intento: intento || null,
    keywordPrincipale: String(form.get("keyword") ?? v.keywordPrincipale).trim().slice(0, 200),
    keywordSecondarie: elenco(form.get("keyword_secondarie")),
    dipendenze: elenco(form.get("dipendenze")),
    note: String(form.get("note") ?? "").trim().slice(0, 2000) || null,
    motivazione: String(form.get("motivazione") ?? "").trim().slice(0, 2000) || null,
  });
  if (error) return { ok: false, messaggio: erroreDb(error)! };
  revalidatePath("/seo-geo/piano");
  revalidatePath("/seo-geo/contenuti");
  return { ok: true, messaggio: `Pianificazione salvata: ${url}.` };
}

/** Nuova voce del piano decisa dalla console (o portata da Competitor/GEO/motore dopo l'approvazione dell'amministratore). */
export async function aggiungiVocePiano(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  if (!(await richiediAdminAzione())) return NON_AUTORIZZATO;
  const url = String(form.get("url") ?? "").trim();
  if (!URL_PIANO.test(url) || url.length > 200) return { ok: false, messaggio: "URL non valido (minuscole, cifre e trattini, inizia con «/»)." };
  const { voci } = await caricaPiano();
  if (voci.some((v) => v.url === url)) return { ok: false, messaggio: "URL già presente nel piano: modifica quella voce invece di duplicarla." };
  const priorita = String(form.get("priorita") ?? "P2");
  const data = String(form.get("data") ?? "").trim();
  if (!PRIORITA.includes(priorita as (typeof PRIORITA)[number])) return { ok: false, messaggio: "Priorità non valida." };
  if (data && !DATA.test(data)) return { ok: false, messaggio: "Data non valida." };
  const tipo = String(form.get("tipo") ?? "").trim().slice(0, 40) || (tipoCmsDaUrl(url) ?? "pagina");
  const { error } = await (await createClient()).rpc("seo_piano_salva", {
    p_url: url,
    p_revisione: null,
    p_tipo: tipo,
    p_cluster: String(form.get("cluster") ?? "").trim().slice(0, 80) || null,
    p_intento: null,
    p_keyword: String(form.get("keyword") ?? "").trim().slice(0, 200) || null,
    p_keyword_secondarie: [],
    p_priorita: priorita,
    p_data: data || null,
    p_dipendenze: [],
    p_note: null,
    p_motivazione: String(form.get("motivazione") ?? "").trim().slice(0, 2000) || null,
    p_origine: "console",
  });
  if (error) return { ok: false, messaggio: erroreDb(error)! };
  revalidatePath("/seo-geo/piano");
  return { ok: true, messaggio: `Voce aggiunta al piano: ${url}.` };
}

/** Dati iniziali della bozza dalla voce del piano: informazioni strategiche conservate, nessun testo inventato. */
async function datiDaVoce(v: VocePiano, tipo: TipoCms): Promise<DatiVersione> {
  const kw = v.keywordPrincipale.trim();
  const h1 = kw ? kw.charAt(0).toUpperCase() + kw.slice(1) : v.url.split("/").pop()!.replace(/-/g, " ");
  const d = datiVuoti(tipo, h1);
  return {
    ...d,
    keywordPrincipale: kw,
    keywordSecondarie: v.keywordSecondarie,
    intento: (INTENTI as readonly string[]).includes(v.intento ?? "") ? (v.intento as DatiVersione["intento"]) : d.intento,
    cluster: v.cluster,
  };
}

async function unaBozza(v: VocePiano, admin: { userId: string; email: string }): Promise<EsitoVoce> {
  if (v.origine === "registro") return { url: v.url, ok: false, messaggio: "Pagina del Master Registry: si usa il trasferimento controllato, mai una seconda copia." };
  if (REGISTRO.some((s) => s.url === v.url)) return { url: v.url, ok: false, messaggio: "URL gestito dal Master Registry." };
  const db = await createClient();
  // la voce deve esistere nel database prima del collegamento
  if (v.revisionePiano === null) {
    const { error } = await salvaVoce(v, {});
    if (error) return { url: v.url, ok: false, messaggio: erroreDb(error)! };
  }
  let id = v.contenutoId;
  if (!id) {
    const tipo = v.tipoCms;
    if (!tipo) return { url: v.url, ok: false, messaggio: `Tipologia «${v.tipo}» non gestita dal CMS per questo percorso (ogni tipologia ha il proprio prefisso: /guide/, /glossario/, /articoli/, /settori/, /soluzioni/, /confronti/, /approfondimenti/, /domande-frequenti/, /casi-studio/, /magazine/).` };
    try {
      const { archivio } = await archivioCms();
      const c = await archivio.crea({ url: v.url, tipo, dati: await datiDaVoce(v, tipo), priorita: (PRIORITA as readonly string[]).includes(v.priorita) ? (v.priorita as "P1" | "P2" | "P3") : "P2", dataPrevista: v.dataPrevista, collaudo: process.env.SEO_CMS_COLLAUDO === "1" }, attoreDa(admin));
      id = c.id;
    } catch (e) {
      // URL già usato nel CMS (corsa con un'altra richiesta): si ricollega quello esistente invece di duplicare
      if (!(e instanceof ErroreCms)) return { url: v.url, ok: false, messaggio: "Creazione non riuscita." };
      const { archivio } = await archivioCms();
      const esistente = (await archivio.elenca({ testo: v.url, perPagina: 5, pagina: 1 })).righe.find((r) => r.url === v.url);
      if (!esistente) return { url: v.url, ok: false, messaggio: e.message };
      id = esistente.id;
    }
  }
  const { error } = await db.rpc("seo_piano_collega", { p_url: v.url, p_contenuto: id });
  if (error) return { url: v.url, ok: false, messaggio: erroreDb(error)! };
  return { url: v.url, ok: true, messaggio: v.contenutoId ? "Già nel CMS: voce collegata." : "Bozza creata nel CMS e collegata." };
}

export async function creaBozzeDaPiano(urls: string[]): Promise<EsitoLotto> {
  const admin = await richiediAdminAzione();
  if (!admin) return { ...NON_AUTORIZZATO, voci: [] };
  if (!Array.isArray(urls) || urls.length === 0 || urls.length > MAX_LOTTO) return { ok: false, messaggio: `Seleziona da 1 a ${MAX_LOTTO} voci.`, voci: [] };
  const { voci } = await caricaPiano();
  const esiti: EsitoVoce[] = [];
  for (const u of [...new Set(urls)]) {
    const v = voci.find((x) => x.url === u);
    esiti.push(v ? await unaBozza(v, admin) : { url: u, ok: false, messaggio: "Voce inesistente." });
  }
  revalidatePath("/seo-geo/piano");
  revalidatePath("/seo-geo/contenuti");
  const riuscite = esiti.filter((e) => e.ok).length;
  return { ok: riuscite > 0, messaggio: `${riuscite} di ${esiti.length} voci nel CMS.`, voci: esiti };
}

export async function pianificaLotto(urls: string[], modifiche: { priorita?: string; dataPrevista?: string | null }): Promise<EsitoLotto> {
  const admin = await richiediAdminAzione();
  if (!admin) return { ...NON_AUTORIZZATO, voci: [] };
  if (!Array.isArray(urls) || urls.length === 0 || urls.length > MAX_LOTTO) return { ok: false, messaggio: `Seleziona da 1 a ${MAX_LOTTO} voci.`, voci: [] };
  if (modifiche.priorita !== undefined && !PRIORITA.includes(modifiche.priorita as (typeof PRIORITA)[number])) return { ok: false, messaggio: "Priorità non valida.", voci: [] };
  if (modifiche.dataPrevista && !DATA.test(modifiche.dataPrevista)) return { ok: false, messaggio: "Data non valida.", voci: [] };
  const { voci } = await caricaPiano();
  const esiti: EsitoVoce[] = [];
  for (const u of [...new Set(urls)]) {
    const v = voci.find((x) => x.url === u);
    if (!v) {
      esiti.push({ url: u, ok: false, messaggio: "Voce inesistente." });
      continue;
    }
    const { error } = await salvaVoce(v, { ...(modifiche.priorita ? { priorita: modifiche.priorita } : {}), ...(modifiche.dataPrevista !== undefined ? { dataPrevista: modifiche.dataPrevista || null } : {}) });
    esiti.push({ url: u, ok: !error, messaggio: error ? erroreDb(error)! : "Pianificazione aggiornata." });
  }
  revalidatePath("/seo-geo/piano");
  revalidatePath("/seo-geo/contenuti");
  const riuscite = esiti.filter((e) => e.ok).length;
  return { ok: riuscite > 0, messaggio: `${riuscite} di ${esiti.length} voci aggiornate.`, voci: esiti };
}

/** Invio in verifica per lotto: solo contenuti in BOZZA, con i controlli bloccanti del workflow (come il pulsante nella scheda). */
export async function inviaInVerificaLotto(urls: string[]): Promise<EsitoLotto> {
  const admin = await richiediAdminAzione();
  if (!admin) return { ...NON_AUTORIZZATO, voci: [] };
  if (!Array.isArray(urls) || urls.length === 0 || urls.length > MAX_LOTTO) return { ok: false, messaggio: `Seleziona da 1 a ${MAX_LOTTO} voci.`, voci: [] };
  const { voci } = await caricaPiano();
  const { archivio } = await archivioCms();
  const confronti = [...confrontiDalRegistro(), ...(await archivio.confronti())];
  const esiti: EsitoVoce[] = [];
  for (const u of [...new Set(urls)]) {
    const v = voci.find((x) => x.url === u);
    if (!v?.contenutoId) {
      esiti.push({ url: u, ok: false, messaggio: "Nessun contenuto nel CMS: crea prima la bozza." });
      continue;
    }
    const x = await archivio.leggi(v.contenutoId);
    if (!x || !regola(x.contenuto.stato, "verifica")) {
      esiti.push({ url: u, ok: false, messaggio: `Stato «${x?.contenuto.stato ?? "?"}»: in verifica si invia solo una bozza.` });
      continue;
    }
    const problemi = bloccanti(controlli(x.contenuto.id, x.contenuto.tipo, x.contenuto.url, x.lavoro, confronti));
    if (problemi.length) {
      esiti.push({ url: u, ok: false, messaggio: `Controlli non superati: ${problemi.slice(0, 2).map((p) => `${p.percorso} – ${p.messaggio}`).join("; ")}` });
      continue;
    }
    try {
      await archivio.passa(x.contenuto.id, x.contenuto.revisione, "verifica", attoreDa(admin));
      esiti.push({ url: u, ok: true, messaggio: "In verifica." });
    } catch (e) {
      esiti.push({ url: u, ok: false, messaggio: e instanceof ErroreCms ? e.message : "Passaggio non riuscito." });
    }
  }
  revalidatePath("/seo-geo/piano");
  revalidatePath("/seo-geo/contenuti");
  const riuscite = esiti.filter((e) => e.ok).length;
  return { ok: riuscite > 0, messaggio: `${riuscite} di ${esiti.length} contenuti in verifica.`, voci: esiti };
}

/**
 * «ELABORA PAGINA COMPLETA» da una voce del piano (AUT-6A BIS). Una voce del piano del codice mai salvata entra prima nel database (come
 * «Crea bozza»), poi si prepara l'elaborazione con il contesto completo della voce e dell'eventuale opportunità collegata.
 */
export async function elaboraDaPiano(form: FormData): Promise<void> {
  const admin = await richiediAdminAzione();
  const url = String(form.get("voce") ?? "");
  if (admin) {
    const v = (await caricaPiano()).voci.find((x) => x.url === url);
    if (v && v.revisionePiano === null && v.origine !== "registro") await salvaVoce(v, {});
  }
  return elaboraPaginaCompleta(form);
}
