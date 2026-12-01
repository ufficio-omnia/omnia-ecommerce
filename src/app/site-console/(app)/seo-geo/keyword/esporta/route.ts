import { richiediAdminPagina } from "@/lib/console/accesso";
import { esportaCsv, filtriDaParametri } from "@/lib/seo-console/keyword";
import { archivioKeyword, attivaSicura } from "@/lib/seo-console/keyword/contesto";
import type { KeywordMaster } from "@/lib/seo/keyword-intelligence/tipi";

// Esportazione CSV del Keyword Master ATTIVO filtrato. Solo amministratori (richiediAdminPagina come prima operazione); letture a pagine
// dal database (al massimo 5.000 righe); celle neutralizzate contro le formule; nessuna cache condivisa; mai pubblico.
export async function GET(req: Request) {
  await richiediAdminPagina();
  const archivio = await archivioKeyword();
  const { attiva } = await attivaSicura(archivio);
  if (!attiva) return new Response("Keyword Master non disponibile", { status: 404, headers: { "Cache-Control": "no-store" } });
  const filtri = filtriDaParametri(Object.fromEntries(new URL(req.url).searchParams.entries()));
  const righe: KeywordMaster[] = [];
  for (let pagina = 1; pagina <= 50; pagina++) {
    const r = await archivio.interroga(attiva.id, { ...filtri, pagina, perPagina: 100 });
    righe.push(...r.righe);
    if (pagina >= r.pagine) break;
  }
  return new Response(esportaCsv(righe), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="keyword-master-v${attiva.id}-${new Date().toISOString().slice(0, 10)}.csv"`,
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
