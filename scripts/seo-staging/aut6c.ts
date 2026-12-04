// Strumento del collaudo AUT-6C sullo STAGING (SEO & GEO FASE 09). Tre comandi:
//
//   npx tsx scripts/seo-staging/aut6c.ts fotografia --staging            → SOLA LETTURA: fotografia iniziale (o finale con --finale)
//   npx tsx scripts/seo-staging/aut6c.ts elenco --staging                → SOLA LETTURA: righe nate dopo la fotografia iniziale, con i
//                                                                           controlli di appartenenza al collaudo (attori @collaudo.invalid)
//   npx tsx scripts/seo-staging/aut6c.ts pulizia --staging --autorizzazione=<codice SEO confermato dal titolare>
//                                                                        → toglie SOLO le righe dell'elenco (ordine sicuro per le chiavi
//                                                                           esterne), poi seo_pulizia_collaudo() e i 2 utenti di collaudo
//
// Garanzie:
// - destinazione SOLO dallo staging verificato dalla guardia (mai la produzione), credenziali mai stampate;
// - le letture passano da psql in una transazione «read only» (scripts/seo-staging/sql.ts);
// - la pulizia parte solo con un'autorizzazione del REGISTRO SEO dedicato (scripts/seo-produzione/registro.ts: proposta → conferma del
//   titolare in chat → uso), con il comando identico a quello proposto;
// - la pulizia si FERMA prima di cancellare se: una riga nuova ha un attore che non è di collaudo; i 6 concorrenti iniziali, il Keyword
//   Master, le 953 voci o le 7 fonti sono cambiati; compaiono righe nuove in tabelle non previste;
// - non tocca mai i 6 concorrenti iniziali, il Master, le voci, le fonti, i dati di altri moduli.
import fs from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { lettura } from "./sql";
import { caricaStagingSeo, senzaSegreti, ambienteStaging, PRODUZIONE_REF } from "./guardia";
import { portaSeo } from "../seo-produzione/registro";

const CARTELLA = "C:/Users/Dell/Desktop/OMNIA-PROGETTO1/SEO_GEO_GROWTH_ENGINE/autorizzazioni";
// AUT-6C BIS: «--fase=AUT-6C-BIS» tiene separati i file di ogni collaudo (predefinito AUT-6C, come nel rapporto 62)
const FASE = process.argv.find((a) => a.startsWith("--fase="))?.slice(7) ?? "AUT-6C";
if (!/^AUT-6C(-BIS)?$/.test(FASE)) throw new Error("--fase ammesse: AUT-6C, AUT-6C-BIS");
const FILE_INIZIALE = `${CARTELLA}/${FASE}-fotografia-iniziale.json`;
const FILE_FINALE = `${CARTELLA}/${FASE}-fotografia-finale.json`;
const FILE_ELENCO = `${CARTELLA}/${FASE}-elenco-pulizia.json`;
const EMAIL_COLLAUDO = ["admin-seo@collaudo.invalid", "cliente-seo@collaudo.invalid"];

