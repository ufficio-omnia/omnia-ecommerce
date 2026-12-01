import fs from "node:fs";
import path from "node:path";
import { richiediAdminPagina } from "@/lib/console/accesso";

// Foglio di stile del sito per la SOLA anteprima della console (iframe): letto dal sorgente, servito solo agli amministratori. In questa
// build di Vercel il file è incluso nel tracciamento dell'output (next.config.ts, outputFileTracingIncludes: FASE 08 BIS).
export async function GET() {
  await richiediAdminPagina(); // come le altre route della console: senza sessione admin rimanda all'accesso
  const file = path.join(process.cwd(), "src", "app", "site-omnia-ai", "omnia-ai.css");
  if (!fs.existsSync(file)) return new Response("/* foglio di stile non disponibile */", { headers: { "Content-Type": "text/css; charset=utf-8" } });
  return new Response(fs.readFileSync(file, "utf8"), { headers: { "Content-Type": "text/css; charset=utf-8", "Cache-Control": "private, max-age=300" } });
}
