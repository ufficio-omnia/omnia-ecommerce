// Guardia di PRODUZIONE per il solo caricamento iniziale del Keyword Master (FASE 08 RELEASE). Separata da quella dello staging:
// nessuna credenziale dello staging può arrivare qui, e viceversa.
// - Credenziali da un file indicato ESPLICITAMENTE con --credenziali=<file> (preparato dal titolare, fuori dal repository), con
//   PRODUZIONE_SUPABASE_URL e PRODUZIONE_SERVICE_KEY. Nessun valore viene stampato.
// - Accetta SOLO il progetto di produzione; rifiuta il riferimento dello staging in qualunque variabile o valore.
// - Parte SOLO con un'autorizzazione del REGISTRO SEO dedicato (scripts/seo-produzione/registro.ts), confermata dal titolare
//   (decisione del 02/12/2026: il coordinamento TI non gestisce più la SEO).
// - Prima di scrivere controlla che la 0147 definitiva sia installata (seo_stato_installazione: pulizia ASSENTE).
import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import { PRODUZIONE_REF, STAGING_REF } from "../seo-staging/guardia";
import { portaSeo } from "./registro";

export class FermoProduzione extends Error {}

export type CredenzialiProduzione = { url: string; service: string; pulisci: (t: string) => string; fine: (codiceUscita: number, nota?: string) => void };

const RADICE = path.resolve(__dirname, "..", "..");

export async function caricaProduzione(script: string): Promise<CredenzialiProduzione> {
  if (!process.argv.includes("--produzione")) throw new FermoProduzione("STOP: manca --produzione");
  const file = process.argv.find((a) => a.startsWith("--credenziali="))?.slice(14);
  if (!file) throw new FermoProduzione("STOP: indicare --credenziali=<file preparato dal titolare>");
  const assoluto = path.resolve(file);
  if (assoluto.toLowerCase().startsWith(RADICE.toLowerCase())) throw new FermoProduzione("STOP: il file delle credenziali non può stare nel repository");
  if (path.basename(assoluto).toLowerCase().includes("staging") || /NON-USARE/i.test(assoluto)) throw new FermoProduzione("STOP: file delle credenziali non ammesso");
  for (const [k, v] of Object.entries(process.env)) if (v && v.includes(STAGING_REF)) throw new FermoProduzione(`STOP: la variabile ${k} contiene il riferimento dello STAGING`);
  const valori: Record<string, string> = {};
  for (const riga of fs.readFileSync(assoluto, "utf8").split(/\r?\n/)) {
    const m = riga.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/);
    if (m) valori[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
  const url = valori.PRODUZIONE_SUPABASE_URL ?? "";
  const service = valori.PRODUZIONE_SERVICE_KEY ?? "";
  if (!url || !service) throw new FermoProduzione("STOP: nel file mancano PRODUZIONE_SUPABASE_URL o PRODUZIONE_SERVICE_KEY");
  if (Object.values(valori).some((v) => v.includes(STAGING_REF))) throw new FermoProduzione("STOP: il file contiene il riferimento dello STAGING");
  if (new URL(url).hostname !== `${PRODUZIONE_REF}.supabase.co`) throw new FermoProduzione("STOP: l'indirizzo non è quello del progetto di produzione");
  const pulisci = (t: string) => String(t).split(service).join("[chiave]").replace(/sb_(secret|publishable)_\S+/g, "[chiave]");
  const fine = portaSeo(script);
  // la 0147 definitiva deve essere installata: funzione di pulizia ASSENTE, nessun contenuto di collaudo
  const s = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
  const fn = await s.rpc("seo_stato_installazione").then((r) => r, (e) => ({ data: null, error: { message: String(e) } }));
  const ferma = (m: string) => {
    fine(2, "fermato dalla guardia");
    return new FermoProduzione(pulisci(m));
  };
  if (fn.error) throw ferma(`STOP: seo_stato_installazione non disponibile (0147 definitiva assente?): ${fn.error.message}`);
  const st = fn.data as { ambiente: string | null; pulizia_collaudo_installata: boolean; contenuti_collaudo: number };
  if (st.pulizia_collaudo_installata) throw ferma("STOP: in questo database è installata la funzione di pulizia di collaudo: NON è la produzione attesa");
  if (st.ambiente !== "produzione") throw ferma("STOP: l'ambiente dichiarato (seo_ambiente) non è 'produzione'");
  if (Number(st.contenuti_collaudo) > 0) throw ferma("STOP: in produzione risultano contenuti di collaudo");
  console.log(`destinazione: PRODUZIONE ${PRODUZIONE_REF} (guardia di produzione superata, autorizzazione SEO verificata, 0147 definitiva, ambiente = produzione)`);
  return { url, service, pulisci, fine };
}
