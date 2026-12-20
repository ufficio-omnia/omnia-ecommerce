// EDITORIAL FACTORY (report 85, L1): collaudo LOCALE della migrazione 0156 su PGlite (Postgres in memoria), senza Docker, senza rete.
// Carica 0147 + 0149 + 0152 + 0156 con gli stub minimi di Supabase (ruoli, auth.role/uid, users, is_admin) e prova le regole economiche
// e di permesso: tetto del lotto sotto il lucchetto, margine comune solo se autorizzato, lotto fermo, costo incerto, chiave di
// idempotenza, doppioni tra lotti, vincolo V1, persona contro servizio, pubblicazione programmata (valida e scartata), rollback.
// PGlite NON è una dipendenza del progetto: si indica la cartella che la contiene.
//   PGLITE_DIR=<cartella con node_modules/@electric-sql/pglite> node scripts/collaudo-0156-pglite.mjs
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

const dir = process.env.PGLITE_DIR;
if (!dir) {
  console.log("PGLITE_DIR non indicata: collaudo SQL saltato (vedi l'intestazione).");
  process.exit(0);
}
const req = createRequire(path.join(dir, "x.js"));
const { PGlite } = await import(pathToFileURL(req.resolve("@electric-sql/pglite")).href);
const { pgcrypto } = await import(pathToFileURL(req.resolve("@electric-sql/pglite/contrib/pgcrypto")).href);
const MIG = path.join(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "..", "supabase", "migrations");
const PROP = path.join(MIG, "..", "proposte");

const DATI = JSON.stringify({ h1: "Voce", contenuto: { blocchi: [] } });
const STUB = `
do $$ begin
  if not exists (select 1 from pg_roles where rolname='anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname='service_role') then create role service_role nologin bypassrls; end if;
end $$;
create schema if not exists auth;
create or replace function auth.role() returns text language sql stable as $$ select nullif(current_setting('test.role', true), '') $$;
create or replace function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
create table if not exists public.users (id uuid primary key, email text not null);
create or replace function public.is_admin() returns boolean language sql stable as $$ select coalesce(current_setting('test.admin', true), '') = '1' $$;
insert into public.users values ('00000000-0000-0000-0000-000000000001', 'titolare@esempio.it');
`;
const PERSONA = "select set_config('test.role','authenticated',false), set_config('test.admin','1',false), set_config('test.uid','00000000-0000-0000-0000-000000000001',false)";
const SERVIZIO = "select set_config('test.role','service_role',false), set_config('test.admin','',false), set_config('test.uid','',false)";

let ok = 0;
const ko = [];
const prova = (nome, cond, extra = "") => (cond ? ok++ : ko.push(`${nome}${extra ? ` — ${extra}` : ""}`));

async function apri(conLotti = true) {
  const db = new PGlite({ extensions: { pgcrypto } });
  await db.exec(STUB);
  for (const m of ["0147_seo_console_operativa.sql", "0149_seo_geo_crescita.sql", "0152_seo_rank_affidabilita.sql", ...(conLotti ? ["0156_seo_lotti.sql"] : [])]) {
    await db.exec(fs.readFileSync(path.join(MIG, m), "utf8"));
  }
  return db;
}
const uno = async (db, sql, p = []) => (await db.query(sql, p)).rows[0];
async function errore(db, sql, p = []) {
  try {
    await db.query(sql, p);
    return null;
  } catch (e) {
    return e.message;
  }
}

const t0 = Date.now();
const db = await apri();
const tCarica = Date.now() - t0;

