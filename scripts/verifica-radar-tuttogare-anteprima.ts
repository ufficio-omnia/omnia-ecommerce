// Verifica della fonte «tuttogare_anteprima» (Fase 2, sweep TuttoGare del 01/12; decisione D1 dell'utente: le istanze TuttoGare NUOVE in una
// fonte NASCOSTA propria, la quarantena, e la PROMOZIONE alla fonte «tuttogare» visibile una per una, con il via a ogni promozione).
// Tutti i dati delle prove sono [SINTETICI] (pagine HTML inventate con la forma confermata il 26/11, enti e CIG di prova); gli host sono
// quelli veri dell'anagrafica (ricognizioni S1–S2 del 01/12) ma nessuna richiesta parte: fetch vietato, database in memoria.
//   A. anagrafica: le 27 istanze PROMOSSE alla fonte visibile il 01/12 (decisione dell'utente), 14 in attesa fuori, l'anteprima vuota;
//   B. identità: le promosse con la chiave di TuttoGare; una futura istanza dell'anteprima con la sua;
//   C. fonte nascosta in ogni punto (ambiente, registro, unione, console, cron, script dello staging), mai «Mostra ai clienti»;
//   D. migrazione 0145;
//   E. giri col database in memoria: l'anteprima vuota non legge nulla; TuttoGare legge anche le promosse (chiave di TuttoGare, unione
//      per CIG con la gara visibile, istanze oltre il tetto in attesa senza errore).
// Uso: npx tsx scripts/verifica-radar-tuttogare-anteprima.ts → codice 0 se passa.
import fs from "node:fs";
import path from "node:path";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  ATTRIBUZIONE_ANTEPRIMA,
  ETICHETTE_TUTTOGARE,
  LIMITI_ANTEPRIMA_PREDEFINITI,
  istanzeAttiveAnteprima,
  istanzeAttiveAsmecomm,
  istanzeAttiveTuttoGare,
  leggiDettaglioTuttoGare,
  leggiGaraTuttoGare,
  type BandoTuttoGare,
} from "../src/lib/radar/fonti/tuttogare-calcoli";
import {
  ISTANZE_ANTEPRIMA,
  ISTANZE_TUTTOGARE_PROMOSSE,
  ISTANZE_ANTEPRIMA_IN_ATTESA,
  ISTANZE_ASMECOMM,
  ISTANZE_CANDIDATE_TUTTOGARE,
  ISTANZE_LETTORE_TUTTOGARE,
  ISTANZE_TUTTOGARE,
  chiaveGaraTuttoGare,
  idTuttoGareDaUrl,
  istanzaDaHost,
} from "../src/lib/radar/fonti/tuttogare-istanze";
import { idPiattaformaDaUrl } from "../src/lib/radar/fonti/piattaforme-calcoli";
import { FONTI_RADAR, VARIABILI_PRODUZIONE, fonteAutorizzata } from "../src/lib/radar/ambiente";
import { FONTI_REGIONALI, bandoDaTuttoGare, rigaDaBandoRegionale } from "../src/lib/radar/importa-regionali-calcoli";
import { FONTI_ESECUZIONI, FONTI_REGISTRO } from "../src/lib/radar/esecuzioni-calcoli";
import { FONTI_ACCENDIBILI } from "./c8/accendi-regionale-staging";
import { CRON_PROPOSTI, INTERRUTTORI_CRON, ORARI_GIRI, ROTTE_CRON } from "../src/lib/radar/programmazione-calcoli";
import { FONTI_UNITE, PRECEDENZA_FONTI, SEDE_DELL_ENTE, provenienzaDa, type VersioneFonte } from "../src/lib/radar/unione-calcoli";
import { ATTRIBUZIONE_FONTE, FONTI_NASCOSTE_PREDEFINITE, NOME_FONTE, NOME_FONTE_ESTESO, fontiNascosteDa } from "../src/lib/radar/fonti-gara-calcoli";
import { descrizioneFonte } from "../src/lib/radar/fonti/tipi";
import { eseguiImportazioneRegionale } from "../src/lib/radar/importa-regionali";
import { DbFinto, type Riga } from "./lib/db-finto-motore";

