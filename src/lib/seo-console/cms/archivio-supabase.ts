// Archivio del CMS su Supabase (FASE 08 BIS). Solo server. Con la SESSIONE dell'amministratore: le tabelle sono in sola lettura (RLS
// is_admin) e ogni scrittura passa da una funzione transazionale seo_cms_* che ricontrolla l'amministratore, la revisione e le regole.
// Letture mirate e paginate; nessuna scrittura all'apertura delle pagine.
import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";
import { controllaStruttura } from "./sanitizza";
import { ErroreCms, type ArchivioCms, type FiltroElenco } from "./archivio";
import { descriviAttore, impronta, type Attore, type ContenutoCms, type DatiVersione, type EsitoArchiviazione, type Evento, type Pubblicazione, type StatoCms, type TipoCms, type Versione } from "./tipi";

type Riga = Record<string, unknown>;

const contenuto = (r: Riga): ContenutoCms => ({
  id: r.id as string,
  url: r.url as string,
  tipo: r.tipo as TipoCms,
  stato: r.stato as StatoCms,
  versioneLavoro: r.versione_lavoro as number,
  versioneApprovata: (r.versione_approvata as number | null) ?? null,
  improntaApprovata: (r.impronta_approvata as string | null) ?? null,
  versionePubblicata: (r.versione_pubblicata as number | null) ?? null,
  pubblicatoIl: (r.pubblicato_il as string | null) ?? null,
  archiviatoIl: (r.archiviato_il as string | null) ?? null,
  esitoArchiviazione: (r.esito_archiviazione as EsitoArchiviazione | null) ?? null,
  redirectA: (r.redirect_a as string | null) ?? null,
  revisione: r.revisione as number,
  priorita: r.priorita as "P1" | "P2" | "P3",
  dataPrevista: (r.data_prevista as string | null) ?? null,
  collaudo: r.collaudo as boolean,
  creatoIl: r.creato_il as string,
  aggiornatoIl: r.aggiornato_il as string,
  creatoDa: r.creato_da as string,
});

/** Errori del database → errori del CMS, senza dettagli interni (codici SQLSTATE delle funzioni seo_*). */
function errore(e: PostgrestError): ErroreCms {
  const m = e.message.replace(/^seo: /, "");
  // PT409 = HTTP 409 (arriva intatto attraverso il gateway di Supabase); 40001 = codice storico, ancora riconosciuto
  if (e.code === "PT409" || e.code === "40001") return new ErroreCms("conflitto", "Il contenuto è stato modificato da un'altra operazione: ricarica la pagina.");
  if (e.code === "42501") return new ErroreCms("non_autorizzato", m.startsWith("serve") ? "Serve un amministratore (persona)." : "Non autorizzato.");
  if (e.code === "P0002") return new ErroreCms("inesistente", m);
  if (e.code === "P0001" || e.code === "23505" || e.code === "23514") return new ErroreCms("regola", e.code === "23505" ? "URL già usato da un altro contenuto del CMS." : e.code === "23514" ? "Valore non ammesso (URL o campo fuori formato)." : m);
  return new ErroreCms("archivio", "Archivio del CMS non disponibile: riprova più tardi.");
}

export class ArchivioSupabase implements ArchivioCms {
  constructor(private readonly db: SupabaseClient) {}

  private async rpc<T>(nome: string, argomenti: Record<string, unknown>): Promise<T> {
    const { data, error } = await this.db.rpc(nome, argomenti);
    if (error) throw errore(error);
    return data as T;
  }

  async elenca(f: FiltroElenco = {}) {
    const per = Math.min(Math.max(f.perPagina ?? 50, 1), 200);
    const pagina = Math.max(f.pagina ?? 1, 1);
    let q = this.db.from("seo_contenuti").select("*", { count: "exact" }).order("aggiornato_il", { ascending: false }).range((pagina - 1) * per, pagina * per - 1);
    if (f.stato) q = q.eq("stato", f.stato);
    if (f.tipo) q = q.eq("tipo", f.tipo);
    if (f.testo?.trim()) q = q.ilike("url", `%${f.testo.trim().replace(/[%_,()]/g, "")}%`);
    const { data, error, count } = await q;
    if (error) throw errore(error);
    const righe = (data ?? []).map(contenuto);
    // titolo e keyword della versione di lavoro: UNA query per le righe della pagina
    const titoli = new Map<string, { titolo: string; keyword: string }>();
    if (righe.length) {
      const { data: v, error: e2 } = await this.db
        .from("seo_contenuti_versioni")
        .select("contenuto_id, numero, h1:dati->>h1, kw:dati->>keywordPrincipale")
        .in("contenuto_id", righe.map((r) => r.id));
      if (e2) throw errore(e2);
      for (const r of righe) {
        const x = (v ?? []).find((y) => y.contenuto_id === r.id && y.numero === r.versioneLavoro);
        titoli.set(r.id, { titolo: (x?.h1 as string) ?? r.url, keyword: (x?.kw as string) ?? "" });
      }
    }
    return { righe: righe.map((r) => ({ ...r, ...titoli.get(r.id)! })), totale: count ?? righe.length };
  }