// ── dati di base (servizio): motore attivo, budget con margine 1 USD, due opportunità approvate ──
await db.exec(SERVIZIO);
await db.exec(`
insert into public.seo_configurazione (chiave, valore, aggiornato_da) values
 ('motore', '{"attivo": true, "tettoPerJobUsd": 1.5, "tettoMensileUsd": 50}', 'collaudo'),
 ('budget', '{"totaleUsd": 50, "categorie": {"strategia": 5, "ricerca": 15, "contenuti": 2, "immagini": 10, "geo": 0, "margine": 1}}', 'collaudo');
insert into public.seo_opportunita (chiave, origine, tipo, titolo, evidenze, priorita, stato, url_proposto, keyword) values
 ('collaudo:uno', 'motore', 'nuovo_contenuto', 'Guida al soccorso istruttorio', '[{"fonte":"collaudo","testo":"x"}]', 'P1', 'pianificata', '/guide/soccorso-istruttorio-offerta-tecnica', 'soccorso istruttorio'),
 ('collaudo:due', 'motore', 'nuovo_contenuto', 'Accordo quadro', '[{"fonte":"collaudo","testo":"x"}]', 'P2', 'nuova', '/guide/accordo-quadro', 'accordo quadro');
`);
const opp1 = (await uno(db, "select id from public.seo_opportunita where chiave='collaudo:uno'")).id;
const opp2 = (await uno(db, "select id from public.seo_opportunita where chiave='collaudo:due'")).id;
const voci = (arr) => JSON.stringify(arr);

// ── permessi: il servizio NON crea, avvia, ferma o riprende un lotto ──
prova("servizio non crea un lotto", /persona/.test((await errore(db, "select public.seo_lotto_crea('Lotto','',null,2,0.25,$1::jsonb)", [voci([{ url: "/guide/x", genere: "guida", titolo: "X" }])])) ?? ""));
// PGlite gira come superutente: i privilegi di anon si controllano dal catalogo
prova("anon senza privilegi sui lotti", (await uno(db, "select has_table_privilege('anon','public.seo_lotti','select') p")).p === false);
prova("authenticated senza scritture dirette", (await uno(db, "select has_table_privilege('authenticated','public.seo_lotti','insert') p")).p === false);
prova("anon non esegue le funzioni dei lotti", (await uno(db, "select has_function_privilege('anon','public.seo_lotto_turno(uuid,integer)','execute') p")).p === false);

// ── creazione (persona) ──
await db.exec(PERSONA);
prova("V1: nessuna pagina di singola gara", /V1/.test((await errore(db, "select public.seo_lotto_crea('Lotto gare','',null,2,0.25,$1::jsonb)", [voci([{ url: "/gare/comune-di-x", genere: "nuova_pagina", titolo: "Gara X" }])])) ?? ""));
prova("V1: nessun archivio di bandi", /V1/.test((await errore(db, "select public.seo_lotto_crea('Lotto bandi','',null,2,0.25,$1::jsonb)", [voci([{ url: "/bandi", genere: "nuova_pagina", titolo: "Bandi" }])])) ?? ""));
prova("opportunità non approvata rifiutata", /non approvata/.test((await errore(db, "select public.seo_lotto_crea('Lotto','',null,2,0.25,$1::jsonb)", [voci([{ url: "/guide/accordo-quadro", genere: "guida", titolo: "AQ", opportunita: opp2 }])])) ?? ""));
prova("oltre 50 voci rifiutate", /da 1 a 50/.test((await errore(db, "select public.seo_lotto_crea('Lotto','',null,2,0.25,$1::jsonb)", [voci(Array.from({ length: 51 }, (_, i) => ({ url: `/glossario/voce-${i}`, genere: "glossario", titolo: `Voce ${i}` })))])) ?? ""));
prova("doppione nello stesso lotto rifiutato", /già in un altro lotto|ripetuta/.test((await errore(db, "select public.seo_lotto_crea('Lotto','',null,2,0.25,$1::jsonb)", [voci([{ url: "/glossario/cig", genere: "glossario", titolo: "CIG" }, { url: "/glossario/cig", genere: "glossario", titolo: "CIG" }])])) ?? ""));
const lotto = (await uno(db, "select public.seo_lotto_crea('Lotto pilota','Cinque pagine','pilota',2,0.25,$1::jsonb) id", [
  voci([
    { url: "/guide/soccorso-istruttorio-offerta-tecnica", genere: "guida", titolo: "Soccorso istruttorio", keyword: "soccorso istruttorio", priorita: 1, stima: 0.8, opportunita: opp1 },
    { url: "/glossario/cig", genere: "glossario", titolo: "CIG", keyword: "cig", priorita: 3, stima: 0.26 },
  ]),
])).id;
prova("lotto creato con stima", Number((await uno(db, "select stima_usd from public.seo_lotti where id=$1", [lotto])).stima_usd) === 1.06);
prova("doppione tra lotti aperti rifiutato", /altro lotto/.test((await errore(db, "select public.seo_lotto_crea('Altro','',null,2,0.25,$1::jsonb)", [voci([{ url: "/glossario/cig", genere: "glossario", titolo: "CIG" }])])) ?? ""));
prova("tetto sotto la stima rifiutato", /inferiore alla stima/.test((await errore(db, "select public.seo_lotto_avvia($1,0,0.5)", [lotto])) ?? ""));
prova("tetto oltre 200 rifiutato", /200/.test((await errore(db, "select public.seo_lotto_avvia($1,0,250)", [lotto])) ?? ""));
await db.query("select public.seo_lotto_avvia($1,0,1.2)", [lotto]);
prova("lotto in corso", (await uno(db, "select stato from public.seo_lotti where id=$1", [lotto])).stato === "in_corso");