let ok = 0;
const falliti: string[] = [];
function controlla(nome: string, condizione: boolean, dettaglio?: unknown): void {
  if (condizione) ok++;
  else falliti.push(`${nome}${dettaglio === undefined ? "" : ` → ${JSON.stringify(dettaglio).slice(0, 700)}`}`);
}
let richiesteDiRete = 0;
globalThis.fetch = (async () => {
  richiesteDiRete++;
  throw new Error("rete vietata nella verifica");
}) as typeof fetch;

const radice = path.join(__dirname, "..");
const leggi = (f: string) => fs.readFileSync(path.join(radice, f), "utf8");
const STAGING = { NEXT_PUBLIC_SUPABASE_URL: "https://ryawdldqiumqsskrnyps.supabase.co" };
const PROD_DEPLOY = { NEXT_PUBLIC_SUPABASE_URL: "https://bihfrzspqxsrzlbqqvqa.supabase.co", VERCEL_ENV: "production" };
const ADESSO = new Date("2026-12-02T09:00:00Z");
const OGGI = "2026-12-02";
const F = "tuttogare_anteprima" as const;
const FCC = istanzaDaHost("fcc.tuttogare.it")!;
const ATM = istanzaDaHost("atmspa.tuttogare.it")!;

// ═════ A. anagrafica: le 27 istanze PROMOSSE alla fonte visibile (01/12, decisione dell'utente «mostra tutte ora») ═════
function provaAnagrafica(): void {
  const host = ISTANZE_TUTTOGARE_PROMOSSE.map((i) => i.host);
  controlla("promosse: 27 istanze (le pulite con gare oggi delle ricognizioni S1–S2), host unici, minuscoli, tutti «*.tuttogare.it»", ISTANZE_TUTTOGARE_PROMOSSE.length === 27 && new Set(host).size === 27 && host.every((h) => h === h.toLowerCase() && h.endsWith(".tuttogare.it")), host);
  controlla("promosse: SENZA marcatore di fonte (sono «tuttogare»), attive, scoperta «S2», tetto 6 a istanza, nessun alias", ISTANZE_TUTTOGARE_PROMOSSE.every((i) => i.fonte === undefined && i.attiva && i.scoperta === "S2" && i.richiesteMassime === 6 && i.alias.length === 0));
  controlla("promosse: host, regione ed ente INVARIATI; NESSUN codice fiscale, beneficiari vuoti, regione solo dove l'archivio la dà", ISTANZE_TUTTOGARE_PROMOSSE.every((i) => i.ente.codiceFiscale === null && i.ente.denominazione === i.nome && Object.keys(i.beneficiari).length === 0) && FCC.regione === "veneto" && ATM.regione === "lombardia" && istanzaDaHost("provinciaoristano.tuttogare.it")?.regione === null);
  controlla("TuttoGare visibile: le 5 di prima nello stesso ordine, poi le 27 promosse (32 attive); ASMECOMM invariata; l'anteprima resta SENZA istanze", istanzeAttiveTuttoGare().length === 32 && istanzeAttiveTuttoGare().slice(0, 5).every((i) => i.scoperta !== "S2") && JSON.stringify(istanzeAttiveTuttoGare().slice(5).map((i) => i.host)) === JSON.stringify(host) && ISTANZE_TUTTOGARE.every((i) => i.fonte === undefined) && istanzeAttiveAsmecomm().length === 1 && ISTANZE_ANTEPRIMA.length === 0 && istanzeAttiveAnteprima().length === 0);
  controlla("nessun host in due fonti; il lettore riconosce 5 + 27 + 1 istanze", new Set(ISTANZE_LETTORE_TUTTOGARE.map((i) => i.host)).size === ISTANZE_LETTORE_TUTTOGARE.length && ISTANZE_LETTORE_TUTTOGARE.length === 33 && !ISTANZE_ASMECOMM.some((i) => host.includes(i.host)));
  controlla("in attesa: le 14 vuote il giorno della ricognizione restano FUORI da ogni fonte (nessuna gara da mostrare, schede mai verificate); le candidate D3 sono promosse", ISTANZE_ANTEPRIMA_IN_ATTESA.length === 14 && ISTANZE_ANTEPRIMA_IN_ATTESA.every((h) => istanzaDaHost(h) === null) && ISTANZE_CANDIDATE_TUTTOGARE.length === 0 && ["atmspa", "usrc", "cucunion3", "cucentroterraidruntino", "cuccasarano"].every((h) => istanzaDaHost(`${h}.tuttogare.it`)?.fonte === undefined && istanzeAttiveTuttoGare().some((i) => i.host === `${h}.tuttogare.it`)));
  controlla("limiti dell'anteprima invariati (30 richieste a giro, pausa 3 s), per le istanze nuove di domani", LIMITI_ANTEPRIMA_PREDEFINITI.richiesteMassime === 30 && LIMITI_ANTEPRIMA_PREDEFINITI.pausaMs === 3_000);
}

