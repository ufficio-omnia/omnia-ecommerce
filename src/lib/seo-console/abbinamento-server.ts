// AUT-5 QUATER — lettura delle opportunità già registrate per la fusione delle proposte equivalenti (solo lettura).
import type { createClient } from "@/lib/supabase/server";
import type { Registrata } from "./abbinamento";

type Db = Awaited<ReturnType<typeof createClient>>;
type Riga = { chiave: string; origine: string; tipo: Registrata["tipo"]; titolo: string; url_proposto: string | null; keyword: string | null; evidenze: Registrata["evidenze"]; priorita: Registrata["priorita"]; stato: string; livello: Registrata["livello"]; motivazione: string | null; impronta: string | null };

/** Opportunità registrate (tutte le origini e tutti gli stati): servono a riconoscere le equivalenti, non vengono modificate qui. */
export async function leggiRegistrate(db: Db): Promise<Registrata[]> {
  const { data, error } = await db.from("seo_opportunita").select("chiave, origine, tipo, titolo, url_proposto, keyword, evidenze, priorita, stato, livello, motivazione, impronta").limit(5000);
  if (error) throw new Error(`lettura delle opportunità registrate: ${error.message}`);
  return ((data ?? []) as Riga[]).map((r) => ({ chiave: r.chiave, origine: r.origine as Registrata["origine"], tipo: r.tipo, titolo: r.titolo, urlProposto: r.url_proposto, keyword: r.keyword, evidenze: r.evidenze ?? [], priorita: r.priorita, stato: r.stato, livello: r.livello, motivazione: r.motivazione ?? undefined, impronta: r.impronta ?? undefined }));
}
