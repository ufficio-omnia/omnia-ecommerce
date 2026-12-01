// Archivio della Keyword Intelligence su Supabase (FASE 08 BIS). Solo server, con la SESSIONE dell'amministratore (tabelle in sola
// lettura con RLS is_admin; scritture SOLO tramite le funzioni seo_keyword_*). Filtri, ordinamento e paginazione NEL DATABASE: alla
// pagina arrivano 25–100 righe, mai il Master intero. L'unica lettura completa (≈ 1.000 voci) è quella del confronto in rigenerazione.
import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";
import type { FonteKeyword, KeywordMaster } from "@/lib/seo/keyword-intelligence/tipi";
import type { FiltriKeyword } from "../keyword";
import { ErroreKeyword, type ArchivioKeyword, type FonteArchivio, type VersioneMaster } from "./archivio";
import { testoRicerca, volumeOrdinabile, type Confronto, type Rigenerazione } from "./rigenerazione";

const errore = (e: PostgrestError) => new ErroreKeyword(e.code === "23505" ? "File già importato: nessuna duplicazione." : e.code === "P0001" ? e.message.replace(/^seo: /, "") : e.code === "42501" ? "Non autorizzato." : "Archivio delle keyword non disponibile: riprova più tardi.");

type RigaVersione = { id: number; generata_il: string; generata_da: string; fonti: string[]; strategiche_impronta: string; versione_motore: string; conteggi: VersioneMaster["conteggi"]; confronto: Confronto | null; stato: VersioneMaster["stato"]; attivata_il: string | null; attivata_da: string | null };
const versione = (r: RigaVersione): VersioneMaster => ({ id: String(r.id), generataIl: r.generata_il, generataDa: r.generata_da, fonti: r.fonti, improntaStrategiche: r.strategiche_impronta, versioneMotore: r.versione_motore, conteggi: r.conteggi, confronto: r.confronto, stato: r.stato, attivataIl: r.attivata_il, attivataDa: r.attivata_da });
const COLONNE_VERSIONE = "id, generata_il, generata_da, fonti, strategiche_impronta, versione_motore, conteggi, confronto, stato, attivata_il, attivata_da";

/** bytea da PostgREST: «\x…» esadecimale. */
const daBytea = (v: string) => Buffer.from(v.startsWith("\\x") ? v.slice(2) : v, "hex");
const aBytea = (b: Buffer) => `\\x${b.toString("hex")}`;

export class ArchivioKeywordSupabase implements ArchivioKeyword {
  readonly origine = "Supabase" as const;
  constructor(private readonly db: SupabaseClient) {}

  async fonti(): Promise<FonteArchivio[]> {
    const { data, error } = await this.db.from("seo_keyword_fonti").select("id, stato, caricata_da, caricata_il, deciso_da, deciso_il, meta").order("id").limit(1000);
    if (error) throw errore(error);
    return (data ?? []).map((r) => ({ ...(r.meta as FonteKeyword), fileArchivio: `database:${r.id}`, stato: r.stato, caricataDa: r.caricata_da, caricataIl: r.caricata_il, decisoDa: r.deciso_da, decisoIl: r.deciso_il }));
  }

  async contenuto(id: string) {
    const { data, error } = await this.db.from("seo_keyword_fonti").select("contenuto").eq("id", id).maybeSingle();
    if (error) throw errore(error);
    return data ? daBytea(data.contenuto as string) : null;
  }

  async carica(f: FonteKeyword, contenuto: Buffer, da: string) {
    const { error } = await this.db.rpc("seo_keyword_carica_fonte", { p_fonte: f, p_contenuto: aBytea(contenuto), p_da: da });
    if (error) throw errore(error);
  }

  async decidi(id: string, decisione: "approvata" | "scartata", da: string) {
    const { error } = await this.db.rpc("seo_keyword_decidi_fonte", { p_id: id, p_decisione: decisione, p_da: da });
    if (error) throw errore(error);
  }

  async versioni() {
    const { data, error } = await this.db.from("seo_keyword_master_versioni").select(COLONNE_VERSIONE).order("id", { ascending: false }).limit(50);
    if (error) throw errore(error);
    return ((data ?? []) as RigaVersione[]).map(versione);
  }