// ═════ B. identità ═════
function provaIdentita(): void {
  controlla("promosse: chiave di TuttoGare «tuttogare:<host>:<codice>»", chiaveGaraTuttoGare(ATM, "5188") === "tuttogare:atmspa.tuttogare.it:5188" && idTuttoGareDaUrl("https://atmspa.tuttogare.it/gare/dettaglio.php?codice=5188") === "tuttogare:atmspa.tuttogare.it:5188");
  controlla("una futura istanza dell'anteprima (marcatore di fonte) ha ancora la chiave propria «tuttogare_anteprima:<host>:<codice>»", chiaveGaraTuttoGare({ ...ATM, fonte: F }, "5188") === "tuttogare_anteprima:atmspa.tuttogare.it:5188");
  controlla("le regole di PVL e TED non riconoscono i collegamenti TuttoGare (nessun piattaforma_id fuori dai connettori)", idPiattaformaDaUrl("https://atmspa.tuttogare.it/gare/dettaglio.php?codice=5188") === null);
  controlla("TuttoGare di prima: la chiave non cambia", idTuttoGareDaUrl("https://appalti.comune.roma.it/gare/dettaglio.php?codice=4321") === "tuttogare:appalti.comune.roma.it:4321");
}

// ═════ C. fonte nascosta in ogni punto ═════
function provaGuardie(): void {
  const tutte = Object.fromEntries(Object.values(VARIABILI_PRODUZIONE).map((v) => [v as string, "autorizzata"]));
  const sua = "RADAR_TUTTOGARE_ANTEPRIMA_PRODUZIONE";
  const altre = Object.fromEntries(Object.entries(tutte).filter(([k]) => k !== sua));
  controlla(
    `la SUA variabile ${sua}: staging sì; produzione solo dal deploy di produzione con «autorizzata»; senza (anche con tutte le altre) o in anteprima Vercel mai`,
    (FONTI_RADAR as readonly string[]).includes(F) && VARIABILI_PRODUZIONE[F] === sua && fonteAutorizzata(F, "importazione", STAGING).ok && fonteAutorizzata(F, "importazione", { ...PROD_DEPLOY, [sua]: "autorizzata" }).ok &&
      !fonteAutorizzata(F, "importazione", { ...PROD_DEPLOY, ...altre }).ok && !fonteAutorizzata(F, "importazione", { ...PROD_DEPLOY, VERCEL_ENV: "preview", ...tutte }).ok,
  );
  controlla("NASCOSTA dalla sua riga (0145: nascosta_ai_clienti = true); la regola delle fonti nascoste di base resta quella di 48A/48E (nessuna)", FONTI_NASCOSTE_PREDEFINITE.length === 0 && fontiNascosteDa([{ fonte: F, nascosta_ai_clienti: true }]).includes(F));
  const cron = (JSON.parse(leggi("vercel.json")) as { crons: { path: string; schedule: string }[] }).crons;
  controlla(
    "console, registro, cron e script dello staging: orari :15 (09:15, 13:15, 17:15 e 13:15 nel fine settimana), una riga cron, rotta e interruttore propri (spenti di base)",
    (FONTI_REGIONALI as readonly string[]).includes(F) && (FONTI_ESECUZIONI as readonly string[]).includes(F) && (FONTI_REGISTRO as readonly string[]).includes(F) && (FONTI_ACCENDIBILI as readonly string[]).includes(F) &&
      ORARI_GIRI[F].map((o) => `${o.ora}/${o.giorni}`).join() === "09:15/feriali,13:15/feriali,17:15/feriali,13:15/fine_settimana" && JSON.stringify(CRON_PROPOSTI[F]) === '["15 7,8,11,12,15,16 * * *"]' &&
      ROTTE_CRON[F] === "/api/cron/radar-tuttogare-anteprima" && INTERRUTTORI_CRON[F] === "RADAR_TUTTOGARE_ANTEPRIMA_CRON" && JSON.stringify(cron.filter((c) => c.path === ROTTE_CRON[F]).map((c) => c.schedule)) === JSON.stringify(CRON_PROPOSTI[F]),
  );
  const rotta = leggi("src/app/api/cron/radar-tuttogare-anteprima/route.ts");
  controlla("rotta cron: segreto, porta della SUA fonte, poi l'importatore con la sua fonte", rotta.indexOf("cronAutorizzato(") > 0 && rotta.indexOf("cronAutorizzato(") < rotta.indexOf(`portaGiroProgrammato("${F}"`) && rotta.indexOf(`portaGiroProgrammato("${F}"`) < rotta.indexOf(`eseguiImportazioneRegionale(createAdminClient(), "${F}"`));
  controlla("unione: come TuttoGare (precedenza delle piattaforme, sede dell'ente)", FONTI_UNITE.includes(F) && PRECEDENZA_FONTI[F] === PRECEDENZA_FONTI.tuttogare && SEDE_DELL_ENTE[F] === SEDE_DELL_ENTE.tuttogare);
  controlla("nomi e attribuzione per il cliente UGUALI a TuttoGare (mai il nome del software): la gara promossa non cambia testo", NOME_FONTE[F] === NOME_FONTE.tuttogare && NOME_FONTE_ESTESO[F] === NOME_FONTE_ESTESO.tuttogare && ATTRIBUZIONE_FONTE[F] === ATTRIBUZIONE_FONTE.tuttogare && ATTRIBUZIONE_ANTEPRIMA === ATTRIBUZIONE_FONTE.tuttogare && !/tuttogare/i.test(`${NOME_FONTE[F]} ${ATTRIBUZIONE_FONTE[F]}`));
  controlla("descrizione (BOZZA) con gli orari veri", descrizioneFonte(F).aggiornamento.startsWith("Giri previsti ") && descrizioneFonte(F).stato === "in_costruzione");
  const azioni = leggi("src/app/site-console/azioni/tender-intelligence.ts");
  const i = azioni.indexOf("export async function impostaVisibilitaFonte");
  const corpo = azioni.slice(i, azioni.indexOf("\n}\n", i));
  controlla(
    "console: «Mostra ai clienti» RIFIUTATO per l'anteprima PRIMA di leggere o scrivere il database («nascondi» sempre ammesso); la promozione è per istanza, nel codice",
    i > 0 && /fonte === "tuttogare_anteprima" && !nascosta/.test(corpo) && corpo.indexOf('fonte === "tuttogare_anteprima"') < corpo.indexOf("createAdminClient()"),
  );
}

