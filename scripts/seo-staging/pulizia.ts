// Pulizia VERIFICABILE dei soli dati di collaudo SEO & GEO (FASE 08 TER).
//   locale:   SEO_COLLAUDO_SUPABASE_URL=… SEO_COLLAUDO_ANON_KEY=… SEO_COLLAUDO_SERVICE_KEY=… npx tsx scripts/seo-staging/pulizia.ts
//   staging:  node …/esegui-autorizzato.mjs <AUT> <sessione> -- npx tsx scripts/seo-staging/pulizia.ts --staging
// 1. fotografia PRIMA (solo conteggi, nessun dato personale);
// 2. public.seo_pulizia_collaudo() con la service role: toglie SOLO contenuti collaudo = true (con versioni, eventi, pubblicazioni), versioni
//    del Master NON attive e fonti di utenti @collaudo.invalid, cache Google «…collaudo…». Mai la versione attiva, mai altri moduli;
// 3. rimozione dei SOLI due utenti di collaudo (indirizzi esatti, dominio riservato .invalid);
// 4. fotografia DOPO e controlli: nessun dato di collaudo rimasto, versione attiva e dati non di collaudo INVARIATI. Esce con 1 se qualcosa
//    non torna. Nessuna cancellazione generalizzata, nessun segreto stampato.
import { createClient } from "@supabase/supabase-js";
import { destinazione, UTENTI_COLLAUDO } from "./destinazione";

const opz = { auth: { persistSession: false, autoRefreshToken: false } };

async function main() {
  const d = await destinazione("pulizia.ts", { scrive: true });
  const s = createClient(d.url, d.service, opz);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- filtro PostgREST generico (eq/like/not) su tabelle diverse
  const conta = async (t: string, f?: (q: any) => any): Promise<number> => {
    let q = s.from(t).select("*", { count: "exact", head: true });
    if (f) q = f(q);
    const r = await q;
    if (r.error) throw new Error(d.pulisci(`${t}: ${r.error.message}`));
    return r.count ?? 0;
  };
  const utenti = async () => {
    const r = await s.auth.admin.listUsers({ perPage: 1000 });
    if (r.error) throw new Error(d.pulisci(r.error.message));
    const email = Object.values(UTENTI_COLLAUDO).map((u) => u.email as string);
    return r.data.users.filter((u) => email.includes(u.email ?? ""));
  };
  const foto = async () => {
    const attiva = await s.from("seo_keyword_master_versioni").select("id, conteggi, strategiche_impronta").eq("stato", "attiva").maybeSingle();
    if (attiva.error) throw new Error(d.pulisci(attiva.error.message));
    return {
      attiva: attiva.data ? { id: attiva.data.id as number, voci: (attiva.data.conteggi as { voci?: number })?.voci ?? null, impronta: String(attiva.data.strategiche_impronta).slice(0, 12) } : null,
      vociAttiva: attiva.data ? await conta("seo_keyword_voci", (q) => q.eq("versione_id", attiva.data!.id)) : 0,
      contenutiCollaudo: await conta("seo_contenuti", (q) => q.eq("collaudo", true)),
      contenutiReali: await conta("seo_contenuti", (q) => q.eq("collaudo", false)),
      versioniMasterCollaudo: await conta("seo_keyword_master_versioni", (q) => q.like("generata_da", "%@collaudo.invalid%")),
      versioniMasterAltre: await conta("seo_keyword_master_versioni", (q) => q.not("generata_da", "like", "%@collaudo.invalid%")),
      fontiCollaudo: await conta("seo_keyword_fonti", (q) => q.like("caricata_da", "%@collaudo.invalid%")),
      fontiAltre: await conta("seo_keyword_fonti", (q) => q.not("caricata_da", "like", "%@collaudo.invalid%")),
      cacheCollaudo: await conta("seo_google_cache", (q) => q.like("chiave", "%collaudo%")),
      cacheAltra: await conta("seo_google_cache", (q) => q.not("chiave", "like", "%collaudo%")),
      quoteGoogle: await conta("seo_google_quote"),
      utentiCollaudo: (await utenti()).length,
    };
  };

  const prima = await foto();
  console.log(`PRIMA ${JSON.stringify(prima)}`);
  const r = await s.rpc("seo_pulizia_collaudo");
  if (r.error) throw new Error(d.pulisci(`seo_pulizia_collaudo: ${r.error.message}`));
  console.log(`pulizia nel database: ${JSON.stringify(r.data)}`);
  for (const u of await utenti()) {
    const x = await s.auth.admin.deleteUser(u.id);
    if (x.error) throw new Error(d.pulisci(`utente di collaudo non rimosso: ${x.error.message}`));
    console.log(`utente di collaudo rimosso: ${u.email}`);
  }
  const dopo = await foto();
  console.log(`DOPO  ${JSON.stringify(dopo)}`);

  const errori: string[] = [];
  const atteso = (n: string, c: boolean) => {
    console.log(`${c ? "ok    " : "ERRORE"} ${n}`);
    if (!c) errori.push(n);
  };
  atteso("nessun contenuto di collaudo rimasto", dopo.contenutiCollaudo === 0);
  atteso("contenuti non di collaudo invariati", dopo.contenutiReali === prima.contenutiReali);
  // una versione di collaudo ATTIVA non viene mai cancellata: se restasse, è un errore da segnalare (il Master definitivo non deve averne)
  atteso("nessuna versione del Master di collaudo rimasta", dopo.versioniMasterCollaudo === 0);
  atteso("versioni del Master non di collaudo invariate", dopo.versioniMasterAltre === prima.versioniMasterAltre);
  atteso("nessuna fonte keyword di collaudo rimasta", dopo.fontiCollaudo === 0);
  atteso("fonti keyword reali invariate", dopo.fontiAltre === prima.fontiAltre);
  atteso("versione attiva del Master invariata (stesso id, stesse voci, stessa lista strategica)", JSON.stringify(dopo.attiva) === JSON.stringify(prima.attiva) && dopo.vociAttiva === prima.vociAttiva);
  atteso("nessuna cache Google di collaudo; il resto della cache invariato", dopo.cacheCollaudo === 0 && dopo.cacheAltra === prima.cacheAltra);
  atteso("utenti di collaudo rimossi", dopo.utentiCollaudo === 0);
  if (d.staging) atteso("STAGING: il Master attivo è quello autentico da 953 voci", dopo.attiva?.voci === 953 && dopo.vociAttiva === 953);
  console.log(`\nquote Google: ${dopo.quoteGoogle} righe di contatori (solo i tentativi simulati del collaudo: nessun connettore Google configurato), lasciate come registro`);
  console.log(`${errori.length ? "PULIZIA NON CONFORME" : "pulizia conforme"} · ${errori.length} errori`);
  if (errori.length) process.exit(1);
}

main().catch((e) => {
  console.error(`ERRORE: ${(e as Error).message}`);
  process.exit(1);
});