// elaborazione della prima voce (persona: prepara + avvia come nella 0149)
const hex = "a".repeat(64);
const elab = (await uno(db, "select public.seo_elaborazione_prepara('opportunita','/guide/soccorso-istruttorio-offerta-tecnica','guida',$1,null,null,null,null,'{}'::jsonb,$2,true,0.5) id", [opp1, hex])).id;
await db.query("select public.seo_elaborazione_avvia($1,0,1.05)", [elab]);
const voce1 = (await uno(db, "select id from public.seo_lotti_voci where lotto_id=$1 and ordine=1", [lotto])).id;
const voce2 = (await uno(db, "select id from public.seo_lotti_voci where lotto_id=$1 and ordine=2", [lotto])).id;
prova("autorizzato oltre stima×(1+margine) rifiutato", /oltre la stima/.test((await errore(db, "select public.seo_lotto_voce_collega($1,$2)", [voce1, elab])) ?? ""));
await db.query("update public.seo_elaborazioni set autorizzato_usd = 1.0 where id = $1", [elab]); // 0.8 × 1.25 = 1.0: ammesso
await db.query("select public.seo_lotto_voce_collega($1,$2)", [voce1, elab]);
prova("voce collegata e avviata", (await uno(db, "select stato from public.seo_lotti_voci where id=$1", [voce1])).stato === "avviata");
const pip = (await uno(db, "select pipeline from public.seo_elaborazioni where id=$1", [elab])).pipeline;

// ── esecutore (servizio) ──
await db.exec(SERVIZIO);
prova("servizio non collega voci", /persona/.test((await errore(db, "select public.seo_lotto_voce_collega($1,$2)", [voce1, elab])) ?? ""));
const tok = (await uno(db, "select public.seo_lotto_turno($1, 870) t", [lotto])).t;
prova("turno preso", !!tok);
prova("secondo turno negato (esclusivo)", (await uno(db, "select public.seo_lotto_turno($1, 870) t", [lotto])).t === null);
prova("chiave di idempotenza: prima volta true", (await uno(db, "select public.seo_lotto_passo_registra($1,$2,$3,'ricerca',1) r", [lotto, tok, voce1])).r === true);
prova("chiave di idempotenza: doppione false", (await uno(db, "select public.seo_lotto_passo_registra($1,$2,$3,'ricerca',1) r", [lotto, tok, voce1])).r === false);
prova("gettone sbagliato: false", (await uno(db, "select public.seo_lotto_passo_registra($1,gen_random_uuid(),$2,'geo',1) r", [lotto, voce1])).r === false);
prova("voce non avviata: false", (await uno(db, "select public.seo_lotto_passo_registra($1,$2,$3,'ricerca',1) r", [lotto, tok, voce2])).r === false);

