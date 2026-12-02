// Pianificazione salvata dalla console (FASE 09 M1): tabella seo_piano_voci, letta con la SESSIONE dell'amministratore (RLS). Solo server,
// solo dentro pagine e azioni che hanno già superato richiediAdmin*. Senza tabella (migrazione non applicata) il piano resta quello del
// codice, in sola lettura, e la pagina lo dice.
import { createClient } from "@/lib/supabase/server";

export type OrigineVoce = "piano" | "console" | "competitor" | "geo" | "motore" | "report";
export type RigaPianoDb = {
  url: string;
  tipo: string;
  cluster: string | null;
  intento: string | null;
  keywordPrincipale: string | null;
  keywordSecondarie: string[];
  priorita: "P1" | "P2" | "P3";
  dataPrevista: string | null;
  dipendenze: string[];
  note: string | null;
  motivazione: string | null;
  origine: OrigineVoce;
  contenutoId: string | null;
  revisione: number;
  aggiornatoIl: string | null;
};

export async function leggiPianoDb(): Promise<{ righe: RigaPianoDb[]; disponibile: boolean }> {
  try {
    const { data, error } = await (await createClient())
      .from("seo_piano_voci")
      .select("url, tipo, cluster, intento, keyword_principale, keyword_secondarie, priorita, data_prevista, dipendenze, note, motivazione, origine, contenuto_id, revisione, aggiornato_il")
      .limit(5000);
    if (error) return { righe: [], disponibile: false };
    return {
      disponibile: true,
      righe: (data ?? []).map((r) => ({
        url: r.url,
        tipo: r.tipo,
        cluster: r.cluster,
        intento: r.intento,
        keywordPrincipale: r.keyword_principale,
        keywordSecondarie: r.keyword_secondarie ?? [],
        priorita: r.priorita,
        dataPrevista: r.data_prevista,
        dipendenze: r.dipendenze ?? [],
        note: r.note,
        motivazione: r.motivazione,
        origine: r.origine,
        contenutoId: r.contenuto_id,
        revisione: r.revisione,
        aggiornatoIl: r.aggiornato_il,
      })),
    };
  } catch {
    return { righe: [], disponibile: false };
  }
}
