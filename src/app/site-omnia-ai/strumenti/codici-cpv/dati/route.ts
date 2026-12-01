import { scheda, visibile } from "@/lib/seo/registro";
import dati from "@/lib/seo/strumenti/cpv-2008-it.json";

// Dati dello strumento «Ricerca codici CPV»: file statico generato alla build (nessuna funzione a ogni richiesta, nessun database).
// Esiste solo se la pagina dello strumento è visibile: finché è in revisione risponde 404 anche in produzione. Mai indicizzato.
export const dynamic = "force-static";

export function GET() {
  const s = scheda("strumento-codici-cpv");
  if (!s || !visibile(s, process.env)) return new Response("Not found", { status: 404, headers: { "X-Robots-Tag": "noindex" } });
  return new Response(JSON.stringify(dati), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800",
      "X-Robots-Tag": "noindex",
    },
  });
}