  async attiva() {
    const { data, error } = await this.db.from("seo_keyword_master_versioni").select(COLONNE_VERSIONE).eq("stato", "attiva").maybeSingle();
    if (error) throw errore(error);
    return data ? versione(data as RigaVersione) : null;
  }

  async master(v: string) {
    const out: KeywordMaster[] = [];
    for (let da = 0; ; da += 1000) {
      const { data, error } = await this.db.from("seo_keyword_voci").select("dati").eq("versione_id", Number(v)).order("id").range(da, da + 999);
      if (error) throw errore(error);
      out.push(...(data ?? []).map((r) => r.dati as KeywordMaster));
      if (!data || data.length < 1000) break;
    }
    return out;
  }

  async creaVersione(r: Rigenerazione, confronto: Confronto, fonti: string[], da: string) {
    const voci = r.master.map((k) => ({ id: k.id, keyword: k.keyword, priorita: k.priorita, cluster: k.cluster, intento: k.intento, pagina: k.paginaAssociata, punteggio: k.punteggio ?? -1, volume: volumeOrdinabile(k.volumeMedioMensile), strategica: k.dallaListaStrategica, variazione: k.variazioneAnnuale, validazione: k.statoValidazione, ricerca: testoRicerca(k), dati: k }));
    const { data, error } = await this.db.rpc("seo_keyword_crea_versione", { p_fonti: fonti, p_strategiche: r.improntaStrategiche, p_motore: r.versioneMotore, p_conteggi: r.conteggi, p_confronto: confronto, p_voci: voci, p_da: da });
    if (error) throw errore(error);
    return String(data);
  }

  async attivaVersione(id: string, da: string) {
    const { error } = await this.db.rpc("seo_keyword_attiva", { p_versione: Number(id), p_da: da });
    if (error) throw errore(error);
  }

  async scartaVersione(id: string, da: string) {
    const { error } = await this.db.rpc("seo_keyword_scarta_versione", { p_versione: Number(id), p_da: da });
    if (error) throw errore(error);
  }

  async interroga(v: string, f: FiltriKeyword) {
    const per = f.perPagina ?? 50;
    const conta = async () => {
      let q = this.db.from("seo_keyword_voci").select("id", { count: "exact", head: true }).eq("versione_id", Number(v));
      q = this.filtri(q, f);
      const { count, error } = await q;
      if (error) throw errore(error);
      return count ?? 0;
    };
    const totale = await conta();
    const pagine = Math.max(1, Math.ceil(totale / per));
    const pagina = Math.min(f.pagina ?? 1, pagine);
    const colonna = f.ordina === "volume" ? "volume" : f.ordina === "keyword" ? "keyword" : f.ordina === "variazione" ? "variazione" : "punteggio";
    let q = this.db.from("seo_keyword_voci").select("dati").eq("versione_id", Number(v));
    q = this.filtri(q, f);
    const { data, error } = await q
      .order(colonna, { ascending: f.verso === "asc", nullsFirst: false })
      .order("keyword", { ascending: true })
      .range((pagina - 1) * per, pagina * per - 1);
    if (error) throw errore(error);
    return { totale, pagine, pagina, righe: (data ?? []).map((r) => r.dati as KeywordMaster) };
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- il costruttore di PostgREST cambia tipo a ogni filtro
  private filtri(q: any, f: FiltriKeyword) {
    const testo = f.q?.toLowerCase().trim().replace(/[%_,()]/g, "");
    if (testo) q = q.ilike("ricerca", `%${testo}%`);
    if (f.priorita) q = q.eq("priorita", f.priorita);
    if (f.cluster) q = q.eq("cluster", f.cluster);
    if (f.intento) q = q.eq("intento", f.intento);
    if (f.validazione) q = q.eq("validazione", f.validazione);
    if (f.stato === "con_pagina") q = q.not("pagina", "is", null);
    if (f.stato === "senza_pagina") q = q.is("pagina", null);
    return q;
  }
}