// Tabelle della 0149 e della 0147 con la chiave usata per riconoscere le righe nuove e le colonne «attore» da controllare.
// Le tabelle figlie con cascata (eventi, fatti, file, risultati, righe, pagine) seguono il genitore e si contano per controllo.
const TABELLE: { t: string; chiave: string; attori: string[] }[] = [
  { t: "seo_query_marchio", chiave: "id", attori: ["creato_da", "aggiornato_da"] },
  { t: "seo_piano_voci", chiave: "url", attori: ["creato_da", "aggiornato_da"] },
  { t: "seo_trasferimenti", chiave: "url", attori: [] },
  { t: "seo_concorrenti", chiave: "id", attori: ["creato_da", "aggiornato_da"] },
  { t: "seo_concorrenti_analisi", chiave: "id", attori: ["importato_da"] },
  { t: "seo_concorrenti_rilevazioni", chiave: "id", attori: ["avviata_da"] },
  { t: "seo_concorrenti_candidati", chiave: "dominio", attori: [] },
  { t: "seo_concorrenti_esplorazioni", chiave: "id", attori: ["avviata_da"] },
  { t: "seo_concorrenti_pagine", chiave: "concorrente_id || ' ' || url", attori: [] },
  { t: "seo_configurazione", chiave: "chiave", attori: ["aggiornato_da"] },
  { t: "seo_rank_keyword", chiave: "id", attori: ["creato_da", "aggiornato_da"] },
  { t: "seo_rank_rilevazioni", chiave: "id", attori: ["avviata_da"] },
  { t: "seo_autorevolezza", chiave: "id", attori: ["creato_da", "aggiornato_da"] },
  { t: "seo_geo_domande", chiave: "id", attori: ["creato_da"] },
  { t: "seo_geo_osservazioni", chiave: "id", attori: [] },
  { t: "seo_gsc_ai_importazioni", chiave: "id", attori: [] },
  { t: "seo_job_agenti", chiave: "id", attori: ["creato_da"] },
  { t: "seo_opportunita", chiave: "id", attori: ["decisa_da"] },
  { t: "seo_opportunita_eventi", chiave: "id", attori: ["da"] },
  { t: "seo_keyword_scoperte", chiave: "id", attori: ["decisa_da"] },
  { t: "seo_crescita_rilevazioni", chiave: "id", attori: [] },
  { t: "seo_ricerche", chiave: "id", attori: ["creata_da"] },
  { t: "seo_ricerca_fatti", chiave: "id", attori: ["rivisto_da"] },
  { t: "seo_visual_asset", chiave: "id", attori: ["creato_da"] },
  { t: "seo_visual_file", chiave: "asset_id::text || ' ' || larghezza || ' ' || mime", attori: [] },
  { t: "seo_elaborazioni", chiave: "id", attori: ["autorizzata_da", "creato_da"] },
  { t: "seo_elaborazioni_eventi", chiave: "id", attori: ["da"] },
  { t: "seo_contenuti", chiave: "id", attori: ["creato_da"] },
  { t: "seo_contenuti_versioni", chiave: "contenuto_id::text || ' ' || numero", attori: [] },
  { t: "seo_contenuti_eventi", chiave: "id", attori: [] },
  { t: "seo_pubblicazioni", chiave: "id", attori: [] },
  { t: "seo_google_cache", chiave: "chiave", attori: [] },
  { t: "seo_google_quote", chiave: "giorno::text || ' ' || api", attori: [] },
  { t: "seo_impostazioni", chiave: "chiave", attori: [] },
  { t: "seo_rank_risultati", chiave: "rilevazione_id::text || ' ' || tipo || ' ' || posizione", attori: [] },
  { t: "seo_gsc_ai_righe", chiave: "importazione_id::text || ' ' || dimensione || ' ' || chiave", attori: [] },
];
// Dati AUTENTICI da non toccare mai: si confrontano con impronte, non elenchi
const AUTENTICI = `
select 'master_versioni', count(*)::text || ':' || md5(string_agg(id::text || stato || coalesce(conteggi::text, ''), ',' order by id)) from public.seo_keyword_master_versioni
union all select 'keyword_voci', count(*)::text || ':' || md5(string_agg(versione_id::text || '/' || id::text, ',' order by versione_id, id)) from public.seo_keyword_voci
union all select 'keyword_fonti', count(*)::text || ':' || md5(string_agg(id, ',' order by id)) from public.seo_keyword_fonti
union all select 'concorrenti_iniziali', count(*)::text || ':' || md5(string_agg(id || nome || array_to_string(domini, ' ') || url_principale || priorita || stato || origine || revisione::text || coalesce(aggiornato_il::text, ''), ',' order by id)) from public.seo_concorrenti where origine = 'iniziale'
union all select 'oggetti_public_non_seo', count(*)::text || ':' || md5(string_agg(relname::text || ':' || relkind::text, ',' order by relname)) from pg_class where relnamespace = 'public'::regnamespace and relname not like 'seo\\_%'
union all select 'utenti_collaudo', count(*)::text from auth.users where email like '%@collaudo.invalid'
union all select 'ambiente', coalesce((select valore from public.seo_impostazioni where chiave = 'ambiente'), '?')
`;