  async confronti() {
    const { data, error } = await this.db.from("seo_contenuti").select("id, url, versione_lavoro").neq("stato", "archiviato").limit(5000);
    if (error) throw errore(error);
    if (!data?.length) return [];
    const out: { id: string; url: string; title: string; h1: string; kw: string }[] = [];
    for (let i = 0; i < data.length; i += 200) {
      const blocco = data.slice(i, i + 200);
      const { data: v, error: e2 } = await this.db
        .from("seo_contenuti_versioni")
        .select("contenuto_id, numero, title:dati->>title, h1:dati->>h1, kw:dati->>keywordPrincipale")
        .in("contenuto_id", blocco.map((r) => r.id));
      if (e2) throw errore(e2);
      for (const r of blocco) {
        const x = (v ?? []).find((y) => y.contenuto_id === r.id && y.numero === r.versione_lavoro);
        out.push({ id: r.id, url: r.url, title: (x?.title as string) ?? "", h1: (x?.h1 as string) ?? "", kw: (x?.kw as string) ?? "" });
      }
    }
    return out;
  }

  async leggi(id: string) {
    if (!/^[0-9a-f-]{36}$/.test(id)) return null;
    const { data, error } = await this.db.from("seo_contenuti").select("*").eq("id", id).maybeSingle();
    if (error) throw errore(error);
    if (!data) return null;
    const c = contenuto(data);
    const numeri = [...new Set([c.versioneLavoro, c.versionePubblicata].filter((n): n is number => n !== null))];
    const { data: v, error: e2 } = await this.db.from("seo_contenuti_versioni").select("numero, dati").eq("contenuto_id", id).in("numero", numeri);
    if (e2) throw errore(e2);
    const dati = (n: number | null) => ((v ?? []).find((x) => x.numero === n)?.dati as DatiVersione | undefined) ?? null;
    return { contenuto: c, lavoro: dati(c.versioneLavoro)!, pubblicata: dati(c.versionePubblicata) };
  }

  private forma(d: DatiVersione) {
    const p = controllaStruttura(d.contenuto);
    if (p.length) throw new ErroreCms("struttura", `Struttura non valida: ${p[0].percorso} – ${p[0].messaggio}`);
  }

  async crea(i: { url: string; tipo: TipoCms; dati: DatiVersione; priorita?: "P1" | "P2" | "P3"; dataPrevista?: string | null; collaudo?: boolean }, attore: Attore) {
    this.forma(i.dati);
    const r = await this.rpc<Riga>("seo_cms_crea", { p_url: i.url, p_tipo: i.tipo, p_dati: i.dati, p_impronta: impronta(i.dati), p_da: descriviAttore(attore), p_priorita: i.priorita ?? "P2", p_data: i.dataPrevista ?? null, p_collaudo: i.collaudo ?? false });
    return contenuto(r);
  }

  async salva(id: string, revisione: number, dati: DatiVersione, attore: Attore, nuovoUrl?: string) {
    this.forma(dati);
    return contenuto(await this.rpc<Riga>("seo_cms_salva", { p_id: id, p_revisione: revisione, p_dati: dati, p_impronta: impronta(dati), p_da: descriviAttore(attore), p_url: nuovoUrl ?? null }));
  }

  async passa(id: string, revisione: number, a: StatoCms, attore: Attore, improntaEsaminata?: string) {
    return contenuto(await this.rpc<Riga>("seo_cms_passa", { p_id: id, p_revisione: revisione, p_a: a, p_da: descriviAttore(attore), p_impronta: improntaEsaminata ?? null }));
  }