// tetto del lotto sotto il lucchetto: 1.2 USD
const job = (stima) => db.query("select public.seo_job_crea($1,'scrittura',$2,null,'{}'::jsonb,'anthropic',$3,'v1') id", [pip, opp1, stima]);
await job(0.6);
prova("job nel lotto porta lotto_id", (await uno(db, "select count(*)::int n from public.seo_job_agenti where lotto_id=$1", [lotto])).n === 1);
await job(0.5);
prova("tetto del lotto: superamento rifiutato", /tetto del lotto/.test((await errore(db, "select public.seo_job_crea($1,'scrittura',$2,null,'{}'::jsonb,'anthropic',0.2,'v1')", [pip, opp1])) ?? ""));
prova("spesa del lotto = 1.1", Number((await uno(db, "select public.seo_lotto_speso($1) s", [lotto])).s) === 1.1);

// margine comune: categoria «contenuti» 2 USD. Nuovo lotto senza tetto stretto per provare il budget di categoria.
await db.exec(PERSONA);
await db.query("select public.seo_lotto_tetto($1,1,10)", [lotto]);
await db.exec(SERVIZIO);
await job(0.8); // contenuti: 1.9
prova("margine NON autorizzato: sforamento di categoria rifiutato", /margine comune non è autorizzato/.test((await errore(db, "select public.seo_job_crea($1,'scrittura',$2,null,'{}'::jsonb,'anthropic',0.3,'v1')", [pip, opp1])) ?? ""));
await db.exec(`update public.seo_configurazione set valore = jsonb_set(valore, '{margineAutorizzato}', 'true') where chiave = 'budget'`);
prova("margine autorizzato: sforamento entro il margine ammesso", (await errore(db, "select public.seo_job_crea($1,'scrittura',$2,null,'{}'::jsonb,'anthropic',0.3,'v1')", [pip, opp1])) === null);
prova("margine autorizzato ma esaurito: rifiutato", /margine esaurito/.test((await errore(db, "select public.seo_job_crea($1,'scrittura',$2,null,'{}'::jsonb,'anthropic',0.9,'v1')", [pip, opp1])) ?? ""));
await db.exec(`update public.seo_configurazione set valore = jsonb_set(valore - 'margineAutorizzato', '{categorie,contenuti}', '20') where chiave = 'budget'`);

// costo incerto: un job fallito senza costo ferma la spesa del lotto
await db.exec(`update public.seo_job_agenti set stato='fallito', costo_effettivo_usd=null where id = (select id from public.seo_job_agenti where lotto_id='${lotto}' order by creato_il limit 1)`);
prova("costo incerto: nessuna nuova spesa", /INCERTO/.test((await errore(db, "select public.seo_job_crea($1,'scrittura',$2,null,'{}'::jsonb,'anthropic',0.01,'v1')", [pip, opp1])) ?? ""));
prova("costo incerto: il fornitore simulato resta ammesso (costo zero)", (await errore(db, "select public.seo_job_crea($1,'scrittura',$2,null,'{}'::jsonb,'simulato',0,'v1')", [pip, opp1])) === null);

// rilascio con arresto per anomalia
prova("rilascio con anomalia: fermato", (await uno(db, "select public.seo_lotto_rilascia($1,$2,0,'costo incerto',false) s", [lotto, tok])).s === "fermato");
prova("lotto fermo: niente turno", (await uno(db, "select public.seo_lotto_turno($1, 870) t", [lotto])).t === null);
await db.exec(PERSONA);
prova("ripresa negata con costo incerto", /INCERTO/.test((await errore(db, "select public.seo_lotto_riprendi($1,(select revisione from public.seo_lotti where id=$1))", [lotto])) ?? ""));
await db.exec(SERVIZIO);
await db.exec(`update public.seo_job_agenti set costo_effettivo_usd = 0.6 where lotto_id='${lotto}' and stato='fallito'`); // riconciliato
await db.exec(PERSONA);
prova("ripresa dopo la riconciliazione", (await errore(db, "select public.seo_lotto_riprendi($1,(select revisione from public.seo_lotti where id=$1))", [lotto])) === null);
await db.query("select public.seo_lotto_ferma($1,'arresto volontario')", [lotto]);
await db.exec(SERVIZIO);
prova("lotto fermato da una persona: nessuna spesa", /non in corso/.test((await errore(db, "select public.seo_job_crea($1,'scrittura',$2,null,'{}'::jsonb,'anthropic',0.01,'v1')", [pip, opp1])) ?? ""));