type Fotografia = { il: string; righe: Record<string, string[]>; autentici: Record<string, string> };

async function fotografa(): Promise<Fotografia> {
  const sql = TABELLE.map((x) => `select '${x.t}', coalesce(string_agg((${x.chiave})::text, '¦' order by (${x.chiave})::text), '') from public.${x.t};`).join("\n");
  const out = await lettura(`${sql}\n${AUTENTICI};`);
  const righe: Record<string, string[]> = {};
  const autentici: Record<string, string> = {};
  for (const l of out.split("\n").filter(Boolean)) {
    const i = l.indexOf("|");
    const k = l.slice(0, i);
    const v = l.slice(i + 1);
    if (TABELLE.some((x) => x.t === k)) righe[k] = v ? v.split("¦") : [];
    else autentici[k] = v;
  }
  return { il: new Date().toISOString(), righe, autentici };
}

const sintesi = (f: Fotografia) => Object.fromEntries(Object.entries(f.righe).map(([k, v]) => [k, v.length]));

/** Righe nuove rispetto alla fotografia iniziale, con i controlli di appartenenza al collaudo. */
async function elenco() {
  const iniziale = JSON.parse(fs.readFileSync(FILE_INIZIALE, "utf8")) as Fotografia;
  const ora = await fotografa();
  const nuove: Record<string, string[]> = {};
  const sparite: Record<string, string[]> = {};
  for (const x of TABELLE) {
    const prima = new Set(iniziale.righe[x.t] ?? []);
    const adesso = new Set(ora.righe[x.t] ?? []);
    const n = [...adesso].filter((k) => !prima.has(k));
    const s = [...prima].filter((k) => !adesso.has(k));
    if (n.length) nuove[x.t] = n;
    if (s.length) sparite[x.t] = s;
  }
  // attori delle righe nuove: ammessi solo gli utenti di collaudo, il motore deterministico/di sistema o nessuno (colonna vuota)
  const estranei: string[] = [];
  for (const x of TABELLE) {
    if (!nuove[x.t] || !x.attori.length) continue;
    const lista = nuove[x.t].map((k) => `'${k.replace(/'/g, "''")}'`).join(",");
    const r = await lettura(`select distinct a from public.${x.t}, lateral (values ${x.attori.map((c) => `(${c}::text)`).join(", ")}) v(a) where (${x.chiave})::text in (${lista}) and a is not null;`);
    for (const a of r.split("\n").filter(Boolean)) if (!/@collaudo\.invalid/.test(a) && !/^(sistema|motore|deterministico|growth|console)/i.test(a)) estranei.push(`${x.t}: ${a}`);
  }
  // concorrenti nuovi: solo quelli di collaudo (id che inizia con «collaudo-»)
  for (const id of nuove.seo_concorrenti ?? []) if (!id.startsWith("collaudo-")) estranei.push(`seo_concorrenti: ${id} non è un concorrente di collaudo`);
  // contenuti nuovi: devono essere TUTTI dichiarati di collaudo (collaudo = true), così li toglie seo_pulizia_collaudo()
  if (nuove.seo_contenuti?.length) {
    const lista = nuove.seo_contenuti.map((k) => `'${k}'`).join(",");
    const nonCollaudo = (await lettura(`select count(*) from public.seo_contenuti where id::text in (${lista}) and not collaudo;`)).trim();
    if (nonCollaudo !== "0") estranei.push(`seo_contenuti: ${nonCollaudo} contenuti nuovi NON marcati collaudo`);
  }
  const autenticiCambiati = Object.keys(iniziale.autentici).filter((k) => !["utenti_collaudo"].includes(k) && iniziale.autentici[k] !== ora.autentici[k]);
  return { iniziale, ora, nuove, sparite, estranei, autenticiCambiati };
}