  async pubblica(id: string, revisione: number, versione: number, improntaApprovata: string, attore: Attore) {
    return Number(await this.rpc("seo_cms_pubblica", { p_id: id, p_revisione: revisione, p_versione: versione, p_impronta: improntaApprovata, p_da: descriviAttore(attore) }));
  }

  async ripubblica(id: string, revisione: number, versione: number, attore: Attore) {
    return Number(await this.rpc("seo_cms_ripubblica", { p_id: id, p_revisione: revisione, p_versione: versione, p_da: descriviAttore(attore) }));
  }

  async ripristina(id: string, revisione: number, numero: number, attore: Attore) {
    return contenuto(await this.rpc<Riga>("seo_cms_ripristina", { p_id: id, p_revisione: revisione, p_numero: numero, p_da: descriviAttore(attore) }));
  }

  async archivia(id: string, revisione: number, esito: EsitoArchiviazione, redirect: string | null, attore: Attore) {
    const r = await this.rpc<number | null>("seo_cms_archivia", { p_id: id, p_revisione: revisione, p_esito: esito, p_redirect: redirect, p_da: descriviAttore(attore) });
    return r === null ? null : Number(r);
  }

  async esitoPubblicazione(pid: number, cache: Pubblicazione["cache"] | null, verifica: Pubblicazione["verifica"] | null, dettaglio: string, attore: Attore) {
    await this.rpc("seo_cms_esito_pubblicazione", { p_pubblicazione: pid, p_cache: cache, p_verifica: verifica, p_dettaglio: dettaglio.slice(0, 500), p_da: descriviAttore(attore) });
  }

  async versioni(id: string): Promise<Versione[]> {
    const { data, error } = await this.db.from("seo_contenuti_versioni").select("numero, creata_il, creata_da, motivo, impronta, derivata_da, dati").eq("contenuto_id", id).order("numero", { ascending: false }).limit(200);
    if (error) throw errore(error);
    return (data ?? []).map((r) => ({ numero: r.numero, il: r.creata_il, da: r.creata_da, motivo: r.motivo, impronta: r.impronta, derivataDa: r.derivata_da, dati: r.dati as DatiVersione }));
  }

  async versione(id: string, numero: number): Promise<Versione | null> {
    const { data, error } = await this.db.from("seo_contenuti_versioni").select("numero, creata_il, creata_da, motivo, impronta, derivata_da, dati").eq("contenuto_id", id).eq("numero", numero).maybeSingle();
    if (error) throw errore(error);
    return data ? { numero: data.numero, il: data.creata_il, da: data.creata_da, motivo: data.motivo, impronta: data.impronta, derivataDa: data.derivata_da, dati: data.dati as DatiVersione } : null;
  }

  async eventi(id: string): Promise<Evento[]> {
    const { data, error } = await this.db.from("seo_contenuti_eventi").select("il, da, azione, versione, da_stato, a_stato, nota").eq("contenuto_id", id).order("il", { ascending: false }).order("id", { ascending: false }).limit(300);
    if (error) throw errore(error);
    return (data ?? []).map((r) => ({ il: r.il, da: r.da, azione: r.azione, versione: r.versione, daStato: r.da_stato, aStato: r.a_stato, nota: r.nota }));
  }

  private pubblicazione = (r: Riga): Pubblicazione & { contenutoId: string } => ({
    id: Number(r.id),
    contenutoId: r.contenuto_id as string,
    operazione: r.operazione as Pubblicazione["operazione"],
    versione: (r.versione as number | null) ?? null,
    url: r.url as string,
    il: r.il as string,
    da: r.da as string,
    cache: r.cache as Pubblicazione["cache"],
    verifica: r.verifica as Pubblicazione["verifica"],
    dettaglio: (r.dettaglio as string | null) ?? null,
  });

  async pubblicazioni(id: string) {
    const { data, error } = await this.db.from("seo_pubblicazioni").select("*").eq("contenuto_id", id).order("il", { ascending: false }).limit(100);
    if (error) throw errore(error);
    return (data ?? []).map(this.pubblicazione);
  }

  async pubblicazioniAperte() {
    const { data, error } = await this.db.from("seo_pubblicazioni").select("*").or("cache.neq.invalidata,verifica.neq.ok").order("il", { ascending: false }).limit(50);
    if (error) throw errore(error);
    return (data ?? []).map(this.pubblicazione);
  }
}