// blocco di una voce col gettone
await db.exec(PERSONA);
await db.query("select public.seo_lotto_riprendi($1,(select revisione from public.seo_lotti where id=$1))", [lotto]);
await db.exec(SERVIZIO);
const tok2 = (await uno(db, "select public.seo_lotto_turno($1, 870) t", [lotto])).t;
prova("blocco con gettone sbagliato rifiutato", /turno/.test((await errore(db, "select public.seo_lotto_voce_blocca($1,gen_random_uuid(),'x')", [voce1])) ?? ""));
await db.query("select public.seo_lotto_voce_blocca($1,$2,'fonti da verificare')", [voce1, tok2]);
prova("voce bloccata con motivo", (await uno(db, "select motivo from public.seo_lotti_voci where id=$1", [voce1])).motivo === "fonti da verificare");
prova("conclusa negata senza elaborazione completata", /non completata/.test((await errore(db, "select public.seo_lotto_voce_conclusa($1,$2)", [voce1, tok2])) ?? ""));
prova("servizio non riammette", /persona/.test((await errore(db, "select public.seo_lotto_voce_riammetti($1)", [voce1])) ?? ""));
await db.exec(PERSONA);
await db.query("select public.seo_lotto_voce_riammetti($1)", [voce1]);
prova("riammessa torna avviata", (await uno(db, "select stato from public.seo_lotti_voci where id=$1", [voce1])).stato === "avviata");

// revisione A1 nel lotto: brief obbligatorio con lo stesso URL
const lottoC = (await uno(db, "select public.seo_lotto_crea('Lotto commerciale','',null,1,0.25,$1::jsonb) id", [voci([{ url: "/offerta-tecnica", genere: "revisione_registro", titolo: "Offerta tecnica", stima: 0.3 }])])).id;
await db.query("select public.seo_lotto_avvia($1,0,1)", [lottoC]);
const voceC = (await uno(db, "select id from public.seo_lotti_voci where lotto_id=$1", [lottoC])).id;
prova("revisione: brief di altro URL rifiutato", /brief di revisione non valido/.test((await errore(db, "select public.seo_lotto_voce_collega_revisione($1,gen_random_uuid(),$2::jsonb)", [voceC, JSON.stringify({ revisione: { attuale: { url: "/piani" } } })])) ?? ""));
prova("revisione: elaborazione CMS rifiutata", /revisione A1/.test((await errore(db, "select public.seo_lotto_voce_collega($1,$2)", [voceC, elab])) ?? ""));
const pipC = (await uno(db, "select gen_random_uuid() p")).p;
await db.query("select public.seo_lotto_voce_collega_revisione($1,$2,$3::jsonb)", [voceC, pipC, JSON.stringify({ revisione: { id: "offerta-tecnica", attuale: { url: "/offerta-tecnica" } } })]);
await db.exec(SERVIZIO);
await db.query("select public.seo_job_crea($1,'pianificazione',null,null,'{}'::jsonb,'anthropic',0.4,'v1')", [pipC]);
prova("revisione: job nel lotto commerciale", (await uno(db, "select count(*)::int n from public.seo_job_agenti where lotto_id=$1", [lottoC])).n === 1);
prova("revisione: tetto del lotto vale anche qui", /tetto del lotto/.test((await errore(db, "select public.seo_job_crea($1,'scrittura',null,null,'{}'::jsonb,'anthropic',0.7,'v1')", [pipC])) ?? ""));