// ═════ D. migrazione 0145 ═════
function provaMigrazione(): void {
  const sql = leggi("supabase/migrations/0145_radar_fonte_tuttogare_anteprima.sql");
  const istruzioni = sql.split("\n").filter((r) => !/^\s*--/.test(r)).join("\n");
  controlla(
    "0145 PROPOSTA: vincolo del registro ricavato da quello CORRENTE più «tuttogare_anteprima», riga spenta, NASCOSTA, semaforo 2099, «on conflict do nothing», transazione, controllo finale; nessuna istruzione distruttiva; niente su radar_procedure",
    /nuovi text\[\] := array\['tuttogare_anteprima'\]/.test(istruzioni) && istruzioni.includes("values ('tuttogare_anteprima', false, true, '2099-01-01T00:00:00Z')") && /on conflict \(fonte\) do nothing/.test(istruzioni) &&
      /^begin;$/m.test(istruzioni) && /^commit;$/m.test(istruzioni) && /raise exception '0145: il vincolo ricreato non ammette/.test(istruzioni) && /'''\(\[a-z0-9_\]\+\)'''/.test(istruzioni) &&
      !/\bdrop table\b|\bdelete\b|\btruncate\b|\bupdate\b/i.test(istruzioni) && !/radar_procedure\b|piattaforma_id/.test(istruzioni),
  );
  const conNuova = fs.readdirSync(path.join(radice, "supabase/migrations")).filter((f) => /tuttogare_anteprima/.test(fs.readFileSync(path.join(radice, "supabase/migrations", f), "utf8")));
  controlla("nessun'altra migrazione nomina «tuttogare_anteprima»", JSON.stringify(conNuova) === JSON.stringify(["0145_radar_fonte_tuttogare_anteprima.sql"]), conNuova);
}

// ═════ E. un giro col database in memoria (staging simulato, pagine sintetiche) ═════
const pagina = (corpo: string) => `<!DOCTYPE html><html lang="it"><head><title>Gare (prova sintetica)</title><link rel="preload" href="/font/StudioAmica.woff2" as="font"></head><body><header>Gare</header>${corpo}<footer>Ente sintetico</footer></body></html>`;
const scheda = (codice: number, oggetto: string, procedura: string) =>
  `<div class="col-md-6"><div class="card h-100"><div class="card-body"><span class="badge badge-primary">${procedura}</span> <span class="badge badge-info">Servizi</span>` +
  `<h5 class="card-title"><a href="/gare/dettaglio.php?codice=${codice}">${oggetto}</a></h5><p class="card-text">Scadenza: 15/12/2026 12:00</p>` +
  `<a class="btn btn-sm" href="/gare/dettaglio.php?codice=${codice}">Vedi dettagli</a></div></div></div>`;
const E = ETICHETTE_TUTTOGARE;
const dettaglio = (oggetto: string, cig = "") =>
  pagina(
    `<table class="dettaglio">${Object.entries({
      [E.oggetto]: oggetto,
      [E.procedura]: "Procedura aperta",
      [E.tipologia]: "Servizi",
      [E.importo]: "€ 80.000,00",
      ...(cig ? { [E.cig]: cig } : {}),
      [E.pubblicazione]: "25/11/2026",
      [E.scadenza]: "15/12/2026 12:00",
      [E.categorie]: "<ul><li>90911200 - Servizi di pulizia di edifici</li></ul>",
    })
      .map(([k, v]) => `<tr><th>${k}</th><td>${v}</td></tr>`)
      .join("")}</table><div class="referente">RUP: Persona Sintetica, rup@esempio.invalid</div>`,
  );
type Risposta = { stato?: number; testo: string };
function reteFinta(risposte: Record<string, Risposta>, richieste: string[]): typeof fetch {
  return (async (url: string | URL | Request) => {
    const u = String(url);
    richieste.push(u);
    const r = risposte[u] ?? { stato: 404, testo: "non trovata" };
    return { status: r.stato ?? 200, url: u, redirected: false, headers: new Headers({ "content-type": "text/html" }), text: async () => r.testo } as unknown as Response;
  }) as typeof fetch;
}
function mondo(): DbFinto {
  const db = new DbFinto();
  const altre = FONTI_ESECUZIONI.filter((f) => f !== F).map((f) => ({ fonte: f, attiva: f === "tuttogare", ultimo_successo_il: null, cursore: null, blocco_fino_a: null, conteggi: {}, nascosta_ai_clienti: false, dati_aggiornati_al: null }));
  db.tabelle.radar_fonti_stato = [...altre, { fonte: F, attiva: true, ultimo_successo_il: null, cursore: null, blocco_fino_a: null, conteggi: {}, nascosta_ai_clienti: true, dati_aggiornati_al: null }];
  // il trigger della 0120: radar_procedure.fonti = le fonti della provenienza
  db.dopoScrittura = (tabella) => {
    if (tabella !== "radar_procedure_fonti" && tabella !== "radar_procedure") return;
    for (const p of db.t("radar_procedure")) {
      const da = db.t("radar_procedure_fonti").filter((f) => f.procedura_id === p.id).map((f) => String(f.fonte));
      const prima = Array.isArray(p.fonti) ? (p.fonti as string[]) : [];
      const tutte = [...new Set([...prima, ...da])];
      if (tutte.length !== prima.length) p.fonti = tutte;
    }
  };
  // l'archivio: una gara PVL VISIBILE col CIG «PRVAN00001» (codice fiscale e regione della PVL)
  const g = leggiGaraTuttoGare(FCC, "999", leggiDettaglioTuttoGare(dettaglio("Servizio di pulizia (prova sintetica)", "PRVAN00001")), ADESSO);
  const base = rigaDaBandoRegionale(bandoDaTuttoGare(g as BandoTuttoGare, OGGI, F)!, ADESSO);
  const v: VersioneFonte = { fonte: "pvl", id: "PVL-SINTETICO-AN", giorno: "2026-11-20", istante: "2026-11-20T10:00:00.000Z", ted: null };
  const prov = Object.fromEntries(["scadenza", "oggetto", "ente", "url_documenti"].map((x) => [x, provenienzaDa(v)]));
  db.tabelle.radar_procedure = [{ ...base, id: "G-PVL", chiave: "pvl:PRV-AN-0001", piattaforma_id: null, sa_codice_fiscale: "00000000006", sa_regione: "veneto", oggetto: "Servizio di pulizia (avviso PVL sintetico)", url_documenti: "https://pvl.example.invalid/avviso", provenienza_campi: prov, unita_a: null, fonti: ["pvl"] } as Riga];
  db.tabelle.radar_lotti = [{ id: "L-PVL", procedura_id: "G-PVL", numero_lotto: "LOT-0001", cig: "PRVAN00001", oggetto: null, cpv_principale: null, cpv_tutti: [], valore_stimato: null, durata_mesi: null, scadenza_giorno: "2026-12-15", scadenza_offerte: "2026-12-15T11:00:00.000Z", scadenza_ora_indicata: true, scadenza_fonte: "PVL sintetica", url_documenti: "https://pvl.example.invalid/avviso" }];
  db.tabelle.radar_procedure_fonti = [{ id: "F-PVL", procedura_id: "G-PVL", fonte: "pvl", id_fonte: "PVL-SINTETICO-AN", id_procedura_fonte: "PVL-PROC-AN", url: "https://pvl.example.invalid/avviso", impronta: "pvl", rilevato_il: "2026-11-20T10:00:00Z" }];
  return db;
}
async function provaGiro(): Promise<void> {
  // 1) l'anteprima senza istanze: il giro parte, non chiede nulla, non scrive gare
  const vuota = mondo();
  const r0: string[] = [];
  const g0 = await eseguiImportazioneRegionale(vuota as unknown as SupabaseClient, F, { env: STAGING, adesso: () => ADESSO, fetchFn: reteFinta({}, r0), origine: "script", limiti: { pausaMs: 2_000, tentativi: 1, richiesteMassime: 30 } });
  controlla("anteprima vuota: il giro si chiude senza errori, ZERO richieste, nessuna gara", g0.eseguita && !g0.errore && r0.length === 0 && !vuota.t("radar_procedure").some((x) => String(x.chiave).startsWith(`${F}:`)), g0.eseguita ? { errore: g0.errore, richieste: r0.length } : g0);

  // 2) TuttoGare VISIBILE con le 32 istanze: le 5 di prima con la home vuota, due promosse con gare, le altre vuote
  const db = mondo();
  const risposte: Record<string, Risposta> = Object.fromEntries(istanzeAttiveTuttoGare().map((i) => [`https://${i.host}/`, { testo: pagina(`<div class="row"><p>Nessuna attività in corso</p></div>`) }]));
  risposte[`https://${FCC.host}/`] = { testo: pagina(`<div class="row">${scheda(2532, "Servizio di pulizia degli edifici comunali (prova sintetica)", "Aperta")}${scheda(2533, "Servizio di pulizia delle palestre (prova sintetica)", "Aperta")}${scheda(2534, "Fornitura di cancelleria (prova sintetica)", "Affidamento diretto / RDO")}</div>`) };
  risposte[`https://${FCC.host}/gare/dettaglio.php?codice=2532`] = { testo: dettaglio("Servizio di pulizia degli edifici comunali (prova sintetica)", "PRVAN00001") };
  risposte[`https://${FCC.host}/gare/dettaglio.php?codice=2533`] = { testo: dettaglio("Servizio di pulizia delle palestre (prova sintetica)") };
  risposte[`https://${ATM.host}/`] = { testo: pagina(`<div class="row">${scheda(5188, "Servizio di portierato (prova sintetica)", "Aperta")}</div>`) };
  risposte[`https://${ATM.host}/gare/dettaglio.php?codice=5188`] = { testo: dettaglio("Servizio di portierato e pulizia (prova sintetica)") };
  const r1: string[] = [];
  const g1 = await eseguiImportazioneRegionale(db as unknown as SupabaseClient, "tuttogare", { env: STAGING, adesso: () => ADESSO, fetchFn: reteFinta(risposte, r1), origine: "script", limiti: { pausaMs: 2_000, tentativi: 1, richiesteMassime: 30 } });
  const gare = db.t("radar_procedure");
  const nuove = gare.filter((x) => String(x.chiave).startsWith("tuttogare:"));
  const pvl = gare.find((x) => x.id === "G-PVL")!;
  controlla(
    "TuttoGare con le promosse (tetto 30, 32 istanze): prima le 5 di sempre, poi le promosse nell'ordine dell'anagrafica; 3 dettagli; l'affidamento escluso dalla riga; le ultime home al giro dopo, senza errore; mai documenti",
    g1.eseguita && !g1.errore && r1.length === 30 && r1.slice(0, 5).every((u, k) => u === `https://${istanzeAttiveTuttoGare()[k].host}/`) && r1.filter((u) => /dettaglio/.test(u)).length === 3 && (g1.statistiche.esclusi.affidamento ?? 0) === 1 && !g1.allarmi.includes("istanza_non_letta") && !r1.some((u) => /documenti|allegati/.test(u)),
    g1.eseguita ? { errore: g1.errore, richieste: r1.length, allarmi: g1.allarmi, esclusi: g1.statistiche.esclusi } : g1,
  );
  controlla(
    "gare nuove con la chiave di TuttoGare «tuttogare:<host>:<codice>» (piattaforma_id vuoto, regione dell'istanza); la gara col CIG della PVL UNITA alla gara PVL con provenienza «tuttogare» (fonte visibile)",
    nuove.length === 2 && nuove.every((x) => x.piattaforma_id === null) && nuove.some((x) => x.chiave === `tuttogare:${FCC.host}:2533` && x.sa_regione === "veneto") && nuove.some((x) => x.chiave === `tuttogare:${ATM.host}:5188` && x.sa_regione === "lombardia") && (pvl.fonti as string[]).includes("tuttogare") && g1.eseguita && g1.statistiche.nonApplicateNascosta === 0,
    nuove.map((x) => [x.chiave, x.sa_regione]),
  );
  const riga = (f: string) => db.t("radar_fonti_stato").find((x) => x.fonte === f) as { cursore: Record<string, unknown> | null };
  controlla("cursore e turni nella riga di TuttoGare; la riga dell'anteprima non si tocca; nessuna provenienza «tuttogare_anteprima»; nessun dato dei referenti", !!riga("tuttogare").cursore?.tuttogare && !!riga("tuttogare").cursore?.tuttogare_turni && riga(F).cursore === null && !db.t("radar_procedure_fonti").some((x) => x.fonte === F) && !JSON.stringify(db.tabelle.radar_procedure).includes("esempio.invalid"));
  controlla("nessuna richiesta alla rete vera in tutta la verifica", richiesteDiRete === 0, richiesteDiRete);
}

async function principale(): Promise<void> {
  provaAnagrafica();
  provaIdentita();
  provaGuardie();
  provaMigrazione();
  await provaGiro();
}
principale()
  .catch((e) => falliti.push(`eccezione: ${e instanceof Error ? e.stack ?? e.message : String(e)}`))
  .finally(() => {
    console.log(`Verifica della fonte «tuttogare_anteprima» (quarantena delle istanze TuttoGare nuove): ${ok} ok, ${falliti.length} falliti`);
    for (const f of falliti) console.log(`  FALLITO: ${f}`);
    process.exit(falliti.length ? 1 : 0);
  });
