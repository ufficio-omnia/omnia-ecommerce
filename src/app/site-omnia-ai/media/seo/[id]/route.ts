// Figure pubbliche del Visual Design (FASE 09 TER): /media/seo/<id>?w=<larghezza>.
// - CMS pubblico spento (SEO_CMS_PUBBLICO≠1) → 404 senza interrogare il database;
// - chiave ANONIMA e una sola funzione (seo_visual_pubblico): restituisce un file solo se l'asset è APPROVATO, è referenziato nella
//   versione PUBBLICATA di un contenuto online e l'interruttore «disabilita CMS pubblico» è spento. Bozze, versioni non pubblicate,
//   asset ritirati: 404. Nessun bucket, nessuna service role;
// - SVG servito con una CSP che vieta script e risorse esterne (difesa in profondità: l'SVG è già prodotto dal codice e controllato).
import { createClient } from "@supabase/supabase-js";
import { cmsPubblicoAttivo } from "@/lib/seo/cms-pubblico";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const non = () => new Response("Non trovato", { status: 404, headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!cmsPubblicoAttivo() || !UUID.test(id)) return non();
  const w = Number(new URL(req.url).searchParams.get("w") ?? "960");
  if (!Number.isInteger(w) || w < 16 || w > 4096) return non();
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await db.rpc("seo_visual_pubblico", { p_id: id, p_larghezza: w });
  const riga = (Array.isArray(data) ? data[0] : null) as { mime: string; dati: string; impronta: string } | null;
  if (error || !riga) return non();
  // bytea da PostgREST: «\x…» esadecimale
  const corpo = Buffer.from(riga.dati.startsWith("\\x") ? riga.dati.slice(2) : riga.dati, riga.dati.startsWith("\\x") ? "hex" : "base64");
  const etag = `"${riga.impronta.slice(0, 32)}"`;
  if (req.headers.get("if-none-match") === etag) return new Response(null, { status: 304, headers: { ETag: etag } });
  return new Response(new Uint8Array(corpo), {
    headers: {
      "Content-Type": riga.mime,
      "Cache-Control": "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400",
      ETag: etag,
      "X-Content-Type-Options": "nosniff",
      ...(riga.mime === "image/svg+xml" ? { "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox" } : {}),
    },
  });
}