// ── pubblicazione programmata ──
await db.exec(SERVIZIO);
const cont = (await uno(db, "select (public.seo_cms_crea('/glossario/cig','glossario',$2::jsonb,$1,'agente editorial-factory')).id id", [hex, DATI])).id;
await db.exec(`update public.seo_contenuti set stato='approvato', versione_approvata=1, impronta_approvata='${hex}' where id='${cont}'`);
await db.exec(PERSONA);
prova("programmazione con impronta sbagliata rifiutata", /APPROVATA/.test((await errore(db, "select public.seo_pubblicazione_programma($1,1,$2,now()+interval '1 hour',null)", [cont, "b".repeat(64)])) ?? ""));
prova("programmazione nel passato rifiutata", /5 minuti/.test((await errore(db, "select public.seo_pubblicazione_programma($1,1,$2,now(),null)", [cont, hex])) ?? ""));
const prog = (await uno(db, "select public.seo_pubblicazione_programma($1,1,$2,now()+interval '1 hour',$3) id", [cont, hex, lotto])).id;
prova("doppia programmazione rifiutata", /già una pubblicazione programmata/.test((await errore(db, "select public.seo_pubblicazione_programma($1,1,$2,now()+interval '2 hour',null)", [cont, hex])) ?? ""));
await db.exec(SERVIZIO);
prova("servizio non programma", /persona/.test((await errore(db, "select public.seo_pubblicazione_programma($1,1,$2,now()+interval '1 hour',null)", [cont, hex])) ?? ""));
prova("prima dell'ora: non esegue", (await uno(db, "select public.seo_pubblicazione_programmata_esegui($1) p", [prog])).p === null);
await db.exec(`update public.seo_pubblicazioni_programmate set pubblica_il = now() - interval '1 minute' where id = ${prog}`);
const pid = (await uno(db, "select public.seo_pubblicazione_programmata_esegui($1) p", [prog])).p;
prova("all'ora: pubblicata", pid !== null && (await uno(db, "select stato from public.seo_contenuti where id=$1", [cont])).stato === "pubblicato");
prova("evento con il nome della persona", /programmazione di amministratore titolare@esempio.it/.test((await uno(db, "select da from public.seo_pubblicazioni where id=$1", [pid])).da));
// programmazione scartata se la versione approvata cambia
const cont2 = (await uno(db, "select (public.seo_cms_crea('/glossario/fvoe','glossario',$2::jsonb,$1,'agente editorial-factory')).id id", [hex, DATI])).id;
await db.exec(`update public.seo_contenuti set stato='approvato', versione_approvata=1, impronta_approvata='${hex}' where id='${cont2}'`);
await db.exec(PERSONA);
const prog2 = (await uno(db, "select public.seo_pubblicazione_programma($1,1,$2,now()+interval '1 hour',null) id", [cont2, hex])).id;
await db.exec(SERVIZIO);
await db.exec(`update public.seo_contenuti set stato='bozza', versione_approvata=null, impronta_approvata=null where id='${cont2}'; update public.seo_pubblicazioni_programmate set pubblica_il = now() - interval '1 minute' where id = ${prog2}`);
await db.query("select public.seo_pubblicazione_programmata_esegui($1)", [prog2]);
prova("versione cambiata: programmazione scartata", (await uno(db, "select stato from public.seo_pubblicazioni_programmate where id=$1", [prog2])).stato === "scartata");
prova("versione cambiata: nulla pubblicato", (await uno(db, "select stato from public.seo_contenuti where id=$1", [cont2])).stato === "bozza");

// piano: seo_piano_collega ora anche dal servizio (stesso URL)
await db.exec(`insert into public.seo_piano_voci (url, tipo, cluster, priorita, motivazione, origine, creato_da) values ('/glossario/fvoe','glossario','vari','P3','collaudo','growth','collaudo')`);
prova("seo_piano_collega dal servizio", (await errore(db, "select public.seo_piano_collega('/glossario/fvoe',$1)", [cont2])) === null);

