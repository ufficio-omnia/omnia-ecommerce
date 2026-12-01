import { leggiSessioneConsole } from "@/lib/console/accesso";
import { cartellaArchivio, esportaCsv, filtriDaParametri, interroga, leggiMaster } from "@/lib/seo-console/keyword";

// Esportazione CSV del Keyword Master filtrato. Solo amministratori (controllo sul server, 401 altrimenti); celle neutralizzate contro le
// formule; nessuna cache condivisa.
export async function GET(req: Request) {
  const sessione = await leggiSessioneConsole();
  if (sessione.stato !== "admin") return new Response("Non autorizzato", { status: 401, headers: { "Cache-Control": "no-store" } });
  const cartella = cartellaArchivio(process.env);
  const master = cartella ? leggiMaster(cartella) : null;
  if (!master) return new Response("Archivio non configurato", { status: 404, headers: { "Cache-Control": "no-store" } });
  const parametri = Object.fromEntries(new URL(req.url).searchParams.entries());
  const r = interroga(master.keyword, filtriDaParametri(parametri));
  return new Response(esportaCsv(r.tutte), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="keyword-master-${new Date().toISOString().slice(0, 10)}.csv"`,
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