async function main() {
  if (!ambienteStaging()) throw new Error("solo con --staging (lo staging verificato dalla guardia)");
  for (const [k, v] of Object.entries(process.env)) if (v?.includes(PRODUZIONE_REF)) throw new Error(`STOP: ${k} contiene il riferimento di PRODUZIONE`);
  const comando = process.argv[2];

  if (comando === "fotografia") {
    const f = await fotografa();
    const file = process.argv.includes("--finale") ? FILE_FINALE : FILE_INIZIALE;
    if (file === FILE_INIZIALE && fs.existsSync(FILE_INIZIALE) && !process.argv.includes("--sovrascrivi")) throw new Error("fotografia iniziale già presente: non si sovrascrive");
    fs.writeFileSync(file, JSON.stringify(f, null, 1));
    console.log(JSON.stringify({ righe: sintesi(f), autentici: f.autentici }, null, 1));
    console.log(`salvata in ${file}`);
    return;
  }

  if (comando === "elenco" || comando === "pulizia") {
    const e = await elenco();
    const conteggio = Object.fromEntries(Object.entries(e.nuove).map(([k, v]) => [k, v.length]));
    console.log(`righe NUOVE dopo la fotografia iniziale (${e.iniziale.il}): ${JSON.stringify(conteggio)}`);
    console.log(`righe SPARITE rispetto alla fotografia iniziale: ${JSON.stringify(Object.fromEntries(Object.entries(e.sparite).map(([k, v]) => [k, v.length])))}`);
    console.log(`attori non di collaudo: ${e.estranei.length ? e.estranei.join(" · ") : "nessuno"}`);
    console.log(`dati autentici cambiati: ${e.autenticiCambiati.length ? e.autenticiCambiati.join(", ") : "nessuno"} (utenti di collaudo: ${e.ora.autentici.utenti_collaudo})`);
    if (comando === "elenco") {
      fs.writeFileSync(FILE_ELENCO, JSON.stringify({ il: new Date().toISOString(), nuove: e.nuove, sparite: e.sparite, estranei: e.estranei, autenticiCambiati: e.autenticiCambiati }, null, 1));
      console.log(`elenco salvato in ${FILE_ELENCO}`);
      return;
    }

    // ===== PULIZIA (scrive): solo col registro SEO =====
    const chiudi = portaSeo("staging/aut6c.ts");
    let codice = 1;
    try {
      if (e.estranei.length || e.autenticiCambiati.length || Object.keys(e.sparite).length) throw new Error("FERMO: righe non di collaudo, dati autentici cambiati o righe sparite: nessuna cancellazione");
      const atteso = JSON.parse(fs.readFileSync(FILE_ELENCO, "utf8")) as { nuove: Record<string, string[]> };
      if (JSON.stringify(atteso.nuove) !== JSON.stringify(e.nuove)) throw new Error("FERMO: le righe di oggi non coincidono con l'elenco presentato al titolare: rifare «elenco»");
      const c = await caricaStagingSeo();
      const s = createClient(c.url, c.chiaveServizio, { auth: { persistSession: false, autoRefreshToken: false } });
      const via = async (t: string, col: string, valori: string[]) => {
        if (!valori.length) return;
        for (let i = 0; i < valori.length; i += 100) {
          const r = await s.from(t).delete({ count: "exact" }).in(col, valori.slice(i, i + 100));
          if (r.error) throw new Error(senzaSegreti(`${t}: ${r.error.message}`, c));
          console.log(`  ${t}: ${r.count} righe tolte`);
        }
      };
      const n = e.nuove;
      // ordine sicuro per le chiavi esterne «no action»; i figli con cascata seguono il genitore
      await via("seo_ricerche", "id", n.seo_ricerche ?? []);
      await via("seo_visual_asset", "id", n.seo_visual_asset ?? []);
      await via("seo_elaborazioni", "id", n.seo_elaborazioni ?? []);
      await via("seo_job_agenti", "id", n.seo_job_agenti ?? []);
      await via("seo_piano_voci", "url", n.seo_piano_voci ?? []);
      await via("seo_trasferimenti", "url", n.seo_trasferimenti ?? []);
      await via("seo_opportunita", "id", n.seo_opportunita ?? []);
      await via("seo_opportunita_eventi", "id", n.seo_opportunita_eventi ?? []);
      await via("seo_keyword_scoperte", "id", n.seo_keyword_scoperte ?? []);
      await via("seo_crescita_rilevazioni", "id", n.seo_crescita_rilevazioni ?? []);
      await via("seo_geo_osservazioni", "id", n.seo_geo_osservazioni ?? []);
      await via("seo_geo_domande", "id", n.seo_geo_domande ?? []);
      await via("seo_gsc_ai_importazioni", "id", n.seo_gsc_ai_importazioni ?? []);
      await via("seo_rank_keyword", "id", n.seo_rank_keyword ?? []);
      await via("seo_autorevolezza", "id", n.seo_autorevolezza ?? []);
      await via("seo_query_marchio", "id", n.seo_query_marchio ?? []);
      await via("seo_concorrenti_candidati", "dominio", n.seo_concorrenti_candidati ?? []);
      await via("seo_concorrenti_analisi", "id", n.seo_concorrenti_analisi ?? []);
      await via("seo_concorrenti_rilevazioni", "id", n.seo_concorrenti_rilevazioni ?? []);
      await via("seo_concorrenti_esplorazioni", "id", n.seo_concorrenti_esplorazioni ?? []);
      await via("seo_concorrenti", "id", (n.seo_concorrenti ?? []).filter((x) => x.startsWith("collaudo-")));
      await via("seo_configurazione", "chiave", n.seo_configurazione ?? []);
      await via("seo_google_cache", "chiave", n.seo_google_cache ?? []);
      // contenuti di collaudo (con versioni, eventi, pubblicazioni append-only): SOLO con la funzione prevista dalla 0147
      const p = await s.rpc("seo_pulizia_collaudo");
      if (p.error) throw new Error(senzaSegreti(`seo_pulizia_collaudo: ${p.error.message}`, c));
      console.log(`  seo_pulizia_collaudo(): ${JSON.stringify(p.data)}`);
      // utenti di collaudo (indirizzi esatti)
      const u = await s.auth.admin.listUsers({ perPage: 1000 });
      if (u.error) throw new Error(senzaSegreti(u.error.message, c));
      for (const x of u.data.users.filter((y) => EMAIL_COLLAUDO.includes(y.email ?? ""))) {
        const d = await s.auth.admin.deleteUser(x.id);
        if (d.error) throw new Error(senzaSegreti(`utente ${x.email}: ${d.error.message}`, c));
        console.log(`  utente di collaudo rimosso: ${x.email}`);
      }
      const dopo = await elenco();
      const resto = Object.entries(dopo.nuove).filter(([t]) => t !== "seo_google_quote").map(([t, v]) => `${t}=${v.length}`);
      console.log(`DOPO: righe nuove rimaste ${resto.length ? resto.join(", ") : "nessuna"}; quote Google nuove ${dopo.nuove.seo_google_quote?.length ?? 0}; autentici cambiati ${dopo.autenticiCambiati.join(", ") || "nessuno"}; utenti di collaudo ${dopo.ora.autentici.utenti_collaudo}`);
      if (resto.length || dopo.autenticiCambiati.length || dopo.ora.autentici.utenti_collaudo !== "0") throw new Error("pulizia NON conforme");
      console.log("pulizia conforme");
      codice = 0;
    } finally {
      chiudi(codice);
    }
    process.exit(codice);
  }
  throw new Error("comandi: fotografia [--finale] | elenco | pulizia --autorizzazione=<codice>");
}

main().catch((e) => {
  console.error(`ERRORE: ${(e as Error).message}`);
  process.exit(1);
});
