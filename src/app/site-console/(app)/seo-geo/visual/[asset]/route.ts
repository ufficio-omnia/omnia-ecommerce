import fs from "node:fs";
import path from "node:path";
import { richiediAdminPagina } from "@/lib/console/accesso";
import { createClient } from "@/lib/supabase/server";
import { cartellaCms } from "@/lib/seo-console/cms/archivio";

// Anteprima PRIVATA di un elemento visivo (anche in bozza) per la console: solo amministratori (richiediAdminPagina come prima operazione),
// lettura con la sessione dell'amministratore (RLS), nessuna cache condivisa, mai indicizzabile. Il pubblico usa /media/seo/<id>, che
// serve solo asset approvati e pubblicati.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const non = () => new Response("Non trovato", { status: 404, headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });

export async function GET(req: Request, { params }: { params: Promise<{ asset: string }> }) {
  await richiediAdminPagina();
  const { asset } = await params;
  if (!UUID.test(asset)) return non();
  const w = Number(new URL(req.url).searchParams.get("w") ?? "0");
  // AUT-2 BIS: con l'archivio LOCALE del CMS (solo sviluppo e collaudo, mai su Vercel: cartellaCms) le figure di collaudo stanno nella
  // stessa cartella (visual/<id>.json), così l'anteprima completa si collauda senza database
  const locale = cartellaCms(process.env);
  let righe: { larghezza: number; mime: string; dati: string }[];
  if (locale) {
    const file = path.join(locale, "visual", `${asset}.json`);
    const letto = fs.existsSync(file) ? (JSON.parse(fs.readFileSync(file, "utf8")) as { varianti?: { larghezza: number; mime: string; base64: string }[] }) : {};
    righe = (letto.varianti ?? []).map((v) => ({ larghezza: v.larghezza, mime: v.mime, dati: v.base64 })).sort((a, b) => a.larghezza - b.larghezza);
  } else {
    const db = await createClient();
    const { data } = await db.from("seo_visual_file").select("larghezza, mime, dati").eq("asset_id", asset).order("larghezza");
    righe = (data ?? []) as { larghezza: number; mime: string; dati: string }[];
  }
  const f = righe.find((r) => r.larghezza === w) ?? righe.find((r) => r.larghezza >= 960) ?? righe.at(-1);
  if (!f) return non();
  const corpo = Buffer.from(f.dati.startsWith("\\x") ? f.dati.slice(2) : f.dati, f.dati.startsWith("\\x") ? "hex" : "base64");
  return new Response(new Uint8Array(corpo), {
    headers: {
      "Content-Type": f.mime,
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
      "X-Content-Type-Options": "nosniff",
      ...(f.mime === "image/svg+xml" ? { "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox" } : {}),
    },
  });
}
