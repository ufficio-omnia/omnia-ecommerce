import fs from "node:fs";
import path from "node:path";
import { leggiSessioneConsole } from "@/lib/console/accesso";

// Foglio di stile del sito per la SOLA anteprima della console (iframe): letto dal sorgente, servito solo agli amministratori. In questa
// fase l'anteprima è locale; per Vercel servirebbe includere il file nel tracciamento dell'output (documentato in 40).
export async function GET() {
  const sessione = await leggiSessioneConsole();
  if (sessione.stato !== "admin") return new Response("Non autorizzato", { status: 401 });
  const file = path.join(process.cwd(), "src", "app", "site-omnia-ai", "omnia-ai.css");
  if (!fs.existsSync(file)) return new Response("/* foglio di stile non disponibile */", { headers: { "Content-Type": "text/css; charset=utf-8" } });
  return new Response(fs.readFileSync(file, "utf8"), { headers: { "Content-Type": "text/css; charset=utf-8", "Cache-Control": "private, max-age=300" } });
}
