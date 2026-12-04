// Esegue sullo STAGING, in sola lettura (transazione «read only»), un file di verifica SQL del candidato e ne stampa le righe.
//   npx tsx scripts/seo-staging/verifica-file.ts --staging supabase/proposte/seo_geo_09_verifica_dopo.sql
import fs from "node:fs";
import { lettura } from "./sql";
import { ambienteStaging } from "./guardia";

const file = process.argv.slice(2).find((a) => a.endsWith(".sql"));
if (!ambienteStaging() || !file || !/^supabase\/proposte\/seo_geo_\w+\.sql$/.test(file)) {
  console.error("uso: verifica-file.ts --staging supabase/proposte/seo_geo_<nome>.sql");
  process.exit(2);
}
lettura(fs.readFileSync(file, "utf8")).then((r) => console.log(r.trim())).catch((e) => {
  console.error(String((e as Error).message));
  process.exit(1);
});
