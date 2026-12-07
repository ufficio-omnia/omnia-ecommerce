// Cache, prenotazioni e contatori Google su Supabase (tabelle seo_google_cache e seo_google_quote, funzioni seo_google_prenota e
// seo_google_consuma della proposta seo_geo_01_operativa.sql). Solo server. Si usa con la SESSIONE dell'amministratore (RLS is_admin):
// nessuna service role. Letture mirate per chiave (select); scritture SOLO tramite funzioni (seo_google_scrivi, seo_google_rilascia),
// e solo quando si chiama davvero Google.
import type { SupabaseClient } from "@supabase/supabase-js";
import { giornoRoma, TETTI_GIORNALIERI, type Api, type ArchivioGoogle, type StatoVoceCache, type VoceCache } from "./chiamate";

export class ArchivioGoogleSupabase implements ArchivioGoogle {
  constructor(private readonly db: SupabaseClient) {}

  async leggi(chiave: string): Promise<VoceCache | null> {
    const { data, error } = await this.db.from("seo_google_cache").select("dati, acquisito_il, scade_il").eq("chiave", chiave).maybeSingle();
    if (error) throw new Error("seo_google_cache: lettura non riuscita");
    if (!data || data.acquisito_il === null) return null;
    return { dati: data.dati, acquisitoIl: data.acquisito_il, scadeIl: data.scade_il };
  }

  async leggiMolti(chiavi: string[]): Promise<Map<string, VoceCache>> {
    const out = new Map<string, VoceCache>();
    for (let i = 0; i < chiavi.length; i += 200) {
      const { data, error } = await this.db.from("seo_google_cache").select("chiave, dati, acquisito_il, scade_il").in("chiave", chiavi.slice(i, i + 200)).not("acquisito_il", "is", null);
      if (error) throw new Error("seo_google_cache: lettura non riuscita");
      for (const r of data ?? []) out.set(r.chiave, { dati: r.dati, acquisitoIl: r.acquisito_il, scadeIl: r.scade_il });
    }
    return out;
  }

  async statiMolti(chiavi: string[]): Promise<Map<string, StatoVoceCache>> {
    const out = new Map<string, StatoVoceCache>();
    for (let i = 0; i < chiavi.length; i += 200) {
      const { data, error } = await this.db.from("seo_google_cache").select("chiave, dati, acquisito_il, scade_il, ultimo_errore, ultimo_errore_il").in("chiave", chiavi.slice(i, i + 200));
      if (error) throw new Error("seo_google_cache: lettura non riuscita");
      for (const r of data ?? []) {
        if (r.acquisito_il === null && !r.ultimo_errore) continue; // solo una prenotazione, nessun esito
        out.set(r.chiave, { ...(r.acquisito_il === null ? {} : { dati: r.dati, acquisitoIl: r.acquisito_il, scadeIl: r.scade_il }), errore: r.ultimo_errore, erroreIl: r.ultimo_errore_il });
      }
    }
    return out;
  }

  async scrivi(chiave: string, api: Api, dati: unknown, acquisitoIl: Date, scadeIl: Date): Promise<void> {
    const { error } = await this.db.rpc("seo_google_scrivi", { p_chiave: chiave, p_api: api, p_dati: dati, p_acquisito: acquisitoIl.toISOString(), p_scade: scadeIl.toISOString() });
    if (error) throw new Error("seo_google_scrivi non riuscita");
  }

  async prenota(chiave: string, api: Api, secondi: number): Promise<boolean> {
    const { data, error } = await this.db.rpc("seo_google_prenota", { p_chiave: chiave, p_api: api, p_secondi: secondi });
    if (error) throw new Error("seo_google_prenota non riuscita");
    return data === true;
  }

  async rilascia(chiave: string, errore?: string): Promise<void> {
    await this.db.rpc("seo_google_rilascia", { p_chiave: chiave, p_errore: errore ?? null });
  }

  async consuma(api: Api, tetto: number): Promise<boolean> {
    const { data, error } = await this.db.rpc("seo_google_consuma", { p_api: api, p_tetto: tetto });
    if (error) throw new Error("seo_google_consuma non riuscita");
    return data === true;
  }

  async tentativiOggi(): Promise<Record<Api, number>> {
    const out = Object.fromEntries((Object.keys(TETTI_GIORNALIERI) as Api[]).map((a) => [a, 0])) as Record<Api, number>;
    const { data, error } = await this.db.from("seo_google_quote").select("api, tentativi").eq("giorno", giornoRoma(Date.now()));
    if (error) throw new Error("seo_google_quote: lettura non riuscita");
    for (const r of data ?? []) out[r.api as Api] = r.tentativi;
    return out;
  }
}
