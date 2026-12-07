import { richiediAdminPagina } from "@/lib/console/accesso";
import { csvPagine, MAX_RIGHE } from "@/lib/seo-console/concorrenti/esporta-csv";
import { cercaPagineConcorrente, type FiltroPagine, type PaginaConcorrenteDb } from "@/lib/seo-console/intelligence-db";

// AUT-1 BIS — esportazione CSV delle pagine di un concorrente con gli STESSI filtri della console. Solo amministratori
// (richiediAdminPagina come prima operazione); letture a pagine dal database (al massimo 20.000 righe); celle neutralizzate contro le
// formule (= + - @ tab ritorno); nessuna cache condivisa; mai indicizzabile. Nessuna richiesta ai siti dei concorrenti.
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  await richiediAdminPagina();
  const { id } = await params;
  if (!/^[a-z0-9-]{2,60}$/.test(id)) return new Response("Concorrente non valido", { status: 400, headers: { "Cache-Control": "no-store" } });
  const sp = new URL(req.url).searchParams;
  const stato = sp.get("stato");
  const famiglia = sp.get("famiglia");
  const filtro: FiltroPagine = {
    q: (sp.get("q") ?? "").trim().slice(0, 120) || undefined,
    famiglia: famiglia && famiglia.length <= 200 && /^[\x20-\x7e]+$/.test(famiglia) ? famiglia : undefined,
    stato: stato === "lette" || stato === "da_leggere" || stato === "rimosse" ? stato : "tutte",
    perPagina: 200,
  };
  const righe: PaginaConcorrenteDb[] = [];
  for (let pagina = 1; righe.length < MAX_RIGHE; pagina++) {
    const r = await cercaPagineConcorrente(id, { ...filtro, pagina });
    if (!r.disponibile) return new Response("Pagine non disponibili", { status: 503, headers: { "Cache-Control": "no-store" } });
    righe.push(...r.righe);
    if (r.righe.length < 200 || righe.length >= r.totale) break;
  }
  return new Response(csvPagine(righe.slice(0, MAX_RIGHE)), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="concorrente-${id}-pagine-${new Date().toISOString().slice(0, 10)}.csv"`,
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
