// Diagnosi del codice di CONFLITTO (concorrenza ottimistica) attraverso l'API dello staging (FASE 08 TER).
// Sullo staging lo scenario CMS ha visto il salvataggio con revisione vecchia RIFIUTATO ma non riconosciuto come «conflitto» (in locale sì).
// Lo script crea UN contenuto dichiarato di collaudo (collaudo = true, tolto da pulizia.ts), poi chiama seo_cms_salva con una revisione
// sbagliata e stampa stato HTTP, tipo e corpo della risposta (senza segreti) e il codice visto dal client supabase-js.
//   node …/esegui-autorizzato.mjs <AUT> <sessione> -- npx tsx scripts/seo-staging/diagnosi-conflitto.ts --staging
import { createClient } from "@supabase/supabase-js";
import { ArchivioSupabase } from "../../src/lib/seo-console/cms/archivio-supabase";
import { datiVuoti, impronta } from "../../src/lib/seo-console/cms/tipi";
import { destinazione, sessioneCollaudo } from "./destinazione";

async function main() {
  const d = await destinazione("diagnosi-conflitto.ts", { scrive: true });
  const adm = await sessioneCollaudo(d, "admin");
  const db = createClient(d.url, d.anon, { auth: { persistSession: false, autoRefreshToken: false }, global: { headers: { Authorization: `Bearer ${adm.token}` } } });
  const url = `/guide/collaudo-diagnosi-conflitto-${Date.now().toString(36)}`;
  const dati = { ...datiVuoti("guida", "[COLLAUDO] Diagnosi conflitto"), title: "[COLLAUDO] Diagnosi del codice di conflitto", description: "Contenuto di collaudo per la diagnosi del codice di conflitto restituito dall'API dello staging." };
  const c = await new ArchivioSupabase(db).crea({ url, tipo: "guida", dati, collaudo: true }, { tipo: "amministratore", id: adm.id, email: adm.email });
  const corpo = { p_id: c.id, p_revisione: c.revisione + 99, p_dati: dati, p_impronta: impronta(dati), p_da: adm.email, p_url: null };
  const r = await fetch(`${d.url}/rest/v1/rpc/seo_cms_salva`, { method: "POST", headers: { apikey: d.anon, authorization: `Bearer ${adm.token}`, "content-type": "application/json" }, body: JSON.stringify(corpo) });
  const testo = await r.text();
  console.log(`HTTP ${r.status} · content-type ${r.headers.get("content-type")} · corpo: ${d.pulisci(testo).slice(0, 300)}`);
  const sj = await db.rpc("seo_cms_salva", corpo);
  console.log(`supabase-js: code=${sj.error?.code ?? "(nessuno)"} · message=${d.pulisci(sj.error?.message ?? "").slice(0, 160)}`);
  const ok = await db.rpc("seo_cms_salva", { ...corpo, p_revisione: c.revisione });
  console.log(`controllo: salvataggio con la revisione GIUSTA → ${ok.error ? `errore ${ok.error.code}` : "riuscito"}`);
}

main().catch((e) => {
  console.error(`ERRORE: ${String((e as Error).message ?? e).replace(/postgres(ql)?:\/\/\S+/g, "[nascosto]").replace(/sb_(secret|publishable)_\S+/g, "[chiave]")}`);
  process.exit(1);
});