// ── concorrenza: due job in parallelo sullo stesso lotto non superano insieme il tetto (lucchetto) ──
// PGlite è a connessione singola: la serializzazione è garantita dal lucchetto consultivo; qui si verifica che il tetto si legga
// sotto il lucchetto (sequenza di job fino al tetto esatto).
await db.exec(PERSONA);
const lottoT = (await uno(db, "select public.seo_lotto_crea('Lotto tetto','',null,3,0.25,$1::jsonb) id", [voci([{ url: "/guide/firma-digitale-offerta-tecnica", genere: "guida", titolo: "Firma", stima: 0.8 }])])).id;
await db.query("select public.seo_lotto_avvia($1,0,0.8)", [lottoT]);
const e2 = (await uno(db, "select public.seo_elaborazione_prepara('piano','/guide/firma-digitale-offerta-tecnica','guida',null,null,null,null,null,'{}'::jsonb,$1,true,0.5) id", [hex])).id;
await db.query("select public.seo_elaborazione_avvia($1,0,1.0)", [e2]);
await db.query("select public.seo_lotto_voce_collega((select id from public.seo_lotti_voci where lotto_id=$1),$2)", [lottoT, e2]);
const p2 = (await uno(db, "select pipeline from public.seo_elaborazioni where id=$1", [e2])).pipeline;
await db.exec(SERVIZIO);
let accettati = 0;
for (let i = 0; i < 10; i++) if ((await errore(db, "select public.seo_job_crea($1,'scrittura',null,null,'{}'::jsonb,'anthropic',0.1,'v1')", [p2])) === null) accettati++;
prova("tetto esatto: 8 job da 0.1 su 0.8", accettati === 8, `accettati ${accettati}`);

// ── verifiche PRIMA/DOPO e rollback ──
const verifiche = fs.readFileSync(path.join(PROP, "seo_lotti_0156_verifiche.sql"), "utf8");
const dopo = (await db.query(verifiche.split("-- DOPO")[1].split("-- FINE")[0])).rows;
prova("verifiche DOPO: tutto presente", dopo.every((r) => r.ok === true), JSON.stringify(dopo.filter((r) => !r.ok)));
await db.exec(fs.readFileSync(path.join(PROP, "seo_lotti_0156_rollback.sql"), "utf8"));
prova("rollback: tabelle tolte", (await uno(db, "select count(*)::int n from pg_tables where schemaname='public' and tablename like 'seo_lotti%'")).n === 0);
prova("rollback: seo_job_crea della 0149 ripristinata (nessun riferimento ai lotti)", !/seo_lotti/.test((await uno(db, "select pg_get_functiondef('public.seo_job_crea(uuid,text,uuid,uuid,jsonb,text,numeric,text)'::regprocedure) d")).d));
prova("rollback: margine di nuovo automatico come nella 0149", !/margineAutorizzato/.test((await uno(db, "select pg_get_functiondef('public.seo_job_crea(uuid,text,uuid,uuid,jsonb,text,numeric,text)'::regprocedure) d")).d));
await db.exec(fs.readFileSync(path.join(PROP, "seo_lotti_0156_rollback.sql"), "utf8"));
prova("rollback idempotente", true);
await db.exec(fs.readFileSync(path.join(MIG, "0156_seo_lotti.sql"), "utf8"));
prova("riapplicazione dopo il rollback", (await uno(db, "select count(*)::int n from pg_tables where schemaname='public' and tablename like 'seo_lotti%'")).n === 4);
await db.exec(fs.readFileSync(path.join(MIG, "0156_seo_lotti.sql"), "utf8"));
prova("migrazione idempotente (due volte)", true);
const prima = (await db.query(verifiche.split("-- PRIMA")[1].split("-- DOPO")[0])).rows;
prova("verifiche PRIMA eseguibili", prima.length > 0);

// base senza 0156: la PRIMA dice «assente»
const db0 = await apri(false);
const prima0 = (await db0.query(verifiche.split("-- PRIMA")[1].split("-- DOPO")[0])).rows;
prova("verifiche PRIMA su base 0149: lotti assenti", prima0.some((r) => r.controllo === "tabella seo_lotti" && r.presente === false));

console.log(`collaudo 0156 (PGlite): ${ok} ok, ${ko.length} falliti · caricamento ${tCarica} ms · totale ${Date.now() - t0} ms`);
for (const k of ko) console.log(`  ✗ ${k}`);
process.exit(ko.length ? 1 : 0);
